# PR diagnosis D-A (read-only, CPU): per arm x family, which role acted, how Survival answered, and Gather under threat.
# Input: DR evalA run folders (already scored and reported; used for diagnosis only, never to fit or select a variant).
# usage: python diag_roles.py <runs dir> <out.json>
import json, sys, os, glob, collections as C
R, OUT = sys.argv[1], sys.argv[2]
agg = C.defaultdict(lambda: C.defaultdict(float))
for d in sorted(glob.glob(os.path.join(R, '*'))):
    name = os.path.basename(d); parts = name.split('-')
    if len(parts) < 4: continue
    fam, arm = parts[1], parts[-1]; k = f'{arm}:{fam}'; a = agg[k]; a['episodes'] += 1
    for f in glob.glob(os.path.join(d, 'logs', 'ticks-*.jsonl')):
        for line in open(f, encoding='utf8'):
            try: t = json.loads(line)
            except Exception: continue
            act = t.get('action') or {}; pv = act.get('prov') or {}; role = pv.get('role') or 'none'
            thr = any((h.get('d') or 99) <= 6 for h in (t.get('hostiles') or []))
            p = 'thr_' if thr else ''
            a[p + 'ticks'] += 1; a[p + 'role_' + role] += 1
            sv = (pv.get('roles') or {}).get('survival') or {}
            if sv.get('key'): a[p + 'sv_' + sv['key'].split(' ')[0]] += 1
            g = (pv.get('roles') or {}).get('gather') or {}
            if g.get('key') == 'dig log': a[p + 'g_proposes_log'] += 1
            if role == 'gather' and (t.get('result') or {}).get('ok'): a[p + 'gather_ok'] += 1
            if t.get('tookDamage'): a[p + 'damaged'] += 1
    for f in glob.glob(os.path.join(d, 'logs', 'questions-*.jsonl')):
        for line in open(f, encoding='utf8'):
            try: q = json.loads(line)
            except Exception: continue
            lay = q.get('layer'); pr = q.get('probs') or {}; wood = 'Nearest wood' in (q.get('situation') or '')
            a[f'q_{lay}'] += 1; a[f'q_{lay}_pnothing'] += pr.get('nothing', 0)
            if lay == 'gather' and wood: a['qg_wood'] += 1; a['qg_wood_pdig'] += pr.get('dig log', 0); a['qg_wood_argmax_dig'] += (max(pr, key=pr.get) == 'dig log') if pr else 0
            if lay == 'survival' and wood: a['qs_wood'] += 1; a['qs_wood_pnothing'] += pr.get('nothing', 0)
res = {}
for k, a in sorted(agg.items()):
    r = dict(a)
    for p in ('', 'thr_'):
        n = a[p + 'ticks'] or 1
        r[p + 'shares'] = {x[len(p):]: round(v / n, 3) for x, v in a.items() if x.startswith(p) and x != p + 'ticks' and (x[len(p):].startswith(('role_', 'sv_', 'g_', 'gather_', 'damaged')))}
    for lay in ('survival', 'gather'):
        if a[f'q_{lay}']: r[f'mean_pnothing_{lay}'] = round(a[f'q_{lay}_pnothing'] / a[f'q_{lay}'], 3)
    if a['qg_wood']: r['gather_wood_mean_pdig'] = round(a['qg_wood_pdig'] / a['qg_wood'], 3); r['gather_wood_argmax_dig'] = round(a['qg_wood_argmax_dig'] / a['qg_wood'], 3)
    if a['qs_wood']: r['survival_wood_mean_pnothing'] = round(a['qs_wood_pnothing'] / a['qs_wood'], 3)
    res[k] = r
json.dump(res, open(OUT, 'w'), indent=1)
for k, r in res.items():
    print(k, 'ep', int(r['episodes']), 'ticks', int(r.get('ticks', 0)), 'thr', int(r.get('thr_ticks', 0)), '| roles', {x: y for x, y in r['shares'].items() if x.startswith('role_')},
          '| thr roles', {x: y for x, y in r['thr_shares'].items() if x.startswith('role_')}, '| G wood pdig', r.get('gather_wood_mean_pdig'), 'argmax', r.get('gather_wood_argmax_dig'), '| S pnothing', r.get('mean_pnothing_survival'), 'S@wood', r.get('survival_wood_mean_pnothing'))
