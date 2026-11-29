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
def classify(r):
    """model_pref: executed act = a learned layer's own pick (argmax, or its in-distribution salt sample, not separable);
    explored: executed act = the learned layer's SECOND choice picked by programmed exploration (EXPLORE);
    hand:<source>: hand-written layer / reflex / emergency; unknown: no action record."""
    a = r.get("action") or {}
    if not a:
        return "unknown"
    L = a.get("learned")
    if L:
        sh = ((a.get("shadow") or {}).get(L) or {})
        return "explored" if sh.get("explored") else "model_pref"
    return "hand:" + str(a.get("source"))


def authority(rows):
    n = len(rows); cats = collections.Counter(classify(r) for r in rows); by_role = collections.Counter()
    for r in rows:
        a = r.get("action") or {}
        if a.get("learned") and classify(r) == "model_pref":
            by_role[a["learned"]] += 1
    m = cats.get("model_pref", 0)
    return {"ticks": n, "modelPreference": m, "modelShare": round(m / n, 4) if n else None, "explored": cats.get("explored", 0),
            "modelPrefByRole": dict(by_role), "categories": cats.most_common(10),
            "note": "primary share = model_pref / ALL ticks (no exclusions). Salt samples (learnedSalt 0.1) are inside model_pref and not separable in the tick record; explored (programmed second choice) is NOT counted."}


print("AUTHORITY", json.dumps(authority(rows), indent=1))
