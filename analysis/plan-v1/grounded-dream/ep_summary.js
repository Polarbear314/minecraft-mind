// GD: quick descriptive summary of one episode dir (not a scorer).  node ep_summary.js <episodeDir>
const fs = require('fs'); const E = process.argv[2];
const rec = JSON.parse(fs.readFileSync(E + '/episode.json')); const L = E + '/logs';
const T = fs.readdirSync(L).filter((f) => /^ticks/.test(f)).flatMap((f) => fs.readFileSync(L + '/' + f, 'utf8').trim().split('\n').map(JSON.parse)).filter((t) => !t.event && t.ts >= rec.playStart && t.ts <= rec.playEnd);
const c = {}; for (const t of T) { const a = t.action || {}; const p = a.prov || {}; const k = (a.layer || '?') + ':' + (p.cat || '?') + ':' + a.type; c[k] = (c[k] || 0) + 1; }
const model = T.filter((t) => /^model_|^tie$/.test(((t.action || {}).prov || {}).cat || '')).length;
const gaps = []; for (let i = 1; i < T.length; i++) gaps.push(Date.parse(T[i].ts) - Date.parse(T[i - 1].ts));
const did = T.map((t) => (t.result && t.result.did) || '').filter((d) => /log|made|set/.test(d));
console.log(JSON.stringify({ status: rec.status, final: rec.final, ticks: T.length, modelShare: +(model / T.length).toFixed(3), meanTickMs: Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length), cats: c, wood: did.slice(0, 6) }, null, 1));
