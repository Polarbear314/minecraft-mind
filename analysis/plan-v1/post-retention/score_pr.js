// PR scorer (PROTOCOL.md; frozen before any registered outcome). Scores evalP ONCE.   node score_pr.js evalP
// Per-episode measures and the wood / zombie rules are DR's frozen score_dr.js functions unchanged (episode, wood, zcmp, zvalid; MIN_WOOD 34,
// MIN_Z 10, MARGIN_S 8, HARM_G3 4). Added here (PR only):
//  * W2 non-inferiority of the wood gain, C0 vs D2 (logs/ep): KEPT if CI lower > -0.25 (the DR minimum meaningful effect); else LOST if
//    CI upper < 0; else INCONCLUSIVE. Reported with the flag "significantly lower" when CI upper < 0.
//  * every zombie comparison also carries the flag "significantly shorter" when CI upper < 0 (DR's rule can say RETAINED inside the margin).
//  * Predeclared summary verdicts:
//    COEXISTENCE (C0): SHOWN if W1 (C0-P0 wood) is BETTER AND Z1 (C0-P0 zombie) is RETAINED without the "significantly shorter" flag AND C0
//      authority > .70 on all ticks; PARTIAL if exactly one of the wood / zombie parts holds; NOT SHOWN otherwise.
//    INCREMENT (C1): ADDS if W3 (C1-C0) is BETTER AND Z3 (C1-C0) RETAINED (no flag); NO GAIN SHOWN if W3 is not BETTER and Z3 RETAINED;
//      HARMFUL if W3 WORSE or Z3 NOT RETAINED; else INCONCLUSIVE.  DREAM vs REPLAY: W4 (C1-CR) verdict as is.
//  Holm over the superiority wood tests W1, W3, W4.  Arms absent from the plan (fit not registered) make their comparisons NOT RUN.
const fs = require('fs'); const path = require('path');
const DRS = require('../dream-retention/score_dr.js'); const G = require('../grounded-dream/score_gd.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const RUNS = path.join(M, 'sandbox', 'pr-arr', 'runs'); const CFG = DRS.CFG;
const NI = 0.25;
function holm(ps) { const idx = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]); const out = Array(ps.length); let run = 0; idx.forEach(([p, i], r) => { run = Math.max(run, Math.min(1, p * (ps.length - r))); out[i] = +run.toFixed(4); }); return out; }
if (require.main === module) {
  const plan = process.argv[2] || 'evalP'; const D = path.join(RUNS, plan); const out = path.join(__dirname, 'scores', `SCORE-${plan}.json`);
  if (fs.existsSync(out)) throw new Error(`${out} exists: a plan is scored once`);
  const tpl = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', `${plan}.json`), 'utf8'));
  const eps = []; const lost = [];
  for (const e of tpl.episodes) { const dir = path.join(D, e.id); if (!fs.existsSync(path.join(dir, 'episode.json'))) { lost.push({ id: e.id, why: 'never ran' }); continue; } const x = DRS.episode(dir); eps.push(x); if (x.status !== 'ok') lost.push({ id: e.id, why: 'failed' }); }
  const arms = [...new Set(tpl.episodes.map((e) => e.arm))]; const A = Object.fromEntries(arms.map((a) => [a, G.arm(eps, a)]));
  for (const a of arms) { const z = eps.filter((x) => x.arm === a && x.status === 'ok' && x.family === CFG.FAM_Z); A[a].Zsurvive = z.length ? +(z.reduce((t, x) => t + x.surviveS, 0) / z.length).toFixed(1) : null; A[a].Zdeaths = z.reduce((t, x) => t + x.deaths, 0); A[a].Zepisodes = z.length; }
  const has = (a) => arms.includes(a);
  const W = {}; for (const [k, x, y] of [['W1', 'C0', 'P0'], ['W2', 'C0', 'D2'], ['W3', 'C1', 'C0'], ['W4', 'C1', 'CR'], ['W5', 'D2', 'P0'], ['W6', 'CR', 'C0']]) W[k] = has(x) && has(y) ? DRS.wood(eps, x, y, A) : { X: x, Y: y, primary: { verdict: 'NOT RUN' } };
  const h = holm(['W1', 'W3', 'W4'].map((k) => W[k].primary.p2 ?? 1)); ['W1', 'W3', 'W4'].forEach((k, i) => { W[k].primary.p2Holm = h[i]; });
  { const p = W.W2.primary; if (p.n != null) { p.superiorityVerdict = p.verdict; p.verdict = p.n < CFG.MIN_WOOD ? 'INCONCLUSIVE (too few pairs)' : p.lo > -NI ? `KEPT (CI lower > -${NI})` : p.hi < 0 ? 'LOST' : 'INCONCLUSIVE'; p.flagSignificantlyLower = p.hi < 0; } }
  const V = DRS.zvalid(eps); const Z = {};
  for (const [k, x, y] of [['Z1', 'C0', 'P0'], ['Z2', 'C0', 'D2'], ['Z3', 'C1', 'C0'], ['Z4', 'CR', 'C0'], ['Z5', 'D2', 'P0']]) { Z[k] = has(x) && has(y) ? DRS.zcmp(eps, x, y, V) : { X: x, Y: y, verdict: 'NOT RUN' }; if (Z[k].n != null) Z[k].flagSignificantlyShorter = Z[k].hi < 0; }
  const zOk = (z) => z.verdict === 'RETAINED' && !z.flagSignificantlyShorter;
  const coex = (() => { if (!has('C0')) return 'NOT RUN'; const w = W.W1.primary.verdict === 'BETTER'; const z = zOk(Z.Z1); const a = A.C0.authority > 0.70; if (w && z && a) return 'SHOWN'; if ((w || z) && a) return `PARTIAL (${w ? 'wood' : 'zombie'} part only)`; return 'NOT SHOWN'; })();
  const inc = (() => { if (!has('C1')) return 'NOT RUN'; const w = W.W3.primary.verdict; if (/WORSE/.test(w) || Z.Z3.verdict === 'NOT RETAINED') return 'HARMFUL'; if (w === 'BETTER' && zOk(Z.Z3)) return 'ADDS'; if (w !== 'BETTER' && zOk(Z.Z3)) return 'NO GAIN SHOWN'; return 'INCONCLUSIVE'; })();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ plan, scoredAt: new Date().toISOString(), rule: { ...CFG, NI }, arms: tpl.arms, perArm: A, wood: W, zValidity: V, zombie: Z, summary: { coexistence: coex, increment: inc, dreamVsReplay: W.W4.primary.verdict }, lost, episodes: eps }, null, 1));
  for (const [k, c] of Object.entries(W)) console.log(`${k} WOOD ${c.X} vs ${c.Y}: ${c.primary.verdict} (logs/ep ${c.primary.mean}, CI ${c.primary.lo}..${c.primary.hi}, p2 ${c.primary.p2}, Holm ${c.primary.p2Holm ?? '-'}, n ${c.primary.n})`);
  console.log(`Z validity: ${JSON.stringify(V)}`);
  for (const [k, c] of Object.entries(Z)) console.log(`${k} ZOMBIE ${c.X} vs ${c.Y}: ${c.verdict}${c.flagSignificantlyShorter ? ' [significantly shorter]' : ''} (${c.mean} s, CI ${c.lo}..${c.hi}, n ${c.n}; means ${c.meanX} vs ${c.meanY})`);
  console.log(`SUMMARY coexistence(C0) ${coex} | increment(C1) ${inc} | dream vs replay ${W.W4.primary.verdict}`);
  for (const [a, s] of Object.entries(A)) console.log(`${a}: authority ${s.authority} effective ${s.effective} perEp<=.70 ${s.perEpisodeAuthorityLE70} roles ${JSON.stringify(s.roles)} logs ${s.TV.logs} planks ${s.TV.planks} harm ${s.TV.harm} deaths ${s.TV.deaths} cells ${s.TV.cells} | Z survive ${s.Zsurvive} s, deaths ${s.Zdeaths}/${s.Zepisodes}`);
}
