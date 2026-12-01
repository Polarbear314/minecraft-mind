// SDC one-score rule (PROTOCOL.md, frozen before any SDC model data).  node score_sdc.js <eval-dir> -> <eval-dir>/../verdict-sdc.json
// Arms: trained = D1 (candidate), init = S1 (its direct parent, the retained learned avoidance policy).
// Unit: independent base-scenario cluster (base + 180-degree twin).  Statistics: sp4/score_sp4.js compare() UNCHANGED
// (one-sided sign-flip on cluster means, 200,000 draws, seed 424242; guards deaths D1 <= S1 and still share <= S1 + 0.05).
// Primary outcome = total real health lost per 10-s episode (zombie + lava + burn; a death ends the episode).
// NEW SKILL (fresh cobweb fields WT/WU, Amendment 1, 48 clusters): LEARNED = >= 39 clusters + mean D1-S1 < 0 + p < 0.05 + both guards.
// RETENTION (fresh hazard-free QG open / QH pillars, 48 clusters): margin DELTA = 1.5 HP/10 s (unchanged since SP4E).
//   U / Lb = mean +/- t(0.95, n-1) * SE.  RETAINED = >= 38 clusters + U < DELTA + deaths D1 <= S1 + still guard;
//   NOT RETAINED = Lb > DELTA; otherwise INCONCLUSIVE.
// KEEP (sandbox only) = LEARNED and RETAINED; everything else REJECT.  Descriptive (never gating): lava contact, deaths,
// moves into lava-flagged directions, moves toward the zombie, action shares.
const fs = require('fs');
const path = require('path');
const { compare, RULE } = require('../sp4/score_sp4');

const DELTA = 1.5; const MIN = { NEW: 39, OLD: 38 }; const NEW_L = ['WT', 'WU']; const OLD_L = ['QG', 'QH'];
function tq95(df) { const t = { 1: 6.314, 2: 2.92, 3: 2.353, 4: 2.132, 5: 2.015, 10: 1.812, 15: 1.753, 20: 1.725, 25: 1.708, 30: 1.697, 40: 1.684, 60: 1.671, 120: 1.658 }; const ks = Object.keys(t).map(Number).sort((a, b) => a - b); for (const k of ks) if (df <= k) return t[k]; return 1.645; }
function describe(eps) {
  const out = {};
  for (const arm of ['init', 'trained']) {
    const E = eps.filter((e) => e.arm === arm); const st = E.flatMap((e) => e.steps); const mv = st.filter((s) => s.act !== 'stay');
    const haz = (raw) => [0, 1, 2, 3].map((i) => Math.max((raw.lava || [])[i] || 0, (raw.web || [])[i] || 0));
    const into = mv.filter((s) => s.raw && haz(s.raw)[['+x', '-x', '+z', '-z'].indexOf(s.act)] === 1).length;
    const toward = mv.filter((s) => { if (!s.raw || !s.raw.zombie) return false; const dx = s.raw.zombie[0] - s.raw.pos[0]; const dz = s.raw.zombie[2] - s.raw.pos[2]; const v = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[s.act]; return (v[0] * dx + v[1] * dz) / Math.hypot(dx, dz) > 0.7; }).length;
    out[arm] = { episodes: E.length, deaths: E.filter((e) => e.died).length, steps: st.length, moves: mv.length, movesIntoHazardFlagged: into,
      statesWithHazardFlag: st.filter((s) => s.raw && haz(s.raw).some((x) => x)).length, hazardContactSteps: st.filter((s) => s.inLavaEnd || s.inWebEnd).length,
      episodesWithHazardContact: E.filter((e) => e.steps.some((s) => s.inLavaEnd || s.inWebEnd)).length, towardZombie: toward, meanMoved: E.length ? E.reduce((s, e) => s + (e.moved || 0), 0) / E.length : null };
  }
  return out;
}
function scoreAll(eps) {
  const n = eps.filter((e) => NEW_L.includes(e.layout)); const o = eps.filter((e) => OLD_L.includes(e.layout));
  const nw = compare(n, 'trained', 'init', MIN.NEW); const ol = compare(o, 'trained', 'init', MIN.OLD);
  const learned = nw.support && nw.significant && nw.guards.deaths && nw.guards.still;
  const se = ol.sdCluster != null ? ol.sdCluster / Math.sqrt(ol.clusters) : null; const t = tq95(Math.max(1, ol.clusters - 1));
  const U = ol.meanDiff != null && se != null ? ol.meanDiff + t * se : null; const Lb = ol.meanDiff != null && se != null ? ol.meanDiff - t * se : null;
  const retention = !ol.support ? 'INCONCLUSIVE (support)' : U < DELTA && ol.guards.deaths && ol.guards.still ? 'RETAINED' : Lb > DELTA ? 'NOT RETAINED' : 'INCONCLUSIVE';
  const newVerdict = !nw.support ? 'INSUFFICIENT' : learned ? 'LEARNED' : 'NOT LEARNED';
  return { rule: { DELTA, MIN, NEW_L, OLD_L, ...RULE }, newSkill: { verdict: newVerdict, ...nw },
    retention: { verdict: retention, upper95: U, lower95: Lb, ...ol }, decision: newVerdict === 'LEARNED' && retention === 'RETAINED' ? 'KEEP' : 'REJECT',
    matrix: { S1: { old: ol.arms.init.meanDamage, new: nw.arms.init.meanDamage }, D1: { old: ol.arms.trained.meanDamage, new: nw.arms.trained.meanDamage } },
    descriptive: { newTest: describe(n), oldTest: describe(o) } };
}
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, '..', 'verdict-sdc.json');
  if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const files = fs.readdirSync(dir).filter((f) => /^(newT|oldT)-.*\.jsonl$/.test(f));
  if (!files.length) throw new Error(`no eval files matched in ${dir}`);
  const eps = files.flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const ids = eps.map((e) => e.id); if (new Set(ids).size !== ids.length) throw new Error('duplicate episode ids in eval files');
  const v = scoreAll(eps); v.files = files.length; v.episodes = eps.length; v.scoredAt = new Date().toISOString(); fs.writeFileSync(out, JSON.stringify(v, null, 1));
  console.log(`VERDICT ${JSON.stringify({ decision: v.decision, newSkill: { verdict: v.newSkill.verdict, mean: v.newSkill.meanDiff, ci: v.newSkill.ci95approx, p: v.newSkill.signFlipP, clusters: v.newSkill.clusters, guards: v.newSkill.guards }, retention: { verdict: v.retention.verdict, mean: v.retention.meanDiff, upper95: v.retention.upper95, lower95: v.retention.lower95, clusters: v.retention.clusters, guards: v.retention.guards }, matrix: v.matrix })}`);
}
module.exports = { scoreAll, describe, DELTA, MIN };
