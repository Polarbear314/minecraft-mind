# v1.12 frozen Survival probe (built BEFORE any scoring). Source: logs/questions-2026-11-26.jsonl, layer survival,
# ts after the dream's data cutoff 2026-11-26T13:18:42.309Z (no arm trained on them), "dig below" on the menu.
# Unique by (situation, keys). Underground = no "Open sky above" in the situation. Fixed seed 112, caps 300/200.
import json,random,hashlib,sys
src=sys.argv[1]
seen=set(); U=[]; S=[]
for l in open(src,encoding='utf-8'):
  try:q=json.loads(l)
  except:continue
  if q.get('layer')!='survival' or q['ts']<'2026-11-26T13:18:42.309Z' or q['ts']>='2026-11-26T15:45:00Z': continue
  if 'dig below' not in q['keys']: continue
  k=(q['situation'],tuple(q['keys']))
  if k in seen: continue
  seen.add(k)
  c={'id':'probe-'+q['ts'],'ts':q['ts'],'job':q['job'],'situation':q['situation'],'memories':q.get('memories') or [],'keys':q['keys'],'acts':q['acts'],
     'label':'dig below','right':'dig below','rightAny':None,'mcDay':0}
  (S if 'Open sky above' in q['situation'] else U).append(c)
r=random.Random(112); r.shuffle(U); r.shuffle(S)
U=sorted(U[:300],key=lambda c:c['ts']); S=sorted(S[:200],key=lambda c:c['ts'])
for name,cs in [('underground',U),('sky',S)]:
  for c in cs: c['set']=name
  txt='\n'.join(json.dumps(c) for c in cs)+'\n'
  open(f'probe-{name}.jsonl','w',encoding='utf-8',newline='\n').write(txt)
  print(name,len(cs),'sha256',hashlib.sha256(txt.encode()).hexdigest()[:16], 'ts',cs[0]['ts'],'..',cs[-1]['ts'])
