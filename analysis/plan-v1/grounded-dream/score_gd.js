// GD scorer (PROTOCOL.md section 8; frozen). Scores ONE evaluation plan once.   node score_gd.js <plan> <cmp1> [cmp2 ...]   (cmp = "X-Y")
// Per episode (play window; death ends it): U = WOOD*logsMined - (damageHP + 20*deaths); all-tick provenance via mdl_score.catOf.
// Pairs: same seed, both arms ok. Families T (in-family) and V (unseen) form the PRIMARY set; Z is the zombie-retention set.
// Primary verdict X vs Y (T+V pairs): >= 14 complete pairs, else INCONCLUSIVE.
//   BETTER (established): paired-mean CI lower > 0 AND exact sign-flip p2 < .05 AND guards: (g1) X decision authority over ALL ticks > .70
//     (aggregate) AND (g2) X deaths <= Y deaths + 2 (T+V totals).   BETTER, NOT ESTABLISHED: CI lower > 0 and p2 < .05 but a guard failed.
//   WORSE: CI upper < 0.   Otherwise NO CLEAR DIFFERENCE (an interval that includes 0 is not evidence of equivalence).
// Retention X vs Y (Z pairs; per pair d = (harm + 20*deaths)_X - (...)_Y): >= 6 pairs else INCONCLUSIVE; RETAINED if CI upper < DELTA (4 HP);
//   NOT RETAINED if CI lower > 0; otherwise INCONCLUSIVE.
// Holm (3 primary comparisons of a plan) is reported beside the raw p2; "established" uses the raw rule above and the Holm-adjusted p is shown.
const fs = require('fs'); const path = require('path');
const MDLS = require('../model-directed-loop/mdl_score.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const RUNS = path.join(M, 'sandbox', 'gd-arr', 'runs');
const WOOD = 3; const DELTA = 4; const MIN_PRIMARY = 14; const MIN_Z = 6;
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const T975 = { 1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228, 11: 2.201, 12: 2.179, 13: 2.16, 14: 2.145, 15: 2.131, 16: 2.12, 17: 2.11, 18: 2.101, 19: 2.093, 20: 2.086, 21: 2.08, 22: 2.074, 23: 2.069, 24: 2.064, 25: 2.06, 26: 2.056, 27: 2.052, 28: 2.048, 29: 2.045, 30: 2.042 };
function stats(d) {
  const n = d.length; if (!n) return { n: 0 };
  const m = d.reduce((a, b) => a + b, 0) / n; const sd = n > 1 ? Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0; const h = n > 1 ? (T975[n - 1] || 1.96) * sd / Math.sqrt(n) : Infinity;
  // exact sign-flip p (two-sided) over all 2^n sign assignments (n <= 22), else 200k seeded draws
  const obs = Math.abs(d.reduce((a, b) => a + b, 0)); let ge = 0; let tot = 0;
  if (n <= 22) { for (let mask = 0; mask < (1 << n); mask++) { let s = 0; for (let i = 0; i < n; i++) s += (mask >> i) & 1 ? -d[i] : d[i]; if (Math.abs(s) >= obs - 1e-9) ge += 1; tot += 1; } }
  else { let a = 12345; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; for (let k = 0; k < 200000; k++) { let s = 0; for (const x of d) s += r() < 0.5 ? -x : x; if (Math.abs(s) >= obs - 1e-9) ge += 1; tot += 1; } }
  return { n, mean: +m.toFixed(3), sd: +sd.toFixed(3), lo: +(m - h).toFixed(3), hi: +(m + h).toFixed(3), p2: +(ge / tot).toFixed(4) };
}
function episode(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8'));
  const L = path.join(dir, 'logs'); const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const end = rec.death ? rec.death.ts : rec.playEnd; const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= end;
  const ticks = files.filter((f) => /^ticks-/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const cats = {}; const roles = {}; const cells = new Set(); let eff = 0; let still = 0; let fails = 0; const yields = {};
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const c = MDLS.catOf(t); cats[c] = (cats[c] || 0) + 1;
    if (t.pos) cells.add(`${Math.floor(t.pos.x)},${Math.floor(t.pos.z)}`);
    const nx = ticks[i + 1]; const mv = nx && nx.pos && t.pos ? Math.hypot(nx.pos.x - t.pos.x, nx.pos.z - t.pos.z) + Math.abs(nx.pos.y - t.pos.y) : null;
    if (mv != null && mv < 0.5) still += 1;
    if (t.result && t.result.ok === false) fails += 1;
    if (c === 'model_fresh') { roles[a.layer] = (roles[a.layer] || 0) + 1; if (a.type !== 'idle' && !(t.result && t.result.ok === false)) eff += 1; }
    const rs = ((a.prov || {}).roles || {}).survival; if (rs && rs.status === 'answered' && !rs.acts) yields[rs.yieldWhy || '?'] = (yields[rs.yieldWhy || '?'] || 0) + 1;
  }
  const n = ticks.length; const f = rec.final || {};
  const harm = (f.dmg || 0) / 10; const deaths = rec.death ? 1 : 0; const logs = f.logm || 0;
  return { id: rec.id, family: rec.family, seed: rec.seed, arm: rec.arm, tag: rec.survival, status: rec.status, harm, deaths, logs, picked: f.logp || 0, planks: f.plk || 0, U: WOOD * logs - (harm + 20 * deaths), Z: harm + 20 * deaths,
    deathLine: rec.death ? rec.death.line : null, ticks: n, cats, roles, authority: n ? +((cats.model_fresh || 0) / n).toFixed(3) : null, effective: n ? +(eff / n).toFixed(3) : null, stillness: n > 1 ? +(still / (n - 1)).toFixed(3) : null,
    cells: cells.size, fails, survivalYields: yields, served: rec.servingStart && rec.servingStart.ok };
}
function arm(eps, a) {
  const e = eps.filter((x) => x.arm === a && x.status === 'ok'); const T = e.reduce((s, x) => s + x.ticks, 0); const cat = {}; const roles = {};
  for (const x of e) { for (const [k, v] of Object.entries(x.cats)) cat[k] = (cat[k] || 0) + v; for (const [k, v] of Object.entries(x.roles)) roles[k] = (roles[k] || 0) + v; }
  const sum = (k, fam) => e.filter((x) => !fam || fam.includes(x.family)).reduce((s, x) => s + x[k], 0);
  return { episodes: e.length, ticks: T, authority: T ? +((cat.model_fresh || 0) / T).toFixed(3) : null, effective: T ? +(e.reduce((s, x) => s + x.effective * x.ticks, 0) / T).toFixed(3) : null,
    perEpisodeAuthorityLE70: e.filter((x) => x.authority <= 0.70).length, shares: Object.fromEntries(Object.entries(cat).map(([k, v]) => [k, +(v / T).toFixed(4)])), roles,
    TV: { logs: sum('logs', 'TV'), picked: sum('picked', 'TV'), planks: sum('planks', 'TV'), harm: +sum('harm', 'TV').toFixed(1), deaths: sum('deaths', 'TV'), cells: sum('cells', 'TV') }, Z: { harm: +sum('harm', 'Z').toFixed(1), deaths: sum('deaths', 'Z') } };
}
function compare(eps, X, Y, A) {
  const by = (a) => Object.fromEntries(eps.filter((x) => x.arm === a && x.status === 'ok').map((x) => [`${x.family}:${x.seed}`, x]));
  const bx = by(X); const byy = by(Y); const keys = Object.keys(bx).filter((k) => byy[k]);
  const prim = keys.filter((k) => /^[TV]:/.test(k)); const zk = keys.filter((k) => /^Z:/.test(k));
  const d = prim.map((k) => bx[k].U - byy[k].U); const s = stats(d);
  const g1 = A[X].authority > 0.70; const g2 = A[X].TV.deaths <= A[Y].TV.deaths + 2;
  let verdict; if (s.n < MIN_PRIMARY) verdict = 'INCONCLUSIVE (too few pairs)'; else if (s.lo > 0 && s.p2 < 0.05) verdict = g1 && g2 ? 'BETTER' : `BETTER, NOT ESTABLISHED (guard ${g1 ? '' : 'g1 authority'}${g1 || g2 ? '' : ' + '}${g2 ? '' : 'g2 deaths'})`; else if (s.hi < 0) verdict = 'WORSE'; else verdict = 'NO CLEAR DIFFERENCE';
  const sec = (key) => stats(prim.map((k) => bx[k][key] - byy[k][key]));
  const z = stats(zk.map((k) => bx[k].Z - byy[k].Z)); const zv = z.n < MIN_Z ? 'INCONCLUSIVE (too few pairs)' : z.hi < DELTA ? 'RETAINED' : z.lo > 0 ? 'NOT RETAINED' : 'INCONCLUSIVE';
  return { X, Y, primary: { ...s, verdict, guards: { g1AuthorityX: A[X].authority, g1: g1, g2DeathsX: A[X].TV.deaths, g2DeathsY: A[Y].TV.deaths, g2 } },
    secondary: { logs: sec('logs'), harm: sec('harm'), deaths: sec('deaths'), cells: sec('cells'), authority: sec('authority'), effective: sec('effective'), stillness: sec('stillness') },
    retentionZ: { ...z, delta: DELTA, verdict: zv, deathsX: zk.reduce((s2, k) => s2 + bx[k].deaths, 0), deathsY: zk.reduce((s2, k) => s2 + byy[k].deaths, 0) } };
}
function holm(ps) { const idx = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]); const out = Array(ps.length); let run = 0; idx.forEach(([p, i], r) => { run = Math.max(run, Math.min(1, p * (ps.length - r))); out[i] = +run.toFixed(4); }); return out; }
module.exports = { episode, stats, compare, arm };
if (require.main === module) {
  const [plan, ...cmps] = process.argv.slice(2); const D = path.join(RUNS, plan); const out = path.join(__dirname, 'scores', `SCORE-${plan}.json`);
  if (fs.existsSync(out)) throw new Error(`${out} exists: a plan is scored once`);
  const tpl = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', `run-${plan}.json`), 'utf8'));
  const eps = []; const lost = [];
  for (const e of tpl.episodes) { const dir = path.join(D, e.id); if (!fs.existsSync(path.join(dir, 'episode.json'))) { lost.push({ id: e.id, why: 'never ran' }); continue; } const x = episode(dir); eps.push(x); if (x.status !== 'ok') lost.push({ id: e.id, why: 'failed' }); }
  const arms = [...new Set(tpl.episodes.map((e) => e.arm))]; const A = Object.fromEntries(arms.map((a) => [a, arm(eps, a)]));
  const C = cmps.map((c) => { const [x, y] = c.split('-'); return compare(eps, x, y, A); });
  const h = holm(C.map((c) => c.primary.p2 ?? 1)); C.forEach((c, i) => { c.primary.p2Holm = h[i]; });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ plan, scoredAt: new Date().toISOString(), arms: tpl.arms, perArm: A, comparisons: C, lost, episodes: eps }, null, 1));
  for (const c of C) console.log(`${c.X} vs ${c.Y}: ${c.primary.verdict} (mean ${c.primary.mean}, CI ${c.primary.lo}..${c.primary.hi}, p2 ${c.primary.p2}, n ${c.primary.n}); Z ${c.retentionZ.verdict} (${c.retentionZ.mean}, upper ${c.retentionZ.hi})`);
  for (const [a, s] of Object.entries(A)) console.log(`${a}: authority ${s.authority} effective ${s.effective} logs ${s.TV.logs} harm ${s.TV.harm} deaths ${s.TV.deaths} Z deaths ${s.Z.deaths}`);
}
