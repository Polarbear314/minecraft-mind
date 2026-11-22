"""R4: the same kind of weight edit, fitted by gradient descent on the creature's own outcomes.

R2 showed that the write's closed-form construction does not generalise. It solves a target
change at the answer position for each example and menu order, then fits columns to those
targets; teaching every answer that way scored below the unedited model, even on validation.
This script keeps everything the deployed patch is: same model, same layer (L-2 down_proj),
same 256-column patch format (out += x[..., cols] @ dW.T at every position), same KL guard on
plain English. It changes ONE thing, how dW is found: Adam on the class-balanced cross-entropy
of the right act's letter (menu order drawn from the case's two fixed orders), plus a penalty
on plain-English drift.

- Teaching rows: own experience rows from the experiment's start to --last (217); every 4th
  row is held out for validation, as in capacity_probe.py.
- Columns: the K with the largest gradient on a first batch (a full-width dW, measured once).
- Checkpoints: after each epoch, scored on validation (nw.score, both orders, as the write
  scores); the one with the best validation balanced score within the KL guard is chosen.
- Frozen set (days 219-227): scored for the unedited model and EVERY checkpoint, reported with
  a clustered bootstrap against unedited, but never used to choose.
- The chosen dW is saved as a candidate in logs/layers/eval (never in patches/; not deployed).

    python grad_edit.py [--last 217] [--cols 256] [--epochs 3] [--lr 1e-3] [--beta 1.0] [--tag name]
"""
import collections
import json
import os
import random
import sys
import time

if "--layer" not in sys.argv:
    sys.argv += ["--layer", "survival"]
sys.path.insert(0, os.path.dirname(__file__))
import nightly_write as nw  # noqa: E402
import steer_trial as st  # noqa: E402
import decision_write as dw  # noqa: E402
import cumulative_eval as ce  # noqa: E402
import torch  # noqa: E402

arg = nw.arg
LAST = int(arg("last", 217))
K = int(arg("cols", 256))
EPOCHS = int(arg("epochs", 3))
LR = float(arg("lr", 1e-4))
BETA = float(arg("beta", 1.0))
ACCUM = int(arg("accum", 8))
TAG = arg("tag", time.strftime("%Y%m%d-%H%M"))
MANIFEST = arg("manifest", os.path.join(ce.EVAL, "survival-eval-218-227.json"))
BASE = arg("base", "unedited")  # or "live": train on top of the live stack
KL_MAX = 0.03
# Mechanism test: every menu in the order the bot builds it (no shuffle), for teaching and scoring alike, so
# an act's letter no longer changes at random between questions. Not the live scoring: compare within this run.
ONE_ORDER = "--natural-order" in sys.argv
if ONE_ORDER:
    st.orders = lambda case: [list(range(len(case["acts"])))]
# --act: score each act by its own words (act_scoring.py), for teaching and scoring alike; no letters.
ACT = "--act" in sys.argv
if ACT:
    import act_scoring as act_sc  # noqa: E402
    act_sc.install()


class Trainable:
    """The deployed patch's form with a trainable dW: out += x[..., cols] @ dW.T."""

    def __init__(self, layer, cols, dW):
        self.layer, self.dW = layer, dW
        self.ci = None if cols is None else torch.tensor(cols, device="cuda")

    def __enter__(self):
        def hook(m, inp, out):
            x = inp[0] if self.ci is None else inp[0][..., self.ci]
            return out + (x.float() @ self.dW.T).to(out.dtype)
        self.h = st.model.model.layers[self.layer].mlp.down_proj.register_forward_hook(hook)
        return self

    def __exit__(self, *a):
        self.h.remove()


def letter_loss(c, order):
    if ACT:
        return act_sc.act_loss(c)
    acts = [c["acts"][j] for j in order]
    ids = st.tok(st.prompt(c, acts), return_tensors="pt").to("cuda")
    logits = st.model(**ids).logits[0, -1].float()
    lp = torch.log_softmax(logits[torch.tensor(st.letter_ids[: len(acts)], device="cuda")], -1)
    return -lp[[c["keys"][j] for j in order].index(c["right"])]


def plain_kl_grad(base, i):
    ids = st.tok(dw.PLAIN[i], return_tensors="pt").to("cuda")
    now = torch.log_softmax(st.model(**ids).logits[0].float(), -1)
    b = base[i]
    return (b.exp() * (b - now)).sum(-1).mean()


def main():
    t0 = time.time()
    rng = random.Random(0)
    mark = json.load(open(nw.EXP_MARK, encoding="utf8"))
    rows = sorted([r for r in nw.load_rows() if nw.own(r) and mark["fromMcDay"] < r["mcDay"] <= LAST], key=lambda r: r["ts"])
    man = ce.load_manifest(MANIFEST)
    frozen = [nw.as_case(r, "eval") for r in man["cases"]]
    assert max(r["mcDay"] for r in rows) < min(c["mcDay"] for c in frozen), "teaching days overlap the frozen set"
    cases = [nw.as_case(r, "train") for r in rows]
    teach = [c for i, c in enumerate(cases) if i % 4 != 3 and c["right"] in c["keys"]]
    # Answers with too few rows are left out (r4a weighted three single-row answers ~140x and did not learn).
    n_of = collections.Counter(c["right"] for c in teach)
    teach = [c for c in teach if n_of[c["right"]] >= nw.MIN_CLASS]
    vby = nw.by_class([c for i, c in enumerate(cases) if i % 4 == 3])
    valid = [x for k, xs in sorted(vby.items()) if len(xs) >= nw.MIN_CLASS for x in nw.spread(xs, 30)]
    counts = collections.Counter(c["right"] for c in teach)
    weight = {k: len(teach) / (len(counts) * n) for k, n in counts.items()}
    answers = sorted(a for a, n in collections.Counter(c["right"] for c in frozen).items() if n >= ce.MIN_ANSWER)
    flab = [c["right"] for c in frozen]
    clusters = [(c["mcDay"], c.get("group")) for c in frozen]
    print(f"[grad] teach {dict(counts)}, valid {len(valid)}, frozen {len(frozen)}; cols {K}, epochs {EPOCHS}, "
          f"lr {LR}, beta {BETA}, base {BASE}", flush=True)

    st.load()
    for p in st.model.parameters():
        p.requires_grad_(False)
    layer = st.model.config.num_hidden_layers - 2
    dp = st.model.model.layers[layer].mlp.down_proj
    inter = dp.in_features
    hidden = st.model.config.hidden_size
    base_parts = []
    if BASE == "live":
        cur = json.load(open(os.path.join(nw.PATCHES, "survival-current.json"), encoding="utf8"))
        base_parts = ce.parts_of(os.path.join(nw.PATCHES, cur["file"]))
    out = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "tag": TAG, "last": LAST, "cols": K, "epochs": EPOCHS, "lr": LR,
           "beta": BETA, "base": BASE, "oneOrder": ONE_ORDER, "actScoring": ACT, "manifestSha": man["sha"], "teach": dict(counts), "valid": len(valid),
           "answers": answers, "checkpoints": []}
    results = {}
    if ACT:
        for c in valid[:2]:
            act_sc.selftest(c)
    with (dw.MultiWrite(base_parts) if base_parts else nw.Nothing()):
        base_plain = dw.plain_logprobs()
        v0 = nw.leaning(nw.score(valid))
        results["base"] = [r["ok"] for r in nw.score(frozen)]
        out["baseValid"] = v0
        out["baseFrozen"] = round(ce.balanced_of(results["base"], flab, answers)[0], 3)
        print(f"[grad] base: validation {v0['balanced']}; frozen {out['baseFrozen']}", flush=True)

        # Columns: largest gradient of the teaching loss on a first batch, full width.
        full = torch.zeros(hidden, inter, device="cuda", requires_grad=True)
        with Trainable(layer, None, full):
            for c in rng.sample(teach, min(96, len(teach))):
                (weight[c["right"]] * letter_loss(c, rng.choice(st.orders(c)))).backward()
        cols = full.grad.norm(dim=0).topk(K).indices.sort().values.tolist()
        del full
        torch.cuda.empty_cache()

        dW = torch.zeros(hidden, K, device="cuda", requires_grad=True)
        opt = torch.optim.Adam([dW], lr=LR)
        best = None
        for ep in range(EPOCHS):
            t = time.time()
            order = list(teach)
            rng.shuffle(order)
            run, n = 0.0, 0
            with Trainable(layer, cols, dW):
                for i, c in enumerate(order):
                    loss = weight[c["right"]] * letter_loss(c, rng.choice(st.orders(c))) / ACCUM
                    loss.backward()
                    run += float(loss) * ACCUM
                    n += 1
                    if (i + 1) % ACCUM == 0 or i == len(order) - 1:
                        if BETA > 0:
                            (BETA * plain_kl_grad(base_plain, rng.randrange(len(dw.PLAIN)))).backward()
                        opt.step()
                        opt.zero_grad()
            with torch.no_grad(), dw.Write(layer, cols, dW.detach()):
                kl = dw.plain_kl(base_plain)
                v = nw.leaning(nw.score(valid))
                f = [r["ok"] for r in nw.score(frozen)]
            name = f"epoch {ep + 1}"
            results[name] = f
            b, accs = ce.balanced_of(f, flab, answers)
            ck = {"epoch": ep + 1, "trainLoss": round(run / n, 4), "plainKL": round(kl, 4), "valid": v, "frozen": round(b, 3),
                  "frozenByAnswer": {a: round(x, 3) for a, x in accs.items()}, "minutes": round((time.time() - t) / 60, 1)}
            out["checkpoints"].append(ck)
            print(f"[grad] {name}: loss {ck['trainLoss']}, plain KL {kl:.4f}, validation {v['balanced']} p {v['p']}, "
                  f"frozen {b:.3f} {({a: round(x, 2) for a, x in accs.items()})} ({ck['minutes']} min)", flush=True)
            if kl <= KL_MAX and (best is None or (v["balanced"], v["p"]) > (best[0]["valid"]["balanced"], best[0]["valid"]["p"])):
                best = (ck, dW.detach().clone())
    if best:
        ck, W = best
        out["chosenOnValidation"] = {"epoch": ck["epoch"], "frozen": ck["frozen"], "plainKL": ck["plainKL"]}
        # Controls of the chosen edit's size on the frozen set: random noise (2 seeds), columns shuffled.
        with (dw.MultiWrite(base_parts) if base_parts else nw.Nothing()):
            ctrl = {}
            for sd in range(2):
                g = torch.Generator().manual_seed(sd)
                n = torch.randn(W.shape, generator=g).cuda()
                ctrl[f"random (same norm, seed {sd})"] = n * (W.norm() / n.norm())
            g = torch.Generator().manual_seed(0)
            ctrl["chosen, columns shuffled"] = W[:, torch.randperm(W.shape[1], generator=g).cuda()]
            out["controls"] = {}
            for name, M in ctrl.items():
                with torch.no_grad(), dw.Write(layer, cols, M):
                    f = [r["ok"] for r in nw.score(frozen)]
                results[name] = f
                out["controls"][name] = round(ce.balanced_of(f, flab, answers)[0], 3)
                print(f"[grad] control {name}: frozen {out['controls'][name]}", flush=True)
        out["vsBase"] = ce.bootstrap(results, flab, clusters, answers, ref="base")
        s = out["vsBase"][f"epoch {ck['epoch']}"]
        cand = os.path.join(ce.EVAL, f"survival-grad-{TAG}.pt")
        torch.save({"parts": base_parts_saved(base_parts) + [{"layer": layer, "cols": cols, "dW": W.half().cpu()}],
                    "note": f"R4 candidate (not deployed): gradient-fitted, epoch {ck['epoch']}, base {BASE}"}, cand)
        out["candidate"] = os.path.relpath(cand, nw.ROOT)
        print(f"[grad] chosen on validation: epoch {ck['epoch']}: frozen {ck['frozen']} vs base {out['baseFrozen']} "
              f"(diff {s['diffFromRef']:+.3f}, 95% {s['diffCi']}, P(better) {s['pBetter']}); candidate {cand}", flush=True)
    else:
        print("[grad] no checkpoint within the KL guard", flush=True)
    out["minutes"] = round((time.time() - t0) / 60, 1)
    path = os.path.join(ce.EVAL, f"survival-grad-{TAG}.json")
    with open(path, "w", encoding="utf8") as f:
        json.dump(out, f, indent=1)
    print(f"[grad] saved {path} in {out['minutes']} min", flush=True)


def base_parts_saved(parts):
    return [{"layer": l, "cols": c, "dW": W.half().cpu()} for l, c, W in parts]


if __name__ == "__main__":
    main()
