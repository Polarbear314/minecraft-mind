# CPU proxy for the scaling diagnostic (pre-declared 15:50 UTC 11-24): output-space mix of SAFE and GATHER, NOT weight scaling.
import json, sys
import numpy as np
sys.argv += []
import x1_select as xs
rs = xs.join(sys.argv[1], sys.argv[2])
out = {}
for s in (0.0, 0.25, 0.5, 0.75, 1.0):
    row = {}
    for name in ("val", "diag_held", "retention", "water"):
        sub = [r for r in rs if r["set"] == name]
        lab = np.array([xs.cls(r["label"]) for r in sub]); kinds = np.array([r["kind"] for r in sub])
        ok = []; pn = []
        for r in sub:
            keys = set(r["safe"]["probs"]) | set(r["gather"]["probs"])
            p = {k: (1 - s) * r["safe"]["probs"].get(k, 0) + s * r["gather"]["probs"].get(k, 0) for k in keys}
            pick = max(p, key=p.get)
            pn.append(pick == "nothing")
            ok.append(xs.cls(pick) == xs.cls(r["label"]))
        ok = np.array(ok, float)
        bal = np.mean([ok[lab == k].mean() for k in ("gather", "nothing") if (lab == k).any()])
        row[name] = {"balanced": round(float(bal), 3), "pickedNothing": round(float(np.mean(pn)), 3)}
        if (kinds == "hurt").any():
            row[name]["hurtAcc"] = round(float(ok[kinds == "hurt"].mean()), 3)
    out[s] = row
    print(s, {k: v for k, v in row.items()})
json.dump(out, open(sys.argv[3], "w"), indent=1)
