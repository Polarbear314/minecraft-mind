// SO: training rows for the ONE Survival-only fall update (PROTOCOL.md section 5). CPU only, deterministic. One build only.   node rows_so.js
// Source: ONLY the parent p0's OWN Stage-2 collection (plan col: p0 sampling its own Survival distribution on fresh A mesas; Gather/Make OFF).
//   Split by seed (splits.json): train soa01-15, dev soa16-20. No dream rows, no imagined outcomes, no scripted labels.
// Real rows: GD's frozen realRows (rows_gd.js, unchanged): a tick at which Survival's own FRESH SAMPLED answer acted (or it chose 'nothing'),
//   outcome over the next 10 s from the server's ground truth (gt.jsonl: damage_taken, death, position):
//   y = harm + 20*death - 0.1*moved (- 3*logs, always 0 here: no trees, Gather off).
// Critic: GD's frozen critic: Q(survival, class) = mean y over TRAIN rows of that class when n >= 10, else the Survival mean;
//   class = rows_fall.classOf(key, situation) (walk:<sensed ground on that compass line>, stay, dig side, ...). An association from the
//   creature's own outcomes (confounded by state); it values existing menu options and never chooses.
// Output sandbox/so-arr/fit/c6/rows (real-train.jsonl, real-dev.jsonl, empty dream.jsonl, rows-report.json).
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const G = require('../grounded-dream/rows_gd.js'); const RF = require('../fall-retention/rows_fall.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const SP = require('./splits.json');
const OUT = path.join(M, 'sandbox', 'so-arr', 'fit', 'c6', 'rows'); const RUNS = path.join(M, 'sandbox', 'so-arr', 'runs', 'col');
if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  if (fs.existsSync(path.join(OUT, 'rows-report.json'))) throw new Error('rows for cycle 6 already built (one build only)');
  const real = { train: [], dev: [] }; const counts = {};
  for (const [split, ids] of Object.entries(SP.col)) for (const seed of ids) {
    const dir = path.join(RUNS, `col-A-${seed}-P0`); if (!fs.existsSync(path.join(dir, 'episode.json'))) { counts[`${split}:absent`] = (counts[`${split}:absent`] || 0) + 1; continue; }
    const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); if (rec.survival !== 'p0') throw new Error(`${dir}: actor ${rec.survival} is not p0`);
    const r = G.realRows(dir, split); const rows = (r.rows || []).filter((x) => x.role === 'survival'); real[split].push(...rows);
    counts[`${split}:episodes${rec.status === 'ok' ? '' : ':notok'}`] = (counts[`${split}:episodes${rec.status === 'ok' ? '' : ':notok'}`] || 0) + 1;
    for (const [k, v] of Object.entries(r.cnt || {})) counts[`${split}:${k}`] = (counts[`${split}:${k}`] || 0) + v;
  }
  const C = G.critic(real.train);
  const qOf = (key, sit) => C.Q[`survival|${RF.classOf(key, sit)}`] ?? C.base.survival ?? 0;
  for (const r of [...real.train, ...real.dev]) r.value = r.q.keys.map((key) => qOf(key, r.q.situation));
  const w = (f, rows) => fs.writeFileSync(path.join(OUT, f), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
  w('real-train.jsonl', real.train); w('real-dev.jsonl', real.dev); w('dream.jsonl', []);
  const fallRows = (rows) => rows.filter((r) => /^walk:(fall|fallfar)/.test(r.cls));
  const rep = { cycle: 6, rule: { ...G.R, critic: 'survival|class (n>=10) else survival mean; p0 own col rows only; no dreams' }, counts,
    real: { train: real.train.length, dev: real.dev.length, trainFallWalks: fallRows(real.train).length, trainHarmRows: real.train.filter((r) => r.harm > 0).length, trainDeaths: real.train.filter((r) => r.died).length }, critic: C,
    sha: crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, 'real-train.jsonl'))).update(fs.readFileSync(path.join(OUT, 'dream.jsonl'))).digest('hex') };
  fs.writeFileSync(path.join(OUT, 'rows-report.json'), JSON.stringify(rep, null, 1));
  console.log(JSON.stringify({ real: rep.real, counts, cells: C.cells }));
}
