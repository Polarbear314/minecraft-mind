# Plan v1.17: the previously approved ONE-DAY Make feasibility report (window = the Make feasibility switch 2026-11-26
# 18:14:12Z + 24 h), as data. Run once by the coordinator at/after 2026-11-27 18:14:12Z.
#   python makeDay.py FROM UNTIL OUT.json
# Read-only on logs/. Reports Make's proposals, arbitration (who took the body when Make picked an act), executions,
# their effects, the physical opportunity (wood carried, real sky), and Make's chronological rows (the dream's rows).
# It computes NO Survival outcome (deaths, traps, rescues): those belong to the frozen v1.15 test and are not read here.
import json, glob, collections, sys, os, re
FROM, UNTIL, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
M = os.environ.get('MINDBOT_ROOT', 'C:/Users/hrisch/Documents/minecraft-mind')
L = os.path.join(M, 'logs')
days = sorted({FROM[:10], UNTIL[:10]})


def lines(prefix):
    for d in days:
        f = os.path.join(L, f'{prefix}-{d}.jsonl')
        if not os.path.exists(f):
            continue
        for l in open(f, encoding='utf-8'):
            try:
                x = json.loads(l)
            except Exception:
                continue
            if FROM <= x.get('ts', '') < UNTIL:
                yield x


Q = collections.Counter(); menu = collections.Counter(); prop = collections.Counter(); ties = 0
for q in lines('questions'):
    if q.get('layer') != 'make':
        continue
    Q['asked'] += 1
    nk = [k for k in q.get('keys', []) if k != 'nothing']
    menu[len(nk)] += 1
    p = q.get('probs') or {}
    if p:
        top = max(p.values())
        if sum(1 for v in p.values() if v == top) > 1:
            ties += 1
        pk = max(q['keys'], key=lambda k: (p.get(k, -1), -q['keys'].index(k)))
        prop['nothing' if pk == 'nothing' else pk.split(' ')[0]] += 1
T = collections.Counter(); over = collections.Counter(); res = collections.Counter(); why = collections.Counter(); eff = collections.Counter()
opp = collections.Counter(); hourly = collections.defaultdict(collections.Counter)
WOOD = re.compile(r'(_log|_planks|_wood)\b')
for t in lines('ticks'):
    T['ticks'] += 1
    a = t.get('action') or {}; sh = (a.get('shadow') or {}).get('make') or {}
    aff = t.get('aff') or {}; inv = str(t.get('inv') or '')
    opp['real sky overhead (aff.sky)'] += bool(aff.get('sky')); opp['wood carried'] += bool(WOOD.search(inv))
    hourly[t['ts'][:13]]['ticks'] += 1
    pk = sh.get('pick')
    if pk is not None:
        T['ticks with a Make pick'] += 1
        if pk != 'nothing':
            T['Make pick = act'] += 1
            hourly[t['ts'][:13]]['make picked act'] += 1
            if a.get('layer') == 'make':
                T['executed by Make'] += 1
            else:
                over[a.get('layer') or 'none'] += 1
    if a.get('layer') == 'make':
        T['make-layer ticks'] += 1
        hourly[t['ts'][:13]]['make acted'] += 1
        r = t.get('result') or {}
        k = f"{a.get('type')} {a.get('item') or a.get('at') or ''}".strip()
        res[('ok ' if r.get('ok') else 'failed ' if r else 'no result ') + k] += 1
        if r and not r.get('ok'):
            why[str(r.get('reason'))[:60]] += 1
        for f in ('placed', 'usedTable', 'made', 'item'):
            if r.get(f):
                eff[f] += 1
rows = {}
for f in sorted(glob.glob(os.path.join(L, 'layers', 'dream', 'rows', 'make-rows-experience-*.jsonl'))):
    byday = collections.Counter(int(json.loads(l).get('mcDay', -1)) for l in open(f, encoding='utf-8') if l.strip())
    rows[os.path.basename(f)] = {'rows': sum(byday.values()), 'byMcDay': dict(sorted(byday.items()))}
last = None
try:
    last = json.load(open(os.path.join(L, 'layers', 'dream', 'last-dream.json'), encoding='utf-8'))
except Exception:
    pass
out = {'window': [FROM, UNTIL], 'questions': dict(Q), 'menuNonNothingOptions': dict(sorted(menu.items())), 'argmaxProposal': dict(prop),
       'exactTopTies': ties, 'ticks': dict(T), 'makeActOverriddenBy': dict(over.most_common()), 'makeResults': dict(res.most_common()),
       'failureReasons': dict(why.most_common(10)), 'effects': dict(eff), 'opportunity': {k: [v, round(v / max(1, T['ticks']), 4)] for k, v in opp.items()},
       'hourly': {h: dict(c) for h, c in sorted(hourly.items())}, 'makeRowsChronological': rows,
       'lastDreamMakePlan': (((last or {}).get('layers') or {}).get('make') or {}).get('plan') if isinstance(last, dict) else None,
       'note': 'data only; no Survival outcome read; the trainable split is decided by the dream runner (Make needs 30 new + 30 held rows)'}
json.dump(out, open(OUT, 'w', encoding='utf-8'), indent=1)
print(json.dumps({k: out[k] for k in ('questions', 'ticks', 'makeActOverriddenBy')}))
