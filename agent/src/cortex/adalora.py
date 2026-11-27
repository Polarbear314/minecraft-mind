"""AdaLoRA (Zhang et al., ICLR 2023, arXiv:2303.10512v2) on our hook-based adapter stack. Plan v1.19 feasibility
prototype; NOT on the live default path (analysis/plan-v1/v119/ADALORA-FEASIBILITY-v119.md).

What it is (paper section 3; reference code QingruZhang/AdaLoRA loralib/adalora.py, read 2026-11-27):
  dW_k = P_k diag(E_k) Q_k * alpha / r0          P: out x r0, E: r0, Q: r0 x in      (eq. 3)
  - E starts at 0 and P, Q ~ N(0, 0.02^2) (reference init), so a fresh adapter leaves the base exactly unchanged.
    Consequence: at step 1 only E has a non-zero gradient.
  - Orthogonality regularizer (eq. 4): the reference uses the UN-squared Frobenius norm, averaged over matrices:
      R = gamma * mean_over_{P,Q}( ||Q Q^T - I||_F , ||P^T P - I||_F ).  We follow the reference (disclosed).
  - Importance (eq. 7-11): per entry I = |w * dL/dw|; EMA Ibar (beta1) and uncertainty U (beta2) of |I - Ibar|;
    s = Ibar * U; triplet score S_ki = s(E_ki) + mean_j s(Q_k,ij) + mean_j s(P_k,ji).
  - Global budget (eq. 12 / reference schedule_threshold): b(t) = b0 for t <= ti; cubic decrease to bT until
    T - tf; bT after. Masking every dT steps in the middle phase, every step in the final phase with the scores
    frozen (importance is not updated in the final phase), so the final rank pattern is fixed.
  - Masking zeroes E entries (P, Q kept), so a triplet pruned by mistake can regrow between masks (reference).

The importance is SENSITIVITY OF THE SUPPLIED TRAINING LOSS. It says which directions the loss depends on now; it is not
a measure of usefulness in play and it does not protect earlier skills (no retention term). See the feasibility report.

Budget units:
  - "rank" (paper/reference): the budget counts singular values (total rank).
  - "params" (disclosed adaptation for a matched comparison): triplets are kept in score order while their parameter
    cost (in + out + 1 each) fits a parameter budget, so the FINAL active parameter count can be matched to a fixed-rank
    LoRA whose matrices have different shapes. Residual mismatch < one triplet's cost.

Interface mirrors cortex/adapter.py (attach/detach/gate/enabled/parameters/norm/save/load_params), and export_lora()
writes a file cortex/adapter.py loads unchanged (rank padded to r0 with zero rows), so the service's per-role adapter
gating is preserved without touching the service.
"""
import math
import torch

try:
    from adapter import TARGETS, _get, _dims  # noqa: F401
except ImportError:  # imported as a package module in tests
    from .adapter import TARGETS, _get, _dims  # noqa: F401


class SVDAdapter:
    kind = "adalora"

    def __init__(self, model, r=24, alpha=32, blocks=8, targets=TARGETS, dropout=0.05, name="adapter", seed=0, device=None,
                 init_std=0.02, dtype=torch.float32):
        self.model, self.r, self.alpha, self.nblocks, self.targets, self.dropout, self.name = model, r, alpha, blocks, tuple(targets), dropout, name
        self.scale = alpha / (r + 1e-5)  # reference: scaling / (ranknum + 1e-5), ranknum fixed at the initial rank
        layers = model.model.layers
        self.block_ids = list(range(len(layers) - blocks, len(layers)))
        self.params = {}  # key -> (Q, E, P)   Q: r x in, E: r, P: out x r
        self.shapes = {}  # key -> (in, out)
        self.hooks = []
        self.enabled = True
        self.gate = None
        self.frozen_mask = None  # key -> bool tensor (r); set by freeze(): inference multiplies E by it
        g = torch.Generator().manual_seed(seed)
        dev = device or next(model.parameters()).device
        for b in self.block_ids:
            for t in self.targets:
                lin = _get(layers[b], t)
                i, o = _dims(lin)
                Q = torch.randn(r, i, generator=g) * init_std
                E = torch.zeros(r)
                P = torch.randn(o, r, generator=g) * init_std
                self.params[f"{b}.{t}"] = tuple(x.to(dev, dtype).requires_grad_(True) for x in (Q, E, P))
                self.shapes[f"{b}.{t}"] = (i, o)

    # ---------------------------------------------------------------- hooks
    def attach(self):
        self.detach()
        layers = self.model.model.layers
        for key in self.params:
            b, t = key.split(".", 1)
            self.hooks.append(_get(layers[int(b)], t).register_forward_hook(self._hook(key)))
        return self

    def _hook(self, key):
        def h(m, inp, out):
            if not self.enabled or (self.gate is not None and not self.gate()):
                return out
            Q, E, P = self.params[key]
            if self.frozen_mask is not None:
                E = E * self.frozen_mask[key].to(E.dtype)
            x = inp[0]
            if self.model.training and self.dropout:
                x = torch.nn.functional.dropout(x, self.dropout)
            x = x if x.dtype == torch.float64 else x.float()  # float64 only in the gradient check
            return out + (((x @ (Q * E[:, None]).t()) @ P.t()) * self.scale).to(out.dtype)
        return h

    def detach(self):
        for h in self.hooks:
            h.remove()
        self.hooks = []

    def parameters(self):
        return [p for t in self.params.values() for p in t]

    def delta(self, key):
        Q, E, P = self.params[key]
        if self.frozen_mask is not None:
            E = E * self.frozen_mask[key].to(E.dtype)
        return (P @ (Q * E[:, None])) * self.scale

    def norm(self):
        """||dW|| over all matrices, scale included (cortex/adapter.py's norm() leaves out alpha/r; see effective_norm)."""
        with torch.no_grad():
            return float(sum(self.delta(k).float().norm() ** 2 for k in self.params) ** 0.5)

    # ---------------------------------------------------------------- regularizer
    def orth_reg(self, weight=0.1):
        tot, n = 0.0, 0
        for Q, E, P in self.params.values():
            for M in (Q @ Q.t(), P.t() @ P):
                tot = tot + torch.norm(M - torch.eye(M.shape[0], device=M.device, dtype=M.dtype), p="fro")
                n += 1
        return weight * tot / n

    # ---------------------------------------------------------------- budget accounting
    def active_ranks(self):
        out = {}
        for k, (Q, E, P) in self.params.items():
            e = E.detach() if self.frozen_mask is None else E.detach() * self.frozen_mask[k]
            out[k] = int((e != 0).sum())
        return out

    def accounting(self):
        ranks = self.active_ranks()
        alloc = sum(self.r * (i + o + 1) for i, o in self.shapes.values())
        active = sum(ranks[k] * (i + o + 1) for k, (i, o) in self.shapes.items())
        return {"allocatedParams": alloc, "activeParams": active, "totalRank": sum(ranks.values()), "ranks": ranks,
                "initialRank": self.r, "matrices": len(self.params)}

    def freeze(self, mask=None):
        """Fix the rank pattern for inference: masked singular values stay zero whatever their stored value."""
        with torch.no_grad():
            self.frozen_mask = mask or {k: (E.detach() != 0).cpu() for k, (Q, E, P) in self.params.items()}
            for k, (Q, E, P) in self.params.items():
                E.mul_(self.frozen_mask[k].to(E.device, E.dtype))
        return self

    # ---------------------------------------------------------------- files
    def state(self):
        return {"kind": self.kind,
                "config": {"r": self.r, "alpha": self.alpha, "blocks": self.nblocks, "targets": list(self.targets), "name": self.name,
                           "blockIds": self.block_ids},
                "params": {k: tuple(x.detach().cpu().float() for x in t) for k, t in self.params.items()},
                "frozenMask": self.frozen_mask}

    def save(self, path, meta=None, allocator=None):
        s = self.state()
        s["meta"] = meta or {}
        if allocator is not None:
            s["allocator"] = allocator.state_dict()
        torch.save(s, path)

    def load_params(self, state):
        assert state["config"]["blockIds"] == self.block_ids, "adapter built for a different base depth"
        with torch.no_grad():
            for k, t in state["params"].items():
                for dst, src in zip(self.params[k], t):
                    dst.copy_(src.to(dst.dtype))
        self.frozen_mask = state.get("frozenMask")
        return self

    def export_lora(self, path, meta=None):
        """A file cortex/adapter.py loads unchanged: A = diag(E*mask) Q, B = P, r = r0 (pruned rows are zeros)."""
        if self.frozen_mask is None:
            raise ValueError("freeze() the rank pattern before exporting")
        params = {}
        with torch.no_grad():
            for k, (Q, E, P) in self.params.items():
                e = E * self.frozen_mask[k].to(E.dtype)
                params[k] = ((Q * e[:, None]).detach().cpu().half(), P.detach().cpu().half())
        # cortex/adapter.py scales by alpha / r; ours by alpha / (r + 1e-5). Fold the tiny difference into B.
        fix = (self.alpha / (self.r + 1e-5)) / (self.alpha / self.r)
        params = {k: (A, (B.float() * fix).half()) for k, (A, B) in params.items()}
        torch.save({"config": {"r": self.r, "alpha": self.alpha, "blocks": self.nblocks, "targets": list(self.targets),
                               "name": self.name, "blockIds": self.block_ids},
                    "params": params, "meta": {**(meta or {}), "exportedFrom": "adalora", "ranks": self.active_ranks()}}, path)


def lora_params(shapes, r):
    """Trainable parameter count of a fixed-rank LoRA on these (in, out) shapes (cortex/adapter.py)."""
    return sum(r * (i + o) for i, o in shapes)


class RankAllocator:
    """Port of the reference RankAllocator (loralib/adalora.py) for SVDAdapter, plus a 'params' budget unit."""

    def __init__(self, adapter, target_rank=None, target_total_rank=None, init_warmup=30, final_warmup=120, mask_interval=10,
                 beta1=0.85, beta2=0.85, total_step=300, unit="rank", target_params=None):
        assert 0 < beta1 < 1 and 0 < beta2 < 1
        if total_step <= init_warmup + final_warmup:
            raise ValueError(f"schedule has no allocation phase: total {total_step} <= warmup {init_warmup} + final {final_warmup}")
        if unit not in ("rank", "params"):
            raise ValueError("unit must be 'rank' or 'params'")
        self.a = adapter
        self.keys = sorted(adapter.params)
        self.total_rank = adapter.r * len(self.keys)
        self.unit = unit
        self.cost = {k: adapter.shapes[k][0] + adapter.shapes[k][1] + 1 for k in self.keys}
        self.total_params = sum(adapter.r * self.cost[k] for k in self.keys)
        if unit == "rank":
            self.target = target_total_rank if target_total_rank is not None else target_rank * len(self.keys)
            self.start = self.total_rank
        else:
            if target_params is None:
                raise ValueError("unit 'params' needs target_params")
            self.target, self.start = target_params, self.total_params
        if self.target >= self.start:
            raise ValueError(f"target budget {self.target} is not below the initial budget {self.start}")
        self.ti, self.tf, self.dT, self.T = init_warmup, final_warmup, mask_interval, total_step
        self.beta1, self.beta2 = beta1, beta2
        self.ema_ipt, self.ema_unc = {}, {}
        self.step = 0
        self.history = []  # (step, phase, budget, masked?)

    # ---- schedule (reference schedule_threshold)
    def phase(self, step):
        return "warmup" if step <= self.ti else ("final" if step > self.T - self.tf else "allocate")

    def budget(self, step):
        ph = self.phase(step)
        if ph == "warmup":
            return self.start, False
        if ph == "final":
            return self.target, True
        mul = 1 - (step - self.ti) / (self.T - self.tf - self.ti)
        return int(self.target + (self.start - self.target) * mul ** 3), step % self.dT == 0

    # ---- importance (reference update_ipt / calculate_score / _combine_ipt)
    def _names(self):
        for k in self.keys:
            for nm, p in zip("QEP", self.a.params[k]):
                yield (k, nm), p

    def update_ipt(self):
        with torch.no_grad():
            for n, p in self._names():
                if p.grad is None:
                    continue
                ipt = (p * p.grad).abs()
                if n not in self.ema_ipt:
                    self.ema_ipt[n] = torch.zeros_like(p)
                    self.ema_unc[n] = torch.zeros_like(p)
                self.ema_ipt[n] = self.beta1 * self.ema_ipt[n] + (1 - self.beta1) * ipt
                self.ema_unc[n] = self.beta2 * self.ema_unc[n] + (1 - self.beta2) * (ipt - self.ema_ipt[n]).abs()

    def scores(self):
        out = {}
        for k in self.keys:
            s = {nm: (self.ema_ipt[(k, nm)] * self.ema_unc[(k, nm)]) if (k, nm) in self.ema_ipt else torch.zeros_like(p)
                 for nm, p in zip("QEP", self.a.params[k])}
            out[k] = s["E"] + s["Q"].mean(dim=1) + s["P"].mean(dim=0)
        return out

    def mask_to_budget(self, budget):
        sc = self.scores()
        with torch.no_grad():
            if self.unit == "rank":
                allv = torch.cat([sc[k].float().cpu() for k in self.keys])
                kth = self.total_rank - budget
                if kth < 1:
                    return None
                thr = torch.kthvalue(allv, kth)[0].item()
                keep = {k: sc[k].float().cpu() > thr for k in self.keys}
            else:  # params: keep the highest-scoring triplets while their cost fits the budget (prefix in score order)
                items = sorted(((float(v), k, i) for k in self.keys for i, v in enumerate(sc[k].float().cpu().tolist())), key=lambda x: -x[0])
                keep = {k: torch.zeros(self.a.r, dtype=torch.bool) for k in self.keys}
                used = 0
                for v, k, i in items:
                    if used + self.cost[k] > budget:
                        break
                    keep[k][i] = True
                    used += self.cost[k]
                thr = None
            for k in self.keys:
                E = self.a.params[k][1]
                E.mul_(keep[k].to(E.device, E.dtype))
        self.last_keep = keep
        return thr

    def update_and_mask(self, step):
        """Call after optimizer.step(), while the gradients are still present (reference ordering)."""
        self.step = step
        if step < self.T - self.tf:
            self.update_ipt()
        b, do = self.budget(step)
        if do:
            self.mask_to_budget(b)
        self.history.append((step, self.phase(step), b, bool(do)))
        return b, do

    def final_mask(self):
        return {k: v.clone() for k, v in self.last_keep.items()}

    # ---- restart state
    def state_dict(self):
        return {"step": self.step, "ema_ipt": {f"{k}|{n}": v.cpu() for (k, n), v in self.ema_ipt.items()},
                "ema_unc": {f"{k}|{n}": v.cpu() for (k, n), v in self.ema_unc.items()}, "history": list(self.history),
                "lastKeep": getattr(self, "last_keep", None),
                "config": {"unit": self.unit, "target": self.target, "start": self.start, "ti": self.ti, "tf": self.tf, "dT": self.dT,
                           "T": self.T, "beta1": self.beta1, "beta2": self.beta2}}

    def load_state_dict(self, s):
        assert s["config"] == self.state_dict()["config"], "allocator config differs from the saved one"
        dev = self.a.params[self.keys[0]][0].device
        split = lambda d: {tuple(x.rsplit("|", 1)): v.to(dev) for x, v in d.items()}  # noqa: E731
        self.step, self.ema_ipt, self.ema_unc, self.history = s["step"], split(s["ema_ipt"]), split(s["ema_unc"]), list(s["history"])
        if s.get("lastKeep") is not None:
            self.last_keep = s["lastKeep"]
        return self
