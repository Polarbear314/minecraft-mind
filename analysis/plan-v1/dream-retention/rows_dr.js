// DR: training rows for cycle 3 (PROTOCOL.md). CPU only, deterministic. Uses GD's frozen rows_gd.js functions unchanged (realRows,
// critic, dreamRows: same outcome y = harm + 20*death - 0.1*moved - 3*logsMined, same critic, same exact-fidelity rule for dream rows).
// Accumulated OWN experience of the lineage: GD col1 (p0) + GD col2 (d1) [read only from sandbox/gd-arr/runs, splits from GD's frozen
// splits.json] + DR col3 (d2, repaired body, snapshot collection) [sandbox/dr-arr/runs, splits from DR's splits.json].
// Dreams: GD d1 + d2 (pristine-field probes) + DR d3 (snapshot-rebuilt probes). Output sandbox/dr-arr/fit/c3/rows (one build only).
//   node rows_dr.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const G = require('../grounded-dream/rows_gd.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HERE = __dirname; const GDH = path.join(HERE, '..', 'grounded-dream');
const SPG = require('../grounded-dream/splits.json'); const SPD = require('./splits.json');
const RF = require('../fall-retention/rows_fall.js');
const qOf = (C, role, key, sit) => { const k = `${role}|${RF.classOf(key, sit)}`; return C.Q[k] ?? C.base[role] ?? 0; };
const OUT = path.join(M, 'sandbox', 'dr-arr', 'fit', 'c3', 'rows'); fs.mkdirSync(OUT, { recursive: true });
if (fs.existsSync(path.join(OUT, 'rows-report.json'))) throw new Error('rows for cycle 3 already built (one build per cycle)');
const real = { train: [], dev: [] }; const counts = {};
const sources = [
  { plan: 'col1', runs: path.join(M, 'sandbox', 'gd-arr', 'runs'), sp: SPG.col1 },
  { plan: 'col2', runs: path.join(M, 'sandbox', 'gd-arr', 'runs'), sp: SPG.col2 },
  { plan: 'col3', runs: path.join(M, 'sandbox', 'dr-arr', 'runs'), sp: SPD.col3 },
];
for (const { plan, runs, sp } of sources) {
  for (const [split, ids] of Object.entries(sp)) for (const seed of ids) {
    const dir = path.join(runs, plan, `${plan}-T-${seed}-P`); if (!fs.existsSync(path.join(dir, 'episode.json'))) { counts[`${plan}:${split}:absent`] = (counts[`${plan}:${split}:absent`] || 0) + 1; continue; }
    const r = G.realRows(dir, split); real[split].push(...r.rows); counts[`${plan}:${split}:episodes`] = (counts[`${plan}:${split}:episodes`] || 0) + 1;
    for (const [kk, v] of Object.entries(r.cnt || {})) counts[`${plan}:${kk}`] = (counts[`${plan}:${kk}`] || 0) + v;
  }
}
const C = G.critic(real.train);
for (const r of [...real.train, ...real.dev]) r.value = r.q.keys.map((key) => qOf(C, r.role, key, r.q.situation));
const dreams = [
  { planFile: path.join(GDH, 'plans', 'dream-d1.json'), probesFile: path.join(M, 'sandbox', 'gd-arr', 'dreams', 'd1', 'probes.jsonl') },
  { planFile: path.join(GDH, 'plans', 'dream-d2.json'), probesFile: path.join(M, 'sandbox', 'gd-arr', 'dreams', 'd2', 'probes.jsonl') },
  { planFile: path.join(HERE, 'plans', 'dream-d3.json'), probesFile: path.join(M, 'sandbox', 'dr-arr', 'dreams', 'd3', 'probes.jsonl') },
].filter((d) => fs.existsSync(d.planFile) && fs.existsSync(d.probesFile));
const D = G.dreamRows(dreams, C);
const perDream = dreams.map((d) => ({ plan: path.basename(d.planFile), ...G.dreamRows([d], C).fidelity, rows: G.dreamRows([d], C).rows.length }));
const w = (f, rows) => fs.writeFileSync(path.join(OUT, f), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
w('real-train.jsonl', real.train); w('real-dev.jsonl', real.dev); w('dream.jsonl', D.rows);
const byRole = (rows) => rows.reduce((m, r) => { m[r.role] = (m[r.role] || 0) + 1; return m; }, {});
const rep = { cycle: 3, rule: G.R, counts, real: { train: real.train.length, dev: real.dev.length, trainByRole: byRole(real.train), devByRole: byRole(real.dev) }, critic: C,
  dream: { rows: D.rows.length, byRole: byRole(D.rows), fidelity: D.fidelity, perDream },
  sha: crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, 'real-train.jsonl'))).update(fs.readFileSync(path.join(OUT, 'dream.jsonl'))).digest('hex') };
fs.writeFileSync(path.join(OUT, 'rows-report.json'), JSON.stringify(rep, null, 1)); console.log(JSON.stringify({ real: rep.real, dream: { rows: rep.dream.rows, perDream } }));
