# v1.13 D: Make opportunity / authority / label audit (CPU, read-only). Window: Stage 1 switch 2026-11-25T08:17Z -> CUT.
import json,glob,collections,sys
CUT=sys.argv[1]; LO='2026-11-25T08:17:00Z'
L='C:/Users/hrisch/Documents/minecraft-mind/logs/'
Q=collections.Counter(); opp=collections.Counter(); qpick=collections.Counter()
for f in sorted(glob.glob(L+'questions-2026-11-2[56].jsonl')):
  for l in open(f,encoding='utf-8'):
    try:q=json.loads(l)
    except:continue
    if q.get('layer')!='make' or not(LO<=q['ts']<CUT): continue
    Q['asked']+=1
    nk=[k for k in q['keys'] if k!='nothing']
    Q['with craft/place option']+=bool(nk); opp[len(nk)]+=1
    p=q.get('probs') or {}
    if p:
      pk=max(p,key=p.get); qpick[pk.split(' ')[0] if pk!='nothing' else 'nothing']+=1
      Q['model proposes act (argmax != nothing)']+= pk!='nothing'
T=collections.Counter(); win=collections.Counter(); res=collections.Counter(); who=collections.Counter()
for f in sorted(glob.glob(L+'ticks-2026-11-2[56].jsonl')):
  for l in open(f,encoding='utf-8'):
    try:t=json.loads(l)
    except:continue
    if not(LO<=t.get('ts','')<CUT): continue
    T['ticks']+=1
    a=t.get('action') or {}; sh=(a.get('shadow') or {}).get('make') or {}
    pk=sh.get('pick')
    if pk is not None:
      T['ticks with a Make pick']+=1
      if pk!='nothing':
        T['Make pick = act']+=1
        if a.get('layer')=='make': win['executed by Make']+=1
        else: who[a.get('layer')]+=1
    if a.get('layer')=='make':
      T['make-layer ticks']+=1; T['model-learned make' if a.get('learned')=='make' else 'hand make']+=1
      r=t.get('result') or {}
      res['ok' if r.get('ok') else ('failed' if r else 'no result')]+=1
      if r.get('usedTable'): res['usedTable']+=1
      if r.get('placed'): res['placed']+=1
print('QUESTIONS',dict(Q)); print('menu size (non-nothing options)',dict(sorted(opp.items()))); print('argmax pick type',dict(qpick))
print('TICKS',dict(T)); print('Make act picks executed',dict(win),'overridden by',dict(who.most_common())); print('make results',dict(res))
