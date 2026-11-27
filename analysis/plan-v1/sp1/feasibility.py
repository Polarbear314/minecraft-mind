"""SP1 Stage A feasibility (development data only; CPU; counts, no training, no held-out scoring).

For three candidate narrow Survival behaviours, measure on the live development record:
  observability, motor execution, base-model (a0) choice variation / mistakes, outcome attributability,
  independent support (encounters broken by 10-min gaps, deaths, logged rescues).
  H  hostile-near response: a hostile within 6 blocks when Survival's question is asked -> damage in the next 20 s.
  D  surface dig-down: Survival's choice when at the surface (sky open, y >= 60) -> trap/stuck/no sky later.
  E  eat when food is carried and hungry -> food rises.
  python feasibility.py <fromISO> <toISO> <out.json>
"""
import bisect
import collections
import datetime as dt
import glob
import json
import os
import sys

M = r"C:\Users\hrisch\Documents\minecraft-mind"
FROM, TO, OUT = sys.argv[1], sys.argv[2], sys.argv[3]


def ts(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def jl(f):
    with open(f, encoding="utf8", errors="replace") as fh:
        for l in fh:
            try:
                yield json.loads(l)
            except Exception:
                pass


f0, f1 = ts(FROM), ts(TO)
ticks = [t for f in sorted(glob.glob(os.path.join(M, "logs", "ticks-2026-*.jsonl"))) for t in jl(f)
         if t.get("pos") and t.get("ts") and f0 - 3600 <= ts(t["ts"]) < f1 + 3600]
ticks.sort(key=lambda t: t["ts"])
T = [ts(t["ts"]) for t in ticks]
deaths = sorted(ts(d["ts"]) for f in glob.glob(os.path.join(M, "logs", "deaths-2026-*.jsonl")) for d in jl(f))
resc = []
import re
for f in glob.glob(os.path.join(M, "logs", "rescue-*.log")):
    for l in open(f, encoding="utf8", errors="replace"):
        m = re.match(r"^(\d{4}-\d\d-\d\dT[\d:.]+Z)\s+(?:>\s*tp\s+MindBot|.*Teleported MindBot)", l)
        if m:
            resc.append(ts(m.group(1)))
breaks = sorted(deaths + resc)


def died_within(t, s):
    i = bisect.bisect_right(deaths, t)
    return i < len(deaths) and deaths[i] <= t + s


def window(i, s):
    t0 = T[i]; j = i + 1; out = []
    while j < len(ticks) and T[j] <= t0 + s:
        out.append(ticks[j]); j += 1
    return out


def nearest(t):
    h = t.get("hostiles") or []
    return min((x.get("d", 99) for x in h), default=None)


def encounters(times):
    times = sorted(times); n = 0
    for k, t in enumerate(times):
        if k == 0 or t - times[k - 1] > 600 or any(times[k - 1] < b <= t for b in breaks[bisect.bisect_left(breaks, times[k - 1]):bisect.bisect_left(breaks, times[k - 1]) + 3]):
            n += 1
    return n


R = {"window": [FROM, TO], "N_ticks": 0, "H": collections.defaultdict(lambda: collections.Counter()), "D": collections.defaultdict(lambda: collections.Counter()),
     "E": collections.Counter()}
H_rows, D_rows, E_rows = [], [], []
seenq = set()
for i, t in enumerate(ticks):
    if not (f0 <= T[i] < f1):
        continue
    R["N_ticks"] += 1
    a = t.get("action") or {}
    sv = (a.get("shadow") or {}).get("survival") or {}
    q = sv.get("q")
    if not q or q in seenq:
        continue  # one row per Survival question (the decision), not per tick
    seenq.add(q)
    acted = a.get("learned") == "survival"
    src = (a.get("source") or "none").replace("layer:", "")
    d = nearest(t)
    sky = (t.get("aff") or {}).get("sky")
    y = t["pos"]["y"]
    w20 = window(i, 20)
    dmg20 = any(x.get("tookDamage") for x in w20) or any(x.get("health", 99) < t.get("health", 0) - 0.01 for x in w20)
    hdrop = max([t.get("health", 0) - x.get("health", 0) for x in w20] + [0])
    row = {"ts": t["ts"], "T": T[i], "pick": sv.get("pick"), "p": sv.get("p"), "explored": bool(sv.get("explored")), "acted": acted, "winner": src,
           "ok": (t.get("result") or {}).get("ok"), "d": d, "sky": sky, "y": y, "health": t.get("health"), "food": t.get("food"),
           "dmg20": dmg20, "hdrop20": hdrop, "died60": died_within(T[i], 60), "items": bool(t.get("items"))}
    if d is not None and d <= 6:
        H_rows.append(row)
    if sky and y >= 60:
        w300 = window(i, 300)
        if w300:
            last = w300[-1]
            row2 = dict(row, sky300=(last.get("aff") or {}).get("sky"), dy300=last["pos"]["y"] - y, died300=died_within(T[i], 300),
                        moved300=abs(last["pos"]["x"] - t["pos"]["x"]) + abs(last["pos"]["z"] - t["pos"]["z"]))
            D_rows.append(row2)
    if t.get("foodCarried") and (t.get("food") or 20) < 14:
        E_rows.append(dict(row, food_after=max([x.get("food", 0) for x in window(i, 30)] + [t.get("food") or 0])))


def summarise(rows, outcome):
    s = {"questions": len(rows), "encounters": encounters([r["T"] for r in rows]),
         "survivalActed": sum(r["acted"] for r in rows), "winnerWhenNotSurvival": dict(collections.Counter(r["winner"] for r in rows if not r["acted"]).most_common(6)),
         "byPick": {}}
    by = collections.defaultdict(list)
    for r in rows:
        by[r["pick"]].append(r)
    for k, xs in sorted(by.items(), key=lambda kv: -len(kv[1])):
        ac = [r for r in xs if r["acted"]]
        s["byPick"][k] = {"asked": len(xs), "acted": len(ac), "explored": sum(r["explored"] for r in xs), "motorOk": sum(1 for r in ac if r["ok"]),
                          "encountersActed": encounters([r["T"] for r in ac]), **{o: (round(sum(bool(f(r)) for r in ac) / len(ac), 3) if ac else None) for o, f in outcome.items()}}
    return s


R["H"] = summarise(H_rows, {"dmg20": lambda r: r["dmg20"], "died60": lambda r: r["died60"], "meanHdrop20": lambda r: r["hdrop20"]})
for k, v in R["H"]["byPick"].items():
    ac = [r for r in H_rows if r["pick"] == k and r["acted"]]
    v["meanHdrop20"] = round(sum(r["hdrop20"] for r in ac) / len(ac), 2) if ac else None
R["H"]["withBlocksCarried"] = sum(r["items"] for r in H_rows)
R["D"] = summarise(D_rows, {"sky300": lambda r: r["sky300"], "died300": lambda r: r["died300"], "down5plus300": lambda r: r["dy300"] <= -5, "movedLt3_300": lambda r: r["moved300"] < 3})
R["E"] = summarise(E_rows, {"ateWithin30": lambda r: r["food_after"] > (r["food"] or 0)})
R["deathsInWindow"] = sum(1 for d in deaths if f0 <= d < f1)
R["rescuesInWindow"] = sum(1 for d in resc if f0 <= d < f1)
R["built"] = dt.datetime.now(dt.timezone.utc).isoformat()
json.dump(R, open(OUT, "w"), indent=1, default=str)
print(json.dumps(R, indent=1, default=str)[:9000])
