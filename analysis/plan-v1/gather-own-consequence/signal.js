// Gather own-consequence: FROZEN signal-validity gate B3 on own-experience rows (PROTOCOL.md B3). Run once, before any fit.
//   node signal.js <rowsDir>   -> <rowsDir>/signal.json
const fs = require('fs'); const path = require('path');
const { prng } = require('../native-3d-learning/n3d');
const RULE = { TRAIN_MIN: 100, DEV_MIN: 25, PERMS: 5000, SEED: 1301, ALPHA: 0.05 };
const rd = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
/** within-episode statistic: sum over episodes and act kinds of n_k (mean_k - mean_episode)^2; kind labels permuted within episode */
function stat(groups) { let s = 0; for (const g of groups) { const m = g.r.reduce((a, b) => a + b, 0) / g.r.length; const by = {}; g.k.forEach((k, i) => { (by[k] = by[k] || []).push(g.r[i]); }); for (const v of Object.values(by)) { const mk = v.reduce((a, b) => a + b, 0) / v.length; s += v.length * (mk - m) ** 2; } } return s; }
function permTest(rows) {
  const ep = {}; for (const r of rows) (ep[r.episode] = ep[r.episode] || { r: [], k: [] }) && (ep[r.episode].r.push(r.r), ep[r.episode].k.push(r.kind));
  const groups = Object.values(ep).filter((g) => new Set(g.k).size > 1); // only episodes with >1 kind can inform the within-episode test
  if (!groups.length) return { stat: 0, p: 1, informativeEpisodes: 0, rowsInformative: 0 };
  const s0 = stat(groups); const rnd = prng(RULE.SEED); let ge = 0;
  for (let i = 0; i < RULE.PERMS; i++) { const g2 = groups.map((g) => { const k = g.k.slice(); for (let j = k.length - 1; j > 0; j--) { const t = Math.floor(rnd() * (j + 1)); [k[j], k[t]] = [k[t], k[j]]; } return { r: g.r, k }; }); if (stat(g2) >= s0 - 1e-12) ge += 1; }
  return { stat: Math.round(s0 * 1e4) / 1e4, p: (ge + 1) / (RULE.PERMS + 1), informativeEpisodes: groups.length, rowsInformative: groups.reduce((a, g) => a + g.r.length, 0) };
}
function gate(train, dev) {
  const both = (rs) => rs.some((r) => r.r === 1) && rs.some((r) => r.r === 0);
  const byKind = (rs) => rs.reduce((m, r) => { m[r.kind] = m[r.kind] || { n: 0, r1: 0 }; m[r.kind].n += 1; m[r.kind].r1 += r.r; return m; }, {});
  const t = permTest(dev);
  const g = { a_counts: train.length >= RULE.TRAIN_MIN && dev.length >= RULE.DEV_MIN, b_bothOutcomes: both(train) && both(dev), c_actKindExplainsOutcomeDev: t.p < RULE.ALPHA };
  return { rule: RULE, train: { n: train.length, r1: train.filter((r) => r.r).length, byKind: byKind(train) }, dev: { n: dev.length, r1: dev.filter((r) => r.r).length, byKind: byKind(dev), perm: t },
    trainPermDescriptive: permTest(train), gates: g, valid: Object.values(g).every(Boolean) };
}
module.exports = { gate, permTest, RULE };
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, 'signal.json'); if (fs.existsSync(out)) { console.log(`already run once: ${out}`); console.log(fs.readFileSync(out, 'utf8')); process.exit(0); }
  const res = { at: new Date().toISOString(), ...gate(rd(path.join(dir, 'rows-train.jsonl')), rd(path.join(dir, 'rows-dev.jsonl'))) };
  fs.writeFileSync(out, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
}
