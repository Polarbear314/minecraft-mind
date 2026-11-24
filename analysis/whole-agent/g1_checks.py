"""G1's two added pre-declared checks (docs/whole-agent-mission-progress.md), sandbox only:
  - retention: balanced accuracy on v5's own gate days (Minecraft days 74-76, 100 rows per answer, fixed labels),
    unedited vs live v5 vs the G1 stack. Pass: G1 >= v5 - 0.02.
  - water: on the Gather questions asked 2026-11-23 21:58-22:03 UTC (the drowning loop), mean P("nothing").
    Pass: G1 above v5.
Run from the worktree (ROOT = worktree, sandbox patches): python g1_checks.py <G1 patch file name> <live logs dir> <out json>
"""
import os, sys, json, glob
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "agent", "src", "cortex"))
G1, LOGS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
sys.argv = [sys.argv[0], "--layer", "gather"]
import torch  # noqa: E402
import nightly_write as nw  # noqa: E402
import steer_trial as st  # noqa: E402
import decision_write as dw  # noqa: E402

rows = nw.load_rows()
old = [nw.as_case(r, "retention") for r in rows if 74 <= r["mcDay"] <= 76]
byc = nw.by_class(old)
ret_cases = [c for k in sorted(byc) for c in nw.spread(byc[k], 100)]
water = []
for line in open(os.path.join(LOGS, "questions-2026-11-23.jsonl"), encoding="utf8"):
    try:
        q = json.loads(line)
    except Exception:
        continue
    if q.get("layer") == "gather" and "2026-11-23T21:58" <= q["ts"] <= "2026-11-23T22:03" and "nothing" in q.get("keys", []):
        water.append({"id": "water-" + q["ts"], "ts": q["ts"], "job": q["job"], "situation": q["situation"], "memories": q.get("memories") or [],
                      "keys": q["keys"], "acts": q["acts"], "label": "nothing", "right": "nothing", "rightAny": None, "set": "water", "mcDay": 0})
print(f"[g1] retention cases {len(ret_cases)} {{k: len(v) for k, v in byc.items()}}; water questions {len(water)}", flush=True)


def parts_of(fname):
    p = torch.load(os.path.join(nw.PATCHES, fname))
    return [(pt["layer"], pt["cols"], pt["dW"].float()) for pt in p["parts"]]


class Nothing:
    def __enter__(self): return self
    def __exit__(self, *a): pass


st.load()
res = {"g1": G1, "retentionCases": len(ret_cases), "waterQuestions": len(water), "stacks": {}}
for name, ctx in [("unedited", lambda: Nothing()), ("v5", lambda: dw.MultiWrite(parts_of("gather-v5.pt"))), ("G1", lambda: dw.MultiWrite(parts_of(G1)))]:
    with ctx():
        r = nw.score(ret_cases)
        w = nw.score(water)
    res["stacks"][name] = {"retention": nw.balanced(r), "waterPNothing": round(sum(x["probs"].get("nothing", 0) for x in w) / max(1, len(w)), 4),
                           "waterPickedNothing": round(sum(x["pick"] == "nothing" for x in w) / max(1, len(w)), 4)}
    print(f"[g1] {name}: {res['stacks'][name]}", flush=True)
s = res["stacks"]
res["retentionPass"] = s["G1"]["retention"]["balanced"] >= s["v5"]["retention"]["balanced"] - 0.02
res["waterPass"] = s["G1"]["waterPNothing"] > s["v5"]["waterPNothing"]
json.dump(res, open(OUT, "w"), indent=1)
print(f"[g1] retention pass {res['retentionPass']}, water pass {res['waterPass']}", flush=True)
