// B3 signal validity (PROTOCOL.md) + row export for the fit. Reads the collection jobs, writes rows-train.jsonl / rows-dev.jsonl
// (results/), and the signal check on DEV rows only. Refuses to overwrite existing outputs.
//   node signal.js <collectDir>
const fs = require('fs'); const path = require('path');
const { jobRows } = require('./rows'); const { prng } = require('./n3d');
const OUT = path.join(__dirname, 'results');
function permTest(rows, n = 2000, seed = 1301) {
  const byEnc = {}; for (const r of rows) (byEnc[r.enc] = byEnc[r.enc] || []).push(r);
  const encs = Object.values(byEnc);
  const stat = (labels) => { let s = 0; encs.forEach((rs, ei) => { const m = rs.reduce((a, r) => a + r.cost, 0) / rs.length; const g = {}; rs.forEach((r, i) => { const k = labels[ei][i]; (g[k] = g[k] || []).push(r.cost); }); for (const v of Object.values(g)) { const mv = v.reduce((a, b) => a + b, 0) / v.length; s += v.length * (mv - m) ** 2; } }); return s; };
  const obs = encs.map((rs) => rs.map((r) => r.picked)); const s0 = stat(obs);
  const r = prng(seed); let ge = 0;
  for (let k = 0; k < n; k++) { const perm = obs.map((l) => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }); if (stat(perm) >= s0) ge += 1; }
  return { stat: Math.round(s0 * 100) / 100, p: (ge + 1) / (n + 1), encounters: encs.length, varying: encs.filter((rs) => new Set(rs.map((x) => x.cost)).size > 1).length };
}
if (require.main === module) {
  const dir = process.argv[2];
  for (const f of ['rows-train.jsonl', 'rows-dev.jsonl', 'signal.json']) if (fs.existsSync(path.join(OUT, f))) throw new Error(`${f} exists (refusing to overwrite)`);
  const jobs = fs.readdirSync(dir).filter((d) => /^(train|dev)-\d+$/.test(d)).sort();
  const all = { train: [], dev: [] }; const inval = { notExecuted: 0, outsideEncounter: 0 }; const errs = {}; const enc = {};
  for (const j of jobs) { const r = jobRows(path.join(dir, j)); const ph = j.startsWith('train') ? 'train' : 'dev'; all[ph].push(...r.rows); inval.notExecuted += r.invalid.notExecuted; inval.outsideEncounter += r.invalid.outsideEncounter; errs[j] = r.errors; enc[j] = r.encounters; }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'rows-train.jsonl'), all.train.map((x) => JSON.stringify(x)).join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'rows-dev.jsonl'), all.dev.map((x) => JSON.stringify(x)).join('\n') + '\n');
  const pt = permTest(all.dev);
  const share = (rows, f) => rows.length ? rows.filter(f).length / rows.length : null;
  const sig = { at: new Date().toISOString(), jobs, rows: { train: all.train.length, dev: all.dev.length }, invalid: inval, errors: errs,
    perm: pt, gates: { a_counts: all.dev.length >= 200 && all.train.length >= 500, b_varying: pt.encounters > 0 && pt.varying / pt.encounters >= 0.3, c_actionExplains: pt.p < 0.05 },
    describe: { trainExplored: share(all.train, (x) => x.explored), trainHarmed: share(all.train, (x) => x.cost > 0), trainDied: share(all.train, (x) => x.died), meanCostTrain: all.train.reduce((a, x) => a + x.cost, 0) / Math.max(1, all.train.length),
      perAct: Object.fromEntries([...new Set(all.dev.map((x) => x.picked))].sort().map((k) => { const v = all.dev.filter((x) => x.picked === k); return [k, { n: v.length, meanCost: Math.round(v.reduce((a, x) => a + x.cost, 0) / v.length * 100) / 100, blocked: share(v, (x) => x.result.blocked) }]; })) },
    encounters: enc };
  sig.gates.VALID = sig.gates.a_counts && sig.gates.b_varying && sig.gates.c_actionExplains;
  fs.writeFileSync(path.join(OUT, 'signal.json'), JSON.stringify(sig, null, 1));
  console.log(JSON.stringify({ rows: sig.rows, invalid: inval, perm: pt, gates: sig.gates, describe: { ...sig.describe } }, null, 1));
}
module.exports = { permTest };
