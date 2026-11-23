"""R13: the next night's write. Does a fourth sequential write, taught on new days, learn them
without forgetting what writes 1-3 taught?

Starts from a saved sequential candidate (default r8replay: three act-scored writes over days
<= 217, with replay) and continues the SAME edit (same layer, same columns, its dW as the starting
point) on a new block of the creature's own days (default 228-253). As in R8, earlier nights'
teaching rows are replayed, REPLAY times the new block's size. Nothing is deployed.

The blocks 1-3 split is rebuilt exactly as sequential_edit.py builds it (same rows, same every-4th
held-out rows), so their held-out scores are comparable with R8's table. Block 4 is split the same
way: every 4th row held out, never taught.

Measured for unedited, the starting candidate, and after write 4:
  - frozen days 219-227 (cumulative_eval's snapshot): retention of the old skill on untouched days;
  - each block's held-out rows (blocks 1-3: retention; block 4: what the new night taught);
  - per-answer accuracy on block 4's held-out rows (the night answers r8 got wrong: dig below, nothing);
  - plain-English drift (KL).
Paired clustered bootstrap of write 4 vs the starting candidate on the frozen days.

    python continue_edit.py --act [--from survival-seq-r8replay.pt] [--first 228] [--upto 253]
                            [--epochs 2] [--lr 1e-3] [--replay 0.5] [--tag r13]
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
import grad_edit as ge  # noqa: E402  (reads --act / --lr / --beta / --last from argv)
import torch  # noqa: E402

arg = nw.arg
BLOCKS = 3  # the starting candidate's blocks (R8)
EPOCHS = int(arg("epochs", 2))
REPLAY = float(arg("replay", 0.5))
FIRST = int(arg("first", 228))
UPTO = int(arg("upto", 253))
START = arg("from", "survival-seq-r8replay.pt")
TAG = arg("tag", time.strftime("%Y%m%d-%H%M"))
# R15: optional extra days the edit is never taught (e.g. "228-253", R9's fresh days), scored at every stage.
TEST = arg("test", None)
# R15b: a frozen copy of the row files (the live ones are relabelled as the creature plays, which moved
# blocks 1-3 by up to 15 rows from R8's and tripped stop 1 in R15). With it, stop 1 only prints the counts;
# retention is judged against r8replay re-measured on these same sets (R13's amendment).
SNAPSHOT = arg("snapshot", None)
if SNAPSHOT:
    nw.ROWS = SNAPSHOT


def split(xs):
    teach = [c for i, c in enumerate(xs) if i % 4 != 3]
    held = [c for i, c in enumerate(xs) if i % 4 == 3]
    held = [x for k, v in sorted(nw.by_class(held).items()) for x in nw.spread(v, 15)]
    return teach, held


def main():
    t0 = time.time()
    rng = random.Random(0)
    mark = json.load(open(nw.EXP_MARK, encoding="utf8"))
    allrows = sorted([r for r in nw.load_rows() if nw.own(r) and mark["fromMcDay"] < r["mcDay"]], key=lambda r: r["ts"])
    man = ce.load_manifest(ge.MANIFEST)
    frozen = [nw.as_case(r, "eval") for r in man["cases"]]
    fdays = {c["mcDay"] for c in frozen}

    # Blocks 1-3: exactly sequential_edit.py's construction.
    old = [r for r in allrows if r["mcDay"] <= ge.LAST]
    assert max(r["mcDay"] for r in old) < min(fdays), "teaching days overlap the frozen set"
    cases = [nw.as_case(r, "train") for r in old if r["label"] in r["keys"]]
    n_of = collections.Counter(c["right"] for c in cases)
    cases = [c for c in cases if n_of[c["right"]] >= nw.MIN_CLASS]
    known = {k for k, n in n_of.items() if n >= nw.MIN_CLASS}
    days = sorted({c["mcDay"] for c in cases})
    cuts = [days[round(i * len(days) / BLOCKS)] for i in range(BLOCKS)] + [days[-1] + 1]
    blocks = []
    for b in range(BLOCKS):
        teach, held = split([c for c in cases if cuts[b] <= c["mcDay"] < cuts[b + 1]])
        blocks.append({"days": [cuts[b], cuts[b + 1] - 1], "teach": teach, "held": held})

    # Block 4: the new night's days, answers the earlier writes knew.
    new = [r for r in allrows if FIRST <= r["mcDay"] <= UPTO]
    assert not ({r["mcDay"] for r in new} & fdays), "block 4 overlaps the frozen set"
    ncases = [nw.as_case(r, "train") for r in new if r["label"] in r["keys"] and r["label"] in known]
    teach4, held4 = split(ncases)
    blocks.append({"days": [FIRST, UPTO], "teach": teach4, "held": held4})
    test = []
    if TEST:
        t0d, t1d = (int(x) for x in TEST.split("-"))
        assert t1d < FIRST and not ({d for d in range(t0d, t1d + 1)} & fdays), "test days overlap block 4 or the frozen set"
        test = [nw.as_case(r, "eval") for r in allrows if t0d <= r["mcDay"] <= t1d and r["label"] in r["keys"] and r["label"] in known]
        print(f"[cont] test days {TEST}: {len(test)} rows, never taught here", flush=True)

    # Sanity stop 1: blocks 1-3 must rebuild exactly as the starting run's (its saved .json).
    ref = json.load(open(os.path.join(ce.EVAL, START.replace(".pt", ".json")), encoding="utf8"))
    got = [[len(b["teach"]), len(b["held"])] for b in blocks[:BLOCKS]]
    want = [[b["teach"], b["held"]] for b in ref["blocks"]]
    # Amended 2026-11-23 before any score was read (docs/write-r13-plan-2026-11-23.md, Log): the experience
    # row files were rewritten after R8 (relabelling added a few rows to days <= 217), so an exact rebuild is
    # impossible. Allowed: each block within 5 rows of R8's; retention is judged against the starting candidate
    # re-measured on these same rebuilt sets, and the frozen days (fixed by manifest sha) are untouched.
    print(f"[cont] blocks 1-3 rebuilt {got}, R8 had {want}", flush=True)
    assert SNAPSHOT or all(abs(g - w) <= 5 for gb, wb in zip(got, want) for g, w in zip(gb, wb)), f"blocks 1-3 differ from R8's by more than 5 rows: {got} vs {want}"
    answers = sorted(a for a, n in collections.Counter(c["right"] for c in frozen).items() if n >= ce.MIN_ANSWER)
    flab = [c["right"] for c in frozen]
    counts = collections.Counter(c["right"] for b in blocks for c in b["teach"])
    weight = {k: sum(counts.values()) / (len(counts) * n) for k, n in counts.items()}
    print(f"[cont] blocks {[(b['days'], len(b['teach']), len(b['held'])) for b in blocks]}, frozen {len(frozen)}, "
          f"block-4 teach answers {dict(collections.Counter(c['right'] for c in teach4))}, "
          f"act {ge.ACT}, epochs {EPOCHS}, lr {ge.LR}, replay {REPLAY}, from {START}", flush=True)

    start = torch.load(os.path.join(ce.EVAL, START), map_location="cpu")
    part = start["parts"][0]
    layer, cols = part["layer"], list(part["cols"])
    st.load()
    for p in st.model.parameters():
        p.requires_grad_(False)
    assert layer == st.model.config.num_hidden_layers - 2 and len(cols) == ge.K, "candidate shape does not match --cols"
    if ge.ACT:
        ge.act_sc.selftest(held4[0])
    base_plain = dw.plain_logprobs()

    def balanced(cs, oks):
        ys = [c["right"] for c in cs]
        ans = sorted(a for a, n in collections.Counter(ys).items() if n >= 3)
        return round(ce.balanced_of(oks, ys, ans)[0], 3)

    def per_answer(cs, oks):
        by = collections.defaultdict(list)
        for c, ok in zip(cs, oks):
            by[c["right"]].append(ok)
        return {k: [round(sum(v) / len(v), 3), len(v)] for k, v in sorted(by.items())}

    def measure(name, W):
        ctx = dw.Write(layer, cols, W) if W is not None else nw.Nothing()
        with torch.no_grad(), ctx:
            f = [r["ok"] for r in nw.score(frozen)]
            held_ok = [[r["ok"] for r in nw.score(b["held"])] for b in blocks]
            test_ok = [r["ok"] for r in nw.score(test)] if test else []
            kl = dw.plain_kl(base_plain) if W is not None else 0.0
        fb = round(ce.balanced_of(f, flab, answers)[0], 3)
        ret = [balanced(b["held"], ok) for b, ok in zip(blocks, held_ok)]
        pa4 = per_answer(blocks[3]["held"], held_ok[3])
        tb = balanced(test, test_ok) if test else None
        print(f"[cont] {name}: frozen {fb}, blocks held-out {ret}, block-4 per answer {pa4}, test {tb}, plain KL {kl:.4f}", flush=True)
        return {"name": name, "frozen": fb, "blocksHeld": ret, "block4PerAnswer": pa4, "test": tb,
                "testPerAnswer": per_answer(test, test_ok) if test else None,
                "frozenPerAnswer": per_answer(frozen, f), "plainKL": round(kl, 4), "frozenOk": f, "testOk": test_ok}

    def teach(W, xs, epochs):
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

    out = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "tag": TAG, "act": ge.ACT, "from": START,
           "blocks": [{"days": b["days"], "teach": len(b["teach"]), "held": len(b["held"])} for b in blocks],
           "epochs": EPOCHS, "replay": REPLAY, "lr": ge.LR, "cols": ge.K, "manifestSha": man["sha"], "test": TEST, "testRows": len(test), "snapshot": SNAPSHOT, "stages": []}
    results = {}
    tresults = {}
    for name, W in [("unedited", None), (f"start ({START})", part["dW"].float().cuda())]:
        m = measure(name, W)
        results[name] = m.pop("frozenOk")
        tresults[name] = m.pop("testOk")
        out["stages"].append(m)
        if W is not None:  # Sanity stop 2: the starting candidate reproduces its own final frozen score
            want = ref["stages"][-2]["frozen"] if "joint" in ref["stages"][-1]["name"] else ref["stages"][-1]["frozen"]
            assert abs(m["frozen"] - want) <= 0.005, f"start candidate scores {m['frozen']} on the frozen days, saved run said {want}"

    t = time.time()
    W = part["dW"].float().cuda().clone().requires_grad_(True)
    xs = list(teach4)
    earlier = [c for e in blocks[:BLOCKS] for c in e["teach"]]
    if REPLAY > 0:
        xs += rng.sample(earlier, min(len(earlier), round(REPLAY * len(teach4))))
    teach(W, xs, EPOCHS)
    name = f"after write 4 (days {FIRST}-{UPTO})"
    m = measure(name, W.detach())
    m["minutes"] = round((time.time() - t) / 60, 1)
    m["replayed"] = len(xs) - len(teach4)
    results[name] = m.pop("frozenOk")
    tresults[name] = m.pop("testOk")
    out["stages"].append(m)

    clusters = [(c["mcDay"], c.get("group")) for c in frozen]
    out["vsUnedited"] = ce.bootstrap(results, flab, clusters, answers, ref="unedited")
    out["vsStart"] = ce.bootstrap(results, flab, clusters, answers, ref=f"start ({START})")
    for k, s in out["vsStart"].items():
        print(f"[cont] {k}: frozen vs start {s['diffFromRef']:+.3f} {s['diffCi']} P(better) {s['pBetter']}", flush=True)
    if test:
        tlab = [c["right"] for c in test]
        tans = sorted(a for a, n in collections.Counter(tlab).items() if n >= 3)
        tclu = [(c["mcDay"], c.get("group")) for c in test]
        out["testVsUnedited"] = ce.bootstrap(tresults, tlab, tclu, tans, ref="unedited")
        out["testVsStart"] = ce.bootstrap(tresults, tlab, tclu, tans, ref=f"start ({START})")
        for k, s in out["testVsStart"].items():
            print(f"[cont] {k}: test vs start {s['diffFromRef']:+.3f} {s['diffCi']} P(better) {s['pBetter']}", flush=True)
        for k, s in out["testVsUnedited"].items():
            print(f"[cont] {k}: test vs unedited {s['diffFromRef']:+.3f} {s['diffCi']} P(better) {s['pBetter']}", flush=True)
    cand = os.path.join(ce.EVAL, f"survival-seq-{TAG}.pt")
    torch.save({"parts": [{"layer": layer, "cols": cols, "dW": W.detach().half().cpu()}], "act": ge.ACT, "replay": REPLAY,
                "note": f"{TAG} candidate (not deployed): write 4 on days {FIRST}-{UPTO}, continued from {START}"}, cand)
    out["candidate"] = os.path.relpath(cand, nw.ROOT)
    out["minutes"] = round((time.time() - t0) / 60, 1)
    path = os.path.join(ce.EVAL, f"survival-seq-{TAG}.json")
    with open(path, "w", encoding="utf8") as f:
        json.dump(out, f, indent=1)
    print(f"[cont] saved {path} in {out['minutes']} min", flush=True)


if __name__ == "__main__":
    main()
