// v1.15 development check of the ONE candidate (rate_spec.js) on existing data (all development evidence).
// node dev_check.js <tries.jsonl> --split ISO [--from ISO]
// Table and recommendations from tries before --split; outcomes of the recommended pairs on tries after it.
const fs = require('fs');
const S = require('./rate_spec');
const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const tries = fs.readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((e) => ({ ...e, q: { keys: e.keys } }));
const SPLIT = Date.parse(arg('split')); const TO = Date.parse(arg('to', '2100-01-01'));
const dev = tries.filter((e) => e.t < SPLIT); const val = tries.filter((e) => e.t >= SPLIT && e.t < TO);
const tab = S.table(dev);
const rows = dev.map((e) => ({ e, l: S.label(e, tab) })).filter((r) => r.l);
const cls = {}; for (const r of rows) cls[`${r.l.kind}:${r.l.label}`] = (cls[`${r.l.kind}:${r.l.label}`] || 0) + 1;
const recs = new Map(); for (const r of rows) if (r.l.kind === 'better') recs.set(`${r.l.lvl}|${r.l.g}|${r.l.A}|${r.l.B}`, r.l);
const pairs = [];
for (const r of recs.values()) {
  const inG = (e) => (r.lvl === 'fine' ? e.fine : e.coarse) === r.g;
  const sum = (xs) => xs.reduce((s, e) => { s.n++; s.X += e.L.obsMin; s.hard += +e.L.hard; s.trap += +e.L.trap; s.stuck += e.L.stuckMin; s.ate += e.L.ate; s.lives.add(e.life); return s; }, { n: 0, X: 0, hard: 0, trap: 0, stuck: 0, ate: 0, lives: new Set() });
  const a = sum(val.filter((e) => inG(e) && e.chose === r.A)); const b = sum(val.filter((e) => inG(e) && e.chose === r.B));
  const rr = (s) => ({ n: s.n, lives: s.lives.size, aliveH: +(s.X / 60).toFixed(2), hardPerH: s.X ? +(60 * s.hard / s.X).toFixed(2) : null, trapPerH: s.X ? +(60 * s.trap / s.X).toFixed(2) : null, stuckFrac: s.X ? +(s.stuck / s.X).toFixed(3) : null, eatPerH: s.X ? +(60 * s.ate / s.X).toFixed(1) : null });
  pairs.push({ pair: `${r.lvl} ${r.g} | ${r.A} -> ${r.B}`, A: rr(a), B: rr(b), eligible: a.n >= 5 && b.n >= 5 && a.X >= 30 && b.X >= 30 });
}
console.log(JSON.stringify({ dev: dev.length, later: val.length, rows: rows.length, classes: cls, recs: recs.size }, null, 0));
for (const p of pairs) console.log(JSON.stringify(p));
