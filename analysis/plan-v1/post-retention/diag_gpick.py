# PR post-hoc descriptive diagnosis (read-only, CPU, AFTER scoring; never used to fit or select): what Gather chose when it acted
# (T+V), Gather's proposal when wood was in view, and the distance to wood at those moments.   python diag_gpick.py <runs> <out.json>
import json, sys, os, glob, re, collections as C
R, OUT = sys.argv[1], sys.argv[2]; agg = C.defaultdict(C.Counter)
for d in sorted(glob.glob(os.path.join(R, '*'))):
    p = os.path.basename(d).split('-'); fam, arm = p[1], p[-1]
    if fam == 'Z': continue
    a = agg[arm]
    for f in glob.glob(os.path.join(d, 'logs', 'ticks-*.jsonl')):
        for l in open(f, encoding='utf8'):
            try: t = json.loads(l)
            except Exception: continue
            act = t.get('action') or {}; g = (act.get('shadow') or {}).get('gather') or {}
            if act.get('layer') == 'gather': a['exec:' + str(g.get('pick'))] += 1
    for f in glob.glob(os.path.join(d, 'logs', 'questions-*.jsonl')):
        for l in open(f, encoding='utf8'):
            try: q = json.loads(l)
            except Exception: continue
            if q.get('layer') != 'gather': continue
            m = re.search(r'Nearest wood: \S+ \S+ (\d+) blocks', q.get('situation') or '')
            if not m: a['q_nowood'] += 1; continue
            dist = int(m.group(1)); b = 'near' if dist <= 4 else 'far'; a[f'q_wood_{b}'] += 1
            pr = q.get('probs') or {}; top = max(pr, key=pr.get) if pr else None
            if top == 'dig log': a[f'q_wood_{b}_argmaxDig'] += 1
json.dump({k: dict(v) for k, v in agg.items()}, open(OUT, 'w'), indent=1)
for k in sorted(agg): print(k, dict(sorted(agg[k].items())))
