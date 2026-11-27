"""SP1 outcome -> example path for behaviour H (hostile within 6 blocks at Survival's question).

Unit: one Survival question (q) on which Survival's OWN choice had the body (action.learned == "survival").
Outcome (environment only; frozen in PROTOCOL-SP1.md): over the next OUT_S seconds after the decision tick,
  harmed = any tick with tookDamage, or health below the decision health, or a death within DEATH_S.
Example rule (outcome-filtered own experience; no act is ever named by the engineer):
  not harmed -> row labelled with the act the model chose (top pick or second-choice exploration, both kept, flagged);
  harmed     -> no row (nothing is invented as the "right" act).
Encounter = a run of qualifying questions without a > 60 s gap, a death or a logged rescue (v1.20 breaks).
Family key for near-duplicate exclusion: (prompt situation with numbers bucketed, menu keys).
  python hostile_labels.py <ticks/questions/deaths logs dir> <fromISO> <toISO> <out dir> [--range 6]
Writes <out>/survival-rows-sp1-<day>.jsonl (trainer row format) and <out>/sp1-labels-report.json.
"""
import bisect
import collections
import datetime as dt
import glob
import hashlib
import json
import os
import re
import sys

LOGS, FROM, TO, OUTD = sys.argv[1:5]
RANGE = float(sys.argv[sys.argv.index("--range") + 1]) if "--range" in sys.argv else 6.0
# SP1 practice: --mcday N labels every row with episode N (sandbox worlds all start at day 0); files are named by --tag.
MCDAY = int(sys.argv[sys.argv.index("--mcday") + 1]) if "--mcday" in sys.argv else None
TAG = sys.argv[sys.argv.index("--tag") + 1] if "--tag" in sys.argv else None
OUT_S, DEATH_S, ENC_GAP = 10.0, 30.0, 60.0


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
ticks = sorted((t for f in glob.glob(os.path.join(LOGS, "ticks-*.jsonl")) for t in jl(f) if t.get("pos") and t.get("ts") and f0 - 120 <= ts(t["ts"]) < f1 + 120), key=lambda t: t["ts"])
T = [ts(t["ts"]) for t in ticks]
Q = {q["ts"]: q for f in glob.glob(os.path.join(LOGS, "questions-*.jsonl")) for q in jl(f) if q.get("layer") == "survival" and f0 - 120 <= ts(q["ts"]) < f1 + 120}
deaths = sorted(ts(d["ts"]) for f in glob.glob(os.path.join(LOGS, "deaths-*.jsonl")) for d in jl(f))
resc = []
for f in glob.glob(os.path.join(LOGS, "rescue-*.log")):
    for l in open(f, encoding="utf8", errors="replace"):
        m = re.match(r"^(\d{4}-\d\d-\d\dT[\d:.]+Z)\s+(?:>\s*tp\s+MindBot|.*Teleported MindBot)", l)
        if m:
            resc.append(ts(m.group(1)))
breaks = sorted(deaths + resc)


def nearest(t):
    return min(((x.get("d", 99)) for x in (t.get("hostiles") or [])), default=None)


def family(q):
    s = re.sub(r"\d+", lambda m: str(min(int(m.group()) // 4, 9)), q.get("situation", ""))
    return hashlib.sha1((s + "|" + ",".join(q.get("keys", []))).encode()).hexdigest()[:12]


rep = collections.Counter(); byAct = collections.defaultdict(collections.Counter)
rows = []; acted = []; seen = set(); last_t = None; enc = 0; fams = set()
for i, t in enumerate(ticks):
    if not (f0 <= T[i] < f1):
        continue
    a = t.get("action") or {}; sv = (a.get("shadow") or {}).get("survival") or {}
    qk = sv.get("q")
    if not qk or qk in seen:
        continue
    seen.add(qk)
    d = nearest(t)
    if d is None or d > RANGE:
        continue
    rep["hostileQuestions"] += 1
    if a.get("learned") != "survival":
        rep["notSurvivalBody:" + (a.get("source") or "none").replace("layer:", "")] += 1
        continue
    q = Q.get(qk)
    if not q:
        rep["questionMissing"] += 1
        continue
    if last_t is None or T[i] - last_t > ENC_GAP or any(last_t < b <= T[i] for b in breaks):
        enc += 1
    last_t = T[i]
    j = i + 1; harmed = False
    while j < len(ticks) and T[j] <= T[i] + OUT_S:
        if ticks[j].get("tookDamage") or (ticks[j].get("health") is not None and t.get("health") is not None and ticks[j]["health"] < t["health"] - 0.01):
            harmed = True
        j += 1
    k = bisect.bisect_right(deaths, T[i])
    died = k < len(deaths) and deaths[k] <= T[i] + DEATH_S
    harmed = harmed or died
    censored = j >= len(ticks) or (j < len(ticks) and T[j - 1] < T[i] + OUT_S - 5 and not died)  # log ends / gap inside the window
    pick = sv.get("pick"); expl = bool(sv.get("explored"))
    byAct[pick]["acted"] += 1; byAct[pick]["harmed"] += harmed; byAct[pick]["explored"] += expl; byAct[pick]["motorOk"] += bool((t.get("result") or {}).get("ok"))
    acted.append({"ts": qk, "pick": pick, "explored": expl, "harmed": harmed, "censored": censored, "d": d, "health": t.get("health"), "situation": q.get("situation"), "keys": q.get("keys"), "probs": q.get("probs")})
    if censored:
        rep["censored"] += 1
        continue
    rep["harmed" if harmed else "unharmed"] += 1
    if harmed:
        continue
    fam = family(q)
    if fam in fams:
        rep["nearDuplicateDropped"] += 1
        continue
    fams.add(fam)
    rows.append({"id": f"sp1-{qk}", "ts": qk, "day": qk[:10], "mcDay": MCDAY if MCDAY is not None else (q.get("mcDay") or int(T[i] // 1200)), "job": q.get("job"), "situation": q.get("situation"),
                 "memories": q.get("memories", []), "keys": q.get("keys"), "acts": q.get("acts"), "label": pick,
                 "why": f"own choice ({'explored' if expl else 'top'}); unharmed {OUT_S:.0f} s with a hostile {d:.1f} blocks away", "source": "sp1-own-outcome",
                 "encounter": enc, "family": fam, "explored": expl})
os.makedirs(OUTD, exist_ok=True)
byday = collections.defaultdict(list)
for r in rows:
    byday[r["day"]].append(r)
for day, rs in byday.items():
    with open(os.path.join(OUTD, f"survival-rows-sp1-{TAG or day}.jsonl"), "w", encoding="utf8") as o:
        for r in rs:
            o.write(json.dumps(r) + "\n")
with open(os.path.join(OUTD, "sp1-acted.jsonl"), "w", encoding="utf8") as o:
    for r in acted:
        o.write(json.dumps(r) + "\n")
labels = collections.Counter(r["label"] for r in rows)
res = {"window": [FROM, TO], "range": RANGE, "outS": OUT_S, "deathS": DEATH_S, "counts": dict(rep), "encounters": enc, "rows": len(rows),
       "rowsByLabel": dict(labels), "rowsExplored": sum(r["explored"] for r in rows), "encountersWithRows": len({r["encounter"] for r in rows}),
       "outcomeByAct": {k: dict(v, harmRate=round(v["harmed"] / v["acted"], 3)) for k, v in byAct.items()},
       "sha": hashlib.sha256("".join(json.dumps(r, sort_keys=True) for r in rows).encode()).hexdigest()}
json.dump(res, open(os.path.join(OUTD, "sp1-labels-report.json"), "w"), indent=1)
print(json.dumps(res, indent=1))
