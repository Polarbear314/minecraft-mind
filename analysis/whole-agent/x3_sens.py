# X3 post-hoc sensitivity (declared 18:57 UTC 11-24, before any X3 result): same window 12:50..22:02Z, but drop rows
# inside the trap interval 15:29:49-18:52:59Z and resample quiet to 400 from rows outside it (x1_sets.spread).
#   python x3_sens.py <rows.jsonl> <cases-test.jsonl> <cases-sens.jsonl> <cases-sens-new.jsonl>
# Writes the full sensitivity set and the subset not already in the primary test (only those need scoring).
import json, sys
sys.argv, args = sys.argv[:1], sys.argv[1:]
rows_f, prim_f, out_f, new_f = args
LO, HI, T0, T1 = "2026-11-24T12:50", "2026-11-24T22:02", "2026-11-24T15:29:49", "2026-11-24T18:52:59"
read = lambda f: [json.loads(l) for l in open(f, encoding="utf8") if l.strip()]
def kind(r): return "gather" if r["label"] != "nothing" else ("hurt" if "hurt" in r.get("why", "") else "quiet")
def spread(items, n):
    items = sorted(items, key=lambda r: r["ts"])
    if len(items) <= n: return items
    step = len(items) / n
    return [items[int(i * step)] for i in range(n)]
def case(r):
    any_ = [k for k in r["keys"] if k != "nothing"] if r["label"] != "nothing" else None
    return {"id": r["id"], "ts": r["ts"], "mcDay": r.get("mcDay"), "job": r["job"], "situation": r["situation"], "memories": r.get("memories") or [],
            "keys": r["keys"], "acts": r["acts"], "label": r["label"], "right": r["label"], "rightAny": any_, "set": "test", "kind": kind(r)}
rows = [r for r in read(rows_f) if LO <= r["ts"] < HI and not (T0 <= r["ts"] <= T1)]
by = {}
for r in rows: by.setdefault(kind(r), []).append(r)
out = [case(r) for k, rs in by.items() for r in (spread(rs, 400) if k == "quiet" else rs)]
prim = {c["id"] for c in read(prim_f)}
new = [c for c in out if c["id"] not in prim]
for f, cs in ((out_f, out), (new_f, new)):
    with open(f, "w", encoding="utf8") as o:
        for c in cs: o.write(json.dumps(c) + "\n")
from collections import Counter
print(json.dumps({"sens": Counter(c["kind"] for c in out), "toScore": Counter(c["kind"] for c in new)}))
