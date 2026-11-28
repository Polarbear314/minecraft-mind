// SP4 Stage 2 one-score rule (frozen before any S2 evaluation play).  node score_s2.js <eval2-dir>  -> ../verdict-stage2.json
// Arms: trained = S2 (descendant), init = S1 (its direct parent). Unit: independent base-scenario cluster (base + twin).
// NEW skill (TD/TE): one-sided sign-flip on cluster means S2-S1; LEARNED = support (>= 26 of 32 clusters) + mean < 0 +
//   p < 0.05 + guards (deaths S2 <= S1; still share S2 <= S1 + 0.05). Blocked-move share reported.
// RETENTION (QA/QB): noninferiority, margin DELTA = 1.5 damage per 10 s (~25 % of S1's SP3 gain over the frequency
//   control, 6.3). Upper one-sided 95 % bound U = mean + t(0.95, n-1) * SE of cluster means (S2-S1).
//   RETAINED = support (>= 38 of 48) + U < DELTA + deaths S2 <= S1 ; NOT RETAINED = lower one-sided 95 % bound > DELTA ;
//   otherwise INCONCLUSIVE. ("p > .05" is never used as retention evidence.)
// Stage 2 PASS = NEW LEARNED and RETAINED.
const fs = require('fs');
const path = require('path');
const { compare, RULE } = require('./score_sp4');

const DELTA = 1.5;
function tq95(df) { const t = { 1: 6.314, 2: 2.92, 3: 2.353, 4: 2.132, 5: 2.015, 10: 1.812, 15: 1.753, 20: 1.725, 25: 1.708, 30: 1.697, 40: 1.684, 60: 1.671, 120: 1.658 }; const ks = Object.keys(t).map(Number).sort((a, b) => a - b); for (const k of ks) if (df <= k) return t[k]; return 1.645; }
function scoreAll(eps) {
  const n = eps.filter((e) => e.layout === 'TD' || e.layout === 'TE'); const o = eps.filter((e) => e.layout === 'QA' || e.layout === 'QB');
  const nw = compare(n, 'trained', 'init', 26); const ol = compare(o, 'trained', 'init', 38);
  const learned = nw.support && nw.significant && nw.guards.deaths && nw.guards.still;
  const se = ol.sdCluster != null ? ol.sdCluster / Math.sqrt(ol.clusters) : null; const t = tq95(Math.max(1, ol.clusters - 1));
  const U = ol.meanDiff != null && se != null ? ol.meanDiff + t * se : null; const Lb = ol.meanDiff != null && se != null ? ol.meanDiff - t * se : null;
  const retention = !ol.support ? 'INCONCLUSIVE (support)' : U < DELTA && ol.guards.deaths ? 'RETAINED' : Lb > DELTA ? 'NOT RETAINED' : 'INCONCLUSIVE';
  return { rule: { DELTA, ...RULE }, newSkill: { verdict: !nw.support ? 'INSUFFICIENT' : learned ? 'LEARNED' : 'NOT LEARNED', ...nw },
    retention: { verdict: retention, upper95: U, lower95: Lb, ...ol }, stage2: learned && retention === 'RETAINED' ? 'PASS' : 'FAIL',
    matrix: { S1: { old: ol.arms.init.meanDamage, new: nw.arms.init.meanDamage }, S2: { old: ol.arms.trained.meanDamage, new: nw.arms.trained.meanDamage } } };
}
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, '..', 'verdict-stage2.json');
  if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const eps = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const v = scoreAll(eps); v.scoredAt = new Date().toISOString(); fs.writeFileSync(out, JSON.stringify(v, null, 1));
  console.log(`VERDICT ${JSON.stringify({ stage2: v.stage2, newSkill: { verdict: v.newSkill.verdict, mean: v.newSkill.meanDiff, p: v.newSkill.signFlipP, guards: v.newSkill.guards }, retention: { verdict: v.retention.verdict, mean: v.retention.meanDiff, upper95: v.retention.upper95 }, matrix: v.matrix })}`);
}
module.exports = { scoreAll, DELTA };
