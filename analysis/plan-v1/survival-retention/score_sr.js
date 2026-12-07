// SR scorer (PROTOCOL.md section 6; frozen before any SR outcome). Scores evalS ONCE.   node score_sr.js evalS
// Per-episode measures and the wood / zombie rules are DR's frozen score_dr.js functions unchanged (episode, wood, zcmp, zvalid; MIN_WOOD 34,
// MIN_Z 10, MARGIN_S 8, HARM_G3 4). Wood BETTER needs CI lower > 0, sign-flip p2 < .05 and guards (authority > .70, deaths <= +2, harm CI upper < 4).
// Zombie: RETAINED if CI lower > -8 s; NOT RETAINED if CI upper < 0; else INCONCLUSIVE; plus flag "significantly shorter" when CI upper < 0.
// Tests:  W1 S5-C0 (PRIMARY new behaviour, superiority)   W2 S5-D2 (descriptive; KEPT-style label at -0.25 as PR W2)   W3 D2-C0 (replication)
//         Z1 S5-C0 (PRIMARY retention vs parent)          Z2 S5-D2 (descriptive)   Z3 C0-A0 (discrimination check)   Z4 D2-C0 (replication)
// Predeclared summaries:
//   NEW BEHAVIOUR (S5): GAIN SHOWN if W1 BETTER; GAIN NOT ESTABLISHED if W1 is 'BETTER, NOT ESTABLISHED'; WORSE if W1 WORSE; else NO CLEAR DIFFERENCE.
//   RETENTION vs parent (S5): RETAINED (Z1 RETAINED and no flag); RETAINED-BUT-SHORTER (RETAINED with flag cannot happen with margin 8 unless CI
//     in (-8,0)) -> reported as 'NOT RETAINED (significantly shorter)' when CI upper < 0; INCONCLUSIVE otherwise.  Validity: zvalid + Z3 must
//     discriminate (C0-A0 CI lower > 0), else the zombie retention is labelled UNINFORMATIVE.
//   STACKING (one creature, new behaviour + old zombie survival): SHOWN if GAIN SHOWN and RETAINED and S5 all-tick authority > .70; else NOT SHOWN.
// Descriptive (never gating): Survival hand-over near wood per arm from the question logs (Survival questions with nearest wood <= 4 blocks and
//   no hostile named, whose served argmax is 'nothing'), Survival executed yields, provenance shares over ALL ticks, role ticks, per-episode authority.
const fs = require('fs'); const path = require('path');
const DRS = require('../dream-retention/score_dr.js'); const G = require('../grounded-dream/score_gd.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const RUNS = path.join(M, 'sandbox', 'sr-arr', 'runs'); const CFG = DRS.CFG; const NI = 0.25;
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const woodD = (sit) => { const m = String(sit || '').match(/Nearest wood: [^.]*?(\d+) blocks?/); return m ? Number(m[1]) : null; };
function handover(dir) {
  const L = path.join(dir, 'logs'); if (!fs.existsSync(L)) return { q4: 0, argNothing4: 0, qAll: 0, argNothingAll: 0, qThreat: 0, argNothingThreat: 0 };
  const qs = fs.readdirSync(L).filter((f) => /^questions-/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival' && q.probs);
  const am = (q) => Object.entries(q.probs).sort((a, b) => b[1] - a[1])[0][0];
  const o = { q4: 0, argNothing4: 0, qAll: qs.length, argNothingAll: 0, qThreat: 0, argNothingThreat: 0 };
  for (const q of qs) { const n = am(q) === 'nothing'; o.argNothingAll += n; const th = /Hostile:/.test(q.situation); if (th) { o.qThreat += 1; o.argNothingThreat += n; } else { const d = woodD(q.situation); if (d != null && d <= 4) { o.q4 += 1; o.argNothing4 += n; } } }
  return o;
}
if (require.main === module) {
  const plan = process.argv[2] || 'evalS'; const D = path.join(RUNS, plan); const out = path.join(__dirname, 'scores', `SCORE-${plan}.json`);
  if (fs.existsSync(out)) throw new Error(`${out} exists: a plan is scored once`);
  const tpl = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', `${plan}.json`), 'utf8'));
  const eps = []; const lost = []; const H = {};
  for (const e of tpl.episodes) { const dir = path.join(D, e.id); if (!fs.existsSync(path.join(dir, 'episode.json'))) { lost.push({ id: e.id, why: 'never ran' }); continue; } const x = DRS.episode(dir); eps.push(x); if (x.status !== 'ok') lost.push({ id: e.id, why: 'failed' }); else { const h = handover(dir); const k = `${e.arm}|${e.family === CFG.FAM_Z ? 'Z' : 'TV'}`; H[k] = H[k] || { q4: 0, argNothing4: 0, qAll: 0, argNothingAll: 0, qThreat: 0, argNothingThreat: 0 }; for (const [kk, v] of Object.entries(h)) H[k][kk] += v; } }
  const arms = [...new Set(tpl.episodes.map((e) => e.arm))]; const A = Object.fromEntries(arms.map((a) => [a, G.arm(eps, a)]));
  for (const a of arms) { const z = eps.filter((x) => x.arm === a && x.status === 'ok' && x.family === CFG.FAM_Z); A[a].Zsurvive = z.length ? +(z.reduce((t, x) => t + x.surviveS, 0) / z.length).toFixed(1) : null; A[a].Zdeaths = z.reduce((t, x) => t + x.deaths, 0); A[a].Zepisodes = z.length; A[a].handover = { TV: H[`${a}|TV`] || null, Z: H[`${a}|Z`] || null }; }
  const has = (a) => arms.includes(a);
  const W = {}; for (const [k, x, y] of [['W1', 'S5', 'C0'], ['W2', 'S5', 'D2'], ['W3', 'D2', 'C0']]) W[k] = has(x) && has(y) ? DRS.wood(eps, x, y, A) : { X: x, Y: y, primary: { verdict: 'NOT RUN' } };
  { const p = W.W2.primary; if (p.n != null) { p.superiorityVerdict = p.verdict; p.verdict = p.n < CFG.MIN_WOOD ? 'INCONCLUSIVE (too few pairs)' : p.lo > -NI ? `KEPT (CI lower > -${NI})` : p.hi < 0 ? 'LOWER' : 'INCONCLUSIVE'; } }
  const V = DRS.zvalid(eps); const Z = {};
  for (const [k, x, y] of [['Z1', 'S5', 'C0'], ['Z2', 'S5', 'D2'], ['Z3', 'C0', 'A0'], ['Z4', 'D2', 'C0']]) { Z[k] = has(x) && has(y) ? DRS.zcmp(eps, x, y, V) : { X: x, Y: y, verdict: 'NOT RUN' }; if (Z[k].n != null) Z[k].flagSignificantlyShorter = Z[k].hi < 0; }
  const w1 = W.W1.primary.verdict;
  const newB = !has('S5') ? 'NOT RUN' : w1 === 'BETTER' ? 'GAIN SHOWN' : /NOT ESTABLISHED/.test(w1) ? 'GAIN NOT ESTABLISHED (guard)' : /WORSE/.test(w1) ? 'WORSE' : /INCONCLUSIVE/.test(w1) ? 'INCONCLUSIVE' : 'NO CLEAR DIFFERENCE';
  const discr = Z.Z3.n != null && Z.Z3.lo > 0;
  const ret = !has('S5') ? 'NOT RUN' : !(V && V.ok !== false) || !discr ? `UNINFORMATIVE (${!discr ? 'C0-A0 does not discriminate' : 'Z validity failed'}; Z1 says ${Z.Z1.verdict})` : Z.Z1.flagSignificantlyShorter ? 'NOT RETAINED (significantly shorter)' : Z.Z1.verdict;
  const stack = newB === 'GAIN SHOWN' && ret === 'RETAINED' && A.S5.authority > 0.70 ? 'SHOWN' : 'NOT SHOWN';
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ plan, scoredAt: new Date().toISOString(), rule: { ...CFG, NI }, arms: tpl.arms, perArm: A, wood: W, zValidity: V, zombie: Z, summary: { newBehaviour: newB, retentionVsParent: ret, zombieDiscriminates: discr, stacking: stack }, lost, episodes: eps }, null, 1));
  for (const [k, c] of Object.entries(W)) console.log(`${k} WOOD ${c.X} vs ${c.Y}: ${c.primary.verdict} (logs/ep ${c.primary.mean}, CI ${c.primary.lo}..${c.primary.hi}, p2 ${c.primary.p2}, n ${c.primary.n})`);
  console.log(`Z validity: ${JSON.stringify(V)}`);
  for (const [k, c] of Object.entries(Z)) console.log(`${k} ZOMBIE ${c.X} vs ${c.Y}: ${c.verdict}${c.flagSignificantlyShorter ? ' [significantly shorter]' : ''} (${c.mean} s, CI ${c.lo}..${c.hi}, n ${c.n}; means ${c.meanX} vs ${c.meanY})`);
  console.log(`SUMMARY new behaviour(S5) ${newB} | retention vs parent ${ret} | stacking ${stack}`);
  for (const [a, s] of Object.entries(A)) console.log(`${a}: authority ${s.authority} effective ${s.effective} perEp<=.70 ${s.perEpisodeAuthorityLE70} shares ${JSON.stringify(s.shares)} roles ${JSON.stringify(s.roles)} logs ${s.TV.logs} planks ${s.TV.planks} harm ${s.TV.harm} deaths ${s.TV.deaths} cells ${s.TV.cells} | Z survive ${s.Zsurvive} s, deaths ${s.Zdeaths}/${s.Zepisodes} | handover ${JSON.stringify(s.handover)}`);
}
module.exports = { handover };
