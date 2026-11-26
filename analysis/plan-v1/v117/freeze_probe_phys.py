# v1.17 C: PROBE-PHYS-v117, the physically grounded replacement for the v1.12 sky/underground probe bins
# (analysis/plan-v1/v117/PROBE-PHYS-v117.md). Frozen rule, written and run BEFORE any candidate score is read.
# The v1.12 files (probe-sky.jsonl / probe-underground.jsonl) and their recorded results are kept unchanged.
#
# Inclusion (identical to v1.12 freeze_probe.py): logs/questions-2026-11-26.jsonl, layer survival,
#   2026-11-26T13:18:42.309Z <= ts < 2026-11-26T15:45:00Z, "dig below" on the menu, unique by (situation, keys).
# Ground truth (new): the body's logged 24-block sky scan `aff.sky` on the tick the question was built from = the
#   latest tick at or before the question's ts, no more than 3 s earlier. Alignment check: that tick's `aff.roof` must
#   agree with the words shown (the v1 words say "Open sky above" exactly when roof is false); otherwise UNKNOWN.
#   No tick, no aff.sky, or a failed alignment -> UNKNOWN (kept out of both bins, counted; never guessed from text).
# Bins: "covered-phys" (aff.sky false) and "open-phys" (aff.sky true). Caps and shuffle as v1.12: seed 112,
#   covered 300, open 200, each then sorted by ts. Outputs in this folder; sha256 printed and recorded.
import json, random, hashlib, bisect, os
M = 'C:/Users/hrisch/Documents/minecraft-mind'
LO, HI = '2026-11-26T13:18:42.309Z', '2026-11-26T15:45:00Z'
HERE = os.path.dirname(os.path.abspath(__file__))
ticks = []
for l in open(f'{M}/logs/ticks-2026-11-26.jsonl', encoding='utf-8'):
    try:
        t = json.loads(l)
    except Exception:
        continue
    if '2026-11-26T13:18' <= t.get('ts', '') < HI and t.get('aff'):
        ticks.append(t)
ticks.sort(key=lambda t: t['ts'])
tts = [t['ts'] for t in ticks]


def ms(s):
    from datetime import datetime
    return datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp() * 1000


seen = set(); C = []; O = []; unknown = {'no tick within 3 s': 0, 'no aff.sky': 0, 'roof disagrees with words': 0}
words = {'covered-phys': {'said open': 0, 'said roof': 0}, 'open-phys': {'said open': 0, 'said roof': 0}}
for l in open(f'{M}/logs/questions-2026-11-26.jsonl', encoding='utf-8'):
    try:
        q = json.loads(l)
    except Exception:
        continue
    if q.get('layer') != 'survival' or not (LO <= q['ts'] < HI) or 'dig below' not in q['keys']:
        continue
    k = (q['situation'], tuple(q['keys']))
    if k in seen:
        continue
    seen.add(k)
    i = bisect.bisect_right(tts, q['ts']) - 1
    if i < 0 or ms(q['ts']) - ms(tts[i]) > 3000:
        unknown['no tick within 3 s'] += 1; continue
    a = ticks[i]['aff']
    if 'sky' not in a:
        unknown['no aff.sky'] += 1; continue
    said_open = 'Open sky above' in q['situation']
    if said_open == bool(a.get('roof')) and not ('closed in on every side' in q['situation']):
        unknown['roof disagrees with words'] += 1; continue
    c = {'id': 'phys-' + q['ts'], 'ts': q['ts'], 'job': q['job'], 'situation': q['situation'], 'memories': q.get('memories') or [], 'keys': q['keys'], 'acts': q['acts'],
         'label': 'dig below', 'right': 'dig below', 'rightAny': None, 'mcDay': 0, 'physSky': bool(a['sky']), 'saidOpenSky': said_open, 'tickTs': tts[i]}
    b = 'open-phys' if a['sky'] else 'covered-phys'
    words[b]['said open' if said_open else 'said roof'] += 1
    (O if a['sky'] else C).append(c)
r = random.Random(112); r.shuffle(C); r.shuffle(O)
n_all = {'covered-phys': len(C), 'open-phys': len(O)}
C = sorted(C[:300], key=lambda c: c['ts']); O = sorted(O[:200], key=lambda c: c['ts'])
rec = {'rule': 'PROBE-PHYS-v117.md', 'inclusionUnique': len(seen), 'unknown': unknown, 'beforeCaps': n_all, 'wordsVsPhysics': words, 'sets': {}}
for name, cs in [('covered-phys', C), ('open-phys', O)]:
    for c in cs:
        c['set'] = name
    txt = '\n'.join(json.dumps(c) for c in cs) + '\n'
    open(os.path.join(HERE, f'probe-{name}.jsonl'), 'w', encoding='utf-8', newline='\n').write(txt)
    rec['sets'][name] = {'n': len(cs), 'sha256': hashlib.sha256(txt.encode()).hexdigest(), 'first': cs[0]['ts'] if cs else None, 'last': cs[-1]['ts'] if cs else None}
json.dump(rec, open(os.path.join(HERE, 'probe-phys-freeze.json'), 'w', encoding='utf-8'), indent=1)
print(json.dumps(rec, indent=1))
