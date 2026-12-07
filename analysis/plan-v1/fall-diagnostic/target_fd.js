// Read-only, no fit: would a critic class that includes the side-edge cue separate harm on the SO col split
// (train soa01-15, dev soa16-20; the same split as rows_so.js)? Compares the SO class (chosen-line ground only) with +side-edge.
'use strict'; const fs=require('fs'),path=require('path');
const RUNS='C:/Users/hrisch/Documents/minecraft-mind/sandbox/so-arr/runs';
const W=fs.readFileSync(path.join(__dirname,'walks.jsonl'),'utf8').trim().split('\n').map(JSON.parse).filter(w=>w.plan==='col'&&w.sensedHarmQ!=null&&w.realHarm!=null);
const cache={}; const T=(w)=>cache[w.id]||(cache[w.id]=new Map(fs.readdirSync(path.join(RUNS,'col',w.id,'logs')).filter(x=>x.startsWith('ticks')).flatMap(x=>fs.readFileSync(path.join(RUNS,'col',w.id,'logs',x),'utf8').trim().split('\n').map(JSON.parse)).map(t=>[t.ts,t])));
const perp={north:['east','west'],south:['east','west'],east:['north','south'],west:['north','south']};
const split=(id)=>{const n=+/soa(\d+)/.exec(id)[1];return n<=15?'train':'dev';};
const cls=(w)=>{ if(w.sensedHarmQ>0) return 'line_hazard'; const G=((T(w).get(w.ts)||{}).aff||{}).ground||{}; return perp[w.dir].some(d=>G[d]&&G[d].fall>=4&&!G[d].water&&G[d].fallAt===1)?'line_safe_side_edge':'line_safe_no_edge'; };
const r={}; for(const w of W){const k=split(w.id)+'|'+cls(w); const b=r[k]||(r[k]={n:0,harmN:0,hp:0}); b.n++; if(w.realHarm>0)b.harmN++; b.hp+=w.realHarm;}
for(const k in r){r[k].meanHP=+(r[k].hp/r[k].n).toFixed(2); r[k].rate=+(r[k].harmN/r[k].n).toFixed(3);}
fs.writeFileSync(path.join(__dirname,'target.json'),JSON.stringify(r,null,1)); console.log(JSON.stringify(r,null,1));
