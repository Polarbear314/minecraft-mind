// CD one-score rule (PROTOCOL-FROZEN.md; frozen before any diagnostic play).  node score_cd.js <dir> -> <dir>/../verdict-cd.json
// Unit: independent base cluster (base + 180-degree twin). Paired difference per scenario = damage(c3) - damage(S1);
// cluster value = mean of its valid pairs. Test: one-sided sign-flip (200,000 draws, seed 424242, the SP4/SC statistic) and a
// cluster bootstrap 95 % CI (20,000 draws, seed 515151). Primary outcome: total real damage per 10-s episode.
// USEFUL      = >= 39 clusters, mean < 0, p < 0.05, bootstrap upper < 0, deaths c3 <= S1, still share c3 <= S1 + 0.05.
// NOT USEFUL  = support and not USEFUL and (bootstrap lower > -1.0  OR  a guard failed with mean < 0)
//               (i.e. benefits larger than 1 HP / 10 s are excluded, or the benefit comes with more deaths / inactivity).
// INCONCLUSIVE otherwise (including INSUFFICIENT support).
// TRANSFER-GO (gate for ONE Stage-B candidate) = USEFUL and mean <= -2.0: the SC held-out design detects ~1.8 at 80 % power,
// so a critic advantage below 2 HP cannot credibly give a detectable student improvement after imperfect transfer.
// Descriptive only: fire contact, ignition, moves into flagged directions, toward zombie, movement, ties, C3-vs-S1 agreement.
const fs = require('fs');
const path = require('path');
const { rng } = require('../survival-cumulative/scenv');

const RULE = { MIN: 39, ALPHA: 0.05, DRAWS: 200000, SEED: 424242, BOOT: 20000, BSEED: 515151, STILL: 0.05, NOTUSEFUL_LB: -1.0, GO: -2.0 };
const DIRS = ['+x', '-x', '+z', '-z'];
const valid = (e) => e && e.steps && (e.steps.length === 20 || e.died) && e.steps[0] && e.steps[0].raw && e.steps[0].raw.zombie;
const base = (id) => id.replace(/-(c3|init)$/, '');
const cluster = (id) => base(id).replace(/r$/, '');
function signFlipP(d) { const obs = d.reduce((s, x) => s + x, 0); const r = rng(RULE.SEED); let k = 0; for (let i = 0; i < RULE.DRAWS; i++) { let s = 0; for (const x of d) s += r() < 0.5 ? x : -x; if (s <= obs + 1e-12) k += 1; } return (k + 1) / (RULE.DRAWS + 1); }
function boot(d) { const r = rng(RULE.BSEED); const m = []; for (let i = 0; i < RULE.BOOT; i++) { let s = 0; for (let j = 0; j < d.length; j++) s += d[Math.floor(r() * d.length)]; m.push(s / d.length); } m.sort((a, b) => a - b); return [m[Math.floor(0.025 * RULE.BOOT)], m[Math.floor(0.975 * RULE.BOOT) - 1]]; }
function arm(xs) {
  const st = xs.flatMap((e) => e.steps); const mv = st.filter((s) => s.act !== 'stay'); const acts = {}; for (const s of st) acts[s.act] = (acts[s.act] || 0) + 1;
  const toward = mv.filter((s) => { if (!s.raw || !s.raw.zombie) return false; const dx = s.raw.zombie[0] - s.raw.pos[0]; const dz = s.raw.zombie[2] - s.raw.pos[2]; const v = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[s.act]; return (v[0] * dx + v[1] * dz) / Math.hypot(dx, dz) > 0.7; }).length;
  const n = xs.length || 1;
  return { episodes: xs.length, meanDamage: xs.reduce((s, e) => s + e.damage, 0) / n, deaths: xs.filter((e) => e.died).length, zeroDamage: xs.filter((e) => e.damage === 0).length,
    stillShare: st.length ? st.filter((s) => s.moved < 0.2).length / st.length : null, blockedMoveShare: mv.length ? mv.filter((s) => s.moved < 0.2).length / mv.length : null,
    meanMovedPerEp: xs.reduce((s, e) => s + e.moved, 0) / n, steps: st.length, moves: mv.length, stays: st.length - mv.length,
    actionShare: Object.fromEntries(Object.entries(acts).map(([k, v]) => [k, Math.round((v / st.length) * 1000) / 1000])),
    movesIntoFire: mv.filter((s) => s.raw && s.raw.fire && s.raw.fire[DIRS.indexOf(s.act)] === 1).length,
    fireContactSteps: st.filter((s) => (s.fireEnd != null && s.fireEnd > -20) || s.inFireEnd).length, ignitedSteps: st.filter((s) => s.fireEnd != null && s.fireEnd > 0).length,
    towardZombie: toward, tieSteps: st.filter((s) => s.ties > 1).length,
    agreeWithS1Greedy: st.filter((s) => s.s1Greedy != null).length ? st.filter((s) => s.s1Greedy != null && s.a === s.s1Greedy).length / st.filter((s) => s.s1Greedy != null).length : null };
}
function scoreAll(eps) {
  const by = {}; for (const e of eps) if (e.arm === 'c3' || e.arm === 'init') (by[base(e.id)] = by[base(e.id)] || {})[e.arm] = e;
  const pairs = Object.entries(by).filter(([, p]) => valid(p.c3) && valid(p.init)).map(([id, p]) => ({ id, c: cluster(id), diff: p.c3.damage - p.init.damage }));
  const cl = {}; for (const p of pairs) (cl[p.c] = cl[p.c] || []).push(p.diff);
  const d = Object.values(cl).map((v) => v.reduce((s, x) => s + x, 0) / v.length);
  const mean = d.length ? d.reduce((s, x) => s + x, 0) / d.length : null; const p = d.length ? signFlipP(d) : null; const ci = d.length > 1 ? boot(d) : null;
  const ids = new Set(pairs.map((q) => q.id)); const A = arm(eps.filter((e) => e.arm === 'c3' && ids.has(base(e.id)))); const B = arm(eps.filter((e) => e.arm === 'init' && ids.has(base(e.id))));
  const support = d.length >= RULE.MIN; const guards = { deaths: A.deaths <= B.deaths, still: A.stillShare <= B.stillShare + RULE.STILL };
  const useful = support && mean < 0 && p < RULE.ALPHA && ci[1] < 0 && guards.deaths && guards.still;
  const notUseful = support && !useful && (ci[0] > RULE.NOTUSEFUL_LB || (mean < 0 && (!guards.deaths || !guards.still)));
  const verdict = useful ? 'USEFUL' : notUseful ? 'NOT USEFUL' : support ? 'INCONCLUSIVE' : 'INCONCLUSIVE (support)';
  return { rule: RULE, verdict, transferGo: useful && mean <= RULE.GO, clusters: d.length, pairs: pairs.length, support, meanDiff: mean, boot95: ci, signFlipP: p,
    sdCluster: d.length > 1 ? Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / (d.length - 1)) : null,
    better: d.filter((x) => x < 0).length, worse: d.filter((x) => x > 0).length, tied: d.filter((x) => x === 0).length, guards, arms: { c3: A, S1: B } };
}
if (require.main === module) {
  const dir = process.argv[2]; const out = path.join(dir, '..', 'verdict-cd.json');
  if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const files = fs.readdirSync(dir).filter((f) => /^cd-\d{3}-(c3|init)\.jsonl$/.test(f));
  if (files.length !== 24) throw new Error(`expected 24 diagnostic files, matched ${files.length} in ${dir}`);
  const eps = files.flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const v = scoreAll(eps); v.files = files.length; v.episodes = eps.length; v.scoredAt = new Date().toISOString(); fs.writeFileSync(out, JSON.stringify(v, null, 1));
  console.log(`VERDICT ${JSON.stringify({ verdict: v.verdict, transferGo: v.transferGo, mean: v.meanDiff, boot95: v.boot95, p: v.signFlipP, clusters: v.clusters, guards: v.guards, dmg: { c3: v.arms.c3.meanDamage, S1: v.arms.S1.meanDamage } })}`);
}
module.exports = { scoreAll, arm, base, cluster, RULE };
