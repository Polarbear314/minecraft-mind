# v1.12 relabel audit: Survival rows per answer and kind, old (margin) vs new (positive) better-rule.
import json,glob,collections,sys
def load(d):
  C=collections.Counter(); K=collections.Counter(); S=collections.Counter()
  for f in sorted(glob.glob(f'{d}/survival-rows-experience-*.jsonl')):
    for l in open(f,encoding='utf-8'):
      r=json.loads(l); a=r.get('label'); k=r.get('kind')
      sky='sky' if 'Open sky above' in str(r.get('situation')) else 'nosky'
      C[a]+=1; K[(a,k)]+=1; S[(a,sky)]+=1
  return C,K,S
o=load('rows-margin'); n=load('rows-positive')
print('total rows', sum(o[0].values()), '->', sum(n[0].values()))
acts=sorted(set(o[0])|set(n[0]), key=lambda a:-o[0][a])
print('%-15s %7s %7s | better old->new | fine old->new | nosky old->new'%('answer','old','new'))
for a in acts:
  print('%-15s %7d %7d | %5d -> %5d | %5d -> %5d | %5d -> %5d'%(a,o[0][a],n[0][a],o[1][(a,'better')],n[1][(a,'better')],o[1][(a,'fine')],n[1][(a,'fine')],o[2][(a,'nosky')],n[2][(a,'nosky')]))
