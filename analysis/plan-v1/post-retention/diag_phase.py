# PR diagnosis D-C (read-only): zombie episodes split into approach phase (start -> first hostile within 6) and contact phase (-> death/end).
# survival seconds taken from the scored episode record. usage: python diag_phase.py <runs> <SCORE json> <out>
import json, sys, os, glob, statistics as S
R, SC, OUT = sys.argv[1:4]; sc = {e['id']: e for e in json.load(open(SC))['episodes']}; rows = {}
for d in sorted(glob.glob(os.path.join(R, '*-Z-*'))):
    nm = os.path.basename(d); n = nm.split('-'); e = sc.get(nm)
    if not e or e.get('surviveS') is None: continue
    ts = []
    for f in glob.glob(os.path.join(d, 'logs', 'ticks-*.jsonl')):
        for l in open(f, encoding='utf8'):
            try: ts.append(json.loads(l))
            except Exception: pass
    ts.sort(key=lambda t: t['ts'])
    if not ts: continue
    from datetime import datetime as D
    t0 = D.fromisoformat(ts[0]['ts'].replace('Z', '+00:00')); first = None; minD = []
    for t in ts:
        h = [x['d'] for x in (t.get('hostiles') or []) if x.get('d') is not None]
        if h: minD.append(min(h))
        if h and min(h) <= 6 and first is None: first = (D.fromisoformat(t['ts'].replace('Z', '+00:00')) - t0).total_seconds()
    keys = {}
    for t in ts[:6]:
        pv = (t.get('action') or {}).get('prov') or {}; k = f"{pv.get('role')}:{pv.get('key')}"; keys[k] = keys.get(k, 0) + 1
    rows[(n[2], n[-1])] = {'surv': e['surviveS'], 'firstThreatS': first, 'startMinD': minD[0] if minD else None, 'first6': keys}
out = {}
for a in sorted({a for _, a in rows}):
    r = [v for (s, b), v in rows.items() if b == a]; f = [v['firstThreatS'] for v in r if v['firstThreatS'] is not None]
    out[a] = {'n': len(r), 'surv': round(S.mean(v['surv'] for v in r), 1), 'firstThreatS': round(S.mean(f), 1) if f else None, 'contactS': round(S.mean(v['surv'] - v['firstThreatS'] for v in r if v['firstThreatS'] is not None), 1), 'startMinD': round(S.mean(v['startMinD'] for v in r if v['startMinD']), 1)}
    c = {}
    for v in r:
        for k, x in v['first6'].items(): c[k] = c.get(k, 0) + x
    out[a]['first6ticks'] = dict(sorted(c.items(), key=lambda z: -z[1])[:6])
json.dump({'perArm': out, 'perEpisode': {f'{s}-{a}': v for (s, a), v in rows.items()}}, open(OUT, 'w'), indent=1)
for a, v in out.items(): print(a, v)
