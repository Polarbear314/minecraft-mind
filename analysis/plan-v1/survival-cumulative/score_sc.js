// SC one-score rule (PROTOCOL.md, frozen before any SC model data).  node score_sc.js <eval-dir> -> <eval-dir>/../verdict-sc.json
// Arms: trained = S4 (descendant), init = S1 (its direct parent, the retained learned avoidance policy).
// Unit: independent base-scenario cluster (base + 180-degree twin).  Statistics: sp4/score_sp4.js compare() unchanged
// (one-sided sign-flip on cluster means, 200,000 draws, seed 424242; guards deaths S4 <= S1 and still share <= S1 + 0.05).
// Primary outcome = total damage per 10-s episode (zombie + fire + burn; real health loss).
// NEW SKILL (fresh fire fields FT/FU, 48 clusters): LEARNED = >= 39 clusters + mean S4-S1 < 0 + p < 0.05 + both guards.
// RETENTION (fresh hazard-free QE open / QF pillars, 48 clusters): margin DELTA = 1.5 damage/10 s (unchanged from SP4E/SP5).
//   U / Lb = mean +/- t(0.95, n-1) * SE.  RETAINED = >= 38 clusters + U < DELTA + deaths S4 <= S1; NOT RETAINED = Lb > DELTA;
//   otherwise INCONCLUSIVE.  SC milestone parts (a)+(b) = LEARNED and RETAINED.
// Descriptive (never gating): fire-contact steps, ignited steps (server Fire > 0), share of moves into fire-flagged directions,
// moves toward the zombie, by arm and test.
const fs = require('fs');
const path = require('path');
const { compare, RULE } = require('../sp4/score_sp4');

const DELTA = 1.5; const MIN = { NEW: 39, OLD: 38 };
function tq95(df) { const t = { 1: 6.314, 2: 2.92, 3: 2.353, 4: 2.132, 5: 2.015, 10: 1.812, 15: 1.753, 20: 1.725, 25: 1.708, 30: 1.697, 40: 1.684, 60: 1.671, 120: 1.658 }; const ks = Object.keys(t).map(Number).sort((a, b) => a - b); for (const k of ks) if (df <= k) return t[k]; return 1.645; }
function describe(eps) {
  const out = {};
  for (const arm of ['init', 'trained']) {
    const st = eps.filter((e) => e.arm === arm).flatMap((e) => e.steps); const mv = st.filter((s) => s.act !== 'stay');
    const intoFire = mv.filter((s) => s.raw && s.raw.fire && s.raw.fire[['+x', '-x', '+z', '-z'].indexOf(s.act)] === 1).length;
    const flaggedAvail = st.filter((s) => s.raw && s.raw.fire && s.raw.fire.some((x) => x)).length;
    const toward = mv.filter((s) => { if (!s.raw || !s.raw.zombie) return false; const dx = s.raw.zombie[0] - s.raw.pos[0]; const dz = s.raw.zombie[2] - s.raw.pos[2]; const v = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[s.act]; return (v[0] * dx + v[1] * dz) / Math.hypot(dx, dz) > 0.7; }).length;
    out[arm] = { steps: st.length, moves: mv.length, movesIntoFire: intoFire, statesWithFireFlag: flaggedAvail, fireContactSteps: st.filter((s) => (s.fireEnd != null && s.fireEnd > -20) || s.inFireEnd).length,
      ignitedSteps: st.filter((s) => s.fireEnd != null && s.fireEnd > 0).length, towardZombie: toward };
  }
  return out;
}
function scoreAll(eps) {
  const n = eps.filter((e) => e.layout === 'FT' || e.layout === 'FU'); const o = eps.filter((e) => e.layout === 'QE' || e.layout === 'QF');
  const nw = compare(n, 'trained', 'init', MIN.NEW); const ol = compare(o, 'trained', 'init', MIN.OLD);
  const learned = nw.support && nw.significant && nw.guards.deaths && nw.guards.still;
  const se = ol.sdCluster != null ? ol.sdCluster / Math.sqrt(ol.clusters) : null; const t = tq95(Math.max(1, ol.clusters - 1));
  const U = ol.meanDiff != null && se != null ? ol.meanDiff + t * se : null; const Lb = ol.meanDiff != null && se != null ? ol.meanDiff - t * se : null;
  const retention = !ol.support ? 'INCONCLUSIVE (support)' : U < DELTA && ol.guards.deaths ? 'RETAINED' : Lb > DELTA ? 'NOT RETAINED' : 'INCONCLUSIVE';
  return { rule: { DELTA, MIN, ...RULE }, newSkill: { verdict: !nw.support ? 'INSUFFICIENT' : learned ? 'LEARNED' : 'NOT LEARNED', ...nw },
    retention: { verdict: retention, upper95: U, lower95: Lb, ...ol }, scAB: learned && retention === 'RETAINED' ? 'PASS' : 'FAIL',
    matrix: { S1: { old: ol.arms.init.meanDamage, new: nw.arms.init.meanDamage }, S4: { old: ol.arms.trained.meanDamage, new: nw.arms.trained.meanDamage } },
    descriptive: { newTest: describe(n), oldTest: describe(o) } };
}
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, '..', 'verdict-sc.json');
  if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const files = fs.readdirSync(dir).filter((f) => /^(newT|oldT)-.*\.jsonl$/.test(f));
  if (!files.length) throw new Error(`no eval files matched in ${dir}`); // loop-rethink lesson: a zero-match scorer must fail loudly
  const eps = files.flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const v = scoreAll(eps); v.files = files.length; v.episodes = eps.length; v.scoredAt = new Date().toISOString(); fs.writeFileSync(out, JSON.stringify(v, null, 1));
  console.log(`VERDICT ${JSON.stringify({ scAB: v.scAB, newSkill: { verdict: v.newSkill.verdict, mean: v.newSkill.meanDiff, p: v.newSkill.signFlipP, clusters: v.newSkill.clusters, guards: v.newSkill.guards }, retention: { verdict: v.retention.verdict, mean: v.retention.meanDiff, upper95: v.retention.upper95, lower95: v.retention.lower95, clusters: v.retention.clusters }, matrix: v.matrix })}`);
}
module.exports = { scoreAll, describe, DELTA, MIN };
