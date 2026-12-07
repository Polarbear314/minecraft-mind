// Read-only: among edge-adjacent sensed-safe walks (side drop >=4 at 1 block), harm rate by previous action
// (opposite-direction walk = reversal; same direction; other/none) and by start offset from block centre on the lateral axis.
'use strict'; const fs=require('fs'),path=require('path');
const RUNS='C:/Users/hrisch/Documents/minecraft-mind/sandbox/so-arr/runs';
const W=fs.readFileSync(path.join(__dirname,'walks.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
const byEp={}; for(const w of W){(byEp[w.id]=byEp[w.id]||[]).push(w);}
const cache={}; const ticksOf=(w)=>{ if(cache[w.id]) return cache[w.id]; const d=path.join(RUNS,w.plan,w.id,'logs'); const f=fs.readdirSync(d).filter(x=>x.startsWith('ticks')); const T=f.flatMap(x=>fs.readFileSync(path.join(d,x),'utf8').trim().split('\n').map(JSON.parse)).sort((a,b)=>Date.parse(a.ts)-Date.parse(b.ts)); return cache[w.id]=T; };
const perp={north:['east','west'],south:['east','west'],east:['north','south'],west:['north','south']}; const opp={north:'south',south:'north',east:'west',west:'east'};
const g={}; const add=(k,h)=>{const b=g[k]||(g[k]={n:0,harm:0});b.n++;if(h)b.harm++;};
for(const w of W){ if(!['A','U','C'].includes(w.fam)||w.sensedHarmQ!==0||w.realHarm==null) continue;
  const T=ticksOf(w); const i=T.findIndex(t=>t.ts===w.ts); if(i<0) continue; const G=(T[i].aff||{}).ground; if(!G) continue;
  const side=perp[w.dir].find(d=>G[d]&&G[d].fall>=4&&!G[d].water&&G[d].fallAt===1); if(!side) continue;
  const prev=i>0?T[i-1]:null; const pd=prev&&prev.action&&prev.action.type==='walk'?((/^walk (\w+)/.exec((prev.action.prov||{}).key||'')||[])[1]||prev.action.dir):null;
  const rel=!pd?'prev_not_walk':pd===opp[w.dir]?'prev_reversal':pd===w.dir?'prev_same':pd===side?'prev_toward_edge':'prev_away_from_edge';
  add(rel,w.realHarm>0);
  const lat=['north','south'].includes(side)?T[i].pos.z:T[i].pos.x; const off=Math.abs((lat-Math.floor(lat))-0.5); add(off<0.15?'start_centred':'start_offcentre',w.realHarm>0);
}
for(const k in g) g[k].rate=+(g[k].harm/g[k].n).toFixed(3);
fs.writeFileSync(path.join(__dirname,'reversal.json'),JSON.stringify(g,null,1)); console.log(JSON.stringify(g,null,1));
