"""Offline horizon probe (development data only; no held-out data; no fit). On the SC collection's UNIFORM-EXPLORATION moves
(randomised, so the act is independent of the state), real damage over the next H decisions for moves into fire-flagged vs free
directions, H in 4 (C3's horizon) / 8 / 12 / 16 (~ the 8-s soul-fire burn). Windows must fit inside the 20-step episode
(t + H <= 20) unless the body died. Episode-cluster bootstrap 95 % CI (5,000 draws, seed 0). Also: how much of the damage after
a flagged move lands beyond step 4.  python horizon_probe.py <collect-all.jsonl> <c3-report.json> <out.json>
"""
import json, random, sys
eps = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
dev = set(json.load(open(sys.argv[2]))["valEpisodesNew"])
out = {}
for part, keep in (("dev", lambda e: e["id"] in dev), ("train", lambda e: e["id"] not in dev)):
    res = {}
    for H in (4, 8, 12, 16):
        by = {}
        for e in eps:
            if not keep(e):
                continue
            st = e["steps"]
            for t, s in enumerate(st):
                if not s.get("explored") or s["a"] == 0:
                    continue
                if t + H > 20 and not e.get("died"):
                    continue
                flag = s["raw"]["fire"][s["a"] - 1]
                d = sum(x["dmg"] for x in st[t:t + H])
                by.setdefault(e["id"], {"f": [], "n": []})["f" if flag else "n"].append(d)
        F = [x for v in by.values() for x in v["f"]]; N = [x for v in by.values() for x in v["n"]]
        diff = (sum(F) / len(F) - sum(N) / len(N)) if F and N else None
        ids = list(by); rnd = random.Random(0); bs = []
        for _ in range(5000):
            smp = [by[rnd.choice(ids)] for _ in ids]; f = [x for v in smp for x in v["f"]]; n = [x for v in smp for x in v["n"]]
            if f and n:
                bs.append(sum(f) / len(f) - sum(n) / len(n))
        bs.sort()
        res[H] = {"nFlagged": len(F), "nFree": len(N), "flagged": sum(F) / max(1, len(F)), "free": sum(N) / max(1, len(N)), "diff": diff,
                  "ci95": [bs[int(0.025 * len(bs))], bs[int(0.975 * len(bs)) - 1]] if bs else None}
    out[part] = res
json.dump(out, open(sys.argv[3], "w"), indent=1)
for p, r in out.items():
    for H, v in r.items():
        print(p, H, {k: (round(x, 3) if isinstance(x, float) else x) for k, x in v.items() if k != "ci95"}, [round(x, 2) for x in v["ci95"]] if v["ci95"] else None)
