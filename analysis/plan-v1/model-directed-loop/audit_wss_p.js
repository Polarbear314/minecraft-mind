const fs=require('fs');const dirs=process.argv.slice(2);const tot={};let N=0;
for(const d of dirs){const L=fs.readFileSync(d+'/logs/ticks-2026-12-01.jsonl','utf8').trim().split('\n').map(JSON.parse);
 const c={};const roleAct={};const types={};let night=0,enc=0,deaths=0,prevH=null,harm=0;const cells=new Set();
 for(const t of L){const a=t.action||{};const cat=(a.prov&&a.prov.cat)||'none';c[cat]=(c[cat]||0)+1;tot[cat]=(tot[cat]||0)+1;N++;
  const k=a.layer+':'+a.type;types[k]=(types[k]||0)+1;
  if(t.tod>=13000&&t.tod<=23000){night++;if(t.aff&&t.aff.enclosed)enc++;}
  if(prevH!=null&&t.health<prevH)harm+=prevH-t.health;prevH=t.health;if(t.pos)cells.add(Math.floor(t.pos.x)+','+Math.floor(t.pos.z));}
 const dl=(fs.existsSync(d+'/logs/deaths-2026-12-01.jsonl')?fs.readFileSync(d+'/logs/deaths-2026-12-01.jsonl','utf8'):'').trim().split('\n').filter(Boolean).length;
 console.log(d,L.length,JSON.stringify(c),'night',night,'enc',enc,'deaths',dl,'harm',harm,'cells',cells.size);
 console.log('  top', Object.entries(types).sort((a,b)=>b[1]-a[1]).slice(0,10).map(e=>e.join('=')).join(' '));}
console.log('POOLED',N,JSON.stringify(tot));
