const fs=require('fs'),path=require('path');
const R='C:/Users/hrisch/Documents/minecraft-mind/sandbox/goc/collect';
const jobs=fs.readdirSync(R).filter(d=>/^[tv]\d+-j\d$/.test(d));
const c={};const inc=(k,n=1)=>c[k]=(c[k]||0)+n;
const durPre=[];let ticksN=0;
for(const j of jobs){const d=path.join(R,j);
 for(const f of fs.readdirSync(d).filter(f=>/^gather-attempts/.test(f))) for(const l of fs.readFileSync(path.join(d,f),'utf8').split('\n')){if(!l.trim())continue;const a=JSON.parse(l);if(!a.episode)continue;
  const kind=a.type==='pickup'?'pickup':(a.target&&a.target.how&&a.target.how.startsWith('at:'))?'digside':'diglog';
  inc(`att|${a.prov}|${a.status}`);inc(`kind|${a.prov}|${kind}|${a.status}`);
  if(a.status==='preempted'){inc(`preBy|${a.prov}|${a.preemptedBy}`);durPre.push(a.preemptedAt);} }
 for(const f of fs.readdirSync(d).filter(f=>/^ticks/.test(f))) for(const l of fs.readFileSync(path.join(d,f),'utf8').split('\n')){if(!l.trim())continue;const t=JSON.parse(l);ticksN++;const a=t.action||{};
  inc(`win|${a.layer}|${a.type}`); if(a.layer==='survival') inc(`survFood|${t.food>=20?'full':'notfull'}|${a.type}`);}
}
durPre.sort((a,b)=>a-b);
console.log('ticks',ticksN,'preempt ms median',durPre[durPre.length>>1],'p25',durPre[durPre.length>>2]);
for(const k of Object.keys(c).sort()) console.log(k,c[k]);
