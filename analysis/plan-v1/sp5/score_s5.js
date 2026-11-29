// SP5 one-score rule (PROTOCOL-SP5.md, frozen before any SP5 data).  node score_s5.js <eval-dir> -> <eval-dir>/../verdict-sp5.json
// Arms: trained = S3 (descendant), init = S2 (its direct parent). Unit: independent base-scenario cluster (base + twin).
// Statistics: sp4/score_sp4.js compare() unchanged (one-sided sign-flip on cluster means, 200,000 draws, seed 424242;
// guards deaths S3 <= S2 and still share S3 <= S2 + 0.05; still = steps that moved < 0.2 blocks, incl. failed moves).
// NEW SKILL (UF pillars / UG walls, 48 clusters): LEARNED = >= 39 clusters + mean S3-S2 < 0 + p < 0.05 + both guards.
// RETENTION (QC open / QD pillars, 48 clusters): margin DELTA = 1.5 damage/10 s (unchanged from SP4).
//   U / Lb = mean +/- t(0.95, n-1) * SE of cluster means. RETAINED = >= 38 clusters + U < DELTA + deaths S3 <= S2;
//   NOT RETAINED = Lb > DELTA; otherwise INCONCLUSIVE.  SP5 PASS = LEARNED and RETAINED.
const fs = require('fs');
const path = require('path');
const { compare, RULE } = require('../sp4/score_sp4');

const DELTA = 1.5; const MIN = { NEW: 39, OLD: 38 };
function tq95(df) { const t = { 1: 6.314, 2: 2.92, 3: 2.353, 4: 2.132, 5: 2.015, 10: 1.812, 15: 1.753, 20: 1.725, 25: 1.708, 30: 1.697, 40: 1.684, 60: 1.671, 120: 1.658 }; const ks = Object.keys(t).map(Number).sort((a, b) => a - b); for (const k of ks) if (df <= k) return t[k]; return 1.645; }
function scoreAll(eps) {
  const n = eps.filter((e) => e.layout === 'UF' || e.layout === 'UG'); const o = eps.filter((e) => e.layout === 'QC' || e.layout === 'QD');
  const nw = compare(n, 'trained', 'init', MIN.NEW); const ol = compare(o, 'trained', 'init', MIN.OLD);
  const learned = nw.support && nw.significant && nw.guards.deaths && nw.guards.still;
  const se = ol.sdCluster != null ? ol.sdCluster / Math.sqrt(ol.clusters) : null; const t = tq95(Math.max(1, ol.clusters - 1));
  const U = ol.meanDiff != null && se != null ? ol.meanDiff + t * se : null; const Lb = ol.meanDiff != null && se != null ? ol.meanDiff - t * se : null;
  const retention = !ol.support ? 'INCONCLUSIVE (support)' : U < DELTA && ol.guards.deaths ? 'RETAINED' : Lb > DELTA ? 'NOT RETAINED' : 'INCONCLUSIVE';
  return { rule: { DELTA, MIN, ...RULE }, newSkill: { verdict: !nw.support ? 'INSUFFICIENT' : learned ? 'LEARNED' : 'NOT LEARNED', ...nw },
    retention: { verdict: retention, upper95: U, lower95: Lb, ...ol }, sp5: learned && retention === 'RETAINED' ? 'PASS' : 'FAIL',
    matrix: { S2: { old: ol.arms.init.meanDamage, new: nw.arms.init.meanDamage }, S3: { old: ol.arms.trained.meanDamage, new: nw.arms.trained.meanDamage } } };
}
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, '..', 'verdict-sp5.json');
  if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const eps = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const v = scoreAll(eps); v.scoredAt = new Date().toISOString(); fs.writeFileSync(out, JSON.stringify(v, null, 1));
  console.log(`VERDICT ${JSON.stringify({ sp5: v.sp5, newSkill: { verdict: v.newSkill.verdict, mean: v.newSkill.meanDiff, p: v.newSkill.signFlipP, clusters: v.newSkill.clusters, guards: v.newSkill.guards }, retention: { verdict: v.retention.verdict, mean: v.retention.meanDiff, upper95: v.retention.upper95, lower95: v.retention.lower95, clusters: v.retention.clusters }, matrix: v.matrix })}`);
}
module.exports = { scoreAll, DELTA, MIN };
