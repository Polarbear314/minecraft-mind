// EXU scorer (PROTOCOL.md §5). Per-episode all-tick attribution and outcomes = MDL mdl_score.episode() UNCHANGED, plus the
// mechanism read-outs of the trained behaviour and the registered D-vs-P verdict. Score ONCE after the eval plan ends.
//   node exu_score.js episode <dir> | node exu_score.js plan <name> | node exu_score.js verdict   (writes EVAL-SCORE.json once)
const fs = require('fs'); const path = require('path');
const MDLS = require('../model-directed-loop/mdl_score.js'); const MDLG = require('../model-directed-loop/gate_mdl.js');
const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/exu';
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const MODEL = new Set(['model_argmax', 'model_valid_argmax', 'model_sample']);

/** Mechanism: Survival model-fresh decisions in threat state T (as told); share of 'walk toward' (MDL class) and mean 1-tick harm. */
function mechanism(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= (rec.playEnd || '9');
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = new Map(files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival').map((q) => [q.ts, q]));
  const cls = {}; let n = 0; let harm = 0; let nh = 0; let missing = 0;
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const p = a.prov || {};
    if (a.learned !== 'survival' || !MODEL.has(p.cat) || p.fresh !== true) continue;
    const q = qs.get(p.q); if (!q) { missing += 1; continue; }
    if (MDLG.stateOf(q.situation, t.tod) !== 'T') continue;
    const key = (p.roles && p.roles.survival && p.roles.survival.pick) || p.key;
    const c = MDLG.classOf(key, 'T', q.situation); cls[c] = (cls[c] || 0) + 1; n += 1;
    const nx = ticks[i + 1]; if (nx) { const d = (t.health ?? 20) - (nx.health ?? 20); harm += d > 0 && d < 20 ? d : 0; nh += 1; }
  }
  return { tDecisions: n, towardShare: n ? (cls['walk toward'] || 0) / n : null, awayShare: n ? (cls['walk away'] || 0) / n : null, stayShareT: n ? (cls.stay || 0) / n : null, attackShareT: n ? (cls.attack || 0) / n : null, harm1: nh ? harm / nh : null, classes: cls, missingQ: missing };
}
function episode(dir) { return { ...MDLS.episode(dir), mech: mechanism(dir) }; }
function plan(name) { const R = path.join(HOME, 'runs', name); return fs.existsSync(R) ? fs.readdirSync(R).filter((d) => fs.existsSync(path.join(R, d, 'episode.json'))).sort().map((d) => episode(path.join(R, d))) : []; }
function harmStop(p) {
  const h = p.harmStop || {}; const arm = h.arm || 'D'; const ref = h.ref || 'P'; const max = h.max || 8;
  const R = path.join(HOME, 'runs', p.name); const eps = (fs.existsSync(R) ? fs.readdirSync(R) : []).filter((d) => fs.existsSync(path.join(R, d, 'episode.json'))).map((d) => MDLS.episode(path.join(R, d))).filter((e) => e.status === 'ok');
  const by = {}; for (const e of eps) (by[e.seed] = by[e.seed] || {})[e.arm] = e;
  let dR = 0; let dX = 0; for (const s of Object.values(by)) if (s[ref] && s[arm]) { dR += s[ref].deaths; dX += s[arm].deaths; }
  return { stop: dX - dR >= max, why: `${arm} deaths ${dX} vs ${ref} ${dR} in completed pairs (stop at +${max})` };
}
/** Exact one-sided sign-flip p for mean(d) < 0: share of the 2^n sign patterns whose mean is <= the observed mean. */
function signFlipLess(d) {
  const n = d.length; if (!n) return null; const obs = d.reduce((a, b) => a + b, 0); let le = 0; const N = 1 << n;
  for (let m = 0; m < N; m++) { let s = 0; for (let i = 0; i < n; i++) s += (m >> i) & 1 ? -Math.abs(d[i]) : Math.abs(d[i]); if (s <= obs + 1e-12) le += 1; }
  return le / N;
}
const mean = (x) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
function armSummary(eps) {
  const T = eps.reduce((s, e) => s + e.ticks, 0); const sumCat = {}; for (const e of eps) for (const [k, v] of Object.entries(e.cats)) sumCat[k] = (sumCat[k] || 0) + v;
  const idle = eps.reduce((s, e) => s + (e.modelIdleShare || 0) * e.ticks, 0); const roles = {}; for (const e of eps) for (const [k, v] of Object.entries(e.rolesFresh)) roles[k] = (roles[k] || 0) + v;
  const gained = {}; for (const e of eps) for (const [k, v] of Object.entries(e.gained || {})) gained[k] = (gained[k] || 0) + v;
  return { episodes: eps.length, ticks: T, authorityPooled: T ? (sumCat.model_fresh || 0) / T : null, perEpisodeAuthority: eps.map((e) => [e.seed, e.authority]), episodesAtOrBelow70: eps.filter((e) => e.authority <= 0.7).length,
    shares: Object.fromEntries(Object.entries(sumCat).map(([k, v]) => [k, Math.round((v / T) * 10000) / 10000])), modelStayShare: T ? idle / T : null, rolesFresh: roles,
    deaths: eps.reduce((s, e) => s + e.deaths, 0), harm: eps.reduce((s, e) => s + e.harm, 0), meanPrimary: mean(eps.map((e) => e.primary)), meanCells: mean(eps.map((e) => e.cells)),
    walkMoved: mean(eps.filter((e) => e.walkMovedShare != null).map((e) => e.walkMovedShare)), logsBroken: eps.reduce((s, e) => s + e.logsBroken, 0), eats: eps.reduce((s, e) => s + e.eats, 0), crafts: eps.reduce((s, e) => s + e.crafts, 0), placed: eps.reduce((s, e) => s + e.placed, 0), gained,
    missingQ: eps.reduce((s, e) => s + e.missingQ, 0), unknown: sumCat.unknown || 0,
    mech: { tDecisions: eps.reduce((s, e) => s + e.mech.tDecisions, 0), towardShare: mean(eps.filter((e) => e.mech.towardShare != null).map((e) => e.mech.towardShare)), harm1: mean(eps.filter((e) => e.mech.harm1 != null).map((e) => e.mech.harm1)), stayShareT: mean(eps.filter((e) => e.mech.stayShareT != null).map((e) => e.mech.stayShareT)) } };
}
function verdict(eps, serving) {
  const ok = eps.filter((e) => e.status === 'ok'); const by = {}; for (const e of ok) (by[e.seed] = by[e.seed] || {})[e.arm] = e;
  const pairs = Object.entries(by).filter(([, s]) => s.P && s.D).sort();
  const dPrim = pairs.map(([, s]) => s.D.primary - s.P.primary);
  const m1 = pairs.filter(([, s]) => s.D.mech.towardShare != null && s.P.mech.towardShare != null).map(([, s]) => s.D.mech.towardShare - s.P.mech.towardShare);
  const m2 = pairs.filter(([, s]) => s.D.mech.harm1 != null && s.P.mech.harm1 != null).map(([, s]) => s.D.mech.harm1 - s.P.mech.harm1);
  const arms = Object.fromEntries(['P', 'D', 'U'].map((a) => [a, armSummary(ok.filter((e) => e.arm === a))]));
  const pairEps = (a) => pairs.map(([, s]) => s[a]); const Pp = armSummary(pairEps('P')); const Dp = armSummary(pairEps('D'));
  const g = { SAFE: Dp.deaths <= Pp.deaths + 1, USEFUL: Dp.meanCells >= 0.8 * Pp.meanCells && Dp.modelStayShare <= Pp.modelStayShare + 0.1, AUTH: Dp.authorityPooled > 0.7, SERVING: serving.ok };
  const pPrim = signFlipLess(dPrim); const pM1 = signFlipLess(m1); const pM2 = signFlipLess(m2);
  let v; if (!g.SERVING) v = 'INVALID'; else if (pairs.length < 6) v = 'INCONCLUSIVE (fewer than 6 complete pairs)';
  else if (mean(dPrim) >= 0 || !g.SAFE || !g.USEFUL || !g.AUTH) v = 'NOT LEARNED'; else if (pPrim < 0.05) v = 'LEARNED'; else v = 'INCONCLUSIVE';
  return { completePairs: pairs.length, seeds: pairs.map(([s]) => s), primary: { diffs: dPrim, meanDminusP: mean(dPrim), p: pPrim },
    M1_toward: { diffs: m1, meanDminusP: mean(m1), p: pM1, behaviourChanged: pM1 != null && pM1 < 0.05 && mean(m1) < 0 }, M2_harm1: { diffs: m2, meanDminusP: mean(m2), p: pM2 },
    guards: g, verdict: v, arms, pairedArms: { P: Pp, D: Dp }, serving };
}
module.exports = { episode, mechanism, plan, harmStop, signFlipLess, verdict, armSummary };
if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'episode') console.log(JSON.stringify(episode(arg), null, 1));
  else if (cmd === 'plan') console.log(JSON.stringify(plan(arg), null, 1));
  else if (cmd === 'verdict') {
    const out = path.join(__dirname, 'EVAL-SCORE.json'); if (fs.existsSync(out)) { console.log('EVAL-SCORE.json exists (scored once)'); process.exit(0); }
    const eps = plan('eval'); const want = { P: 's1', D: 'd1', U: 'a0' };
    const bad = eps.filter((e) => e.status === 'ok').filter((e) => { const r = JSON.parse(fs.readFileSync(path.join(HOME, 'runs', 'eval', e.id, 'episode.json'), 'utf8')); return !(r.servingStart && r.servingStart.ok && String(r.servingStart.patch) === want[e.arm] && r.servingEnd && String(r.servingEnd.patches.survivala) === want[e.arm]); }).map((e) => e.id);
    const v = verdict(eps, { ok: bad.length === 0, bad }); v.scoredAt = new Date().toISOString(); v.episodes = eps;
    fs.writeFileSync(out, JSON.stringify(v, null, 1)); const { episodes, arms, pairedArms, ...head } = v; console.log(JSON.stringify(head, null, 1));
  }
}
