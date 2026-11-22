"""R7: does learning by weight editing ACCUMULATE? Sequential writes over blocks of days, with retention.

The creature's own experience rows from the experiment's start to --last (217) are split by
Minecraft day into --blocks consecutive blocks, as successive "nights" of learning. One edit
(the deployed patch's form: layer L-2 down_proj, K columns) is taught block after block, each
write continuing from the previous one (no replay of earlier blocks). After every write:

  - frozen:    the untouched future days (cumulative_eval.py's snapshot, days 219-227);
  - retention: each block's own held-out rows (every 4th row of that block, never taught);
  - plain-English drift (KL).

References on the same cases: the unedited model; one JOINT edit taught on all blocks at once
with the same total number of steps (the non-sequential upper bound). Cumulative learning
means the frozen score rises over writes, beats unedited, and earlier blocks' scores do not
fall back after later writes. --act scores each act by its own words (act_scoring.py).
--replay F mixes into each later night a random sample of earlier nights' teaching rows,
F times that night's own size (F=0: no replay). Held-out rows are never replayed.

    python sequential_edit.py --act [--blocks 3] [--epochs 2] [--lr 1e-3] [--cols 256] [--replay 0.25] [--tag name]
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
import grad_edit as ge  # noqa: E402  (reads --act / --natural-order from argv)
import torch  # noqa: E402

arg = nw.arg
BLOCKS = int(arg("blocks", 3))
EPOCHS = int(arg("epochs", 2))
REPLAY = float(arg("replay", 0))
TAG = arg("tag", time.strftime("%Y%m%d-%H%M"))


def main():
    t0 = time.time()
    rng = random.Random(0)
    mark = json.load(open(nw.EXP_MARK, encoding="utf8"))
    rows = sorted([r for r in nw.load_rows() if nw.own(r) and mark["fromMcDay"] < r["mcDay"] <= ge.LAST], key=lambda r: r["ts"])
    man = ce.load_manifest(ge.MANIFEST)
    frozen = [nw.as_case(r, "eval") for r in man["cases"]]
    assert max(r["mcDay"] for r in rows) < min(c["mcDay"] for c in frozen), "teaching days overlap the frozen set"
    cases = [nw.as_case(r, "train") for r in rows if r["label"] in r["keys"]]
    n_of = collections.Counter(c["right"] for c in cases)
    cases = [c for c in cases if n_of[c["right"]] >= nw.MIN_CLASS]
    days = sorted({c["mcDay"] for c in cases})
    cuts = [days[round(i * len(days) / BLOCKS)] for i in range(BLOCKS)] + [days[-1] + 1]
    blocks = []
    for b in range(BLOCKS):
        xs = [c for c in cases if cuts[b] <= c["mcDay"] < cuts[b + 1]]
        teach = [c for i, c in enumerate(xs) if i % 4 != 3]
        held = [c for i, c in enumerate(xs) if i % 4 == 3]
        held = [x for k, v in sorted(nw.by_class(held).items()) for x in nw.spread(v, 15)]
        blocks.append({"days": [cuts[b], cuts[b + 1] - 1], "teach": teach, "held": held})
    answers = sorted(a for a, n in collections.Counter(c["right"] for c in frozen).items() if n >= ce.MIN_ANSWER)
    flab = [c["right"] for c in frozen]
    counts = collections.Counter(c["right"] for b in blocks for c in b["teach"])
    weight = {k: sum(counts.values()) / (len(counts) * n) for k, n in counts.items()}
    print(f"[seq] blocks {[(b['days'], len(b['teach']), len(b['held'])) for b in blocks]}, frozen {len(frozen)}, "
          f"act scoring {ge.ACT}, epochs per block {EPOCHS}, lr {ge.LR}, cols {ge.K}, replay {REPLAY}", flush=True)

    st.load()
    for p in st.model.parameters():
        p.requires_grad_(False)
    if ge.ACT:
        ge.act_sc.selftest(blocks[0]["held"][0])
    layer = st.model.config.num_hidden_layers - 2
    hidden, inter = st.model.config.hidden_size, st.model.model.layers[layer].mlp.down_proj.in_features
    base_plain = dw.plain_logprobs()

    def balanced(cs, oks):
        ys = [c["right"] for c in cs]
        ans = sorted(a for a, n in collections.Counter(ys).items() if n >= 3)
        return round(ce.balanced_of(oks, ys, ans)[0], 3)

    def measure(name, W, cols):
        ctx = dw.Write(layer, cols, W) if W is not None else nw.Nothing()
        with torch.no_grad(), ctx:
            f = [r["ok"] for r in nw.score(frozen)]
            ret = [balanced(b["held"], [r["ok"] for r in nw.score(b["held"])]) for b in blocks]
            kl = dw.plain_kl(base_plain) if W is not None else 0.0
        fb = round(ce.balanced_of(f, flab, answers)[0], 3)
        print(f"[seq] {name}: frozen {fb}, blocks held-out {ret}, plain KL {kl:.4f}", flush=True)
        return {"name": name, "frozen": fb, "blocksHeld": ret, "plainKL": round(kl, 4), "frozenOk": f}

    def teach(W, cols, xs, epochs):
        opt = torch.optim.Adam([W], lr=ge.LR)
        with ge.Trainable(layer, cols, W):
            for ep in range(epochs):
                order = list(xs)
                rng.shuffle(order)
                for i, c in enumerate(order):
                    (weight[c["right"]] * ge.letter_loss(c, rng.choice(st.orders(c))) / ge.ACCUM).backward()
                    if (i + 1) % ge.ACCUM == 0 or i == len(order) - 1:
                        if ge.BETA > 0:
                            (ge.BETA * ge.plain_kl_grad(base_plain, rng.randrange(len(dw.PLAIN)))).backward()
                        opt.step()
                        opt.zero_grad()

    # Columns: chosen once, on the FIRST block only (no peeking at later nights).
    full = torch.zeros(hidden, inter, device="cuda", requires_grad=True)
    with ge.Trainable(layer, None, full):
        for c in rng.sample(blocks[0]["teach"], min(96, len(blocks[0]["teach"]))):
            (weight[c["right"]] * ge.letter_loss(c, rng.choice(st.orders(c)))).backward()
    cols = full.grad.norm(dim=0).topk(ge.K).indices.sort().values.tolist()
    del full
    torch.cuda.empty_cache()

    out = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "tag": TAG, "act": ge.ACT, "blocks": [{"days": b["days"], "teach": len(b["teach"]),
           "held": len(b["held"])} for b in blocks], "epochs": EPOCHS, "replay": REPLAY, "lr": ge.LR, "cols": ge.K, "manifestSha": man["sha"], "stages": []}
    results = {}
    m = measure("unedited", None, cols)
    results["unedited"] = m.pop("frozenOk")
    out["stages"].append(m)

    W = torch.zeros(hidden, ge.K, device="cuda", requires_grad=True)
    for b, blk in enumerate(blocks):
        t = time.time()
        xs = list(blk["teach"])
        earlier = [c for e in blocks[:b] for c in e["teach"]]
        if REPLAY > 0 and earlier:
            xs += rng.sample(earlier, min(len(earlier), round(REPLAY * len(blk["teach"]))))
        teach(W, cols, xs, EPOCHS)
        name = f"after write {b + 1} (days {blk['days'][0]}-{blk['days'][1]})"
        m = measure(name, W.detach(), cols)
        m["minutes"] = round((time.time() - t) / 60, 1)
        m["replayed"] = len(xs) - len(blk["teach"])
        results[name] = m.pop("frozenOk")
        out["stages"].append(m)
    seqW = W.detach().clone()

    t = time.time()
    J = torch.zeros(hidden, ge.K, device="cuda", requires_grad=True)
    teach(J, cols, [c for blk in blocks for c in blk["teach"]], EPOCHS)
    m = measure("joint (all blocks at once, same steps)", J.detach(), cols)
    m["minutes"] = round((time.time() - t) / 60, 1)
    results[m["name"]] = m.pop("frozenOk")
    out["stages"].append(m)

    out["vsUnedited"] = ce.bootstrap(results, flab, [(c["mcDay"], c.get("group")) for c in frozen], answers, ref="unedited")
    for k, s in out["vsUnedited"].items():
        print(f"[seq] {k}: 95% {s['ci']}, vs unedited {s['diffFromRef']:+.3f} {s['diffCi']} P(better) {s['pBetter']}", flush=True)
    cand = os.path.join(ce.EVAL, f"survival-seq-{TAG}.pt")
    torch.save({"parts": [{"layer": layer, "cols": cols, "dW": seqW.half().cpu()}], "act": ge.ACT,
                "replay": REPLAY, "note": "R7/R8 candidate (not deployed): sequential act-scored writes"}, cand)
    out["candidate"] = os.path.relpath(cand, nw.ROOT)
    out["minutes"] = round((time.time() - t0) / 60, 1)
    path = os.path.join(ce.EVAL, f"survival-seq-{TAG}.json")
    with open(path, "w", encoding="utf8") as f:
        json.dump(out, f, indent=1)
    print(f"[seq] saved {path} in {out['minutes']} min", flush=True)


if __name__ == "__main__":
    main()
