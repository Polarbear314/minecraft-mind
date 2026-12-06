# PR diagnosis D-D (read-only): under threat (hostile <= 6), the share of Survival walk ticks whose body actually moved >= 1 block by the next tick,
# and the mean step length; per arm, paired by seed. usage: python diag_moved.py <runs> <out>
import json, sys, os, glob, math, statistics as S
R, OUT = sys.argv[1:3]; ep = {}
for d in sorted(glob.glob(os.path.join(R, '*-Z-*'))):
    n = os.path.basename(d).split('-'); ts = []
    for f in glob.glob(os.path.join(d, 'logs', 'ticks-*.jsonl')):
        for l in open(f, encoding='utf8'):
            try: ts.append(json.loads(l))
            except Exception: pass
    ts.sort(key=lambda t: t['ts']); mv = []; steps = []
    for a, b in zip(ts, ts[1:]):
        h = [x['d'] for x in (a.get('hostiles') or []) if x.get('d') is not None]
        pv = (a.get('action') or {}).get('prov') or {}
        if not h or min(h) > 6 or pv.get('role') != 'survival' or not str(pv.get('key', '')).startswith('walk'): continue
        if not a.get('pos') or not b.get('pos'): continue
        dd = math.hypot(b['pos']['x'] - a['pos']['x'], b['pos']['z'] - a['pos']['z']); steps.append(dd); mv.append(dd >= 1)
    if mv: ep[(n[2], n[-1])] = {'n': len(mv), 'moved': sum(mv) / len(mv), 'step': S.mean(steps), 'fails': sum(1 for t in ts if (t.get('result') or {}).get('ok') is False)}
out = {}
for a in sorted({a for _, a in ep}):
    v = [x for (s, b), x in ep.items() if b == a]; out[a] = {'episodes': len(v), 'moved': round(S.mean(x['moved'] for x in v), 3), 'step': round(S.mean(x['step'] for x in v), 2), 'failsPerEp': round(S.mean(x['fails'] for x in v), 1)}
for X, Y in [('D2', 'B'), ('D1', 'B'), ('B', 'A')]:
    p = [ep[(s, X)]['step'] - ep[(s, Y)]['step'] for (s, a) in ep if a == X and (s, Y) in ep]; out[f'{X}-{Y} step'] = {'n': len(p), 'mean': round(S.mean(p), 2), 'pos': sum(x > 0 for x in p)}
json.dump(out, open(OUT, 'w'), indent=1); print(json.dumps(out, indent=0))
