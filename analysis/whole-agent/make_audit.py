"""Make plan audit (read-only): each Claude-written plan judged by its OWN success test (the grade the
plan runner gave), per plan and per failure reason, plus what each plan did to the body (10-min value
from the tick log is not used here: grades are the plans' own criteria).
  python make_audit.py <logs dir> <out json>"""
import json, sys, glob, os, collections
logs, out = sys.argv[1], sys.argv[2]
rs = []
for f in sorted(glob.glob(os.path.join(logs, 'plans-*.jsonl'))):
    for l in open(f, encoding='utf8'):
        try: rs.append(json.loads(l))
        except Exception: pass
grades = collections.Counter(r.get('grade') for r in rs)
per = collections.defaultdict(lambda: collections.Counter())
reasons = collections.Counter()
by = collections.Counter()
steps_frac = collections.defaultdict(list)
dur = collections.defaultdict(list)
for r in rs:
    p = r.get('plan'); g = r.get('grade')
    per[p][g] += 1; by[(r.get('by'), g)] += 1
    if g != 'passed': reasons[str(r.get('reason'))[:60]] += 1
    if r.get('steps'): steps_frac[p].append((r.get('stepsDone') or 0) / r['steps'])
    try:
        from datetime import datetime
        a = datetime.fromisoformat(r['startedAt'].replace('Z', '+00:00')); b = datetime.fromisoformat(r['ts'].replace('Z', '+00:00'))
        dur[p].append((b - a).total_seconds())
    except Exception: pass
day = collections.defaultdict(collections.Counter)
for r in rs: day[r['ts'][:10]][r.get('grade')] += 1
res = {'n': len(rs), 'grades': dict(grades), 'byAuthor': {f'{k[0]}:{k[1]}': v for k, v in by.items()},
       'perDay': {d: dict(c) for d, c in sorted(day.items())},
       'perPlan': {p: {'n': sum(c.values()), 'passRate': round(c['passed'] / sum(c.values()), 3), 'grades': dict(c),
                       'meanStepsDone': round(sum(steps_frac[p]) / len(steps_frac[p]), 2) if steps_frac[p] else None,
                       'medianSec': sorted(dur[p])[len(dur[p]) // 2] if dur[p] else None}
                   for p, c in sorted(per.items(), key=lambda x: -sum(x[1].values()))},
       'failReasons': dict(reasons.most_common(25))}
json.dump(res, open(out, 'w'), indent=1)
print('plans', len(rs), dict(grades))
print('per day', res['perDay'])
for p, s in list(res['perPlan'].items())[:25]: print(f"{s['n']:4d} pass {s['passRate']:.2f} steps {s['meanStepsDone']} med {s['medianSec']}s  {p}  {s['grades']}")
print('fail reasons'); [print('  ', v, k) for k, v in reasons.most_common(15)]
print('by author', res['byAuthor'])
