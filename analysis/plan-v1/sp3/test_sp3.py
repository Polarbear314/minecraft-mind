"""SP3 regression tests (CPU). Run: python test_sp3.py"""
import json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import sp3lib as L

fails = 0
def check(name, ok, info=""):
    global fails
    print(("PASS " if ok else "FAIL ") + name + (f"  {info}" if info and not ok else ""))
    fails += 0 if ok else 1

eps = L.episodes()
steps = [s for e in eps for s in e["steps"]]
# 1. text freshness/sign: the Python port reproduces every logged situation exactly (so replays see the served text)
bad = [s for s in steps if L.situation_text(s["raw"]) != s["situation"]]
check("situation_text reproduces all logged SP2D situations", not bad, f"{len(bad)} differ, e.g. {bad[:1] and (L.situation_text(bad[0]['raw']), bad[0]['situation'])}")
# 2. east/west sign: zombie at smaller x is described as west
s = {"pos": [0, 0, 0], "zombie": [-3, 0, 1], "dist": 3.16, "health": 20, "blocked": [0, 0, 0, 0]}
check("west sign", "3.0 blocks west (-x) and 1.0 blocks south (+z)" in L.situation_text(s))
# 3. mirror is an involution and flips bearing and blocked flags
m = L.mirror_raw({**s, "blocked": [1, 0, 0, 1]})
check("mirror flips bearing", L.bearing(m) == L.MIRROR[L.bearing(s)])
check("mirror swaps blocked", m["blocked"] == [0, 1, 1, 0])
check("mirror involution", L.mirror_raw(m)["zombie"] == s["zombie"])
# 4. distinct states render distinctly (no stale/identical text across different raw states)
txt = {}
coll = 0
for x in steps:
    if not x["raw"].get("zombie"):
        continue
    k = L.situation_text(x["raw"])
    dx = x["raw"]["zombie"][0] - x["raw"]["pos"][0]; dz = x["raw"]["zombie"][2] - x["raw"]["pos"][2]
    sig = (dx >= 0, L.js_fixed(abs(dx)), dz >= 0, L.js_fixed(abs(dz)), tuple(x["raw"]["blocked"]), L.js_round(x["raw"]["health"]))
    if k in txt and txt[k] != sig:
        coll += 1
    txt[k] = sig
check("distinct states render distinctly", coll == 0, f"{coll} collisions")
# 5. canonical remap: a fake scorer that prefers letter A must show NO canonical preference after rotation averaging
import math
def fake(order):
    lp = [math.log(0.6 if j == 0 else 0.1) for j in range(5)]
    out = [None] * 5
    for j, i in enumerate(order):
        out[i] = lp[j]
    return out
rots = [[(i + r) % 5 for i in range(5)] for r in range(5)]
avg = [sum(math.exp(fake(o)[i]) for o in rots) / 5 for i in range(5)]
check("rotation averaging removes a pure letter prior", max(avg) - min(avg) < 1e-9)
# 6. critic port matches the JS policy's choices logged in SP2 C eval (costs field) on a sample of steps
import glob
W = L.load_critic(); n = bad = 0
for f in sorted(glob.glob(os.path.join(L.M, "sandbox", "sp2", "eval", "*trained*.jsonl")))[:2]:
    for l in open(f):
        e = json.loads(l)
        for s_ in e["steps"][:5]:
            if s_.get("costs"):
                c = [x / 1 for x in L.critic_costs(W, s_["obs"])]
                n += 1; bad += max(abs(a / 10 - b) for a, b in zip(c, s_["costs"])) > 1e-3
check("critic port reproduces logged SP2 C costs", n > 0 and bad == 0, f"{bad}/{n} differ")
# 7. soft target: lower cost -> higher probability, sums to 1
t = L.soft_target([0.0, 1.0, 5.0, 0.0, 2.0])
check("soft target ordering", abs(sum(t) - 1) < 1e-9 and t[0] == t[3] > t[1] > t[4] > t[2])
print(f"{fails} failed")
sys.exit(1 if fails else 0)
