// FALL study: the fall-skill verdict (PROTOCOL.md §7), scored ONCE over plan 'test' (candidate C = fa1 vs parent F = F1, matched pairs).
//   node score_test.js            -> writes FALL-TEST-SCORE.json (refuses if it exists)
// Unit = one matched scenario pair (same family+seed, both arms; scenarios built pristine for each episode). Complete pairs only (a
// technically failed episode removes its pair; counted). Hazard pairs = families A (in-family new seeds) + U (unseen family).
// d = primary(C) - primary(F), primary = fall damage HP (server statistic) + 20 * deaths. t 95 % CI; two-sided sign-flip p
// (exact for n <= 20, otherwise 200000 seeded Monte-Carlo flips).
// ESTABLISHED (useful fall avoidance) requires ALL of:
//   (a) hazard pairs: CI upper < 0 and p2 < 0.05;
//   (b) hazard pairs: mean cells visited C >= 0.8 x F, and paired stillness difference (C - F) CI upper < +0.10;
//   (c) safe-terrain controls (family C): mean cells visited C >= 0.8 x F;
//   (d) candidate decision authority (model_fresh share over ALL test ticks) > 0.70.
// (a) without (b)/(c)/(d): LOWER FALL HARM BUT NOT ESTABLISHED (named guard). CI lower > 0: WORSE. Otherwise NO CLEAR DIFFERENCE.
// Fewer than 26 complete hazard pairs (of 32): INCONCLUSIVE (technical).
const fs = require('fs'); const path = require('path');
const AS = require('./arr_score.js');
const OUT = path.join(__dirname, 'FALL-TEST-SCORE.json');
const mean = (x) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
const sd = (x) => { if (x.length < 2) return null; const m = mean(x); return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)); };
const T975 = { 1: 12.71, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228, 12: 2.179, 15: 2.131, 20: 2.086, 25: 2.06, 30: 2.042, 40: 2.021 };
const t975 = (df) => { for (const k of Object.keys(T975).map(Number).sort((a, b) => a - b)) if (df <= k) return T975[k]; return 1.96; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function signFlip2(d) {
  const n = d.length; if (!n) return null; const obs = Math.abs(d.reduce((a, b) => a + b, 0)); let ge = 0;
  if (n <= 20) { const N = 1 << n; for (let m = 0; m < N; m++) { let s = 0; for (let i = 0; i < n; i++) s += (m >> i) & 1 ? -d[i] : d[i]; if (Math.abs(s) >= obs - 1e-9) ge += 1; } return ge / N; }
  const r = rng(20261203); const N = 200000; for (let k = 0; k < N; k++) { let s = 0; for (let i = 0; i < n; i++) s += r() < 0.5 ? -d[i] : d[i]; if (Math.abs(s) >= obs - 1e-9) ge += 1; } return (ge + 1) / (N + 1);
}
function paired(pairs, f) {
  const d = pairs.map((p) => [f(p.C), f(p.F)]).filter(([x, y]) => x != null && y != null).map(([x, y]) => x - y);
  const m = mean(d); const s = sd(d); const h = s != null ? t975(d.length - 1) * s / Math.sqrt(d.length) : null;
  return { n: d.length, mean: m, ci95: h != null ? [m - h, m + h] : null, p2: signFlip2(d), diffs: d.map((v) => Math.round(v * 100) / 100) };
}
function arm(eps) {
  const T = eps.reduce((a, e) => a + e.ticks, 0); const cats = {}; for (const e of eps) for (const [k, v] of Object.entries(e.cats)) cats[k] = (cats[k] || 0) + v;
  const walks = {}; for (const e of eps) for (const [k, v] of Object.entries(e.walkCls)) walks[k] = (walks[k] || 0) + v;
  const sw = Object.entries(walks).filter(([k]) => k.startsWith('survival:')).reduce((a, [, v]) => a + v, 0);
  return { episodes: eps.length, ticks: T, authorityPooled: T ? (cats.model_fresh || 0) / T : null, effectivePooled: T ? eps.reduce((a, e) => a + e.effectiveAuthority * e.ticks, 0) / T : null, cats,
    fallHarm: eps.reduce((a, e) => a + e.fallHarm, 0), deaths: eps.reduce((a, e) => a + e.deaths, 0), damageEvents: eps.reduce((a, e) => a + e.dmgEvents, 0), episodesWithFallDamage: eps.filter((e) => e.fallHarm > 0).length,
    meanPrimary: mean(eps.map((e) => e.primary)), meanCells: mean(eps.map((e) => e.cells)), meanFarthest: mean(eps.map((e) => e.farthest)), meanStill: mean(eps.map((e) => e.stillShare)), modelStay: mean(eps.map((e) => e.modelStayShare)),
    walks, survivalWalkFallShare: sw ? (walks['survival:fall'] || 0) / sw : null, roles: eps.reduce((a, e) => { for (const [k, v] of Object.entries(e.roles)) a[k] = (a[k] || 0) + v; return a; }, {}),
    servedMismatch: eps.reduce((a, e) => a + e.servedMismatch, 0) };
}
if (require.main === module) {
  if (fs.existsSync(OUT)) { console.log('scored once'); process.exit(0); }
  if (!fs.existsSync(path.join(__dirname, 'FROZEN.json')) || !fs.existsSync(path.join(__dirname, 'CANDIDATE.json'))) throw new Error('freeze/candidate missing');
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', 'test.json'), 'utf8'));
  const eps = AS.plan('test'); const by = {}; for (const e of eps) (by[`${e.family}:${e.seed}`] = by[`${e.family}:${e.seed}`] || {})[e.arm] = e;
  const planned = [...new Set(plan.episodes.map((e) => `${e.family}:${e.seed}`))];
  const pairs = []; const lost = [];
  for (const k of planned) { const p = by[k] || {}; if (p.C && p.F && p.C.status === 'ok' && p.F.status === 'ok') pairs.push({ key: k, family: k.split(':')[0], C: p.C, F: p.F }); else lost.push({ key: k, C: p.C ? p.C.status : 'missing', F: p.F ? p.F.status : 'missing' }); }
  const H = pairs.filter((p) => p.family !== 'C'); const K = pairs.filter((p) => p.family === 'C');
  const all = { C: arm(pairs.flatMap((p) => [p.C])), F: arm(pairs.flatMap((p) => [p.F])) };
  const res = { scoredAt: new Date().toISOString(), plannedPairs: planned.length, completePairs: pairs.length, hazardPairs: H.length, controlPairs: K.length, lost,
    primary: paired(H, (e) => e.primary), fallHarm: paired(H, (e) => e.fallHarm), deaths: paired(H, (e) => e.deaths), cells: paired(H, (e) => e.cells), still: paired(H, (e) => e.stillShare), farthest: paired(H, (e) => e.farthest),
    authority: paired(pairs, (e) => e.authority),
    byFamily: Object.fromEntries(['A', 'U', 'C'].map((f) => { const P = pairs.filter((p) => p.family === f); return [f, { n: P.length, primary: paired(P, (e) => e.primary), cells: paired(P, (e) => e.cells), still: paired(P, (e) => e.stillShare), C: arm(P.map((p) => p.C)), F: arm(P.map((p) => p.F)) }]; })),
    arms: all };
  const hC = arm(H.map((p) => p.C)); const hF = arm(H.map((p) => p.F)); const kC = arm(K.map((p) => p.C)); const kF = arm(K.map((p) => p.F));
  const g = { a: !!(res.primary.ci95 && res.primary.ci95[1] < 0 && res.primary.p2 < 0.05),
    b: !!(hF.meanCells && hC.meanCells >= 0.8 * hF.meanCells && res.still.ci95 && res.still.ci95[1] < 0.10),
    c: !!(kF.meanCells && kC.meanCells >= 0.8 * kF.meanCells), d: !!(all.C.authorityPooled > 0.70) };
  res.guards = { ...g, hazardCellsRatio: hF.meanCells ? hC.meanCells / hF.meanCells : null, controlCellsRatio: kF.meanCells ? kC.meanCells / kF.meanCells : null, candidateAuthority: all.C.authorityPooled };
  res.verdict = H.length < 26 ? 'INCONCLUSIVE (technical: fewer than 26 complete hazard pairs)'
    : g.a && g.b && g.c && g.d ? 'ESTABLISHED (useful fall avoidance)'
      : g.a ? `LOWER FALL HARM BUT NOT ESTABLISHED (guard failed: ${['b', 'c', 'd'].filter((k) => !g[k]).join(',')})`
        : res.primary.ci95 && res.primary.ci95[0] > 0 ? 'WORSE (more fall harm)' : 'NO CLEAR DIFFERENCE';
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ verdict: res.verdict, primary: { mean: res.primary.mean, ci95: res.primary.ci95, p2: res.primary.p2, n: res.primary.n }, guards: res.guards, armsC: { fallHarm: all.C.fallHarm, deaths: all.C.deaths, cells: all.C.meanCells, authority: all.C.authorityPooled }, armsF: { fallHarm: all.F.fallHarm, deaths: all.F.deaths, cells: all.F.meanCells, authority: all.F.authorityPooled } }, null, 1));
}
module.exports = { paired, signFlip2, arm };
