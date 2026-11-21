"""Cumulative-learning evaluation for Survival: every version on the SAME untouched cases.

The write's own gate compares an edit with the layer live before it, on the three newest
Minecraft days. That shows a local gain, not net progress over the unedited model, and
later writes test on different days, so their scores are not comparable. This script
scores the unedited model, every version in the live lineage, and controls of the live
patch's size on one frozen set of the creature's own moments from days that NO version
was trained, validated or gated on, with clustered bootstrap intervals.

    python cumulative_eval.py [--from-day 218] [--to-day 227] [--seeds 3] [--tag name]

- Cases: experience rows (source "experience"), mcDay in [from, to], one per id, exact
  duplicates of (situation, acts, label) dropped. The ids are frozen in
  logs/layers/eval/survival-eval-<from>-<to>.json; a rerun with the same days reuses them.
- Conditions: unedited; each survival-v<N>.pt in the live stack (each file is the whole
  stack up to N); random noise with the live patch's norm per part (several seeds); the
  live patch with its columns shuffled (same norms and spectrum, mapping destroyed).
- Reference predictors on the same cases (no model): the group-majority table from the
  experience rows before `from` (the label is the best act of a coarse situation group),
  and what the hand-written body did.
- Uncertainty: 95% intervals from a bootstrap that resamples clusters (Minecraft day x
  situation group, ~episodes), paired across conditions.

Needs the GPU: run it while the model service is paused (it loads its own 4-bit copy).
Writes logs/layers/eval/survival-eval-<from>-<to>-<tag>.{json,md} and per-case results.
"""
import collections
import hashlib
import json
import os
import random
import sys
import time

if "--layer" not in sys.argv:
    sys.argv += ["--layer", "survival"]
sys.path.insert(0, os.path.dirname(__file__))
import nightly_write as nw  # noqa: E402  (sets the model name for Survival, loads nothing yet)
import steer_trial as st  # noqa: E402
import decision_write as dw  # noqa: E402
import torch  # noqa: E402

arg = nw.arg
EVAL = os.path.join(nw.ROOT, "logs", "layers", "eval")
FROM = int(arg("from-day", 218))
SEEDS = int(arg("seeds", 3))
TAG = arg("tag", time.strftime("%Y%m%d-%H%M"))
BOOT = 2000
MIN_ANSWER = 5  # answers with fewer cases are reported but left out of the balanced score


def own_rows():
    return [r for r in nw.load_rows() if nw.own(r)]


def frozen_cases(rows, to):
    path = os.path.join(EVAL, f"survival-eval-{FROM}-{to}.json")
    byid = {r["id"]: r for r in rows}
    if os.path.exists(path):
        man = load_manifest(path)
        if "cases" not in man:  # the first manifest kept ids only; the labeller rewrites its rows each write
            raise SystemExit(f"{path} keeps ids only: set it aside and freeze again (cases are snapshotted now)")
        now = [byid.get(c["id"]) for c in man["cases"]]
        man["drift"] = {"gone": sum(r is None for r in now),
                        "relabelled": sum(1 for r, c in zip(now, man["cases"]) if r is not None and r["label"] != c["label"])}
        print(f"[eval] frozen cases vs the labeller's rows today: {man['drift']} (the snapshot is what is scored)", flush=True)
        return man["cases"], man, path
    seen, picked, dups = set(), [], 0
    for r in sorted(rows, key=lambda r: r["ts"]):
        if not FROM <= r["mcDay"] <= to:
            continue
        key = (r["situation"], str(r["acts"]), r["label"])
        if key in seen:
            dups += 1
            continue
        seen.add(key)
        picked.append(r)
    ids = [r["id"] for r in picked]
    man = {"made": time.strftime("%Y-%m-%dT%H:%M:%S"), "fromDay": FROM, "toDay": to, "n": len(ids),
           "droppedDuplicates": dups, "labels": dict(collections.Counter(r["label"] for r in picked)),
           "days": dict(collections.Counter(r["mcDay"] for r in picked)),
           "sha": hashlib.sha256("\n".join(ids).encode()).hexdigest()[:16], "ids": ids, "cases": picked,
           "provenance": "labels from learn/experience.js (outcomes of the creature's own tries); no version "
                         "of Survival was taught, validated or gated on these days when the set was frozen"}
    os.makedirs(EVAL, exist_ok=True)
    with open(path, "w", encoding="utf8") as f:
        json.dump(man, f, indent=1)
    return picked, man, path


def load_manifest(path):
    with open(path, encoding="utf8") as f:
        return json.load(f)


def balanced_of(oks, labels, answers):
    by = collections.defaultdict(list)
    for ok, y in zip(oks, labels):
        by[y].append(ok)
    accs = {a: sum(by[a]) / len(by[a]) for a in answers if by[a]}
    return sum(accs.values()) / len(accs) if accs else 0.0, accs


def bootstrap(results, labels, clusters, answers, ref="unedited"):
    """95% intervals of each condition's balanced score and of its paired difference from ref."""
    groups = collections.defaultdict(list)
    for i, c in enumerate(clusters):
        groups[c].append(i)
    keys = list(groups)
    rng = random.Random(0)
    samples = {k: [] for k in results}
    for _ in range(BOOT):
        idx = [i for _ in keys for i in groups[keys[rng.randrange(len(keys))]]]
        ys = [labels[i] for i in idx]
        for k, oks in results.items():
            samples[k].append(balanced_of([oks[i] for i in idx], ys, answers)[0])
    q = lambda xs: (round(sorted(xs)[int(0.025 * len(xs))], 3), round(sorted(xs)[int(0.975 * len(xs)) - 1], 3))
    out = {}
    for k in results:
        d = [a - b for a, b in zip(samples[k], samples[ref])]
        out[k] = {"ci": q(samples[k]), "diffFromRef": round(sum(d) / len(d), 3), "diffCi": q(d),
                  "pBetter": round(sum(x > 0 for x in d) / len(d), 3)}
    return out


def parts_of(path):
    p = torch.load(path)
    return [(pt["layer"], pt["cols"], pt["dW"].float()) for pt in p["parts"]]


def main():
    rows = own_rows()
    to = int(arg("to-day", max(r["mcDay"] for r in rows)))
    picked, man, man_path = frozen_cases(rows, to)
    cases = [nw.as_case(r, "eval") for r in picked]
    labels = [c["right"] for c in cases]
    counts = collections.Counter(labels)
    answers = sorted(a for a, n in counts.items() if n >= MIN_ANSWER)
    clusters = [(c["mcDay"], c.get("group")) for c in cases]
    print(f"[eval] {len(cases)} cases, days {FROM}-{to}, answers {dict(counts)} (balanced over {answers}); frozen {man_path}", flush=True)

    # Reference predictors (no model).
    before = [r for r in rows if r["mcDay"] < FROM and r["mcDay"] >= 160]
    table = {g: collections.Counter(r["label"] for r in before if r.get("group") == g).most_common(1)[0][0]
             for g in {r.get("group") for r in before}}
    fallback = collections.Counter(r["label"] for r in before).most_common(1)[0][0]
    results = {"table (group majority, days < from)": [table.get(c.get("group"), fallback) == c["right"] for c in cases],
               "body (what the hand-written layers did)": [c.get("chose") == c["right"] for c in cases]}

    cur = json.load(open(os.path.join(nw.PATCHES, "survival-current.json"), encoding="utf8"))
    stack = cur.get("stack") or [cur["version"]]
    live = stack[-1]
    print(f"[eval] live v{live}, stack {stack}", flush=True)
    st.load()
    per_case = {}
    t0 = time.time()

    def run(name, parts):
        t = time.time()
        with (dw.MultiWrite(parts) if parts else nw.Nothing()):
            rs = nw.score(cases)
        results[name] = [r["ok"] for r in rs]
        per_case[name] = [{"id": r["id"], "pick": r["pick"], "probs": r["probs"]} for r in rs]
        b, accs = balanced_of(results[name], labels, answers)
        print(f"[eval] {name}: balanced {b:.3f} {({a: round(v, 2) for a, v in accs.items()})} ({time.time() - t:.0f}s)", flush=True)

    run("unedited", [])
    for v in stack:
        run(f"v{v}", parts_of(os.path.join(nw.PATCHES, f"survival-v{v}.pt")))
    live_parts = parts_of(os.path.join(nw.PATCHES, f"survival-v{live}.pt"))
    for s in range(SEEDS):
        g = torch.Generator().manual_seed(s)
        noise = []
        for l, c, W in live_parts:
            n = torch.randn(W.shape, generator=g)
            noise.append((l, c, n * (W.norm() / (n.norm() + 1e-9))))
        run(f"random (v{live} norm, seed {s})", noise)
    g = torch.Generator().manual_seed(0)
    run(f"v{live} columns shuffled", [(l, c, W[:, torch.randperm(W.shape[1], generator=g)]) for l, c, W in live_parts])

    stats = bootstrap(results, labels, clusters, answers)
    report = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "tag": TAG, "fromDay": FROM, "toDay": to, "n": len(cases),
              "manifest": os.path.relpath(man_path, nw.ROOT), "manifestSha": man["sha"], "answers": answers,
              "counts": dict(counts), "stack": stack, "minutes": round((time.time() - t0) / 60, 1), "conditions": {}}
    for k, oks in results.items():
        b, accs = balanced_of(oks, labels, answers)
        report["conditions"][k] = {"balanced": round(b, 3), "byAnswer": {a: round(v, 3) for a, v in accs.items()},
                                   "plainAccuracy": round(sum(oks) / len(oks), 3), **stats[k]}
    base = os.path.join(EVAL, f"survival-eval-{FROM}-{to}-{TAG}")
    with open(base + ".json", "w", encoding="utf8") as f:
        json.dump(report, f, indent=1)
    with open(base + "-cases.json", "w", encoding="utf8") as f:
        json.dump({"ids": [c["id"] for c in cases], "labels": labels, "perCase": per_case}, f)
    lines = [f"# Survival on the same untouched cases ({TAG})", "",
             f"{len(cases)} of the creature's own moments, Minecraft days {FROM}-{to}, frozen set `{report['manifest']}` (sha {man['sha']}). "
             f"Balanced accuracy over {', '.join(answers)}; 95% intervals by a bootstrap over day x situation-group clusters; "
             f"difference is paired against the unedited model. Live stack {stack}.", "",
             "| Condition | Balanced | 95% interval | vs unedited | 95% interval | P(better) | " + " | ".join(answers) + " |",
             "|---|---|---|---|---|---|" + "---|" * len(answers)]
    for k, c in report["conditions"].items():
        lines.append(f"| {k} | {c['balanced']:.3f} | {c['ci'][0]:.3f}-{c['ci'][1]:.3f} | {c['diffFromRef']:+.3f} | "
                     f"{c['diffCi'][0]:+.3f} to {c['diffCi'][1]:+.3f} | {c['pBetter']:.2f} | "
                     + " | ".join(f"{c['byAnswer'].get(a, float('nan')):.2f}" for a in answers) + " |")
    with open(base + ".md", "w", encoding="utf8") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join(lines), flush=True)
    print(f"[eval] saved {base}.json/.md in {report['minutes']} min", flush=True)


if __name__ == "__main__":
    main()
