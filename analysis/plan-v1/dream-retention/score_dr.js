// DR scorer (PROTOCOL.md; frozen before any registered outcome). Scores ONE evaluation plan once.
//   node score_dr.js <plan> <woodCmp,...> <zCmp,...>        e.g. node score_dr.js evalA D2-D1,D2-B Z:D2-B,Z:D2-S,Z:B-A
// Per-episode measures reuse GD's frozen episode() (all-tick provenance via mdl_score.catOf; U = 3*logsMined - (harm + 20*deaths)) plus
// survival seconds (death time, or the full play window when the body lived; censored at PLAY_S).
// WOOD comparisons X-Y on T+V pairs (same seed, both ok), primary = logs mined per episode (paired difference):
//   >= MIN_WOOD complete pairs, else INCONCLUSIVE (too few pairs).
//   BETTER: CI lower > 0 AND exact sign-flip p2 < .05 AND guards (g1) X authority over ALL ticks > .70, (g2) X T+V deaths <= Y + 2,
//           (g3) harm not worse: paired harm CI upper < 4 HP. BETTER, NOT ESTABLISHED: effect but a guard failed.
//   WORSE: CI upper < 0.  Otherwise NO CLEAR DIFFERENCE (never a claim of equivalence). Holm over the wood comparisons is reported.
//   Secondary (never gating): U, planks, harm, deaths, cells, stillness, authority, effective authority, T and V separately.
// ZOMBIE retention comparisons Z:X-Y on the zombie family's pairs (FAM_Z), outcome = survival seconds (higher = better), paired d = X - Y:
//   VALIDITY first (else RETENTION UNKNOWN): >= MIN_Z complete pairs; the field is not at a floor/ceiling (fewer than 90 % of ALL zombie
//   episodes of the plan end within 5 s of the same value: all dying at once or all surviving to the end), and the paired SD > 0.
//   RETAINED if CI lower > -MARGIN_S; NOT RETAINED if CI upper < 0 (shorter survival, interval excludes 0); else INCONCLUSIVE.
//   Deaths and harm per arm are reported beside it.
const fs = require('fs'); const path = require('path');
const G = require('../grounded-dream/score_gd.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const RUNS = path.join(M, 'sandbox', 'dr-arr', 'runs');
const CFG = { PLAY_S: 90, MIN_WOOD: 34, MIN_Z: 10, MARGIN_S: 8, HARM_G3: 4, FAM_Z: process.env.DR_FAM_Z || 'Z' };
function episode(dir) {
  const e = G.episode(dir); const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8'));
  e.surviveS = rec.death ? Math.min(CFG.PLAY_S, rec.death.t) : Math.min(CFG.PLAY_S, rec.playSecs || 0);
  e.settleMs = null; return e;
}
function pairs(eps, X, Y, famRe) {
  const by = (a) => Object.fromEntries(eps.filter((x) => x.arm === a && x.status === 'ok' && famRe.test(x.family)).map((x) => [`${x.family}:${x.seed}`, x]));
  const bx = by(X); const byy = by(Y); return Object.keys(bx).filter((k) => byy[k]).map((k) => [bx[k], byy[k]]);
}
function wood(eps, X, Y, A) {
  const P = pairs(eps, X, Y, /^[TV]$/); const s = G.stats(P.map(([a, b]) => a.logs - b.logs)); const harm = G.stats(P.map(([a, b]) => a.harm - b.harm));
  const dX = P.reduce((t, [a]) => t + a.deaths, 0); const dY = P.reduce((t, [, b]) => t + b.deaths, 0);
  const g1 = A[X].authority > 0.70; const g2 = dX <= dY + 2; const g3 = harm.n > 1 && harm.hi < CFG.HARM_G3;
  let verdict; if (s.n < CFG.MIN_WOOD) verdict = 'INCONCLUSIVE (too few pairs)'; else if (s.lo > 0 && s.p2 < 0.05) verdict = g1 && g2 && g3 ? 'BETTER' : `BETTER, NOT ESTABLISHED (guard ${[!g1 && 'g1 authority', !g2 && 'g2 deaths', !g3 && 'g3 harm'].filter(Boolean).join(' + ')})`; else if (s.hi < 0) verdict = 'WORSE'; else verdict = 'NO CLEAR DIFFERENCE';
  const sec = (k, re = /^[TV]$/) => G.stats(pairs(eps, X, Y, re).map(([a, b]) => a[k] - b[k]));
  return { X, Y, primary: { measure: 'logs mined per episode (X - Y)', ...s, verdict, guards: { g1AuthorityX: A[X].authority, g1, g2DeathsX: dX, g2DeathsY: dY, g2, g3HarmCI: [harm.lo, harm.hi], g3 } },
    secondary: { U: sec('U'), planks: sec('planks'), harm, deaths: sec('deaths'), cells: sec('cells'), stillness: sec('stillness'), authority: sec('authority'), effective: sec('effective'), logsT: sec('logs', /^T$/), logsV: sec('logs', /^V$/), UT: sec('U', /^T$/), UV: sec('U', /^V$/) } };
}
function zvalid(eps) {
  const z = eps.filter((x) => x.status === 'ok' && x.family === CFG.FAM_Z).map((x) => x.surviveS).sort((a, b) => a - b); if (!z.length) return { ok: false, why: 'no zombie episodes' };
  let best = 0; for (let i = 0, j = 0; i < z.length; i++) { while (z[i] - z[j] > 5) j += 1; best = Math.max(best, i - j + 1); }
  const allDead = eps.filter((x) => x.status === 'ok' && x.family === CFG.FAM_Z).every((x) => x.deaths === 1); const allLive = eps.filter((x) => x.status === 'ok' && x.family === CFG.FAM_Z).every((x) => x.deaths === 0);
  return { ok: best / z.length < 0.9, n: z.length, maxShareWithin5s: +(best / z.length).toFixed(3), allDied: allDead, allSurvived: allLive, median: z[Math.floor(z.length / 2)] };
}
function zcmp(eps, X, Y, V) {
  const P = pairs(eps, X, Y, new RegExp(`^${CFG.FAM_Z}$`)); const s = G.stats(P.map(([a, b]) => a.surviveS - b.surviveS));
  const deaths = { X: P.reduce((t, [a]) => t + a.deaths, 0), Y: P.reduce((t, [, b]) => t + b.deaths, 0) }; const harm = G.stats(P.map(([a, b]) => a.harm - b.harm));
  let verdict; if (!V.ok) verdict = 'RETENTION UNKNOWN (field at floor/ceiling)'; else if (s.n < CFG.MIN_Z) verdict = 'RETENTION UNKNOWN (too few pairs)'; else if (!(s.sd > 0)) verdict = 'RETENTION UNKNOWN (no variation)';
  else if (s.lo > -CFG.MARGIN_S) verdict = 'RETAINED'; else if (s.hi < 0) verdict = 'NOT RETAINED'; else verdict = 'INCONCLUSIVE';
  return { X, Y, measure: `survival seconds on ${CFG.FAM_Z} (X - Y), margin ${CFG.MARGIN_S} s`, ...s, verdict, deaths, harm, meanX: P.length ? +(P.reduce((t, [a]) => t + a.surviveS, 0) / P.length).toFixed(1) : null, meanY: P.length ? +(P.reduce((t, [, b]) => t + b.surviveS, 0) / P.length).toFixed(1) : null };
}
function holm(ps) { const idx = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]); const out = Array(ps.length); let run = 0; idx.forEach(([p, i], r) => { run = Math.max(run, Math.min(1, p * (ps.length - r))); out[i] = +run.toFixed(4); }); return out; }
module.exports = { episode, wood, zcmp, zvalid, CFG };
if (require.main === module) {
  const [plan, woodArg = '', zArg = ''] = process.argv.slice(2); const D = path.join(RUNS, plan); const out = path.join(__dirname, 'scores', `SCORE-${plan}.json`);
  if (fs.existsSync(out)) throw new Error(`${out} exists: a plan is scored once`);
  const tpl = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', `${plan}.json`), 'utf8')); if (tpl.minWood) CFG.MIN_WOOD = tpl.minWood;
  const eps = []; const lost = [];
  for (const e of tpl.episodes) { const dir = path.join(D, e.id); if (!fs.existsSync(path.join(dir, 'episode.json'))) { lost.push({ id: e.id, why: 'never ran' }); continue; } const x = episode(dir); eps.push(x); if (x.status !== 'ok') lost.push({ id: e.id, why: 'failed' }); }
  const arms = [...new Set(tpl.episodes.map((e) => e.arm))]; const A = Object.fromEntries(arms.map((a) => [a, G.arm(eps, a)]));
  for (const a of arms) { const z = eps.filter((x) => x.arm === a && x.status === 'ok' && x.family === CFG.FAM_Z); A[a].Zsurvive = z.length ? +(z.reduce((t, x) => t + x.surviveS, 0) / z.length).toFixed(1) : null; A[a].Zdeaths = z.reduce((t, x) => t + x.deaths, 0); A[a].Zepisodes = z.length; }
  const W = woodArg ? woodArg.split(',').map((c) => { const [x, y] = c.split('-'); return wood(eps, x, y, A); }) : [];
  const h = holm(W.map((c) => c.primary.p2 ?? 1)); W.forEach((c, i) => { c.primary.p2Holm = h[i]; });
  const V = zvalid(eps); const Z = zArg ? zArg.split(',').map((c) => { const [x, y] = c.replace(/^Z:/, '').split('-'); return zcmp(eps, x, y, V); }) : [];
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ plan, scoredAt: new Date().toISOString(), rule: CFG, arms: tpl.arms, perArm: A, wood: W, zValidity: V, zombie: Z, lost, episodes: eps }, null, 1));
  for (const c of W) console.log(`WOOD ${c.X} vs ${c.Y}: ${c.primary.verdict} (logs/ep ${c.primary.mean}, CI ${c.primary.lo}..${c.primary.hi}, p2 ${c.primary.p2}, Holm ${c.primary.p2Holm}, n ${c.primary.n})`);
  console.log(`Z validity: ${JSON.stringify(V)}`); for (const c of Z) console.log(`ZOMBIE ${c.X} vs ${c.Y}: ${c.verdict} (${c.mean} s, CI ${c.lo}..${c.hi}, n ${c.n}; means ${c.meanX} vs ${c.meanY}; deaths ${c.deaths.X} vs ${c.deaths.Y})`);
  for (const [a, s] of Object.entries(A)) console.log(`${a}: authority ${s.authority} effective ${s.effective} logs ${s.TV.logs} planks ${s.TV.planks} harm ${s.TV.harm} deaths ${s.TV.deaths} | Z survive ${s.Zsurvive} s, deaths ${s.Zdeaths}/${s.Zepisodes}`);
}
