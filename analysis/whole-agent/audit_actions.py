"""Action-ownership audit (read-only). Usage: python audit_actions.py <logs dir> <out json> [since ISO UTC]
Who chose each live action, which model layers spoke (shadow), when a model's proposal was
outranked, execution results per chooser, deaths and the choosers just before them."""
import json, sys, glob, os, collections
logs, out = sys.argv[1], sys.argv[2]
since = sys.argv[3] if len(sys.argv) > 3 else ''
C = collections.Counter
def chooser(a):
    if a.get('source') == 'plan': return 'make-plan (Claude-written vault plan)'
    lay = a.get('layer')
    if a.get('learned'): return f'{lay} MODEL (learned weights)'
    return f'{lay} hand-written'
days = {}
deaths = []
for f in sorted(glob.glob(os.path.join(logs, 'ticks-*.jsonl'))):
    day = os.path.basename(f)[6:16]
    d = days.setdefault(day, dict(ticks=0, chooser=C(), model_spoke=C(), model_agree=C(), model_outranked=C(),
                                   model_gone=C(), model_explored=C(), result=collections.defaultdict(C), deaths=0, death_ctx=C()))
    recent = collections.deque(maxlen=20)
    for line in open(f, encoding='utf8'):
        try: r = json.loads(line)
        except Exception: continue
        if r.get('ts', '') < since: continue
        if r.get('event') == 'death':
            d['deaths'] += 1
            ctx = C(chooser(x) for x in recent)
            for k, v in ctx.items(): d['death_ctx'][k] += v
            deaths.append(dict(ts=r['ts'], night=r.get('night'), last20=dict(ctx), last=recent[-1] if recent else None))
            continue
        a = r.get('action')
        if not a: continue
        d['ticks'] += 1
        ch = chooser(a); d['chooser'][ch] += 1
        recent.append(a)
        res = r.get('result')
        d['result'][ch]['none' if res is None else ('ok' if res.get('ok') else 'fail')] += 1
        for name, s in (a.get('shadow') or {}).items():
            if name in ('forage', 'wander'): continue  # old linear stage-4 shadows, never act
            d['model_spoke'][name] += 1
            if s.get('pick') == s.get('hand'): d['model_agree'][name] += 1
            if s.get('gone'): d['model_gone'][name] += 1
            if s.get('explored'): d['model_explored'][name] += 1
            if name in (a.get('voices') or []) and a.get('layer') != name and not s.get('gone'):
                d['model_outranked'][name] += 1
summary = {}
for day, d in days.items():
    if not d['ticks']: continue
    n = d['ticks']
    summary[day] = dict(ticks=n, deaths=d['deaths'],
        chooser_share={k: round(v / n, 3) for k, v in d['chooser'].most_common()},
        chooser_n=dict(d['chooser']),
        model_spoke=dict(d['model_spoke']), model_agree_with_hand=dict(d['model_agree']),
        model_outranked_by_higher_layer=dict(d['model_outranked']), model_gone=dict(d['model_gone']),
        model_explored=dict(d['model_explored']),
        result_by_chooser={k: dict(v) for k, v in d['result'].items()},
        death_context_last20=dict(d['death_ctx']))
json.dump(dict(since=since, days=summary, deaths=deaths), open(out, 'w'), indent=1, default=str)
for day, s in summary.items():
    print(day, 'ticks', s['ticks'], 'deaths', s['deaths'])
    for k, v in s['chooser_share'].items(): print(f'   {v:6.3f} {k}')
    print('   model spoke', s['model_spoke'], 'agree', s['model_agree_with_hand'], 'outranked', s['model_outranked_by_higher_layer'])
