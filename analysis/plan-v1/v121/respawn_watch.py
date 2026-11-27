"""v1.21 ALERT-ONLY respawn-depth check. Reads logs only; never sends a command, never relocates, never teleports.

For every death after T it records the first full-health tick after the death (the respawn: the server places the
body directly, so this is the placed position; the live agent does not log the raw position packet) and the tick
~10 s later (grounded), with the agent's own open-sky flag, and compares them with the expected spawn.
ALERT when the respawn is off the spawn column, below the spawn surface by >= 2, or without open sky.
  python respawn_watch.py once|loop [--until ISO]
Writes logs/respawn-watch-v121.jsonl (one line per respawn) and logs/respawn-watch-v121.log (ALERT lines).
"""
import datetime as dt
import glob
import json
import os
import sys
import time

LOGS = r"C:\Users\hrisch\Documents\minecraft-mind\logs"
T = "2026-11-27T16:30:00Z"
SPAWN = (-171.5, 67.0, 618.5)
OUT = os.path.join(LOGS, "respawn-watch-v121.jsonl")
ALERTS = os.path.join(LOGS, "respawn-watch-v121.log")


def jl(f):
    with open(f, encoding="utf8", errors="replace") as fh:
        for l in fh:
            try:
                yield json.loads(l)
            except Exception:
                pass


def check():
    deaths = sorted(d["ts"] for f in glob.glob(os.path.join(LOGS, "deaths-2026-*.jsonl")) for d in jl(f) if d.get("ts", "") >= T)
    done = {json.loads(l)["death"] for l in open(OUT, encoding="utf8")} if os.path.exists(OUT) else set()
    todo = [d for d in deaths if d not in done]
    if not todo:
        return 0
    files = sorted(glob.glob(os.path.join(LOGS, "ticks-*.jsonl")))[-2:]
    ticks = [t for f in files for t in jl(f) if t.get("pos") and t.get("ts", "") >= T]
    ticks.sort(key=lambda t: t["ts"])
    n = 0
    for d in todo:
        after = [t for t in ticks if t["ts"] > d]
        first = next((t for t in after if t.get("health") == 20), None)
        if not first:
            continue  # not respawned yet (or not logged yet): next pass
        t0 = dt.datetime.fromisoformat(first["ts"].replace("Z", "+00:00"))
        later = next((t for t in after if dt.datetime.fromisoformat(t["ts"].replace("Z", "+00:00")) >= t0 + dt.timedelta(seconds=10)), None)
        p = first["pos"]
        off = abs(p["x"] - SPAWN[0]) > 1.0 or abs(p["z"] - SPAWN[2]) > 1.0
        deep = p["y"] <= SPAWN[1] - 2
        sky = (first.get("aff") or {}).get("sky")
        rec = {"death": d, "respawnTick": first["ts"], "respawnPos": p, "sky": sky, "grounded10s": later and later["pos"],
               "groundedSky": later and (later.get("aff") or {}).get("sky"), "expected": SPAWN, "offColumn": off, "deep": deep}
        rec["alert"] = bool(off or deep or sky is False)
        with open(OUT, "a", encoding="utf8") as o:
            o.write(json.dumps(rec) + "\n")
        if rec["alert"]:
            with open(ALERTS, "a", encoding="utf8") as o:
                o.write(f"{dt.datetime.now(dt.timezone.utc).isoformat()} ALERT respawn after {d}: at ({p['x']},{p['y']},{p['z']}) sky={sky} "
                        f"offColumn={off} deep={deep}. Alert only: no automatic relocation; report to the plan owner.\n")
        n += 1
    return n


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "once"
    until = sys.argv[sys.argv.index("--until") + 1] if "--until" in sys.argv else "2026-11-28T22:00:00Z"
    if mode == "once":
        print(check())
    else:
        while dt.datetime.now(dt.timezone.utc).isoformat() < until.replace("Z", "+00:00"):
            try:
                check()
            except Exception as e:  # never die silently, never act
                with open(ALERTS, "a", encoding="utf8") as o:
                    o.write(f"{dt.datetime.now(dt.timezone.utc).isoformat()} watcher error: {e}\n")
            time.sleep(60)
