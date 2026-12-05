// R1: score the r1 plan ONCE (writes SCORE-r1.json; refuses to rescore). Pure over sandbox/r1-arr/runs/<plan>.
//   node score_r1.js [plan]      (plan default r1; 'r1smoke' allowed for the technical smoke, never a verdict)
// Per episode: multicycle/mc_arr_score.episode (FALL/MC measures, unchanged) + a mechanism block over Survival model walks:
//   execWalks; classMismatch = question's ground class (rows_fall.classOf on the served question) != ground class at the acting tick
//   (aff.ground, decision time); execDrop = acting-tick class fall/fallfar; r1Drops = ticks whose Survival role yielded 'moved';
//   qposStale (R1 arms only; question qpos logged) = |qpos - decision pos| > 0.5, decision pos = previous tick's logged pos (approx.).
// Comparisons (matched by seed; FALL rule, frozen score_test helpers): H1 = R vs C (primary), H2 = R vs G (secondary), G vs C descriptive.
const fs = require('fs'); const path = require('path');
const AS = require('../multicycle/mc_arr_score.js');
const MDLS = require('../model-directed-loop/mdl_score.js');
const RF = require('../fall-retention/rows_fall.js');
const { paired, arm } = require('../fall-retention/score_test.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const RUNS = path.join(M, 'sandbox', 'r1-arr', 'runs');
const INTEGRITY_MAX_MISMATCH = 0.03;
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
function mechanism(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const end = rec.death ? rec.death.ts : (rec.playEnd || '9'); const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= end;
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const all = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = new Map(files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival').map((q) => [q.ts, q]));
  const gt = readLines(path.join(dir, 'gt.jsonl'));
  const ev = []; for (let i = 1; i < gt.length; i++) { const d = (gt[i].dmg || 0) - (gt[i - 1].dmg || 0); if (d > 0) ev.push({ ms: (Date.parse(gt[i - 1].ts) + Date.parse(gt[i].ts)) / 2, hp: d / 10 }); }
  const m = { execWalks: 0, classMismatch: 0, mismatchHP: 0, execDrop: 0, execDropHP: 0, r1Drops: 0, qposKnown: 0, qposStale: 0, noQuestion: 0 };
  for (let i = 0; i < all.length; i++) {
    const t = all[i]; if (!inWin(t.ts)) continue; const a = t.action || {}; const p = a.prov || {};
    const sr = (p.roles || {}).survival; if (sr && sr.yieldWhy === 'moved') m.r1Drops += 1;
    if (a.learned !== 'survival' || MDLS.catOf(t) !== 'model_fresh' || a.type !== 'walk') continue;
    m.execWalks += 1; const nx = all[i + 1]; const t0 = Date.parse(t.ts); const t1 = nx ? Date.parse(nx.ts) : Infinity;
    const harm = ev.filter((e) => e.ms >= t0 && e.ms < t1).reduce((s, e) => s + e.hp, 0);
    const dirn = (p.key || '').replace('walk ', ''); const tc = AS.groundClass(t.aff && t.aff.ground && t.aff.ground[dirn]);
    if (tc === 'fall' || tc === 'fallfar') { m.execDrop += 1; m.execDropHP += harm; }
    const q = qs.get(p.q); if (!q) { m.noQuestion += 1; continue; }
    const qc = RF.classOf(p.key, q.situation).replace('walk:', ''); if (qc !== tc) { m.classMismatch += 1; m.mismatchHP += harm; }
    const dec = i > 0 ? all[i - 1].pos : null;
    if (q.qpos && dec) { m.qposKnown += 1; if (Math.hypot(q.qpos.x - dec.x, q.qpos.z - dec.z) > 0.5 || Math.abs(q.qpos.y - dec.y) > 0.5) m.qposStale += 1; }
  }
  return m;
}
const sumM = (eps) => { const s = {}; for (const e of eps) for (const [k, v] of Object.entries(e.mech)) s[k] = (s[k] || 0) + v; s.mismatchShare = s.execWalks ? s.classMismatch / s.execWalks : null; s.execDropShare = s.execWalks ? s.execDrop / s.execWalks : null; s.qposStaleShare = s.qposKnown ? s.qposStale / s.qposKnown : null; return s; };
function compare(by, planned, X, Y) {
  const pairs = []; const lost = [];
  for (const k of planned) { const p = by[k] || {}; if (p[X] && p[Y] && p[X].status === 'ok' && p[Y].status === 'ok') pairs.push({ key: k, family: k.split(':')[0], C: p[X], F: p[Y] }); else lost.push({ key: k, [X]: p[X] ? p[X].status : 'missing', [Y]: p[Y] ? p[Y].status : 'missing' }); }
  const H = pairs.filter((p) => p.family !== 'C'); const K = pairs.filter((p) => p.family === 'C');
  const all = { [X]: arm(pairs.map((p) => p.C)), [Y]: arm(pairs.map((p) => p.F)) };
  const res = { candidate: X, reference: Y, completePairs: pairs.length, hazardPairs: H.length, controlPairs: K.length, lost,
    primary: paired(H, (e) => e.primary), fallHarm: paired(H, (e) => e.fallHarm), deaths: paired(pairs, (e) => e.deaths), cells: paired(H, (e) => e.cells), still: paired(H, (e) => e.stillShare),
    authority: paired(pairs, (e) => e.authority), effective: paired(pairs, (e) => e.effectiveAuthority), armTotals: all,
    mechanism: { [X]: sumM(pairs.map((p) => p.C)), [Y]: sumM(pairs.map((p) => p.F)) } };
  const hX = arm(H.map((p) => p.C)); const hY = arm(H.map((p) => p.F)); const kX = arm(K.map((p) => p.C)); const kY = arm(K.map((p) => p.F));
  const g = { a: !!(res.primary.ci95 && res.primary.ci95[1] < 0 && res.primary.p2 < 0.05),
    b: !!(hY.meanCells && hX.meanCells >= 0.8 * hY.meanCells && res.still.ci95 && res.still.ci95[1] < 0.10),
    c: !!(kY.meanCells && kX.meanCells >= 0.8 * kY.meanCells), d: !!(all[X].authorityPooled > 0.70) };
  res.guards = { ...g, hazardCellsRatio: hY.meanCells ? hX.meanCells / hY.meanCells : null, controlCellsRatio: kY.meanCells ? kX.meanCells / kY.meanCells : null, authorityCandidate: all[X].authorityPooled, authorityReference: all[Y].authorityPooled };
  res.verdict = H.length < 16 ? 'INCONCLUSIVE (technical: fewer than 16 complete hazard pairs)'
    : g.a && g.b && g.c && g.d ? 'ESTABLISHED (useful fall avoidance)'
      : g.a ? `LOWER FALL HARM BUT NOT ESTABLISHED (guard failed: ${['b', 'c', 'd'].filter((k) => !g[k]).join(',')})`
        : res.primary.ci95 && res.primary.ci95[0] > 0 ? 'WORSE (more fall harm)' : 'NO CLEAR DIFFERENCE';
  return res;
}
function score(name = 'r1') {
  const OUT = path.join(__dirname, `SCORE-${name}.json`);
  if (name === 'r1' && fs.existsSync(OUT)) return JSON.parse(fs.readFileSync(OUT, 'utf8'));
  if (name === 'r1' && !fs.existsSync(path.join(__dirname, 'FROZEN.json'))) throw new Error('not frozen');
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', `${name}.json`), 'utf8'));
  const d = path.join(RUNS, name); const eps = fs.readdirSync(d).filter((x) => fs.existsSync(path.join(d, x, 'episode.json'))).sort().map((x) => ({ ...AS.episode(path.join(d, x)), mech: mechanism(path.join(d, x)) }));
  const by = {}; for (const e of eps) (by[`${e.family}:${e.seed}`] = by[`${e.family}:${e.seed}`] || {})[e.arm] = e;
  const planned = [...new Set(plan.episodes.map((e) => `${e.family}:${e.seed}`))];
  const perArm = Object.fromEntries(Object.keys(plan.arms).map((a) => { const E = eps.filter((e) => e.arm === a && e.status === 'ok'); return [a, { ...arm(E), mech: sumM(E), failed: eps.filter((e) => e.arm === a && e.status !== 'ok').map((e) => e.id) }]; }));
  const integ = {}; for (const a of Object.keys(plan.armEnv || {})) if ((plan.armEnv[a] || {}).MINDBOT_WALK_FRESH === 'on') { const mm = perArm[a].mech; integ[a] = { mismatchShare: mm.mismatchShare, r1Drops: mm.r1Drops, ok: mm.mismatchShare != null && mm.mismatchShare <= INTEGRITY_MAX_MISMATCH && mm.r1Drops > 0 }; }
  const res = { plan: name, scoredAt: new Date().toISOString(), arms: plan.arms, armEnv: plan.armEnv, episodes: eps.length, perArm, integrity: { rule: `R1 arms: class-mismatch share of executed Survival walks <= ${INTEGRITY_MAX_MISMATCH} and >= 1 'moved' yield`, arms: integ, valid: Object.values(integ).every((x) => x.ok) } };
  if (plan.arms.C && plan.arms.R) res.H1 = compare(by, planned, 'R', 'C');
  if (plan.arms.G && plan.arms.R) res.H2 = compare(by, planned, 'R', 'G');
  if (plan.arms.G && plan.arms.C) res.GvsC = compare(by, planned, 'G', 'C');
  if (!res.integrity.valid) for (const k of ['H1', 'H2', 'GvsC']) if (res[k]) res[k].verdict = `R1 INVALID (implementation integrity failed; FALL-rule result would have been: ${res[k].verdict})`;
  if (name === 'r1') fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  return res;
}
module.exports = { score, mechanism };
if (require.main === module) {
  const r = score(process.argv[2] || 'r1'); const brief = (c) => c && { verdict: c.verdict, primary: { mean: c.primary.mean, ci95: c.primary.ci95, p2: c.primary.p2, n: c.primary.n }, guards: c.guards };
  console.log(JSON.stringify({ integrity: r.integrity, perArm: Object.fromEntries(Object.entries(r.perArm).map(([a, x]) => [a, { eps: x.episodes, fallHarm: x.fallHarm, deaths: x.deaths, authority: x.authorityPooled, effective: x.effectivePooled, cells: x.meanCells, still: x.meanStill, mech: x.mech, failed: x.failed }])), H1: brief(r.H1), H2: brief(r.H2), GvsC: brief(r.GvsC) }, null, 1));
}
