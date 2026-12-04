// MC: matched-pair verdict for a pairs plan (eval<k>: D = mc<k> vs P = its parent; confirm: D = final descendant vs P = original F1),
// scored ONCE (writes scores/EVAL-SCORE-<plan>.json; refuses if it exists). FALL's rule (score_test.js), with 20 hazard pairs:
// unit = matched scenario pair; d = primary(D) - primary(P), primary = fall damage HP + 20*deaths; t 95 % CI; exact sign-flip p2.
// ESTABLISHED (useful fall avoidance) requires ALL of (a) CI upper < 0 and p2 < .05; (b) hazard cells D >= 0.8 x P and paired stillness
// CI upper < +0.10; (c) control cells D >= 0.8 x P; (d) D decision authority over ALL ticks > 0.70.
// (a) alone: LOWER FALL HARM BUT NOT ESTABLISHED; CI lower > 0: WORSE; else NO CLEAR DIFFERENCE; < 16 complete hazard pairs: INCONCLUSIVE.
//   node score_cycle.js <plan>
const fs = require('fs'); const path = require('path');
const AS = require('./mc_arr_score.js');
const { paired, arm } = require('../fall-retention/score_test.js'); // pure helpers (frozen FALL code)
function score(name) {
  const OUT = path.join(__dirname, 'scores', `EVAL-SCORE-${name}.json`);
  if (fs.existsSync(OUT)) return JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', `run-${name}.json`), 'utf8'));
  const eps = AS.plan(name); const by = {}; for (const e of eps) (by[`${e.family}:${e.seed}`] = by[`${e.family}:${e.seed}`] || {})[e.arm] = e;
  const planned = [...new Set(plan.episodes.map((e) => `${e.family}:${e.seed}`))];
  const pairs = []; const lost = [];
  for (const k of planned) { const p = by[k] || {}; if (p.D && p.P && p.D.status === 'ok' && p.P.status === 'ok') pairs.push({ key: k, family: k.split(':')[0], C: p.D, F: p.P }); else lost.push({ key: k, D: p.D ? p.D.status : 'missing', P: p.P ? p.P.status : 'missing' }); }
  const H = pairs.filter((p) => p.family !== 'C'); const K = pairs.filter((p) => p.family === 'C');
  const all = { D: arm(pairs.map((p) => p.C)), P: arm(pairs.map((p) => p.F)) };
  const res = { plan: name, arms: plan.arms, scoredAt: new Date().toISOString(), plannedPairs: planned.length, completePairs: pairs.length, hazardPairs: H.length, controlPairs: K.length, lost,
    primary: paired(H, (e) => e.primary), fallHarm: paired(H, (e) => e.fallHarm), deaths: paired(pairs, (e) => e.deaths), cells: paired(H, (e) => e.cells), still: paired(H, (e) => e.stillShare), farthest: paired(H, (e) => e.farthest),
    authority: paired(pairs, (e) => e.authority), effective: paired(pairs, (e) => e.effectiveAuthority),
    byFamily: Object.fromEntries(['A', 'U', 'C'].map((f) => { const P = pairs.filter((p) => p.family === f); return [f, { n: P.length, primary: paired(P, (e) => e.primary), cells: paired(P, (e) => e.cells), still: paired(P, (e) => e.stillShare), D: arm(P.map((p) => p.C)), P: arm(P.map((p) => p.F)) }]; })),
    armTotals: all };
  const hD = arm(H.map((p) => p.C)); const hP = arm(H.map((p) => p.F)); const kD = arm(K.map((p) => p.C)); const kP = arm(K.map((p) => p.F));
  const g = { a: !!(res.primary.ci95 && res.primary.ci95[1] < 0 && res.primary.p2 < 0.05),
    b: !!(hP.meanCells && hD.meanCells >= 0.8 * hP.meanCells && res.still.ci95 && res.still.ci95[1] < 0.10),
    c: !!(kP.meanCells && kD.meanCells >= 0.8 * kP.meanCells), d: !!(all.D.authorityPooled > 0.70) };
  res.guards = { ...g, hazardCellsRatio: hP.meanCells ? hD.meanCells / hP.meanCells : null, controlCellsRatio: kP.meanCells ? kD.meanCells / kP.meanCells : null, authorityD: all.D.authorityPooled, authorityP: all.P.authorityPooled };
  res.verdict = H.length < 16 ? 'INCONCLUSIVE (technical: fewer than 16 complete hazard pairs)'
    : g.a && g.b && g.c && g.d ? 'ESTABLISHED (useful fall avoidance)'
      : g.a ? `LOWER FALL HARM BUT NOT ESTABLISHED (guard failed: ${['b', 'c', 'd'].filter((k) => !g[k]).join(',')})`
        : res.primary.ci95 && res.primary.ci95[0] > 0 ? 'WORSE (more fall harm)' : 'NO CLEAR DIFFERENCE';
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  return res;
}
module.exports = { score };
if (require.main === module) {
  const r = score(process.argv[2]);
  console.log(JSON.stringify({ verdict: r.verdict, primary: { mean: r.primary.mean, ci95: r.primary.ci95, p2: r.primary.p2, n: r.primary.n }, guards: r.guards, D: { fallHarm: r.armTotals.D.fallHarm, deaths: r.armTotals.D.deaths, cells: r.armTotals.D.meanCells, walkFall: r.armTotals.D.survivalWalkFallShare }, P: { fallHarm: r.armTotals.P.fallHarm, deaths: r.armTotals.P.deaths, cells: r.armTotals.P.meanCells, walkFall: r.armTotals.P.survivalWalkFallShare } }));
}
