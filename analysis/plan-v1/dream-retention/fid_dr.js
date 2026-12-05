// DR: dream fidelity of a dream run (GD's exact rule: sensed ground words AND menu keys equal the original question's).  node fid_dr.js <dreamName>...
const fs = require('fs'); const path = require('path');
const gw = (s) => (String(s || '').match(/Ground around me: [^.]*\./) || [''])[0];
const sameKeys = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());
for (const n of process.argv.slice(2)) {
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', `dream-${n}.json`), 'utf8')); const st = Object.fromEntries(plan.states.map((s) => [s.sid, s]));
  const P = fs.readFileSync(path.join('C:/Users/hrisch/Documents/minecraft-mind/sandbox/dr-arr/dreams', n, 'probes.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const c = { probes: P.length, ok: 0, missing: 0, failed: 0, matched: 0, groundOk: 0, keysOk: 0 };
  for (const p of P) { if (p.status === 'failed') { c.failed += 1; continue; } if (p.status === 'missing') { c.missing += 1; } else c.ok += 1; const q0 = st[p.sid].q[p.layer]; if (!p.ack) continue; const g = gw(p.ack.ground) === gw(q0.situation); const k = sameKeys(p.ack.keys, q0.keys); c.groundOk += g; c.keysOk += k; if (p.status === 'ok' && g && k) c.matched += 1; }
  console.log(n, JSON.stringify(c), 'matched/ran', (c.matched / Math.max(1, c.ok + c.missing)).toFixed(2));
}
