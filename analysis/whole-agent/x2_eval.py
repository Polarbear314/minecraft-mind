# X2 evaluation (pre-declared 15:53 UTC 11-24): reproducibility check, then per-scale metrics; s chosen on val only.
#   python x2_eval.py <scores-dev.jsonl> <scores-scaled-dev.jsonl> <cases-dev.jsonl> <report.json>
import json, sys
import numpy as np
read = lambda f: [json.loads(l) for l in open(f, encoding="utf8") if l.strip()]
dev = {r["id"]: r for r in read(sys.argv[1])}
sc = read(sys.argv[2])
cases = {c["id"]: c for c in read(sys.argv[3])}
cls = lambda p: "nothing" if p == "nothing" else "gather"
# reproducibility: first block of s = 1 rows (the --check pass)
chk = []
for r in sc:
    if r["s"] != 1.0:
        break
    chk.append(r["pick"] == dev[r["id"]]["gather"]["pick"])
repro = {"n": len(chk), "pickMatch": round(float(np.mean(chk)), 4) if chk else None}
print("reproducibility", repro)
by = {0.0: {i: d["safe"] for i, d in dev.items()}, 1.0: {i: d["gather"] for i, d in dev.items()}}
for r in sc[len(chk):]:
    by.setdefault(r["s"], {})[r["id"]] = r
out = {"reproducibility": repro, "scales": {}}
for s in sorted(by):
    row = {}
    for name in ("val", "diag_held", "retention", "water"):
        ids = [i for i, c in cases.items() if c["set"] == name]
        lab = np.array([cls(cases[i]["label"]) for i in ids]); kinds = np.array([cases[i]["kind"] for i in ids])
        ok = np.array([float(by[s][i]["ok"]) for i in ids]); pn = np.array([by[s][i]["pick"] == "nothing" for i in ids], float)
        m = {"balanced": round(float(np.mean([ok[lab == k].mean() for k in ("gather", "nothing") if (lab == k).any()])), 4),
             "pickedNothing": round(float(pn.mean()), 4)}
        if (kinds == "hurt").any():
            m["hurtAcc"] = round(float(ok[kinds == "hurt"].mean()), 4)
        if (lab == "gather").any():
            m["gatherAcc"] = round(float(ok[lab == "gather"].mean()), 4)
        row[name] = m
    out["scales"][str(s)] = row
    print(s, row)
best = max(out["scales"], key=lambda s: out["scales"][s]["val"]["balanced"])
b = out["scales"][best]
out["valChoice"] = best
out["stopRule"] = {"waterOK": b["water"]["pickedNothing"] >= 0.707, "heldOK": b["diag_held"]["balanced"] >= 0.755,
                   "retentionOK": b["retention"]["balanced"] >= 0.635}
out["stopRule"]["bothKept"] = all(out["stopRule"].values())
print("val choice", best, out["stopRule"])
json.dump(out, open(sys.argv[4], "w"), indent=1)
