# PR post-hoc descriptive diagnosis (read-only, CPU, AFTER scoring; never used to fit or select): Survival's hand-over (argmax "nothing",
# and mean p(nothing)) split by whether wood was in view and how near, per arm, T+V.   python diag_syield.py <runs> <out.json>
import json, sys, os, glob, re, collections as C
R, OUT = sys.argv[1], sys.argv[2]; agg = C.defaultdict(C.Counter)
for d in sorted(glob.glob(os.path.join(R, '*'))):
    p = os.path.basename(d).split('-'); fam, arm = p[1], p[-1]
    if fam == 'Z': continue
    a = agg[arm]
    for f in glob.glob(os.path.join(d, 'logs', 'questions-*.jsonl')):
        for l in open(f, encoding='utf8'):
            try: q = json.loads(l)
            except Exception: continue
            if q.get('layer') != 'survival': continue
            m = re.search(r'Nearest wood: \S+ \S+ (\d+) blocks', q.get('situation') or '')
            b = 'none' if not m else ('near' if int(m.group(1)) <= 4 else 'far')
            pr = q.get('probs') or {}; top = max(pr, key=pr.get) if pr else None
            a[f'{b}_n'] += 1; a[f'{b}_pnothing'] += pr.get('nothing', 0); a[f'{b}_argmaxNothing'] += (top == 'nothing')
out = {}
for k in sorted(agg):
    a = agg[k]; out[k] = {b: {'n': a[f'{b}_n'], 'meanPnothing': round(a[f'{b}_pnothing'] / max(1, a[f'{b}_n']), 3), 'argmaxNothing': a[f'{b}_argmaxNothing']} for b in ['none', 'far', 'near']}
    print(k, out[k])
json.dump(out, open(OUT, 'w'), indent=1)
