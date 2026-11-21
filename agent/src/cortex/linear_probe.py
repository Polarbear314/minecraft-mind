"""Is the experience table readable from what Survival's model computes? A bounded diagnostic.

R2 (capacity_probe.py) found that one closed-form edit taught on every answer at once scores
BELOW the unedited model on the frozen set, even on its own validation rows. Before changing
how the layer learns, this script asks where the information is lost, one stage at a time:

  1. group one-hot      the coarse situation group the label is made from (= the lookup table)
  2. words of the prompt a bag of words on the situation text the model is shown
  3. hidden state, L-2  the residual stream at the answer position after layer L-2, the
                        layer the edits write to (its down_proj)
  4. hidden state, last the final hidden state (what the letter logits are read from)

Each is a linear softmax classifier (class-balanced, L2 chosen on validation rows: every 4th
teaching row), predicting the best act among the acts on that moment's menu. Teaching rows:
own experience rows from the experiment's start to --last (217). Scored once on the frozen
untouched set (days 219-227), never used for choosing. If 3 is near 1, the model's state
carries the table and the edit's construction is what fails; if 2 is high but 3 is low, the
model's reading of the prompt loses it; if 2 is low, the prompt does not carry it.

    python linear_probe.py [--last 217] [--tag name]    (needs the GPU: run it paused)
"""
import collections
import json
import os
import re
import sys
import time

if "--layer" not in sys.argv:
    sys.argv += ["--layer", "survival"]
sys.path.insert(0, os.path.dirname(__file__))
import nightly_write as nw  # noqa: E402
import steer_trial as st  # noqa: E402
import cumulative_eval as ce  # noqa: E402
import torch  # noqa: E402

arg = nw.arg
LAST = int(arg("last", 217))
TAG = arg("tag", time.strftime("%Y%m%d-%H%M"))
MANIFEST = arg("manifest", os.path.join(ce.EVAL, "survival-eval-218-227.json"))
L2S = [1e-4, 1e-3, 1e-2, 1e-1, 1.0]
FACTS = "--facts" in sys.argv
# learn/experience.js WORDS: the coarse group in the project's own words (what the body could feel then).
WORDS = {"day": "by day", "dusk": "at dusk", "night": "at night", "hungry": "hungry", "peckish": "a little hungry",
         "fed": "fed", "sealed": "closed in on every side", "roofed": "under a roof but open at the sides",
         "open": "out in the open", "food": "carrying food", "nofood": "carrying no food"}


def with_facts(c):
    """--facts: the situation ends with its coarse group stated plainly (a representation change, not learning)."""
    if not FACTS or not c.get("group"):
        return c
    return {**c, "situation": c["situation"] + " In short: " + ", ".join(WORDS.get(x, x) for x in c["group"].split("|")) + "."}


def fit(X, y, mask, w, l2, steps=300):
    """Softmax regression on standardised features; logits of acts not on the menu are masked."""
    W = torch.zeros(X.shape[1], mask.shape[1], requires_grad=True)
    b = torch.zeros(mask.shape[1], requires_grad=True)
    opt = torch.optim.LBFGS([W, b], lr=0.5, max_iter=steps, line_search_fn="strong_wolfe")

    def closure():
        opt.zero_grad()
        z = (X @ W + b).masked_fill(~mask, -1e9)
        loss = (torch.nn.functional.cross_entropy(z, y, reduction="none") * w[y]).sum() / w[y].sum() + l2 * (W ** 2).sum()
        loss.backward()
        return loss

    opt.step(closure)
    return W.detach(), b.detach()


def predict(X, mask, W, b):
    return (X @ W + b).masked_fill(~mask, -1e9).argmax(1)


def balanced(pred, y, classes, answers):
    by = collections.defaultdict(list)
    for p, t in zip(pred.tolist(), y.tolist()):
        by[classes[t]].append(p == t)
    accs = {a: sum(by[a]) / len(by[a]) for a in answers if by[a]}
    return sum(accs.values()) / len(accs), accs


def probe(name, Ftr, Fva, Fte, data, out):
    (ytr, mtr), (yva, mva), (yte, mte), classes, answers = data
    mu, sd = Ftr.mean(0), Ftr.std(0) + 1e-4
    Ztr, Zva, Zte = [(F - mu) / sd for F in (Ftr, Fva, Fte)]
    counts = torch.bincount(ytr, minlength=len(classes)).float()
    w = torch.where(counts > 0, counts.sum() / (len(classes) * counts.clamp(min=1)), torch.zeros_like(counts))
    tried = []
    for l2 in L2S:
        W, b = fit(Ztr, ytr, mtr, w, l2)
        tried.append((balanced(predict(Zva, mva, W, b), yva, classes, answers)[0], l2, W, b))
    v, l2, W, b = max(tried, key=lambda t: t[0])
    pte = predict(Zte, mte, W, b)
    t, accs = balanced(pte, yte, classes, answers)
    out["probes"][name] = {"features": int(Ftr.shape[1]), "l2": l2, "valid": round(v, 3), "frozen": round(t, 3),
                           "frozenByAnswer": {a: round(x, 3) for a, x in accs.items()},
                           "validByL2": {str(x[1]): round(x[0], 3) for x in tried}}
    print(f"[lin] {name}: {Ftr.shape[1]} features, l2 {l2:g}, validation {v:.3f}, frozen {t:.3f} "
          f"{({a: round(x, 2) for a, x in accs.items()})}", flush=True)
    return [p == q for p, q in zip(pte.tolist(), yte.tolist())]


def words(text):
    return re.findall(r"[a-z]+(?: \d+)?|\d+/\d+", text.lower())


def main():
    t0 = time.time()
    mark = json.load(open(nw.EXP_MARK, encoding="utf8"))
    rows = sorted([r for r in nw.load_rows() if nw.own(r) and mark["fromMcDay"] < r["mcDay"] <= LAST], key=lambda r: r["ts"])
    man = ce.load_manifest(MANIFEST)
    frozen = [with_facts(nw.as_case(r, "eval")) for r in man["cases"]]
    assert max(r["mcDay"] for r in rows) < min(c["mcDay"] for c in frozen), "teaching days overlap the frozen set"
    cases = [with_facts(nw.as_case(r, "train")) for r in rows]
    tr = [c for i, c in enumerate(cases) if i % 4 != 3]
    va = [c for i, c in enumerate(cases) if i % 4 == 3]
    classes = sorted({c["right"] for c in cases + frozen} | {k for c in cases + frozen for k in c["keys"]})
    ix = {k: i for i, k in enumerate(classes)}
    answers = sorted(a for a, n in collections.Counter(c["right"] for c in frozen).items() if n >= ce.MIN_ANSWER)

    def lab(cs):
        y = torch.tensor([ix[c["right"]] for c in cs])
        m = torch.zeros(len(cs), len(classes), dtype=torch.bool)
        for i, c in enumerate(cs):
            m[i, [ix[k] for k in c["keys"]]] = True
            m[i, ix[c["right"]]] = True
        return y, m

    data = (lab(tr), lab(va), lab(frozen), classes, answers)
    out = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "tag": TAG, "last": LAST, "facts": FACTS, "manifestSha": man["sha"],
           "n": {"teach": len(tr), "valid": len(va), "frozen": len(frozen)}, "answers": answers, "probes": {}}
    print(f"[lin] teach {len(tr)}, valid {len(va)}, frozen {len(frozen)}; answers {answers}", flush=True)
    results = {}

    groups = sorted({c.get("group") for c in cases})
    G = lambda cs: torch.tensor([[float(c.get("group") == g) for g in groups] for c in cs])
    results["group one-hot"] = probe("group one-hot", G(tr), G(va), G(frozen), data, out)

    vocab = sorted({w for c in tr for w in words(c["situation"])})
    vi = {w: i for i, w in enumerate(vocab)}

    def B(cs):
        X = torch.zeros(len(cs), len(vocab))
        for i, c in enumerate(cs):
            for w in words(c["situation"]):
                if w in vi:
                    X[i, vi[w]] = 1.0
        return X

    results["words of the situation"] = probe("words of the situation", B(tr), B(va), B(frozen), data, out)
    if "--cpu-only" in sys.argv:  # a quick check of the text stages, no model
        return

    st.load()
    L = st.model.config.num_hidden_layers
    layer = L - 2
    zs = [r["ok"] for r in nw.score(frozen)]
    results["the model's own answer"] = zs
    zb, za = ce.balanced_of(zs, [c["right"] for c in frozen], answers)
    out["probes"]["the model's own answer"] = {"frozen": round(zb, 3), "frozenByAnswer": {a: round(x, 3) for a, x in za.items()}}
    print(f"[lin] the model's own answer (unedited{', with the facts line' if FACTS else ''}): frozen {zb:.3f} "
          f"{({a: round(x, 2) for a, x in za.items()})}", flush=True)
    t = time.time()

    def H(cs):
        a, z = [], []
        for c in cs:
            o = st.orders(c)[0]
            res = st.forward(st.prompt(c, [c["acts"][j] for j in o]), want_hidden=True)
            a.append(res.hidden_states[layer + 1][0, -1].float().cpu())
            z.append(res.hidden_states[L][0, -1].float().cpu())
        return torch.stack(a), torch.stack(z)

    (atr, ztr), (ava, zva), (ate, zte) = H(tr), H(va), H(frozen)
    print(f"[lin] hidden states for {len(tr) + len(va) + len(frozen)} prompts in {time.time() - t:.0f}s", flush=True)
    results[f"hidden state after layer {layer}"] = probe(f"hidden state after layer {layer}", atr, ava, ate, data, out)
    results["final hidden state"] = probe("final hidden state", ztr, zva, zte, data, out)

    flab = [c["right"] for c in frozen]
    clusters = [(c["mcDay"], c.get("group")) for c in frozen]
    out["vsGroup"] = ce.bootstrap(results, flab, clusters, answers, ref="group one-hot")
    out["minutes"] = round((time.time() - t0) / 60, 1)
    path = os.path.join(ce.EVAL, f"survival-linear-{TAG}.json")
    with open(path, "w", encoding="utf8") as f:
        json.dump(out, f, indent=1)
    for k, s in out["vsGroup"].items():
        print(f"[lin] {k}: 95% {s['ci']}, vs group one-hot {s['diffFromRef']:+.3f} {s['diffCi']}", flush=True)
    print(f"[lin] saved {path} in {out['minutes']} min", flush=True)


if __name__ == "__main__":
    main()
