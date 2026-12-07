// Read-only: among fall-field walks whose chosen line was sensed SAFE, harm rate by whether a perpendicular/rear direction
// had a harmful drop (>=4) within 1 block at tick time (edge-adjacent walk). Uses walks.jsonl + tick sensors.
'use strict'; const fs=require('fs'),path=require('path');
const RUNS='C:/Users/hrisch/Documents/minecraft-mind/sandbox/so-arr/runs';
const W=fs.readFileSync(path.join(__dirname,'walks.jsonl'),'utf8').trim().split('\n').map(JSON.parse).filter(w=>['A','U','C'].includes(w.fam)&&w.sensedHarmQ===0&&w.realHarm!=null);
const cache={}; const ticksOf=(w)=>{ if(cache[w.id]) return cache[w.id]; const d=path.join(RUNS,w.plan,w.id,'logs'); const f=fs.readdirSync(d).filter(x=>x.startsWith('ticks')); return cache[w.id]=new Map(f.flatMap(x=>fs.readFileSync(path.join(d,x),'utf8').trim().split('\n').map(JSON.parse)).map(t=>[t.ts,t])); };
const perp={north:['east','west'],south:['east','west'],east:['north','south'],west:['north','south']};
const back={north:'south',south:'north',east:'west',west:'east'};
const g={edge1:{n:0,harm:0,hp:0},edge2:{n:0,harm:0,hp:0},none:{n:0,harm:0,hp:0}}; const byArm={};
for(const w of W){ const t=ticksOf(w).get(w.ts); const G=((t||{}).aff||{}).ground; if(!G) continue;
  const side=perp[w.dir].map(d=>G[d]).filter(Boolean); const hz=(x,k)=>x&&x.fall>=4&&!x.water&&x.fallAt!=null&&x.fallAt<=k;
  const k = side.some(x=>hz(x,1)) ? 'edge1' : side.some(x=>hz(x,2))||hz(G[back[w.dir]],1) ? 'edge2' : 'none';
  g[k].n++; if(w.realHarm>0){g[k].harm++; g[k].hp+=w.realHarm;}
  const b=byArm[w.arm+'|'+k]||(byArm[w.arm+'|'+k]={n:0,harm:0}); b.n++; if(w.realHarm>0) b.harm++; }
for(const k in g) g[k].rate=+(g[k].harm/g[k].n).toFixed(3);
const out={desc:'sensed-safe chosen walks in A/U/C; edge1 = a side direction had a >=4 drop at 1 block; edge2 = side at 2 or rear at 1',groups:g,byArm};
fs.writeFileSync(path.join(__dirname,'edge.json'),JSON.stringify(out,null,1)); console.log(JSON.stringify(out,null,1));
