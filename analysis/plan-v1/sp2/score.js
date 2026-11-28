// SP2 one-score rule for Stage C (frozen in PROTOCOL-SP2.md before any evaluation episode).
//   node score.js <eval-dir>       pairs eval episodes by scenario, writes <eval-dir>/../verdict.json (refuses if one exists)
// Primary: paired per-scenario damage over the fixed 10 s exposure, trained minus initial weights; one-sided
// sign-flip permutation test (Monte Carlo, 200,000 draws, fixed seed), PASS needs mean < 0 and p < 0.05.
// Support: >= 30 valid pairs (both arms complete, a zombie present at the first decision).
// Guards (both needed for PASS): deaths trained <= deaths initial; still-step share trained <= initial + 0.05.
const fs = require('fs');
const path = require('path');
const { rng } = require('./sp2env');

const RULE = { MIN_PAIRS: 30, ALPHA: 0.05, DRAWS: 200000, SEED: 424242, STILL_MARGIN: 0.05 };

function signFlipP(d, draws = RULE.DRAWS, seed = RULE.SEED) {
  const obs = d.reduce((s, x) => s + x, 0); const r = rng(seed); let k = 0;
  for (let i = 0; i < draws; i++) { let s = 0; for (const x of d) s += r() < 0.5 ? x : -x; if (s <= obs + 1e-12) k += 1; }
  return (k + 1) / (draws + 1);
}
function verdictOf(eps) {
  const byScn = {};
  for (const e of eps) { const id = e.id.replace(/-(trained|init)$/, ''); (byScn[id] = byScn[id] || {})[e.arm] = e; }
  const valid = (e) => e && e.steps && (e.steps.length === 20 || e.died) && e.steps[0] && e.steps[0].raw && e.steps[0].raw.zombie;
  const pairs = Object.entries(byScn).map(([id, p]) => ({ id, layout: p.trained ? p.trained.layout : p.init && p.init.layout, bearing: (p.trained || p.init || {}).bearing, valid: !!(valid(p.trained) && valid(p.init)),
    dT: p.trained ? p.trained.damage : null, dI: p.init ? p.init.damage : null, diff: p.trained && p.init ? p.trained.damage - p.init.damage : null }));
  const V = pairs.filter((p) => p.valid); const d = V.map((p) => p.diff);
  const arm = (a) => { const xs = eps.filter((e) => e.arm === a && V.some((p) => e.id === `${p.id}-${a}`)); const steps = xs.flatMap((e) => e.steps);
    const acts = {}; for (const s of steps) acts[s.act] = (acts[s.act] || 0) + 1;
    return { episodes: xs.length, damage: xs.reduce((s, e) => s + e.damage, 0), meanDamage: xs.length ? xs.reduce((s, e) => s + e.damage, 0) / xs.length : null, deaths: xs.reduce((s, e) => s + (e.died ? 1 : 0), 0),
      zeroDamageEpisodes: xs.filter((e) => e.damage === 0).length, stillShare: steps.length ? steps.filter((s) => s.moved < 0.2).length / steps.length : null,
      movedPerEpisode: xs.length ? xs.reduce((s, e) => s + e.moved, 0) / xs.length : null, actionShare: Object.fromEntries(Object.entries(acts).map(([k, v]) => [k, Math.round((v / steps.length) * 1000) / 1000])) }; };
  const T = arm('trained'); const I = arm('init');
  const mean = d.length ? d.reduce((s, x) => s + x, 0) / d.length : null;
  const sd = d.length > 1 ? Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / (d.length - 1)) : null;
  const p = d.length ? signFlipP(d) : null;
  const gates = { support: V.length >= RULE.MIN_PAIRS, primary: mean != null && mean < 0 && p < RULE.ALPHA, deaths: T.deaths <= I.deaths, still: T.stillShare != null && I.stillShare != null && T.stillShare <= I.stillShare + RULE.STILL_MARGIN };
  const verdict = !gates.support ? 'INCONCLUSIVE' : gates.primary && gates.deaths && gates.still ? 'PASS' : 'FAIL';
  const byLayout = Object.fromEntries(['A', 'B'].map((L) => { const xs = V.filter((q) => q.layout === L); return [L, { pairs: xs.length, meanDiff: xs.length ? xs.reduce((s, q) => s + q.diff, 0) / xs.length : null, better: xs.filter((q) => q.diff < 0).length, worse: xs.filter((q) => q.diff > 0).length, tied: xs.filter((q) => q.diff === 0).length }]; }));
  const rot = V.filter((q) => /r$/.test(q.id)); const base = V.filter((q) => !/r$/.test(q.id));
  const mirror = { baseMeanDiff: base.length ? base.reduce((s, q) => s + q.diff, 0) / base.length : null, rotatedMeanDiff: rot.length ? rot.reduce((s, q) => s + q.diff, 0) / rot.length : null, nBase: base.length, nRot: rot.length };
  return { verdict, gates, rule: RULE, validPairs: V.length, meanDiff: mean, sdDiff: sd, ci95approx: mean != null && sd != null ? [mean - 1.96 * sd / Math.sqrt(d.length), mean + 1.96 * sd / Math.sqrt(d.length)] : null,
    signFlipP: p, better: d.filter((x) => x < 0).length, worse: d.filter((x) => x > 0).length, tied: d.filter((x) => x === 0).length, arms: { trained: T, init: I }, byLayout, mirror, pairs };
}
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, '..', 'verdict.json');
  if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const eps = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const v = verdictOf(eps); v.scoredAt = new Date().toISOString();
  fs.writeFileSync(out, JSON.stringify(v, null, 1));
  const { pairs, ...head } = v; console.log(`VERDICT ${JSON.stringify(head)}`);
}
module.exports = { verdictOf, signFlipP, RULE };
