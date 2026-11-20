"""Step 1b's Laya arms (docs/design-three-layers-and-a-teacher.md, "four teachers, one editor").

    python laya_survival.py --days 2026-11-20,2026-11-21 [--with-opus] [--device cpu|cuda]
      -> logs/layers/arms/laya[-opus]/survival-rows-<day>.jsonl  (NOT where the nightly write reads)

LAYA: a vega head (Laya's frozen 0.8B reader + a small head) fitted on what actually happened to
the creature: every Survival question whose moment went WELL, labelled with what Survival
effectively chose there (the outcome records of learn/survivalLabels.js --outcomes). Outcomes
only: none of the script arm's remedy rules, and nothing from a larger model. It then gives, for
every Survival question, its probabilities over that question's own menu; the row's label is its
top choice, and "soft" keeps every probability.

LAYA + OPUS (--with-opus): the same, with the teacher's agreed verdicts (logs/layers/teacher/
survival-rows-*.jsonl) added to the fit, weighted so they are a real voice: together about a
third of the fit rows (in the 7b trial, 27 corrections against ~450 outcome rows went unheard).

An act with fewer than MIN_CLASS rows to fit on is not one Laya can say anything about yet: it
is left out, and on a question whose menu has none of Laya's acts there is no row.
"""
import argparse
import collections
import glob
import json
import os
import random
import sys
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
MIN_CLASS = 20
CAP = 150  # at most this many fit rows per act ("stay" went well 553 times on the first afternoon)
OPUS_SHARE = 1 / 3
# What each act means, in the words of its menu (brain/modelLayers.js menuFor), without the particulars.
MEANS = {
    "dig below": "dig down where I stand", "place above": "set a block over my head",
    "place ahead": "wall in the open side ahead", "place behind": "wall in the open side behind",
    "place left": "wall in the open side to the left", "place right": "wall in the open side to the right",
    "use bed": "go and lie in the bed", "stay": "stay where I am", "eat": "eat food I carry",
    "pickup": "pick up food lying nearby", "harvest": "harvest a ripe crop", "hunt": "hunt a food animal in reach",
    "look for food": "go looking for food", "nothing": "let another part of me act: this is not a matter of staying alive right now",
}


def read_jsonl(p):
    return [json.loads(l) for l in open(p, encoding="utf8") if l.strip()] if os.path.exists(p) else []


def state(r):
    """What Laya reads: the situation as the layer was told it, and which acts were open to it."""
    return f"{r['situation']} Open to me right now: {', '.join(k for k in r['keys'] if k != 'nothing')}, or nothing."


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", required=True)
    ap.add_argument("--logs", default=os.path.join(ROOT, "logs"))
    ap.add_argument("--outcomes", default=None, help="folder of survival-outcomes-<day>.jsonl (default logs/layers/arms/outcomes)")
    ap.add_argument("--teacher", default=None, help="folder of the teacher's survival-rows-*.jsonl (default logs/layers/teacher)")
    ap.add_argument("--out", default=None)
    ap.add_argument("--with-opus", action="store_true")
    ap.add_argument("--device", default="cpu", help="cpu by default: the live model layers have the GPU")
    a = ap.parse_args()
    days = [d for d in a.days.split(",") if d]
    outcomes_dir = a.outcomes or os.path.join(a.logs, "layers", "arms", "outcomes")
    arm = "laya-opus" if a.with_opus else "laya"
    out = a.out or os.path.join(a.logs, "layers", "arms", arm)
    recs = {d: read_jsonl(os.path.join(outcomes_dir, f"survival-outcomes-{d}.jsonl")) for d in days}
    good = [r for d in days for r in recs[d] if r["outcome"] == "good"]
    fit_rows = [(state(r), r["chose"]) for r in good]
    opus = []
    if a.with_opus:
        for f in sorted(glob.glob(os.path.join(a.teacher or os.path.join(a.logs, "layers", "teacher"), "survival-rows-*.jsonl"))):
            opus += [(state(r), r["label"]) for r in read_jsonl(f)]
    rng = random.Random(0)
    by = collections.defaultdict(list)
    for s, k in fit_rows:
        by[k].append(s)
    fit = []
    for k, xs in by.items():
        fit += [(s, k) for s in rng.sample(xs, min(len(xs), CAP))]
    weight = 0
    if opus:
        weight = max(1, min(10, round(OPUS_SHARE * len(fit) / ((1 - OPUS_SHARE) * len(opus)))))
        fit += [x for x in opus for _ in range(weight)]
    counts = collections.Counter(k for _, k in fit)
    acts = sorted(k for k, n in counts.items() if n >= MIN_CLASS and k in MEANS)
    fit = [{"state": s, "gold": {"act": k}} for s, k in fit if k in acts]
    rng.shuffle(fit)
    if len(acts) < 2:
        print(f"[laya] RESULT {json.dumps({'arm': arm, 'skipped': 'fewer than two acts with enough rows to fit', 'counts': counts})}")
        return
    questions = {"act": {"type": "choice",
                         "instructions": "MindBot, a creature in a Minecraft world, has to stay alive: be fed, unhurt, and closed in at night. "
                                         "Going by how things have turned out for it before, which of these should it do now?",
                         "criteria": {k: MEANS[k] for k in acts}}}
    print(f"[laya] {arm}: fitting on {len(fit)} rows, acts {dict((k, counts[k]) for k in acts)}"
          + (f"; {len(opus)} Opus verdicts x{weight}" if opus else ""), flush=True)
    import laya  # (the Laya venv: agent/.venv-laya)
    t0 = time.time()
    vega = laya.VegaAgent(device=a.device)
    # calibrate=False, as for Gather's teacher: calibration railed at its cap and flattened every probability.
    report = vega.fit(fit, questions=questions, calibrate=False)
    fit_s = round(time.time() - t0)
    os.makedirs(out, exist_ok=True)
    summary = {"arm": arm, "acts": acts, "fitRows": len(fit), "opusVerdicts": len(opus), "opusWeight": weight, "fitSecs": fit_s, "days": {}}
    for d in days:
        rs = [r for r in recs[d] if any(k in acts for k in r["keys"])]
        outs = vega.predict_batch([state(r) for r in rs], questions, batch_size=16) if rs else []
        rows = []
        for n, (r, o) in enumerate(zip(rs, outs)):
            p = ((o.get("answers") or {}).get("act") or {}).get("probabilities") or {}
            on = {k: float(p.get(k, 0)) for k in r["keys"] if k in acts}
            tot = sum(on.values())
            if not tot:
                continue
            soft = {k: round(v / tot, 4) for k, v in on.items()}
            label = max(soft, key=soft.get)
            rows.append({"id": f"{arm}-{d}-{n}", "ts": r["ts"], "day": d, "mcDay": None, "job": r["job"], "situation": r["situation"],
                         "memories": r.get("memories") or [], "keys": r["keys"], "acts": r["acts"], "label": label, "soft": soft,
                         "why": f"Laya{' + Opus' if a.with_opus else ''}: {round(100 * soft[label])}% on {label}", "source": arm})
        with open(os.path.join(out, f"survival-rows-{d}.jsonl"), "w", encoding="utf8") as f:
            f.write("".join(json.dumps(x) + "\n" for x in rows))
        summary["days"][d] = {"questions": len(recs[d]), "rows": len(rows), "labels": dict(collections.Counter(x["label"] for x in rows))}
    summary["fitReport"] = json.loads(json.dumps(report, default=str))
    with open(os.path.join(out, "report.json"), "w", encoding="utf8") as f:
        json.dump(summary, f, indent=1)
    print(f"[laya] RESULT {json.dumps({k: summary[k] for k in ('arm', 'acts', 'fitRows', 'opusVerdicts', 'opusWeight', 'fitSecs', 'days')})}", flush=True)


if __name__ == "__main__":
    sys.exit(main())
