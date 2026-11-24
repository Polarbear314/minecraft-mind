# Stall watcher (replaces watch_window.py after its STUCK bug, 18:43 UTC 11-24; read-only on the live logs).
#   python stall_watch.py [--logs <dir>] [--now <iso>] [--once] [--start <iso>] [--need 24]
# Every 5 min, from the tick log itself (tick timestamps, not this process's sampling clock):
#   STALE <min>      newest tick older than 20 min (creature or logger down)
#   STUCK <...>      every tick of the last 45 min within 2 blocks in x and z (needs >= 44 min of tick coverage)
#   STALL <...>      last 60 min within 6 blocks in x/z, inventory string unchanged, and >= 20 min of it daylight
#   READY <n>        V2-confirm: >= --need clock-hour blocks with a Survival shadow decision after --start
# Prints one line per check to stall-watch.log (full xyz, y range, day share, health/food, plan, last result) and
# exits with the alert line on stdout, so a background run notifies its owner. --once: one check, then exit 0.
# Earlier bug (watch_window.py): it kept samples <= 45 min old but required the oldest >= 44 min; with 300 s + drift
# sampling the 45-min sample was always just over 2,700 s, so the oldest kept one was 40 min old and STUCK never fired.
import json, os, sys, time, glob, datetime as dt

def arg(n, d=None):
    return sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d

LOGS = arg("logs", r"C:\Users\hrisch\Documents\minecraft-mind\logs")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), arg("out", "stall-watch.log"))
START = arg("start", "2026-11-24T07:45")
NEED = int(arg("need", 24))
blocks, offsets = set(), {}
def parse(s):
    d = dt.datetime.fromisoformat(s.replace("Z", "+00:00"))
    return d if d.tzinfo else d.replace(tzinfo=dt.timezone.utc)


def scan_blocks():
    for f in sorted(glob.glob(os.path.join(LOGS, "ticks-*.jsonl"))):
        if os.path.basename(f)[6:16] < START[:10]:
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
                if t.get("ts", "") >= START and ((t.get("action") or {}).get("shadow") or {}).get("survival"):
                    blocks.add(t["ts"][:13])


def recent_ticks(now, minutes=65):
    """Ticks in the last `minutes`, read from the end of the newest tick files."""
    lo = (now - dt.timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M:%S")
    hi = now.strftime("%Y-%m-%dT%H:%M:%S.999")
    out = []
    for f in sorted(glob.glob(os.path.join(LOGS, "ticks-*.jsonl")))[-2:]:
        with open(f, "rb") as fh:
            fh.seek(0, 2)
            n = fh.tell()
            fh.seek(max(0, n - 25_000_000))
            if n > 25_000_000:
                fh.readline()
            for line in fh:
                try:
                    t = json.loads(line)
                except Exception:
                    continue
                if lo <= t.get("ts", "") <= hi and t.get("pos"):
                    out.append(t)
    return sorted(out, key=lambda t: t["ts"])


def check(now):
    newest = max(glob.glob(os.path.join(LOGS, "ticks-*.jsonl")), key=os.path.getmtime)
    ticks = recent_ticks(now)
    last_ts = parse(ticks[-1]["ts"]) if ticks else None
    age = (now - last_ts).total_seconds() / 60 if last_ts else 1e9
    alert = None
    info = "no ticks"
    if ticks:
        t = ticks[-1]
        p = t["pos"]
        a = t.get("action") or {}
        r = t.get("result") or {}
        def win(m):
            lo = (now - dt.timedelta(minutes=m)).strftime("%Y-%m-%dT%H:%M:%S")
            return [x for x in ticks if x["ts"] >= lo]
        w45, w60 = win(45), win(60)
        span = lambda w: (parse(w[-1]["ts"]) - parse(w[0]["ts"])).total_seconds() / 60 if w else 0
        rng = lambda w, k: max(x["pos"][k] for x in w) - min(x["pos"][k] for x in w)
        day60 = sum(1 for x in w60 if x.get("isDay")) / max(1, len(w60))
        info = (f"xyz=({p['x']:.1f},{p['y']:.1f},{p['z']:.1f}) y60=[{min(x['pos']['y'] for x in w60):.0f},{max(x['pos']['y'] for x in w60):.0f}] "
                f"xz45=({rng(w45,'x'):.1f},{rng(w45,'z'):.1f}) xz60=({rng(w60,'x'):.1f},{rng(w60,'z'):.1f}) day60={day60:.2f} "
                f"hp={t.get('health')} food={t.get('food')} inv='{t.get('inv')}' src={a.get('source')} plan={a.get('plan')} "
                f"act={a.get('type')} res={r.get('ok')}:{(r.get('did') or '')[:30]}")
        if age > 20:
            alert = f"STALE {age:.0f}"
        elif span(w45) >= 44 and rng(w45, "x") <= 2 and rng(w45, "z") <= 2:
            alert = f"STUCK 45 at ({p['x']:.1f},{p['y']:.1f},{p['z']:.1f})"
        elif span(w60) >= 58 and rng(w60, "x") <= 6 and rng(w60, "z") <= 6 and len({x.get('inv') for x in w60}) == 1 and day60 * 60 >= 20:
            alert = f"STALL 60 at ({p['x']:.1f},{p['y']:.1f},{p['z']:.1f}) inv unchanged"
    else:
        alert = "STALE (no ticks in the last 65 min)"
    scan_blocks() if "--no-blocks" not in sys.argv else None
    line = f"{now:%Y-%m-%dT%H:%M}Z tickAge={age:.1f}m blocks={len(blocks)} {info}"
    with open(OUT, "a", encoding="utf8") as o:
        o.write(line + (f"  ALERT {alert}" if alert else "") + "\n")
    if not alert and "--no-blocks" not in sys.argv and len(blocks) >= NEED:
        alert = f"READY {len(blocks)}"
    return alert


if __name__ == "__main__":
    while True:
        now = parse(arg("now")) if arg("now") else dt.datetime.now(dt.timezone.utc)
        al = check(now)
        if al:
            print(al, flush=True)
            sys.exit(0)
        if "--once" in sys.argv:
            sys.exit(0)
        time.sleep(300)
