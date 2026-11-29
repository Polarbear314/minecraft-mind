"""READ-ONLY audit of live tick logs (never writes to logs/). Counts execution source per tick and the returnInside
loop's progress.   python control-authority/tick_audit.py logs/ticks-YYYY-MM-DD.jsonl [...] -> prints JSON"""
import json, sys, collections, math
rows = [json.loads(l) for f in sys.argv[1:] for l in open(f, encoding="utf8") if l.strip()]
src = collections.Counter(); typ = collections.Counter(); st = collections.Counter()
for r in rows:
    a = r.get("action") or {}
    src[a.get("source")] += 1; typ[(a.get("source"), a.get("type"))] += 1
# longest trailing run of returnInside and its displacement
run = []
for r in reversed(rows):
    a = r.get("action") or {}
    if a.get("type") != "returnInside":
        break
    run.append(r)
run.reverse()
disp = None
if run:
    p0, p1 = run[0]["pos"], run[-1]["pos"]
    disp = {"from": p0, "to": p1, "horiz": round(math.hypot(p1["x"] - p0["x"], p1["z"] - p0["z"]), 2),
            "borderFirst": run[0].get("border"), "borderLast": run[-1].get("border"),
            "distinctPos": len({(r["pos"]["x"], r["pos"]["y"], r["pos"]["z"]) for r in run}),
            "results": collections.Counter(json.dumps(r.get("result")) for r in run).most_common(3)}
first_ri = next((i for i, r in enumerate(rows) if (r.get("action") or {}).get("type") == "returnInside"), None)
out = {"ticks": len(rows), "span": [rows[0]["ts"], rows[-1]["ts"]] if rows else None, "bySource": src.most_common(),
       "topSourceType": [[list(k), v] for k, v in typ.most_common(12)],
       "trailingReturnInsideRun": {"ticks": len(run), "span": [run[0]["ts"], run[-1]["ts"]] if run else None, **(disp or {})},
       "firstReturnInsideTickToday": rows[first_ri]["ts"] if first_ri is not None else None}
print(json.dumps(out, indent=1))

# ---- all-tick authority accounting (requirement 2026-11-29: strictly > 70 % model-selected) ----
def authority(rows):
    n = len(rows); by_role = collections.Counter(); hand = collections.Counter()
    for r in rows:
        a = r.get("action") or {}
        if a.get("learned"):
            by_role[a["learned"]] += 1
        else:
            hand[(a.get("source"), a.get("type"))] += 1
    m = sum(by_role.values())
    return {"ticks": n, "modelExecuted": m, "modelShare": round(m / n, 4) if n else None,
            "modelByRole": dict(by_role), "handTop": [[list(k), v] for k, v in hand.most_common(8)],
            "note": "model = action.learned set (the act a learned layer chose and the body executed). Salt samples (learnedSalt 0.1) are NOT separable in the tick record: disclosed, counted inside 'model'. No exclusions."}
print("AUTHORITY", json.dumps(authority(rows), indent=1))
