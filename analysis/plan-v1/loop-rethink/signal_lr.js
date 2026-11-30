// Loop rethink: the SIGNAL GATE (PROTOCOL.md §4), run ONCE on rows before any fit. Refuses a second run.
//   node signal_lr.js <rowsDir>  -> <rowsDir>/signal.json
const fs = require('fs'); const path = require('path');
const { prng } = require('../native-3d-learning/n3d'); const { isHard } = require('./classes');
const RULE = { TRAIN_MIN: 150, DEV_MIN: 40, HARD_ROWS_MIN: 10, HARD_EPISODES_MIN: 5, BOOT: 10000, SEED: 1301, PREEMPT_MAX: 0.30, PERMS: 5000 };
const rd = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
function contrast(rows) { const s = rows.filter((r) => !isHard(r)).map((r) => r.r); const h = rows.filter((r) => isHard(r)).map((r) => r.r); return mean(s) - mean(h); }
function clusterBoot(rows) { const eps = {}; for (const r of rows) (eps[r.episode] = eps[r.episode] || []).push(r); const ids = Object.keys(eps); const g = prng(RULE.SEED); const ds = [];
  for (let k = 0; k < RULE.BOOT; k++) { const rs = []; for (let i = 0; i < ids.length; i++) rs.push(...eps[ids[Math.floor(g() * ids.length)]]); const d = contrast(rs); if (Number.isFinite(d)) ds.push(d); }
  ds.sort((a, b) => a - b); return { n: ds.length, lo: ds[Math.floor(0.025 * ds.length)], hi: ds[Math.floor(0.975 * ds.length) - 1] }; }
function withinPerm(rows) { // descriptive only: hard label permuted within episode
  const eps = {}; for (const r of rows) (eps[r.episode] = eps[r.episode] || []).push(r); const stat = (lab) => { let s = 0; for (const [e, rs] of Object.entries(eps)) { const h = rs.filter((r, i) => lab[e][i]); const o = rs.filter((r, i) => !lab[e][i]); if (h.length && o.length) s += (mean(o.map((x) => x.r)) - mean(h.map((x) => x.r))) * Math.min(h.length, o.length); } return s; };
  const lab0 = Object.fromEntries(Object.entries(eps).map(([e, rs]) => [e, rs.map(isHard)])); const obs = stat(lab0); const g = prng(RULE.SEED + 1); let ge = 0;
  for (let k = 0; k < RULE.PERMS; k++) { const lab = {}; for (const [e, l] of Object.entries(lab0)) { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(g() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } lab[e] = a; } if (stat(lab) >= obs - 1e-12) ge += 1; }
  return { stat: obs, p: (ge + 1) / (RULE.PERMS + 1), informativeEpisodes: Object.values(lab0).filter((l) => l.some(Boolean) && l.some((x) => !x)).length };
}
function signal(dir) {
  const train = rd(path.join(dir, 'rows-train.jsonl')); const dev = rd(path.join(dir, 'rows-dev.jsonl')); const meta = JSON.parse(fs.readFileSync(path.join(dir, 'rows-meta.json'), 'utf8'));
  const pre = meta.excluded.preempted || 0; const resolvedModel = train.length + dev.length; const preShare = pre / (pre + resolvedModel + (meta.excluded.acquired_under_other_layer || 0));
  const hardDev = dev.filter(isHard); const hardEps = new Set(hardDev.map((r) => r.episode)).size; const boot = clusterBoot(dev);
  const gates = {
    a_support: { train: train.length, dev: dev.length, pass: train.length >= RULE.TRAIN_MIN && dev.length >= RULE.DEV_MIN },
    b_bothOutcomes: { train: [train.filter((r) => r.r === 1).length, train.filter((r) => r.r === 0).length], dev: [dev.filter((r) => r.r === 1).length, dev.filter((r) => r.r === 0).length] },
    c_optionExplainsOutcome: { devHardRows: hardDev.length, devHardEpisodes: hardEps, devSoftR: mean(dev.filter((r) => !isHard(r)).map((r) => r.r)), devHardR: mean(hardDev.map((r) => r.r)), diff: contrast(dev), clusterBootCI95: [boot.lo, boot.hi], bootDraws: boot.n },
    d_ownership: { preempted: pre, preemptedShare: preShare, pass: preShare <= RULE.PREEMPT_MAX },
  };
  gates.b_bothOutcomes.pass = gates.b_bothOutcomes.train.every((x) => x > 0) && gates.b_bothOutcomes.dev.every((x) => x > 0);
  const c = gates.c_optionExplainsOutcome; c.pass = hardDev.length >= RULE.HARD_ROWS_MIN && hardEps >= RULE.HARD_EPISODES_MIN && Number.isFinite(boot.lo) && boot.lo > 0;
  const valid = gates.a_support.pass && gates.b_bothOutcomes.pass && c.pass && gates.d_ownership.pass;
  return { rule: RULE, valid, gates, descriptive: { devWithinEpisodePerm: withinPerm(dev), trainHard: { n: train.filter(isHard).length, r1: train.filter(isHard).filter((r) => r.r).length }, trainSoft: { n: train.filter((r) => !isHard(r)).length, r1: train.filter((r) => !isHard(r)).filter((r) => r.r).length } } };
}
module.exports = { signal, RULE };
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, 'signal.json');
  if (process.argv.includes('--dry')) { console.log(JSON.stringify(signal(dir), null, 1)); process.exit(0); }
  if (fs.existsSync(out)) { console.log(`signal already run once: ${out}`); process.exit(0); }
  const s = { at: new Date().toISOString(), rowsMeta: JSON.parse(fs.readFileSync(path.join(dir, 'rows-meta.json'), 'utf8')).counts, ...signal(dir) }; fs.writeFileSync(out, JSON.stringify(s, null, 1)); console.log(JSON.stringify(s, null, 1));
}
