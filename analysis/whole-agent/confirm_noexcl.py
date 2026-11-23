"""R15b fresh-day score, NO-EXCLUSION SENSITIVITY (post hoc; not the pre-declared R15b result).

The R15b fresh score (logs/layers/eval/survival-confirm-287-302-r15b-fresh.json) dropped six
"poor" periods that were chosen after seeing runtime failures. This rescores the same three
models on every row from the same window, with no exclusions:
  - labels: experience.js rebuilt from the logs as they stood at 2026-11-23T22:50:30Z (the label
    refresh R15b used). The rebuild reproduces all 157 frozen R15b cases exactly (label and
    situation); see docs/whole-agent-mission-progress.md;
  - window: mcDay 287-302, ts from 2026-11-23T18:26 to the newest frozen case (22:49:13.683Z);
  - dedupe: the same rule as cumulative_eval.frozen_cases.
It writes a NEW manifest (survival-eval-287-302-noexcl.json) and report tag r15b-noexcl, and
refuses to overwrite either. The original manifest and report are never touched.
Run (GPU, paused), from <main>/agent:
  node src/tools/pausedEval.js -- <relative path to this file> --rows <rebuilt write dir>
"""
import os, sys, json, time, hashlib, collections
MAIN_CORTEX = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "..", "..", "agent", "src", "cortex"))
if not os.path.exists(os.path.join(MAIN_CORTEX, "confirm_eval.py")):
    MAIN_CORTEX = r"C:\Users\hrisch\Documents\minecraft-mind\agent\src\cortex"
sys.path.insert(0, MAIN_CORTEX)
ROWS_DIR = sys.argv[sys.argv.index("--rows") + 1]
MAX_TS = "2026-11-23T22:49:13.683Z"
MIN_TS = "2026-11-23T18:26"
sys.argv = [sys.argv[0], "--layer", "survival", "--r15b", "--from-day", "287", "--to-day", "302", "--min-ts", MIN_TS, "--tag", "r15b-noexcl"]
import nightly_write as nw  # noqa: E402
import cumulative_eval as ce  # noqa: E402
import confirm_eval  # noqa: E402

nw.ROWS = ROWS_DIR
MAN = os.path.join(ce.EVAL, "survival-eval-287-302-noexcl.json")
REPORT = os.path.join(ce.EVAL, "survival-confirm-287-302-r15b-noexcl.json")
ORIG = os.path.join(ce.EVAL, "survival-eval-287-302.json")
assert not os.path.exists(REPORT), f"{REPORT} exists: the sensitivity score runs once"
assert not os.path.exists(MAN), f"{MAN} exists: never overwritten"
orig_sha = hashlib.sha256(open(ORIG, "rb").read()).hexdigest()


def frozen_noexcl(rows, to):
    seen, picked, dups = set(), [], 0
    for r in sorted(rows, key=lambda r: r["ts"]):
        if not (ce.FROM <= r["mcDay"] <= to and MIN_TS <= r["ts"] <= MAX_TS):
            continue
        key = (r["situation"], str(r["acts"]), r["label"])
        if key in seen:
            dups += 1
            continue
        seen.add(key)
        picked.append(r)
    orig = json.load(open(ORIG, encoding="utf8"))
    byid = {r["id"]: r for r in picked}
    same = sum(1 for c in orig["cases"] if c["id"] in byid and byid[c["id"]]["label"] == c["label"])
    assert same == len(orig["cases"]), f"rebuilt rows reproduce only {same}/{len(orig['cases'])} frozen cases"
    ids = [r["id"] for r in picked]
    man = {"made": time.strftime("%Y-%m-%dT%H:%M:%S"), "fromDay": ce.FROM, "toDay": to, "n": len(ids),
           "droppedDuplicates": dups, "labels": dict(collections.Counter(r["label"] for r in picked)),
           "days": dict(collections.Counter(r["mcDay"] for r in picked)),
           "sha": hashlib.sha256("\n".join(ids).encode()).hexdigest()[:16], "ids": ids, "cases": picked,
           "provenance": "NO-EXCLUSION SENSITIVITY of R15b fresh (post hoc). Labels rebuilt from logs as of "
                         "2026-11-23T22:50:30Z; reproduces all 157 frozen R15b cases; adds the rows in the six "
                         "post-hoc poor periods. Window " + MIN_TS + " .. " + MAX_TS + ".",
           "originalManifest": os.path.relpath(ORIG, nw.ROOT), "originalSha": orig["sha"],
           "addedVsOriginal": len(ids) - sum(1 for i in ids if i in {c["id"] for c in orig["cases"]})}
    with open(MAN, "w", encoding="utf8") as f:
        json.dump(man, f, indent=1)
    print(f"[noexcl] manifest {MAN}: {len(ids)} cases ({man['addedVsOriginal']} beyond the 157), dups {dups}", flush=True)
    return picked, man, MAN


ce.frozen_cases = frozen_noexcl
confirm_eval.main()
assert hashlib.sha256(open(ORIG, "rb").read()).hexdigest() == orig_sha, "original manifest changed!"
print("[noexcl] original manifest unchanged", flush=True)
