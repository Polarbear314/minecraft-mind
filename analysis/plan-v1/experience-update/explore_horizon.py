"""EXU design evidence: does any action class have a consistent consequence across independent worlds at SHORT horizons? Used data only."""
import json, os, glob, collections, math, sys
sys.path.insert(0, ".")
R = "C:/Users/hrisch/Documents/minecraft-mind/sandbox/mdl/runs/collect"
BEAR = {"north": 0, "north-east": 45, "east": 90, "south-east": 135, "south": 180, "south-west": 225, "west": 270, "north-west": 315}
import re
def lines(f): return [json.loads(l) for l in open(f, encoding="utf8") if l.strip()]
def threat(sit):
    m = re.search(r"Hostile where: [a-z ]+? (\d+) blocks (?:to the ([a-z-]+)|right here)", sit or "")
    return (int(m.group(1)), m.group(2) or "here") if m else None
def cls(key, th):
    w = re.match(r"^walk (north|south|east|west)$", key or "")
    if w:
        if not th or th[1] not in BEAR: return "walk side"
        diff = abs(((BEAR[w.group(1)] - BEAR[th[1]]) % 360 + 540) % 360 - 180)
        return "walk away" if diff >= 135 else "walk toward" if diff <= 45 else "walk side"
    if re.match(r"^dig (ahead|behind|left|right)$", key or ""): return "dig side"
    if re.match(r"^place (ahead|behind|left|right)$", key or ""): return "place side"
    return key
res = collections.defaultdict(lambda: collections.defaultdict(list))
for d in sorted(os.listdir(R)):
    ep = json.load(open(f"{R}/{d}/episode.json")); seed = int(ep["seed"])
    ep_id = seed
    T = sorted([t for f in glob.glob(f"{R}/{d}/logs/ticks-*.jsonl") for t in lines(f) if not t.get("event") and ep["playStart"] <= t["ts"] <= ep["playEnd"]], key=lambda t: t["ts"])
    Q = {q["ts"]: q for f in glob.glob(f"{R}/{d}/logs/questions-*.jsonl") for q in lines(f) if q.get("layer") == "survival"}
    for i, t in enumerate(T[:-4]):
        a = t.get("action") or {}; p = a.get("prov") or {}
        if a.get("learned") != "survival" or p.get("cat") != "model_sample" or not p.get("fresh"): continue
        q = Q.get(p.get("q"));
        if not q: continue
        th = threat(q["situation"])
        if not th or th[0] > 8: continue
        c = cls(p.get("key"), th)
        for H in (1, 2, 4):
            h = 0.0
            for j in range(i+1, i+1+H):
                dd = (T[j-1].get("health") or 20) - (T[j].get("health") or 20)
                if 0 < dd < 20: h += dd
            res[H][(c, ep_id)].append(h)
for H in (1, 2, 4):
    print(f"== horizon {H} ticks: mean harm by class, per episode (n)")
    classes = sorted({c for c, e in res[H]})
    for c in classes:
        cells = [(e, sum(v)/len(v), len(v)) for (cc, e), v in res[H].items() if cc == c]
        n = sum(x[2] for x in cells)
        if n < 30: continue
        tot = sum(x[1]*x[2] for x in cells)/n
        print(f"  {c:12s} n={n:4d} mean={tot:.2f}  per-ep:", " ".join(f"{e%100}:{m:.1f}({k})" for e, m, k in sorted(cells)))
