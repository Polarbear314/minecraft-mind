"""SP3 diagnostic A: what conditional information did SP2D's binary-advantage rows carry? (DEVELOPMENT data only.)
Classifies each step by the zombie's dominant bearing relative to the body and each act as toward/away/side/stay,
then counts kept-row labels and measured mean H-step cost per (bearing, act) from real outcomes.
  python diag_labels.py <qcollect.jsonl> <rows.jsonl> <out.json>"""
import json, sys, collections
KEYS = ["stay", "+x", "-x", "+z", "-z"]
H = 4
src, rowsf, out = sys.argv[1:4]
eps = sorted((json.loads(l) for l in open(src) if l.strip()), key=lambda e: e["id"])
kept = {r["id"]: r for r in (json.loads(l) for l in open(rowsf) if l.strip())}
def bearing(raw):
    dx = raw["zombie"][0] - raw["pos"][0]; dz = raw["zombie"][2] - raw["pos"][2]
    return ("+x" if dx >= 0 else "-x") if abs(dx) >= abs(dz) else ("+z" if dz >= 0 else "-z")
OPP = {"+x": "-x", "-x": "+x", "+z": "-z", "-z": "+z"}
def rel(act, b):
    return "stay" if act == "stay" else "toward" if act == b else "away" if act == OPP[b] else "side"
cost = collections.defaultdict(list); kc = collections.defaultdict(collections.Counter); krel = collections.defaultdict(collections.Counter)
taken = collections.defaultdict(collections.Counter); greedy = collections.defaultdict(collections.Counter)
for e in eps:
    st = e["steps"]
    for t, s in enumerate(st):
        if not s["raw"].get("zombie"): continue
        b = bearing(s["raw"]); fam = f"{e['layout']}:{b}"; k = KEYS[s["a"]]
        c = sum(x["dmg"] for x in st[t:t + H])
        cost[(b, k)].append(c); taken[fam][k] += 1; greedy[b][KEYS[s["greedy"]]] += 1
        rid = f"sp2d-{e['id']}-{s['t']}"
        if rid in kept:
            kc[fam][k] += 1; krel[e["layout"]][rel(k, b)] += 1
res = {"keptLabelsByLayoutBearing": {f: dict(c) for f, c in sorted(kc.items())},
       "keptRelation": {f: dict(c) for f, c in krel.items()},
       "takenByLayoutBearing": {f: dict(c) for f, c in sorted(taken.items())},
       "a0GreedyByBearing": {b: dict(c) for b, c in sorted(greedy.items())},
       "measuredMeanCost_bearing_act": {f"{b}|{k}({rel(k,b)})": [round(sum(v) / len(v), 2), len(v)] for (b, k), v in sorted(cost.items())}}
json.dump(res, open(out, "w"), indent=1); print(json.dumps(res, indent=1))
