"""SP4 Stage 2 predeclared stop check: does being blocked change the REAL outcome? (Stage-2 collection data only.)
Among move steps (not stay) taken with the zombie within 5 blocks, compare the real 4-step damage of moves INTO a
direction flagged blocked vs moves into an unflagged direction. Episode-cluster bootstrap (5,000 draws, seed 0).
MATTERS = difference >= 0.5 damage AND the 95 % bootstrap lower bound > 0. Otherwise STOP the obstacle task.
  python blockcheck.py <collect.jsonl...>  -> prints JSON"""
import json, random, sys
H, DIST = 4, 5.0
eps = [json.loads(l) for f in sys.argv[1:] for l in open(f) if l.strip()]
per = []  # per episode: lists of (flagged?, cost)
for e in eps:
    st = e["steps"]; rows = []
    for t, s in enumerate(st):
        if s["act"] == "stay" or not s["raw"].get("zombie") or s["raw"]["dist"] > DIST:
            continue
        k = ["+x", "-x", "+z", "-z"].index(s["act"]); rows.append((bool(s["raw"]["blocked"][k]), sum(x["dmg"] for x in st[t:t + H])))
    per.append(rows)


def diff(sample):
    f = [c for rows in sample for b, c in rows if b]; u = [c for rows in sample for b, c in rows if not b]
    return (sum(f) / len(f) - sum(u) / len(u)) if f and u else None, len(f), len(u)


d, nf, nu = diff(per)
rnd = random.Random(0); boots = []
for _ in range(5000):
    x = diff([per[rnd.randrange(len(per))] for _ in per])[0]
    if x is not None:
        boots.append(x)
boots.sort(); lo, hi = boots[int(0.025 * len(boots))], boots[int(0.975 * len(boots))]
out = {"episodes": len(eps), "flaggedMoves": nf, "freeMoves": nu, "meanCostFlaggedMinusFree": round(d, 3) if d is not None else None,
       "ci95": [round(lo, 3), round(hi, 3)], "matters": d is not None and d >= 0.5 and lo > 0}
print(json.dumps(out))
