const fs=require('fs'),path=require('path');
const roots=['C:/Users/hrisch/Documents/minecraft-mind/sandbox/goc/collect','C:/Users/hrisch/Documents/minecraft-mind/sandbox/eatf/stage1','C:/Users/hrisch/Documents/minecraft-mind/sandbox/eatf/stage2'];
const c={};const inc=k=>c[k]=(c[k]||0)+1;
for(const R of roots){ if(!fs.existsSync(R))continue; const walk=d=>{for(const n of fs.readdirSync(d)){const p=path.join(d,n);const s=fs.statSync(p); if(s.isDirectory()){ if(!/world|vault/.test(n)) walk(p);} else if(/^gather-attempts/.test(n)) for(const l of fs.readFileSync(p,'utf8').split('\n')){if(!l.trim())continue;const a=JSON.parse(l); if(a.type!=='dig'||a.status==='preempted')continue;
 const nm=(a.brokenName||a.target&&a.target.name||'?').replace(/^minecraft:/,''); inc(`${R.split('/').pop()}|${nm}|${a.status}`);} }}; walk(R);}
for(const k of Object.keys(c).sort()) console.log(k,c[k]);
