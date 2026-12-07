// SR: training rows for cycle 5 (PROTOCOL.md section 4). CPU only, deterministic. One build only.   node rows_sr.js
// Real rows: GD's frozen realRows (rows_gd.js, unchanged): a role's own FRESH sampled answer with a consequence, outcome over 10 s from server
//   ground truth, y = harm + 20*death - 0.1*moved - 3*logsMined.
// SOURCES (SR change): only the composite c0's OWN experience, i.e. episodes whose co-acting Gather is d2's Gather (the creature being
//   updated): PR col4 (read only; 24 c0 sampling episodes) + SR col5 (new). Earlier lineage episodes (p0/d1/d2 bodies) are excluded because
//   the consequence of Survival yielding depends on which Gather then acts.
// CRITIC (SR change, stated before any SR outcome): Q(role, class, woodBucket) = mean y over TRAIN real rows of that cell when n >= 10;
//   else Q(role, class) over the same rows when n >= 10; else the role mean. woodBucket from the question's own words: 'w4' nearest wood
//   <= 4 blocks, 'wfar' > 4, 'wnone' no wood named. class = rows_fall.classOf (unchanged). An association, confounded by state; disclosed.
// DREAM rows: GD's frozen dreamRows (exact-fidelity rule unchanged) over PR d4 (c0 states) + SR d5 (c0 states). Measured options keep
//   their measured y; unmeasured shown options get the SR critic value above (re-computed here, same rule otherwise).
// Output sandbox/sr-arr/fit/c5/rows.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const G = require('../grounded-dream/rows_gd.js'); const RF = require('../fall-retention/rows_fall.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HERE = __dirname; const PRH = path.join(HERE, '..', 'post-retention');
const SPP = require('../post-retention/splits.json'); const SPS = require('./splits.json');
const MIN = 10;
const woodB = (sit) => { const m = String(sit || '').match(/Nearest wood: [^.]*?(\d+) blocks?/); if (!m) return 'wnone'; return Number(m[1]) <= 4 ? 'w4' : 'wfar'; };
function critic(rows) {
  const acc = (m, k, y) => { const c = (m[k] = m[k] || { n: 0, sum: 0 }); c.n += 1; c.sum += y; };
  const cellW = {}; const cell = {}; const role = {};
  for (const r of rows) { acc(cellW, `${r.role}|${r.cls}|${woodB(r.q.situation)}`, r.y); acc(cell, `${r.role}|${r.cls}`, r.y); acc(role, r.role, r.y); }
  const mean = (c) => c.sum / c.n;
  return { MIN, base: Object.fromEntries(Object.entries(role).map(([k, c]) => [k, mean(c)])), QW: Object.fromEntries(Object.entries(cellW).filter(([, c]) => c.n >= MIN).map(([k, c]) => [k, mean(c)])),
    Q: Object.fromEntries(Object.entries(cell).filter(([, c]) => c.n >= MIN).map(([k, c]) => [k, mean(c)])),
    cells: Object.fromEntries(Object.entries(cellW).map(([k, c]) => [k, { n: c.n, meanY: +mean(c).toFixed(3) }])) };
}
const qOf = (C, role, key, sit) => { const cls = RF.classOf(key, sit); return C.QW[`${role}|${cls}|${woodB(sit)}`] ?? C.Q[`${role}|${cls}`] ?? C.base[role] ?? 0; };
module.exports = { woodB, critic, qOf };
if (require.main === module) {
  const OUT = path.join(M, 'sandbox', 'sr-arr', 'fit', 'c5', 'rows'); fs.mkdirSync(OUT, { recursive: true });
  if (fs.existsSync(path.join(OUT, 'rows-report.json'))) throw new Error('rows for cycle 5 already built (one build per cycle)');
  const real = { train: [], dev: [] }; const counts = {};
  const sources = [
    { plan: 'col4', runs: path.join(M, 'sandbox', 'pr-arr', 'runs'), sp: SPP.col4 },
    { plan: 'col5', runs: path.join(M, 'sandbox', 'sr-arr', 'runs'), sp: SPS.col5 },
  ];
  for (const { plan, runs, sp } of sources) {
    for (const [split, ids] of Object.entries(sp)) for (const seed of ids) {
      const dir = path.join(runs, plan, `${plan}-T-${seed}-P`); if (!fs.existsSync(path.join(dir, 'episode.json'))) { counts[`${plan}:${split}:absent`] = (counts[`${plan}:${split}:absent`] || 0) + 1; continue; }
      const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); if (rec.survival !== 'c0') throw new Error(`${dir}: actor ${rec.survival} is not c0`);
      const r = G.realRows(dir, split); real[split].push(...r.rows); counts[`${plan}:${split}:episodes`] = (counts[`${plan}:${split}:episodes`] || 0) + 1;
      for (const [kk, v] of Object.entries(r.cnt || {})) counts[`${plan}:${kk}`] = (counts[`${plan}:${kk}`] || 0) + v;
    }
  }
  const C = critic(real.train);
  for (const r of [...real.train, ...real.dev]) r.value = r.q.keys.map((key) => qOf(C, r.role, key, r.q.situation));
  const dreams = [
    { planFile: path.join(PRH, 'plans', 'dream-d4.json'), probesFile: path.join(M, 'sandbox', 'pr-arr', 'dreams', 'd4', 'probes.jsonl') },
    { planFile: path.join(HERE, 'plans', 'dream-d5.json'), probesFile: path.join(M, 'sandbox', 'sr-arr', 'dreams', 'd5', 'probes.jsonl') },
  ].filter((d) => fs.existsSync(d.planFile) && fs.existsSync(d.probesFile));
  const gdC = { base: C.base, Q: C.Q }; // only used by dreamRows for unmeasured options; replaced below by the SR critic value
  const D = G.dreamRows(dreams, gdC);
  for (const r of D.rows) r.value = r.q.keys.map((key) => (r.vals[key] ? r.vals[key].y : qOf(C, r.role, key, r.q.situation)));
  const perDream = dreams.map((d) => { const x = G.dreamRows([d], gdC); const by = x.rows.reduce((m, r) => { m[r.role] = (m[r.role] || 0) + 1; return m; }, {}); return { plan: path.basename(d.planFile), ...x.fidelity, rows: x.rows.length, byRole: by }; });
  const w = (f, rows) => fs.writeFileSync(path.join(OUT, f), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
  w('real-train.jsonl', real.train); w('real-dev.jsonl', real.dev); w('dream.jsonl', D.rows);
  const byRole = (rows) => rows.reduce((m, r) => { m[r.role] = (m[r.role] || 0) + 1; return m; }, {});
  // descriptive: the Survival yield cells that the update is about (no gate)
  const yieldCells = Object.fromEntries(Object.entries(C.cells).filter(([k]) => k.startsWith('survival|nothing|') || k.startsWith('survival|walk:level|')));
  const dreamSurvW4 = D.rows.filter((r) => r.role === 'survival' && woodB(r.q.situation) === 'w4');
  const dreamNothing = dreamSurvW4.filter((r) => r.vals.nothing).map((r) => ({ nothing: r.vals.nothing.y, bestOther: Math.min(...Object.entries(r.vals).filter(([k]) => k !== 'nothing').map(([, v]) => v.y)) }));
  const rep = { cycle: 5, rule: { ...G.R, critic: 'role|class|woodBucket (n>=10) > role|class > role mean; c0 rows only' }, counts,
    real: { train: real.train.length, dev: real.dev.length, trainByRole: byRole(real.train), devByRole: byRole(real.dev) }, critic: C, yieldCells,
    dream: { rows: D.rows.length, byRole: byRole(D.rows), fidelity: D.fidelity, perDream, survivalWood4Rows: dreamSurvW4.length, survivalWood4NothingMeasured: dreamNothing.length,
      nothingBetterThanBestOther: dreamNothing.filter((x) => x.nothing < x.bestOther).length },
    sha: crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, 'real-train.jsonl'))).update(fs.readFileSync(path.join(OUT, 'dream.jsonl'))).digest('hex') };
  fs.writeFileSync(path.join(OUT, 'rows-report.json'), JSON.stringify(rep, null, 1));
  console.log(JSON.stringify({ real: rep.real, yieldCells, dream: { rows: rep.dream.rows, byRole: rep.dream.byRole, survivalWood4Rows: rep.dream.survivalWood4Rows, nothingMeasured: dreamNothing.length, nothingBetter: rep.dream.nothingBetterThanBestOther, perDream } }));
}
