"""EXU design evidence (CPU, read-only) over the 12 USED MDL collect episodes. Not evaluation data."""
import json, os, glob, collections, math
R = "C:/Users/hrisch/Documents/minecraft-mind/sandbox/mdl/runs/collect"
def lines(f): return [json.loads(l) for l in open(f, encoding="utf8") if l.strip()]
out = {}
agg = collections.Counter(); per = []
encl = collections.defaultdict(lambda: [0, 0.0])  # night: enclosed?/sky? -> ticks, harm
trans = collections.Counter(); daypick = collections.Counter(); nightpick = collections.Counter()
effect = collections.defaultdict(lambda: [0, 0])
for d in sorted(os.listdir(R)):
    ep = json.load(open(f"{R}/{d}/episode.json"))
    T = sorted([t for f in glob.glob(f"{R}/{d}/logs/ticks-*.jsonl") for t in lines(f) if not t.get("event") and ep["playStart"] <= t["ts"] <= ep["playEnd"]], key=lambda t: t["ts"])
    for i in range(1, len(T)):
        a, b = T[i-1], T[i]
        night = 12500 <= (a.get("tod") or 0) <= 23500
        if night:
            k = ("enclosed" if a["aff"].get("enclosed") else "roof" if a["aff"].get("roof") else "open")
            h = max(0, (a.get("health") or 20) - (b.get("health") or 20)); h = h if h < 20 else 0
            encl[k][0] += 1; encl[k][1] += h
        act = a.get("action") or {}; p = act.get("prov") or {}
        if act.get("learned") == "survival" and p.get("fresh"):
            key = (p.get("roles", {}).get("survival", {}) or {}).get("pick") or p.get("key")
            (nightpick if night else daypick)[key] += 1
            # immediate physical effect of this act within its own tick
            moved = a.get("pos") and b.get("pos") and math.dist((a["pos"]["x"], a["pos"]["y"], a["pos"]["z"]), (b["pos"]["x"], b["pos"]["y"], b["pos"]["z"])) >= 0.9
            e = effect[(key or "?").split(" ")[0]]; e[0] += 1; e[1] += int(bool(moved) or (a.get("aff", {}).get("enclosed") != b.get("aff", {}).get("enclosed")) or (a.get("result") or {}).get("ok") is True)
            if night and not a["aff"].get("enclosed") and b["aff"].get("enclosed"): trans[key] += 1
print("NIGHT harm/tick by shelter state:", {k: (v[0], round(v[1]/max(1,v[0]), 3)) for k, v in encl.items()})
print("night Survival fresh picks:", nightpick.most_common(20))
print("day Survival fresh picks:", daypick.most_common(20))
print("acts that made the body enclosed (night):", trans.most_common())
print("effect rate by verb:", {k: (v[0], round(v[1]/v[0], 2)) for k, v in effect.items()})
