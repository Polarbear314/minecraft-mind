# PR diagnosis D-B (read-only): on the zombie field, did Survival's walks under threat open distance from the nearest zombie?
# change in nearest-hostile distance from a walk tick to the next tick; per episode then paired by seed. usage: python diag_escape.py <runs> <out>
import json, sys, os, glob, statistics as S, collections as C
R, OUT = sys.argv[1], sys.argv[2]; ep = {}
for d in sorted(glob.glob(os.path.join(R, '*-Z-*'))):
    n = os.path.basename(d).split('-'); seed, arm = n[2], n[-1]; ts = []
    for f in glob.glob(os.path.join(d, 'logs', 'ticks-*.jsonl')):
        for l in open(f, encoding='utf8'):
            try: ts.append(json.loads(l))
            except Exception: pass
    ts.sort(key=lambda t: t['ts']); dl = []; keys = C.Counter()
    for a, b in zip(ts, ts[1:]):
        ha = [h['d'] for h in (a.get('hostiles') or []) if h.get('d') is not None]; hb = [h['d'] for h in (b.get('hostiles') or []) if h.get('d') is not None]
        if not ha or not hb or min(ha) > 6: continue
        pv = (a.get('action') or {}).get('prov') or {}
        if pv.get('role') != 'survival': continue
        keys[pv.get('key')] += 1; dl.append(min(hb) - min(ha))
    ep[(seed, arm)] = {'n': len(dl), 'meanDelta': round(S.mean(dl), 3) if dl else None, 'shareOpening': round(sum(x > 0 for x in dl) / len(dl), 3) if dl else None, 'keys': dict(keys)}
arms = sorted({a for _, a in ep}); out = {'perEpisode': {f'{s}-{a}': v for (s, a), v in ep.items()}, 'perArm': {}, 'paired': {}}
for a in arms:
    v = [x['meanDelta'] for (s, b), x in ep.items() if b == a and x['meanDelta'] is not None]; o = [x['shareOpening'] for (s, b), x in ep.items() if b == a and x['shareOpening'] is not None]
    out['perArm'][a] = {'episodes': len(v), 'meanDelta': round(S.mean(v), 3), 'shareOpening': round(S.mean(o), 3)}
for X, Y in [('D2', 'B'), ('D1', 'B'), ('D2', 'D1'), ('B', 'A'), ('D2', 'S')]:
    p = [ep[(s, X)]['meanDelta'] - ep[(s, Y)]['meanDelta'] for (s, a) in ep if a == X and (s, Y) in ep and ep[(s, X)]['meanDelta'] is not None and ep[(s, Y)]['meanDelta'] is not None]
    out['paired'][f'{X}-{Y}'] = {'n': len(p), 'mean': round(S.mean(p), 3) if p else None, 'pos': sum(x > 0 for x in p)}
json.dump(out, open(OUT, 'w'), indent=1); print(json.dumps(out['perArm'])); print(json.dumps(out['paired']))
