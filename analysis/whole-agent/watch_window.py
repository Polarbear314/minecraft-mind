# Waits for the V2-confirm window (pre-declared 07:16 UTC 11-24) to hold >= 24 clock-hour blocks with Survival
# questions, while watching the real creature. Read-only. Exits with one line:
#   READY <blocks>        the window is big enough
#   STALE <minutes>       no tick written for 20 min (creature or logger down)
#   STUCK <minutes>       position within 2 blocks for 45 min while alive (possible trap; needs a look)
# Every check is appended to analysis/whole-agent/watch-window.log.
import json, os, sys, time, glob, datetime as dt
LOGS = r"C:\Users\hrisch\Documents\minecraft-mind\logs"
START = "2026-11-24T07:45"
NEED = 24
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "watch-window.log")
pos_hist = []  # (time, x, z)
blocks = set()
offsets = {}


def scan():
    last = None
    for f in sorted(glob.glob(os.path.join(LOGS, "ticks-2026-11-2*.jsonl"))):
        if f[-16:-6] < "2026-11-24":
            continue
        with open(f, "rb") as fh:
            fh.seek(offsets.get(f, 0))
            for line in fh:
                if not line.endswith(b"\n"):
                    break
                offsets[f] = offsets.get(f, 0) + len(line)
                try:
                    t = json.loads(line)
                except Exception:
                    continue
                last = t
                sh = ((t.get("action") or {}).get("shadow") or {}).get("survival")
                if t.get("ts", "") >= START and sh:
                    blocks.add(t["ts"][:13])
    return last


while True:
    t = scan()
    now = dt.datetime.now(dt.timezone.utc)
    if t:
        p = t.get("pos") or {}
        pos_hist.append((now, p.get("x"), p.get("z"), t.get("health")))
    last_ts = None
    newest = max(glob.glob(os.path.join(LOGS, "ticks-*.jsonl")), key=os.path.getmtime)
    age = (time.time() - os.path.getmtime(newest)) / 60
    with open(OUT, "a") as o:
        o.write(f"{now:%Y-%m-%dT%H:%M}Z blocks={len(blocks)} tickAgeMin={age:.1f} last={pos_hist[-1] if pos_hist else None}\n")
    if len(blocks) >= NEED:
        print(f"READY {len(blocks)}"); sys.exit(0)
    if age > 20:
        print(f"STALE {age:.0f}"); sys.exit(0)
    recent = [h for h in pos_hist if (now - h[0]).total_seconds() <= 45 * 60]
    if recent and (now - recent[0][0]).total_seconds() >= 44 * 60 and all(h[1] is not None for h in recent):
        xs = [h[1] for h in recent]; zs = [h[2] for h in recent]
        if max(xs) - min(xs) <= 2 and max(zs) - min(zs) <= 2:
            print(f"STUCK 45 at {xs[-1]:.0f},{zs[-1]:.0f}"); sys.exit(0)
    pos_hist[:] = recent
    time.sleep(300)
