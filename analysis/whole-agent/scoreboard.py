# Daily mission scoreboard (plan docs/mission-plan-deadline-2026-11-29.md, M1/M2). Read-only on the live logs.
#   python scoreboard.py [--days 2026-11-24,2026-11-25] [--from <iso>] [--to <iso>] [--out scoreboard.jsonl]
# Per day (UTC): who decided (the three models vs hand-written vs teacher-written plans vs the declared body floor),
# deaths, in-game days elapsed, deaths per in-game day, minutes stuck (x/z range <= 2 over the trailing 45 min,
# sampled each 5 min), items gained (sum of increases in the inventory item total, tick to tick; eating/crafting consume, so this is a lower bound).
import json, os, sys, glob, datetime as dt
from collections import Counter
LOGS = r"C:\Users\hrisch\Documents\minecraft-mind\logs"
arg = lambda n, d=None: sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d
FLOOR = {"survive", "border"}  # declared body floor (emergency flee / escape, world-border return)
days = arg("days").split(",") if arg("days") else [os.path.basename(f)[6:16] for f in sorted(glob.glob(os.path.join(LOGS, "ticks-*.jsonl")))[-1:]]
lo, hi = arg("from", ""), arg("to", "9999")
rows = []
for d in days:
    ticks = []
    for l in open(os.path.join(LOGS, f"ticks-{d}.jsonl"), "rb"):
        try: t = json.loads(l)
        except Exception: continue
        if lo <= t.get("ts", "") < hi: ticks.append(t)
    who, deaths, pick, tod_prev, mcdays, prev_tot = Counter(), 0, 0, None, 0.0, None
    for t in ticks:
        if t.get("event") == "death": deaths += 1
        a = t.get("action") or {}
        if a:
            layer = a.get("layer") or a.get("source") or "?"
            if a.get("learned"): k = f"model:{layer}"
            elif a.get("source") == "plan": k = "teacher-plan"
            elif layer in FLOOR or str(layer).startswith("layer:survive"): k = f"floor:{layer}"
            else: k = f"hand:{layer}"
            who[k] += 1
        inv = t.get("inv")
        tot = sum(int(x.rsplit(" x", 1)[1]) for x in str(inv).split(", ") if " x" in x) if inv and inv != "None" else 0
        if t.get("event") != "death" and prev_tot is not None and tot > prev_tot: pick += tot - prev_tot
        prev_tot = tot
        tod = t.get("tod")
        if tod is not None:
            if tod_prev is not None: mcdays += ((tod - tod_prev) % 24000) / 24000 if (tod - tod_prev) % 24000 < 6000 else 0
            tod_prev = tod
    stuck, ps = 0, [(dt.datetime.fromisoformat(t["ts"][:19]), t["pos"]) for t in ticks if t.get("pos")]
    if ps:
        cur, j, i0 = ps[0][0] + dt.timedelta(minutes=45), 0, 0
        while cur <= ps[-1][0]:
            w = [p for (ts, p) in ps if cur - dt.timedelta(minutes=45) <= ts <= cur]
            if len(w) > 20 and max(p["x"] for p in w) - min(p["x"] for p in w) <= 2 and max(p["z"] for p in w) - min(p["z"] for p in w) <= 2: stuck += 5
            cur += dt.timedelta(minutes=5)
    n = sum(who.values()) or 1
    model = sum(v for k, v in who.items() if k.startswith("model:"))
    floor = sum(v for k, v in who.items() if k.startswith("floor:"))
    row = {"day": d, "decisions": n, "modelShare": round(model / n, 4), "floorShare": round(floor / n, 4),
           "modelShareExFloor": round(model / max(1, n - floor), 4), "who": {k: round(v / n, 4) for k, v in who.most_common()},
           "deaths": deaths, "mcDays": round(mcdays, 2), "deathsPerMcDay": round(deaths / mcdays, 3) if mcdays else None,
           "stuckMin": stuck, "itemsGained": pick}
    rows.append(row)
    print(json.dumps(row))
if arg("out"):
    with open(arg("out"), "a", encoding="utf8") as o:
        for r in rows: o.write(json.dumps(r) + "\n")
