// MC natural-world scorer: DERIVED by make_mc_tools.js from fall-retention/fall_score.js (home, arm C = MC_FINAL). FALL header follows.
// FALL natural-world scorer (make_tools.js from fr_score.js; home sandbox/fall-nat; arms F = f1, C = fa1) + passive fall measures:
// fallAssocHarm = health lost in tick windows where the body's y dropped >= 4 between consecutive ticks; fallCm / dmg = scoreboard statistics (10-s samples).
// RG scorer (PROTOCOL.md §5). Per-episode = experience-update/exu_score.episode() UNCHANGED (MDL all-tick categories + mechanism),
// plus: per-request served identity (every Survival question's returned patch == the arm's version), physically-effective model
// authority (model_fresh ticks whose act did not report failure), menu-truncation exposure (Survival questions with > 12 acts).
// Paired comparisons over independent seeds (worlds), exact two-sided sign-flip + t interval. Scored ONCE per plan.
//   node rg_score.js episode <dir> | node rg_score.js plan <name> | node rg_score.js verdict <plan> <cand> <ref> [base]
const fs = require('fs'); const path = require('path');
const EXUS = require('../experience-update/exu_score.js'); const MDLS = require('../model-directed-loop/mdl_score.js');
const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/mc-nat';
const VERSION = { F: 'f1', C: (process.env.MC_FINAL || '').trim() };
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const mean = (x) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
const sd = (x) => { if (x.length < 2) return null; const m = mean(x); return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)); };
const T975 = { 1: 12.71, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228, 11: 2.201, 12: 2.179, 15: 2.131, 20: 2.086, 30: 2.042 };
const t975 = (df) => { for (const k of Object.keys(T975).map(Number).sort((a, b) => a - b)) if (df <= k) return T975[k]; return 1.96; };

function extra(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= (rec.playEnd || '9');
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const qs = files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival');
  const want = VERSION[rec.arm]; const qIn = qs.filter((q) => inWin(q.ts));
  const badPatch = qs.filter((q) => String(q.patch) !== want).length;
  const truncated = qIn.filter((q) => Array.isArray(q.keys) && q.keys.length > 12).length;
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts));
  let eff = 0; let freshFail = 0; let reusedFail = 0;
  for (const t of ticks) { const c = MDLS.catOf(t); const failed = t.result && t.result.ok === false; if (c === 'model_fresh') { if (failed) freshFail += 1; else eff += 1; } if (c === 'model_reused' && failed) reusedFail += 1; }
  const st = [...ticks].sort((x, y) => (x.ts < y.ts ? -1 : 1)); let fallAssocHarm = 0; let fallDrops = 0;
  for (let i = 1; i < st.length; i++) { const p = st[i - 1]; const c = st[i]; if (!p.pos || !c.pos || p.health == null || c.health == null || c.health <= 0) continue; if (p.pos.y - c.pos.y >= 4) { fallDrops += 1; const dh = p.health - c.health; if (dh > 0) fallAssocHarm += dh; } }
  const gt = readLines(path.join(dir, 'gt.jsonl')).filter((r) => r.fcm != null); const fallCm = gt.length ? gt[gt.length - 1].fcm - gt[0].fcm : null; const dmgStat = gt.length && gt[gt.length - 1].dmg != null ? (gt[gt.length - 1].dmg - (gt[0].dmg || 0)) / 10 : null;
  return { fallAssocHarm, fallDrops, fallCm, dmgStat, survivalQuestions: qs.length, survivalQuestionsInPlay: qIn.length, servedPatchMismatch: badPatch, truncatedMenuShare: qIn.length ? truncated / qIn.length : null,
    effectiveAuthority: ticks.length ? eff / ticks.length : null, modelFreshFailed: freshFail, modelReusedFailed: reusedFail };
}
function episode(dir) { return { ...EXUS.episode(dir), x: extra(dir) }; }
function plan(name) { const R = path.join(HOME, 'runs', name); return fs.existsSync(R) ? fs.readdirSync(R).filter((d) => fs.existsSync(path.join(R, d, 'episode.json'))).sort().map((d) => episode(path.join(R, d))) : []; }

/** Exact two-sided sign-flip p for mean(d) != 0. */
function signFlip2(d) {
  const n = d.length; if (!n) return null; const obs = Math.abs(d.reduce((a, b) => a + b, 0)); let ge = 0; const N = 1 << n;
  for (let m = 0; m < N; m++) { let s = 0; for (let i = 0; i < n; i++) s += (m >> i) & 1 ? -d[i] : d[i]; if (Math.abs(s) >= obs - 1e-12) ge += 1; }
  return ge / N;
}
function paired(pairs, a, b, f) {
  const d = pairs.map((s) => [f(s[a]), f(s[b])]).filter(([x, y]) => x != null && y != null).map(([x, y]) => x - y);
  const m = mean(d); const s = sd(d); const h = s != null ? t975(d.length - 1) * s / Math.sqrt(d.length) : null;
  return { n: d.length, diffs: d.map((v) => Math.round(v * 1000) / 1000), mean: m, ci95: h != null ? [m - h, m + h] : null, p2: signFlip2(d) };
}
const METRICS = {
  primary: (e) => e.primary, deaths: (e) => e.deaths, harm: (e) => e.harm, authority: (e) => e.authority, effectiveAuthority: (e) => e.x.effectiveAuthority,
  fallAssocHarm: (e) => e.x.fallAssocHarm, fallDrops: (e) => e.x.fallDrops, fallCm: (e) => e.x.fallCm,
  modelStayShare: (e) => e.modelIdleShare, cells: (e) => e.cells, walkMoved: (e) => e.walkMovedShare, actFail: (e) => e.actFailShare,
  itemsGained: (e) => Object.values(e.gained || {}).reduce((a, b) => a + b, 0), logsBroken: (e) => e.logsBroken, eats: (e) => e.eats, crafts: (e) => e.crafts,
  survivalFreshShare: (e) => (e.ticks ? (e.rolesFresh.survival || 0) / e.ticks : null), gatherFreshShare: (e) => (e.ticks ? (e.rolesFresh.gather || 0) / e.ticks : null), makeFreshShare: (e) => (e.ticks ? (e.rolesFresh.make || 0) / e.ticks : null),
  towardShareT: (e) => e.mech.towardShare, harm1T: (e) => e.mech.harm1, stayShareT: (e) => e.mech.stayShareT, tDecisions: (e) => e.mech.tDecisions,
};
function armBlock(eps) {
  const s = EXUS.armSummary(eps); const T = s.ticks;
  const eff = eps.reduce((a, e) => a + (e.x.effectiveAuthority || 0) * e.ticks, 0);
  return { ...s, effectiveAuthorityPooled: T ? eff / T : null, servedPatchMismatch: eps.reduce((a, e) => a + e.x.servedPatchMismatch, 0), survivalQuestions: eps.reduce((a, e) => a + e.x.survivalQuestionsInPlay, 0),
    truncatedMenuShare: mean(eps.filter((e) => e.x.truncatedMenuShare != null).map((e) => e.x.truncatedMenuShare)), missionAuthorityPass: T ? (s.authorityPooled > 0.7) : null,
    perEpisode: eps.map((e) => ({ seed: e.seed, status: e.status, ticks: e.ticks, authority: e.authority, eff: e.x.effectiveAuthority, deaths: e.deaths, harm: e.harm, primary: e.primary, cells: e.cells, stay: e.modelIdleShare, gained: e.gained, roles: e.rolesFresh, mech: e.mech, cats: e.cats })) };
}
function verdict(planName, cand, ref, base) {
  const eps = plan(planName); const ok = eps.filter((e) => e.status === 'ok');
  const serving = eps.filter((e) => e.status === 'ok').filter((e) => { const r = JSON.parse(fs.readFileSync(path.join(HOME, 'runs', planName, e.id, 'episode.json'), 'utf8')); const w = VERSION[e.arm];
    return !(r.servingStart && r.servingStart.ok && String(r.servingStart.patch) === w && r.servingEnd && String(r.servingEnd.patches.survivala) === w && e.x.servedPatchMismatch === 0 && e.x.survivalQuestions > 0); }).map((e) => e.id);
  const by = {}; for (const e of ok) (by[e.seed] = by[e.seed] || {})[e.arm] = e;
  const arms = [cand, ref, base].filter(Boolean);
  const cmp = (a, b) => { const pairs = Object.values(by).filter((s) => s[a] && s[b]); return { n: pairs.length, seeds: Object.keys(by).filter((k) => by[k][a] && by[k][b]).sort(), metrics: Object.fromEntries(Object.entries(METRICS).map(([k, f]) => [k, paired(pairs, a, b, f)])) }; };
  const comparisons = { [`${cand}-${ref}`]: cmp(cand, ref) }; if (base) { comparisons[`${cand}-${base}`] = cmp(cand, base); comparisons[`${ref}-${base}`] = cmp(ref, base); }
  const c = comparisons[`${cand}-${ref}`]; const pm = c.metrics.primary;
  let gameplay;
  if (serving.length) gameplay = 'INVALID (served identity)';
  else if (c.n < 6) gameplay = 'INCONCLUSIVE (fewer than 6 complete pairs)';
  else if (pm.p2 < 0.05) gameplay = pm.mean < 0 ? `${cand} LESS HARM than ${ref}` : `${cand} MORE HARM than ${ref}`;
  else gameplay = `NO CLEAR DIFFERENCE ${cand} vs ${ref} (p2 ${pm.p2.toFixed(3)})`;
  const all = Object.fromEntries(arms.map((a) => [a, armBlock(ok.filter((e) => e.arm === a))]));
  const ledger = eps.map((e) => ({ id: e.id, seed: e.seed, arm: e.arm, status: e.status }));
  return { plan: planName, cand, ref, base: base || null, gameplay, servingBad: serving, comparisons, arms: all, ledger,
    mission: Object.fromEntries(arms.map((a) => [a, { authorityPooled: all[a].authorityPooled, effective: all[a].effectiveAuthorityPooled, pass: all[a].missionAuthorityPass, episodesAtOrBelow70: all[a].episodesAtOrBelow70 }])) };
}
// FR (PROTOCOL.md §6): primary F-P; predeclared secondaries F-D, D-P, F-U, P-U (Holm over the four, exploratory).
function frVerdict(planName) {
  const v = verdict(planName, 'F', 'P', 'U'); const eps = plan(planName).filter((e) => e.status === 'ok');
  const by = {}; for (const e of eps) (by[e.seed] = by[e.seed] || {})[e.arm] = e;
  const cmp = (a, b) => { const pairs = Object.values(by).filter((x) => x[a] && x[b]); return { n: pairs.length, seeds: Object.keys(by).filter((k) => by[k][a] && by[k][b]).sort(), metrics: Object.fromEntries(Object.entries(METRICS).map(([k, f]) => [k, paired(pairs, a, b, f)])) }; };
  const C = { 'F-P': v.comparisons['F-P'], 'F-D': cmp('F', 'D'), 'D-P': cmp('D', 'P'), 'F-U': v.comparisons['F-U'], 'P-U': v.comparisons['P-U'] };
  const sec = ['F-D', 'D-P', 'F-U', 'P-U'].map((k) => [k, C[k].metrics.primary.p2]).filter(([, p]) => p != null).sort((a, b) => a[1] - b[1]);
  const holm = {}; let run = 0; sec.forEach(([k, p], i) => { run = Math.max(run, Math.min(1, p * (sec.length - i))); holm[k] = run; });
  const readout = (k) => { const c = C[k]; const pm = c.metrics.primary; if (c.n < 6) return 'INCONCLUSIVE (fewer than 6 complete pairs)'; return pm.p2 < 0.05 ? (pm.mean < 0 ? 'LESS HARM (unadjusted p2 < .05)' : 'MORE HARM (unadjusted p2 < .05)') : `NO CLEAR DIFFERENCE (p2 ${pm.p2.toFixed(3)})`; };
  const arms = { ...v.arms, D: armBlock(eps.filter((e) => e.arm === 'D')) };
  const mission = Object.fromEntries(Object.entries(arms).map(([a, b]) => [a, { authorityPooled: b.authorityPooled, effective: b.effectiveAuthorityPooled, pass: b.missionAuthorityPass, episodesAtOrBelow70: b.episodesAtOrBelow70 }]));
  const servingBad = verdict(planName, 'D', 'P').servingBad.concat(v.servingBad).filter((x, i, a) => a.indexOf(x) === i);
  let primary = v.gameplay.replace(/\bF\b/g, 'F1').replace(/\bP\b/g, 'S1'); if (servingBad.length) primary = 'INVALID (served identity)';
  return { plan: planName, primaryContrast: 'F-P (F1 vs S1)', primary, servingBad, secondary: Object.fromEntries(['F-D', 'D-P', 'F-U', 'P-U'].map((k) => [k, { readout: readout(k), holmP: holm[k] ?? null }])), comparisons: C, arms, mission, ledger: v.ledger };
}
module.exports = { episode, extra, plan, verdict, signFlip2, paired, frVerdict };
if (require.main === module) {
  const [cmd, a1, a2, a3, a4] = process.argv.slice(2);
  if (cmd === 'episode') console.log(JSON.stringify(episode(a1), null, 1));
  else if (cmd === 'plan') console.log(JSON.stringify(plan(a1).map((e) => ({ id: e.id, status: e.status, authority: e.authority, deaths: e.deaths, primary: e.primary, x: e.x })), null, 1));
  else if (cmd === 'fr') {
    const out = path.join(__dirname, `GAMEPLAY-SCORE-${a1}.json`); if (fs.existsSync(out)) { console.log(`${out} exists (scored once)`); process.exit(0); }
    const v = frVerdict(a1); v.scoredAt = new Date().toISOString(); fs.writeFileSync(out, JSON.stringify(v, null, 1));
    console.log(JSON.stringify({ primary: v.primary, primaryStats: v.comparisons['F-P'].metrics.primary, secondary: v.secondary, mission: v.mission, servingBad: v.servingBad }, null, 1));
  }
  else if (cmd === 'verdict') {
    const out = path.join(__dirname, `GAMEPLAY-SCORE-${a1}.json`); if (fs.existsSync(out)) { console.log(`${out} exists (scored once)`); process.exit(0); }
    const v = verdict(a1, a2, a3, a4); v.scoredAt = new Date().toISOString(); fs.writeFileSync(out, JSON.stringify(v, null, 1));
    const { arms, comparisons, ...head } = v; console.log(JSON.stringify({ ...head, primary: comparisons[`${a2}-${a3}`].metrics.primary }, null, 1));
  }
}
