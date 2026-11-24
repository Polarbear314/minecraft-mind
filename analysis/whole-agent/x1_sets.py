# X1 (specialist isolation, pre-declared 08:15 UTC 11-24): build the case sets for scoring both specialists.
#   python x1_sets.py --out <cases.jsonl>                      train / val / diag_held / retention / water
#   python x1_sets.py --test <rows.jsonl> --out <cases.jsonl>  the untouched test (rows from ticks 08:30-12:45Z)
import json, os, sys, glob, hashlib
M = r"C:\Users\hrisch\Documents\minecraft-mind"
ROWS = os.path.join(M, "sandbox", "whole-agent", "gather-rows-g3")
WATER_Q = os.path.join(M, "logs", "questions-2026-11-23.jsonl")


def arg(n, d=None):
    return sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d


def read(f):
    out = []
    with open(f, encoding="utf8") as fh:
        for l in fh:
            try:
                out.append(json.loads(l))
            except Exception:
                pass
    return out


def kind(r):
    if r["label"] != "nothing":
        return "gather"
    return "hurt" if "hurt" in r.get("why", "") else "quiet"


def case(r, s):
    any_ = [k for k in r["keys"] if k != "nothing"] if r["label"] != "nothing" else None
    return {"id": r["id"], "ts": r["ts"], "mcDay": r.get("mcDay"), "job": r["job"], "situation": r["situation"], "memories": r.get("memories") or [],
            "keys": r["keys"], "acts": r["acts"], "label": r["label"], "right": r["label"], "rightAny": any_, "set": s, "kind": kind(r)}


def spread(items, n):
    items = sorted(items, key=lambda r: r["ts"])
    if len(items) <= n:
        return items
    step = len(items) / n
    return [items[int(i * step)] for i in range(n)]


h = lambda i: int(hashlib.md5(i.encode()).hexdigest()[:8], 16)
out = []
if arg("test"):
    # --from/--to (X3, 17:05 UTC 11-24): the window; defaults are X1's. --test may list several row files (comma).
    lo, hi = arg("from", "2026-11-24T08:30"), arg("to", "2026-11-24T12:45")
    rows = [r for f in arg("test").split(",") for r in read(f) if lo <= r["ts"] < hi]
    by = {}
    for r in rows:
        by.setdefault(kind(r), []).append(r)
    for k, rs in by.items():
        out += [case(r, "test") for r in (spread(rs, 400) if k == "quiet" else rs)]
else:
    rows = {}
    for f in sorted(glob.glob(os.path.join(ROWS, "gather-rows-*.jsonl"))):
        for r in read(f):
            if r.get("mcDay"):
                rows[r["id"]] = r
    rows = list(rows.values())
    pool = [r for r in rows if r["mcDay"] <= 305 and not ("2026-11-23T21:50" <= r["ts"] <= "2026-11-23T22:10")]
    for s, sel in (("train", lambda r: h(r["id"]) % 5 != 0), ("val", lambda r: h(r["id"]) % 5 == 0)):
        by = {}
        for r in pool:
            if sel(r):
                by.setdefault(kind(r), []).append(r)
        for k, n in (("gather", 300), ("quiet", 300), ("hurt", 200)):
            out += [case(r, s) for r in spread(by.get(k, []), n)]
    held = [r for r in rows if r["mcDay"] >= 306]
    hb = {}
    for r in held:
        hb.setdefault("nothing" if r["label"] == "nothing" else "gather", []).append(r)
    for k in hb:
        out += [case(r, "diag_held") for r in spread(hb[k], 100)]
    rb = {}
    for r in rows:
        if 74 <= r["mcDay"] <= 76:
            rb.setdefault("nothing" if r["label"] == "nothing" else "gather", []).append(r)
    for k in rb:
        out += [case(r, "retention") for r in spread(rb[k], 100)]
    for q in read(WATER_Q):
        if q.get("layer") == "gather" and "2026-11-23T21:58" <= q["ts"] <= "2026-11-23T22:03" and "nothing" in q.get("keys", []):
            out.append({"id": "water-" + q["ts"], "ts": q["ts"], "mcDay": None, "job": q["job"], "situation": q["situation"], "memories": q.get("memories") or [],
                        "keys": q["keys"], "acts": q["acts"], "label": "nothing", "right": "nothing", "rightAny": None, "set": "water", "kind": "water"})
if "--count-only" in sys.argv:  # kind counts only (X3's readiness check; no scores are read)
    print(json.dumps({k: sum(1 for c in out if c["kind"] == k) for k in ("gather", "hurt", "quiet")} if not arg("test") else {k: len(v) for k, v in by.items()}))
    sys.exit(0)
with open(arg("out"), "w", encoding="utf8") as f:
    for c in out:
        f.write(json.dumps(c) + "\n")
cnt = {}
for c in out:
    cnt[(c["set"], c["kind"])] = cnt.get((c["set"], c["kind"]), 0) + 1
print(json.dumps({f"{a}/{b}": n for (a, b), n in sorted(cnt.items())}))
