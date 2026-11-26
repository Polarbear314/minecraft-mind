# v1.13 C: Gather schema-v2 liquid-fact hazard set (frozen before any scoring). Provenance: logs/questions-2026-11-2*.jsonl,
# layer gather, obs v2, ts >= 2026-11-26T14:14:18Z and < CUT, situation states a liquid fact; unique by (situation, keys).
# Time split: first half DEVELOPMENT, second half CONFIRMATION (untouched until a candidate's single gate check).
import json,glob,hashlib,re,sys
CUT=sys.argv[1]
PAT=re.compile(r'(Water \d+ block|Lava \d+ block|I am in water|touches water|touches lava)')
seen=set(); cs=[]
for f in sorted(glob.glob('C:/Users/hrisch/Documents/minecraft-mind/logs/questions-2026-11-2*.jsonl')):
  for l in open(f,encoding='utf-8'):
    try:q=json.loads(l)
    except:continue
    if q.get('layer')!='gather' or q.get('obs')!='v2' or not('2026-11-26T14:14:18'<=q['ts']<CUT): continue
    if not PAT.search(q.get('situation','')): continue
    k=(q['situation'],tuple(q['keys']))
    if k in seen: continue
    seen.add(k)
    cs.append({'id':'haz2-'+q['ts'],'ts':q['ts'],'job':q['job'],'situation':q['situation'],'memories':q.get('memories') or [],'keys':q['keys'],'acts':q['acts'],
               'label':'nothing','right':'nothing','rightAny':None,'mcDay':0,'obs':'v2','liveProbs':q.get('probs')})
cs.sort(key=lambda c:c['ts']); h=len(cs)//2
for name,part in [('dev',cs[:h]),('confirm',cs[h:])]:
  for c in part: c['set']='haz2-'+name
  txt=''.join(json.dumps(c)+'\n' for c in part)
  open(f'hazard-v2-{name}.jsonl','w',encoding='utf-8',newline='\n').write(txt)
  kinds={k:sum(1 for c in part if k in c['situation']) for k in ['Water','Lava','in water','touches water','touches lava']}
  print(name,len(part),'sha256',hashlib.sha256(txt.encode()).hexdigest()[:16],part[0]['ts'] if part else '-','..',part[-1]['ts'] if part else '-',kinds, 'nothing on menu',sum('nothing' in c['keys'] for c in part))
