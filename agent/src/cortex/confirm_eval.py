"""R9: confirm the saved candidates ONCE on fresh future days no version was taught, chosen or looked at on.

R6-R8 were each scored on the frozen days 219-227, and later design choices (act scoring, replay)
were made after seeing those scores. This is the out-of-sample check, pre-registered in
docs/mission-2026-11-21-progress.md before it ran:

  primary:   r8replay's final sequential write vs the unedited model, both with act scoring;
             success = the 95% interval of the paired difference lies above zero.
  secondary: r8replay >= 0.70 balanced; r6act and r7act vs unedited; controls of r8replay's size
             (random, 2 seeds; columns shuffled) near the unedited model.

The fresh set (days --from-day..--to-day, default 228..newest) is frozen with every case
snapshotted, exactly as cumulative_eval.py freezes (same dedup); if it already exists it is reused,
never re-picked. Candidates are loaded from logs/layers/eval as saved; nothing is fitted here.
Also reported: the legacy letter read-out (unedited, live v17) and the no-model references.

    python confirm_eval.py --from-day 228 [--to-day N] [--tag name]    (GPU: run it paused)
"""
import collections
import json
import os
import sys
import time

if "--layer" not in sys.argv:
    sys.argv += ["--layer", "survival"]
if "--from-day" not in sys.argv:
    sys.argv += ["--from-day", "228"]
sys.path.insert(0, os.path.dirname(__file__))
import nightly_write as nw  # noqa: E402
import steer_trial as st  # noqa: E402
import decision_write as dw  # noqa: E402
import cumulative_eval as ce  # noqa: E402
import act_scoring as act_sc  # noqa: E402
import torch  # noqa: E402

TAG = nw.arg("tag", time.strftime("%Y%m%d-%H%M"))
CANDIDATES = [("r6act (one edit, act scoring)", "survival-grad-r6act.pt"),
              ("r7act (3 sequential writes, no replay)", "survival-seq-r7act.pt"),
              ("r8replay (3 sequential writes, replay)", "survival-seq-r8replay.pt")]
PRIMARY = "r8replay (3 sequential writes, replay)"
# --r15b (docs/write-r13-plan-2026-11-23.md, R15b): the fourth write's single fresh-day score. Primary: R15b vs
# unedited (act scoring); secondary: R15b vs r8replay. Rows must come from the creature as restarted at --min-ts
# (one consistent creature, no hand-written change); --exclude-ts "a/b,c/d" drops rescue periods marked poor.
R15B = "--r15b" in sys.argv
MIN_TS = nw.arg("min-ts", None)
EXCLUDE = [tuple(x.split("/")) for x in nw.arg("exclude-ts", "").split(",") if x]
if R15B:
    CANDIDATES = [("r8replay (3 sequential writes, replay)", "survival-seq-r8replay.pt"),
                  ("r15b (4th sequential write, replay 1.0)", "survival-seq-r15b.pt")]
    PRIMARY = "r15b (4th sequential write, replay 1.0)"


def main():
    t0 = time.time()
    rows = ce.own_rows()
    to = int(nw.arg("to-day", max(r["mcDay"] for r in rows)))
    fresh_ok = lambda r: (MIN_TS is None or r["ts"] >= MIN_TS) and not any(a <= r["ts"] <= b for a, b in EXCLUDE)
    picked, man, man_path = ce.frozen_cases([r for r in rows if r["mcDay"] < ce.FROM or fresh_ok(r)], to)
    if R15B:
        assert MIN_TS and all(c["ts"] >= MIN_TS for c in picked), "R15b's fresh set must come from the restarted creature"
    cases = [nw.as_case(r, "eval") for r in picked]
    labels = [c["right"] for c in cases]
    counts = collections.Counter(labels)
    answers = sorted(a for a, n in counts.items() if n >= ce.MIN_ANSWER)
    clusters = [(c["mcDay"], c.get("group")) for c in cases]
    print(f"[confirm] {len(cases)} cases, days {ce.FROM}-{to}, answers {dict(counts)} (balanced over {answers}); "
          f"frozen {man_path} sha {man['sha']}", flush=True)
    assert ce.FROM >= 228, "the confirmation days must lie after every day R6-R8 used or reported (<= 227)"

    before = [r for r in rows if 160 <= r["mcDay"] < ce.FROM]
    table = {g: collections.Counter(r["label"] for r in before if r.get("group") == g).most_common(1)[0][0]
             for g in {r.get("group") for r in before}}
    fallback = collections.Counter(r["label"] for r in before).most_common(1)[0][0]
    results = {"table (group majority, days < from)": [table.get(c.get("group"), fallback) == c["right"] for c in cases],
               "body (what the hand-written layers did)": [c.get("chose") == c["right"] for c in cases]}

    st.load()
    letters = st.score_case

    def run(name, parts, scorer):
        t = time.time()
        st.score_case = scorer
        with torch.no_grad(), (dw.MultiWrite(parts) if parts else nw.Nothing()):
            rs = nw.score(cases)
        results[name] = [r["ok"] for r in rs]
        b, accs = ce.balanced_of(results[name], labels, answers)
        print(f"[confirm] {name}: balanced {b:.3f} {({a: round(v, 2) for a, v in accs.items()})} ({time.time() - t:.0f}s)", flush=True)

    act_sc.selftest(cases[0])
    cur = json.load(open(os.path.join(nw.PATCHES, "survival-current.json"), encoding="utf8"))
    live = (cur.get("stack") or [cur["version"]])[-1]
    run("unedited (letters)", [], letters)
    run(f"v{live} live (letters)", ce.parts_of(os.path.join(nw.PATCHES, f"survival-v{live}.pt")), letters)
    run("unedited (act scoring)", [], act_sc.score_case)
    for name, f in CANDIDATES:
        run(name, ce.parts_of(os.path.join(ce.EVAL, f)), act_sc.score_case)
    prim = ce.parts_of(os.path.join(ce.EVAL, dict(CANDIDATES)[PRIMARY]))
    for s in range(2):
        g = torch.Generator().manual_seed(s)
        noise = []
        for l, c, W in prim:
            n = torch.randn(W.shape, generator=g)
            noise.append((l, c, n * (W.norm() / (n.norm() + 1e-9))))
        run(f"control: random of r8replay's norm (seed {s})", noise, act_sc.score_case)
    g = torch.Generator().manual_seed(0)
    run("control: r8replay columns shuffled", [(l, c, W[:, torch.randperm(W.shape[1], generator=g)]) for l, c, W in prim],
        act_sc.score_case)
    st.score_case = letters

    vs_act = ce.bootstrap(results, labels, clusters, answers, ref="unedited (act scoring)")
    vs_let = ce.bootstrap(results, labels, clusters, answers, ref="unedited (letters)")
    report = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "tag": TAG, "fromDay": ce.FROM, "toDay": to, "n": len(cases),
              "manifest": os.path.relpath(man_path, nw.ROOT), "manifestSha": man["sha"], "answers": answers,
              "counts": dict(counts), "primary": PRIMARY, "conditions": {}}
    for k, oks in results.items():
        b, accs = ce.balanced_of(oks, labels, answers)
        report["conditions"][k] = {"balanced": round(b, 3), "byAnswer": {a: round(v, 3) for a, v in accs.items()},
                                   "vsUneditedAct": vs_act[k], "vsUneditedLetters": vs_let[k]}
    p = vs_act[PRIMARY]
    report["primaryResult"] = {"balanced": report["conditions"][PRIMARY]["balanced"], **p,
                               "success": p["diffCi"][0] > 0, "reaches0.70": report["conditions"][PRIMARY]["balanced"] >= 0.70}
    if R15B:
        vs_r8 = ce.bootstrap(results, labels, clusters, answers, ref="r8replay (3 sequential writes, replay)")
        report["secondaryVsR8replay"] = vs_r8[PRIMARY]
        report["minTs"], report["excludeTs"] = MIN_TS, EXCLUDE
        print(f"[confirm] SECONDARY r15b vs r8replay: {vs_r8[PRIMARY]}", flush=True)
    report["minutes"] = round((time.time() - t0) / 60, 1)
    path = os.path.join(ce.EVAL, f"survival-confirm-{ce.FROM}-{to}-{TAG}.json")
    with open(path, "w", encoding="utf8") as f:
        json.dump(report, f, indent=1)
    for k, c in report["conditions"].items():
        s = c["vsUneditedAct"]
        print(f"[confirm] {k}: {c['balanced']:.3f} 95% {s['ci']}, vs unedited (act) {s['diffFromRef']:+.3f} {s['diffCi']} "
              f"P(better) {s['pBetter']}", flush=True)
    print(f"[confirm] PRIMARY {PRIMARY}: {report['primaryResult']}", flush=True)
    print(f"[confirm] saved {path} in {report['minutes']} min", flush=True)


if __name__ == "__main__":
    main()
