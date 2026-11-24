"""A minimal LoRA adapter in plain torch (docs/whole-agent-mission-progress.md, three-layer redesign).

Each model layer (Survival, Gather, Make) gets its own low-rank adapter on ONE shared open base model.
The adapter is applied with forward hooks on the base's linear projections, so:
  - the base weights (4-bit, frozen) are never changed or copied;
  - several adapters can sit on one loaded base and only the active one acts (the service switches
    per request, the way it already switches closed-form patches per view);
  - an adapter is a small file (A and B matrices per projection) that can be versioned and rolled back.

  out = base(x) + (x @ A^T @ B^T) * alpha / r        A: r x in (random), B: out x r (zeros)

B starts at zero, so a fresh adapter leaves the model exactly as downloaded.
"""
import math
import torch

TARGETS = ("self_attn.q_proj", "self_attn.k_proj", "self_attn.v_proj", "self_attn.o_proj",
           "mlp.gate_proj", "mlp.up_proj", "mlp.down_proj")


def _get(mod, dotted):
    for p in dotted.split("."):
        mod = getattr(mod, p)
    return mod


def _dims(lin):
    i = getattr(lin, "in_features", None)
    o = getattr(lin, "out_features", None)
    if i is None or o is None:
        w = lin.weight
        o, i = w.shape[0], w.shape[1]
    return int(i), int(o)


class Adapter:
    def __init__(self, model, r=16, alpha=32, blocks=8, targets=TARGETS, dropout=0.05, name="adapter", seed=0, device=None):
        self.model, self.r, self.alpha, self.nblocks, self.targets, self.dropout, self.name = model, r, alpha, blocks, tuple(targets), dropout, name
        self.scale = alpha / r
        layers = model.model.layers
        self.block_ids = list(range(len(layers) - blocks, len(layers)))
        self.params = {}  # key -> (A, B)
        self.hooks = []
        self.enabled = True
        self.gate = None  # optional callable: the adapter acts only while it returns True (the service's active view)
        g = torch.Generator().manual_seed(seed)
        dev = device or next(model.parameters()).device
        for b in self.block_ids:
            for t in self.targets:
                lin = _get(layers[b], t)
                i, o = _dims(lin)
                A = torch.empty(r, i).uniform_(-1, 1, generator=g) * (1 / math.sqrt(i))
                B = torch.zeros(o, r)
                self.params[f"{b}.{t}"] = (A.to(dev).requires_grad_(True), B.to(dev).requires_grad_(True))

    # ---------------------------------------------------------------- hooks
    def attach(self):
        self.detach()
        layers = self.model.model.layers
        for key, (A, B) in self.params.items():
            b, t = key.split(".", 1)
            lin = _get(layers[int(b)], t)
            self.hooks.append(lin.register_forward_hook(self._hook(A, B)))
        return self

    def _hook(self, A, B):
        def h(m, inp, out):
            if not self.enabled or (self.gate is not None and not self.gate()):
                return out
            x = inp[0]
            if self.model.training and self.dropout:
                x = torch.nn.functional.dropout(x, self.dropout)
            return out + ((x.float() @ A.t()) @ B.t() * self.scale).to(out.dtype)
        return h

    def detach(self):
        for h in self.hooks:
            h.remove()
        self.hooks = []

    def parameters(self):
        return [p for ab in self.params.values() for p in ab]

    def norm(self):
        with torch.no_grad():
            return float(sum((B @ A).float().norm() ** 2 for A, B in self.params.values()) ** 0.5)

    # ---------------------------------------------------------------- files
    def state(self):
        return {"config": {"r": self.r, "alpha": self.alpha, "blocks": self.nblocks, "targets": list(self.targets), "name": self.name,
                           "blockIds": self.block_ids},
                "params": {k: (A.detach().cpu().half(), B.detach().cpu().half()) for k, (A, B) in self.params.items()}}

    def save(self, path, meta=None):
        s = self.state()
        s["meta"] = meta or {}
        torch.save(s, path)

    def load_params(self, state):
        assert state["config"]["blockIds"] == self.block_ids, "adapter built for a different base depth"
        with torch.no_grad():
            for k, (A, B) in state["params"].items():
                self.params[k][0].copy_(A.float())
                self.params[k][1].copy_(B.float())
        return self


def load(model, path, name=None, trainable=False):
    """An adapter from a file, attached to `model` (enabled)."""
    s = torch.load(path, map_location="cpu")
    c = s["config"]
    a = Adapter(model, r=c["r"], alpha=c["alpha"], blocks=c["blocks"], targets=c["targets"], name=name or c.get("name", "adapter"))
    a.load_params(s)
    if not trainable:
        for p in a.parameters():
            p.requires_grad_(False)
    return a.attach()
