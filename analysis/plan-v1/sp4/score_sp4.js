// SP4 Stage 1 one-score rule (PROTOCOL-SP4.md, frozen before evaluation play).
//   node score_sp4.js <eval-dir>   writes <eval-dir>/../verdict-stage1.json (refuses if one exists)
// Unit of uncertainty: the independent BASE scenario (cluster = base + its rotated twin; the twin is a correlated
// augmentation, not an independent seed). Paired difference per cluster = mean over its valid pairs.
// Per condition (R = fresh flat reference, O = ordinary natural terrain), two comparisons: S1 vs a0, S1 vs ctrl.
// Test: one-sided sign-flip on cluster means (200,000 draws, seed 424242); significant = mean < 0 and p < 0.05.
// Support: >= MIN_CLUSTERS valid clusters (R 20 of 24, O 26 of 32).
// Guards (S1 vs a0, as SP2/SP3): deaths S1 <= a0; still share S1 <= a0 + 0.05. Reported for every comparison: still
// share, blocked-movement share (non-stay steps that moved < 0.2), deaths, damage. SP3's original pair-level verdict is
// also reported for continuity (sp2/score.js verdictOf), never relabelled.
// Condition verdict: REPLICATED = support + S1-vs-a0 significant with both guards + S1-vs-ctrl significant;
// FAIL = support met otherwise; INSUFFICIENT = support not met.
const fs = require('fs');
const path = require('path');
const { rng } = require('./sp4env');
const { verdictOf } = require(path.join(__dirname, '..', 'sp2', 'score'));

const RULE = { ALPHA: 0.05, DRAWS: 200000, SEED: 424242, STILL_MARGIN: 0.05, MIN_CLUSTERS: { R: 20, O: 26 } };
const valid = (e) => e && e.steps && (e.steps.length === 20 || e.died) && e.steps[0] && e.steps[0].raw && e.steps[0].raw.zombie;
const base = (id) => id.replace(/-(trained|init|ctrl)$/, '');
const cluster = (id) => base(id).replace(/r$/, '');
function signFlipP(d) { const obs = d.reduce((s, x) => s + x, 0); const r = rng(RULE.SEED); let k = 0; for (let i = 0; i < RULE.DRAWS; i++) { let s = 0; for (const x of d) s += r() < 0.5 ? x : -x; if (s <= obs + 1e-12) k += 1; } return (k + 1) / (RULE.DRAWS + 1); }
function armStats(xs) {
  const steps = xs.flatMap((e) => e.steps); const moves = steps.filter((s) => s.act !== 'stay');
  const acts = {}; for (const s of steps) acts[s.act] = (acts[s.act] || 0) + 1;
  return { episodes: xs.length, meanDamage: xs.length ? xs.reduce((s, e) => s + e.damage, 0) / xs.length : null, deaths: xs.filter((e) => e.died).length,
    zeroDamage: xs.filter((e) => e.damage === 0).length, stillShare: steps.length ? steps.filter((s) => s.moved < 0.2).length / steps.length : null,
    blockedMoveShare: moves.length ? moves.filter((s) => s.moved < 0.2).length / moves.length : null,
    actionShare: Object.fromEntries(Object.entries(acts).map(([k, v]) => [k, Math.round((v / steps.length) * 1000) / 1000])) };
}
function compare(eps, A, B, minClusters) {
  const by = {}; for (const e of eps) if (e.arm === A || e.arm === B) (by[base(e.id)] = by[base(e.id)] || {})[e.arm] = e;
  const pairs = Object.entries(by).filter(([, p]) => valid(p[A]) && valid(p[B])).map(([id, p]) => ({ id, c: cluster(id), diff: p[A].damage - p[B].damage }));
  const cl = {}; for (const p of pairs) (cl[p.c] = cl[p.c] || []).push(p.diff);
  const d = Object.values(cl).map((v) => v.reduce((s, x) => s + x, 0) / v.length);
  const mean = d.length ? d.reduce((s, x) => s + x, 0) / d.length : null;
  const sd = d.length > 1 ? Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / (d.length - 1)) : null;
  const p = d.length ? signFlipP(d) : null;
  const ids = new Set(pairs.map((q) => q.id));
  const sA = armStats(eps.filter((e) => e.arm === A && ids.has(base(e.id)))); const sB = armStats(eps.filter((e) => e.arm === B && ids.has(base(e.id))));
  return { A, B, clusters: d.length, pairs: pairs.length, support: d.length >= minClusters, meanDiff: mean, sdCluster: sd,
    ci95approx: mean != null && sd != null ? [mean - 1.96 * sd / Math.sqrt(d.length), mean + 1.96 * sd / Math.sqrt(d.length)] : null,
    signFlipP: p, significant: mean != null && mean < 0 && p < RULE.ALPHA, better: d.filter((x) => x < 0).length, worse: d.filter((x) => x > 0).length, tied: d.filter((x) => x === 0).length,
    guards: { deaths: sA.deaths <= sB.deaths, still: sA.stillShare != null && sB.stillShare != null && sA.stillShare <= sB.stillShare + RULE.STILL_MARGIN }, arms: { [A]: sA, [B]: sB } };
}
function condition(eps, cond) {
  const vsA0 = compare(eps, 'trained', 'init', RULE.MIN_CLUSTERS[cond]); const vsCtrl = compare(eps, 'trained', 'ctrl', RULE.MIN_CLUSTERS[cond]);
  const support = vsA0.support && vsCtrl.support;
  const verdict = !support ? 'INSUFFICIENT' : vsA0.significant && vsA0.guards.deaths && vsA0.guards.still && vsCtrl.significant ? 'REPLICATED' : 'FAIL';
  const sp3Style = verdictOf(eps.filter((e) => e.arm === 'trained' || e.arm === 'init')); delete sp3Style.pairs;
  return { verdict, vsA0, vsCtrl, sp3StylePairLevel_vsA0: sp3Style };
}
function scoreAll(eps) { return { rule: RULE, R: condition(eps.filter((e) => e.layout === 'RA' || e.layout === 'RB'), 'R'), O: condition(eps.filter((e) => e.layout === 'N'), 'O') }; }
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, '..', 'verdict-stage1.json');
  if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const eps = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const v = scoreAll(eps); v.scoredAt = new Date().toISOString(); fs.writeFileSync(out, JSON.stringify(v, null, 1));
  const h = (c) => ({ verdict: c.verdict, vsA0: { mean: c.vsA0.meanDiff, p: c.vsA0.signFlipP, clusters: c.vsA0.clusters, guards: c.vsA0.guards }, vsCtrl: { mean: c.vsCtrl.meanDiff, p: c.vsCtrl.signFlipP, clusters: c.vsCtrl.clusters } });
  console.log(`VERDICT ${JSON.stringify({ R: h(v.R), O: h(v.O) })}`);
}
module.exports = { scoreAll, compare, cluster, RULE };
