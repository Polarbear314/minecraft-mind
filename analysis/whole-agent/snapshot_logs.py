"""Copy ticks-/questions- logs into a scratch dir, keeping only lines with ts <= cutoff (read-only on the source).
Used to rebuild the experience labels exactly as a past label refresh saw them.
  python snapshot_logs.py <logs dir> <out dir> <cutoff ISO, e.g. 2026-11-23T22:50:00>"""
import os, sys, json, glob
src, dst, cut = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(os.path.join(src, 'ticks-*.jsonl')) + glob.glob(os.path.join(src, 'questions-*.jsonl'))):
    n = 0
    with open(f, encoding='utf8') as a, open(os.path.join(dst, os.path.basename(f)), 'w', encoding='utf8', newline='') as b:
        for line in a:
            try:
                ts = json.loads(line).get('ts', '')
            except Exception:
                continue  # a partial line (being written)
            if ts and ts[:len(cut)] <= cut:
                b.write(line if line.endswith('\n') else line + '\n'); n += 1
    print(os.path.basename(f), n)
