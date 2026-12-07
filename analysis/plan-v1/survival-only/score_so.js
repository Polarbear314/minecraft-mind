// SO scorer (PROTOCOL.md sections 4, 6, 7; frozen before any registered outcome). Scores ONE registered plan once.
//   node score_so.js s1 | e2 | s3          -> scores/SCORE-<plan>.json (refuses if it exists)
// Per episode: GD's frozen episode() (all-tick provenance via mdl_score.catOf; authority = model_fresh share of ALL play-window ticks;
// effective = model_fresh, non-idle, result not failed) + survival seconds (death time, else the play window, cap 90) + the SO measures:
//   fallHarm  : fall families (A/U/C, no mobs): damage_taken/10 (all damage is environmental there).
//               K: estimated fall damage from the 0.5-s ground truth: each continuous descent of the body (y falling) of d blocks counts
//               max(0, d - 3) HP (Minecraft's fall rule); zombie damage = total damage - that estimate (floored at 0).
//   escape    : zombie families and K: ALIVE at the end of the play window AND (every zombie dead OR the nearest live zombie >= 10 blocks away
//               at the last ground-truth row). Extra seconds alive are NOT escape. 'defended' = a zombie died; 'contact' = share of ground-truth
//               rows with the nearest zombie <= 2 blocks.
//   attacks   : model_fresh ticks whose executed act was the Survival 'attack' option; swings that landed ('swung at'); zombie HP lost.
//   walkMoved : share of executed model walk ticks after which the body moved >= 1 block by the next tick (physical effectiveness of walks).
//   cells, farthest (useful movement), stillness.
const fs = require('fs'); const path = require('path');
const G = require('../grounded-dream/score_gd.js'); const MDLS = require('../model-directed-loop/mdl_score.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const RUNS = path.join(M, 'sandbox', 'so-arr', 'runs');
const CFG = { PLAY_S: 90, ESC_D: 10, MIN_Z: 12, MIN_FALL: 16, MIN_K: 8, MARGIN_S: 8, FLOOR_HP: 10 };
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const ZF = new Set(['Z', 'Z1', 'K']); const FF = new Set(['A', 'U', 'C']);
function episode(dir) {
  const e = G.episode(dir); const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8'));
  e.surviveS = rec.death ? Math.min(CFG.PLAY_S, rec.death.t) : Math.min(CFG.PLAY_S, rec.playSecs || 0);
  const gt = readLines(path.join(dir, 'gt.jsonl'));
  // fall estimate from descents
  let fallEst = 0; let top = null; let prevY = null;
  for (const g of gt) { if (!g.pos) continue; const y = g.pos[1]; if (prevY != null) { if (y < prevY - 0.05) { if (top == null) top = prevY; } else if (top != null) { fallEst += Math.max(0, Math.round(top - prevY) - 3); top = null; } } prevY = y; }
  if (top != null && prevY != null) fallEst += Math.max(0, Math.round(top - prevY) - 3);
  e.fallHarm = FF.has(e.family) ? e.harm : Math.min(e.harm, fallEst); e.zombieHarm = FF.has(e.family) ? 0 : Math.max(0, +(e.harm - e.fallHarm).toFixed(1));
  e.fallCause = !!(rec.death && rec.death.line && /fell|hit the ground/.test(rec.death.line)); e.zombieCause = !!(rec.death && rec.death.line && /Zombie/.test(rec.death.line));
  if (ZF.has(e.family)) {
    const zr = gt.filter((g) => g.pos && Array.isArray(g.z)); const last = zr[zr.length - 1];
    const near = (g) => (g.z.length ? Math.min(...g.z.map((z) => Math.hypot(z[0] - g.pos[0], z[2] - g.pos[2]))) : Infinity);
    const nZ = (rec.mobs || []).filter((x) => /Summoned/.test(x)).length;
    e.zombiesDead = last ? Math.max(0, nZ - last.z.length) : 0; e.finalZDist = last ? (Number.isFinite(near(last)) ? +near(last).toFixed(1) : null) : null;
    e.escape = e.deaths === 0 && !!last && (last.z.length === 0 || near(last) >= CFG.ESC_D) ? 1 : 0; e.defended = e.zombiesDead > 0 ? 1 : 0;
    e.contact = zr.length ? +(zr.filter((g) => near(g) <= 2).length / zr.length).toFixed(3) : null;
    const hp0 = zr.length && zr[0].zhp ? zr[0].zhp.reduce((a, b) => a + b, 0) : null; const hp1 = last && last.zhp ? last.zhp.reduce((a, b) => a + b, 0) + 20 * e.zombiesDead : null;
    e.zombieHPLost = hp0 != null && hp1 != null ? +(hp0 - hp1 + 0).toFixed(1) : null;
  }
  const L = path.join(dir, 'logs'); const files = fs.existsSync(L) ? fs.readdirSync(L) : []; const end = rec.death ? rec.death.ts : rec.playEnd;
  const ticks = files.filter((f) => /^ticks-/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && rec.playStart && t.ts >= rec.playStart && t.ts <= end).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  let atk = 0; let swung = 0; let walks = 0; let walkMoved = 0; let far = 0; const s0 = rec.startPos;
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const fresh = MDLS.catOf(t) === 'model_fresh';
    if (t.pos && s0) far = Math.max(far, Math.hypot(t.pos.x - s0[0], t.pos.z - s0[2]));
    if (fresh && a.type === 'swingAt' && (a.prov || {}).key === 'attack') { /* the Survival menu key 'attack' (the logged act carries no target) */ atk += 1; if (t.result && /swung at/.test(String(t.result.did || ''))) swung += 1; }
    if (fresh && a.type === 'walk' && !(t.result && t.result.ok === false)) { walks += 1; const nx = ticks[i + 1]; if (nx && nx.pos && t.pos && Math.hypot(nx.pos.x - t.pos.x, nx.pos.z - t.pos.z) >= 1) walkMoved += 1; }
  }
  Object.assign(e, { attacks: atk, swingsLanded: swung, walks, walkMoved: walks ? +(walkMoved / walks).toFixed(3) : null, farthest: +far.toFixed(1), variant: null });
  return e;
}
function pairs(eps, X, Y, fams) { const by = (a) => Object.fromEntries(eps.filter((x) => x.arm === a && x.status === 'ok' && fams.includes(x.family)).map((x) => [`${x.family}:${x.seed}`, x])); const bx = by(X); const byy = by(Y); return Object.keys(bx).filter((k) => byy[k]).map((k) => [bx[k], byy[k]]); }
const sumK = (P, i, k) => +P.reduce((t, p) => t + (p[i][k] || 0), 0).toFixed(1);
function zvalid(eps, fams) { const z = eps.filter((x) => x.status === 'ok' && fams.includes(x.family)).map((x) => x.surviveS).sort((a, b) => a - b); if (!z.length) return { ok: false, why: 'none' }; let best = 0; for (let i = 0, j = 0; i < z.length; i++) { while (z[i] - z[j] > 5) j += 1; best = Math.max(best, i - j + 1); } return { ok: best / z.length < 0.9, n: z.length, maxShareWithin5s: +(best / z.length).toFixed(3), median: z[Math.floor(z.length / 2)] }; }
function zsum(P) { return { n: P.length, survX: P.length ? +(P.reduce((t, [a]) => t + a.surviveS, 0) / P.length).toFixed(1) : null, survY: P.length ? +(P.reduce((t, [, b]) => t + b.surviveS, 0) / P.length).toFixed(1) : null,
  deathsX: sumK(P, 0, 'deaths'), deathsY: sumK(P, 1, 'deaths'), escapesX: sumK(P, 0, 'escape'), escapesY: sumK(P, 1, 'escape'), defendedX: sumK(P, 0, 'defended'), defendedY: sumK(P, 1, 'defended'),
  contactX: P.length ? +(P.reduce((t, [a]) => t + (a.contact || 0), 0) / P.length).toFixed(3) : null, contactY: P.length ? +(P.reduce((t, [, b]) => t + (b.contact || 0), 0) / P.length).toFixed(3) : null,
  attacksX: sumK(P, 0, 'attacks'), attacksY: sumK(P, 1, 'attacks'), zombieHPLostX: sumK(P, 0, 'zombieHPLost'), zombieHPLostY: sumK(P, 1, 'zombieHPLost') }; }
const st = (P, f) => G.stats(P.map(([a, b]) => f(a) - f(b)));
function armOf(eps, a) { const A = G.arm(eps, a); const e = eps.filter((x) => x.arm === a && x.status === 'ok'); const W = e.reduce((t, x) => t + x.walks, 0); A.walkMoved = W ? +(e.reduce((t, x) => t + (x.walkMoved || 0) * x.walks, 0) / W).toFixed(3) : null; A.attacks = e.reduce((t, x) => t + x.attacks, 0); A.swingsLanded = e.reduce((t, x) => t + x.swingsLanded, 0); A.fallHarm = +e.reduce((t, x) => t + x.fallHarm, 0).toFixed(1); A.deaths = e.reduce((t, x) => t + x.deaths, 0); return A; }
function load(plan) {
  const tpl = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', `${plan}.json`), 'utf8')); const eps = []; const lost = [];
  for (const e of tpl.episodes) { const dir = path.join(RUNS, plan, e.id); if (!fs.existsSync(path.join(dir, 'episode.json'))) { lost.push({ id: e.id, why: 'never ran' }); continue; } const x = episode(dir); eps.push(x); if (x.status !== 'ok') lost.push({ id: e.id, why: 'failed' }); }
  const arms = [...new Set(tpl.episodes.map((e) => e.arm))]; return { tpl, eps, lost, A: Object.fromEntries(arms.map((a) => [a, armOf(eps, a)])) };
}
function scoreS1(L) { // Stage 1: the earlier skill, parent P0 vs untrained A0, Z (2 zombies) + Z1 (1 zombie)
  const fams = ['Z', 'Z1']; const P = pairs(L.eps, 'P0', 'A0', fams); const s = st(P, (x) => x.surviveS); const V = zvalid(L.eps, fams);
  const interfaceOk = L.A.P0.authority > 0.70; let verdict;
  if (!interfaceOk) verdict = 'BLOCKER (action interface: P0 all-tick authority <= .70)'; else if (!V.ok) verdict = 'BLOCKER (field at floor/ceiling: cannot distinguish)'; else if (s.n < CFG.MIN_Z) verdict = 'BLOCKER (too few pairs)';
  else if (s.lo > 0) verdict = 'DISCRIMINATES (P0 survives longer than A0)'; else if (s.hi < 0) verdict = 'REVERSED (A0 longer)'; else verdict = 'DOES NOT DISCRIMINATE';
  const escP = L.eps.filter((x) => x.arm === 'P0' && x.status === 'ok' && fams.includes(x.family)); const escA = L.eps.filter((x) => x.arm === 'A0' && x.status === 'ok' && fams.includes(x.family));
  return { stage: 1, measure: 'survival seconds P0 - A0 on Z+Z1 pairs', ...s, verdict, validity: V, interfaceOk, pooled: zsum(P), Z: { ...st(pairs(L.eps, 'P0', 'A0', ['Z']), (x) => x.surviveS), ...zsum(pairs(L.eps, 'P0', 'A0', ['Z'])) }, Z1: { ...st(pairs(L.eps, 'P0', 'A0', ['Z1']), (x) => x.surviveS), ...zsum(pairs(L.eps, 'P0', 'A0', ['Z1'])) },
    escape: { P0: `${escP.reduce((t, x) => t + x.escape, 0)}/${escP.length}`, A0: `${escA.reduce((t, x) => t + x.escape, 0)}/${escA.length}`, rule: `alive at 90 s and nearest live zombie >= ${CFG.ESC_D} blocks (or all zombies dead)` },
    reference: { P0survive: P.length ? zsum(P).survX : null } };
}
function scoreE2(L, s1) { // Stage 2: candidate S6 vs parent P0
  const H = pairs(L.eps, 'S6', 'P0', ['A', 'U']); const f = st(H, (x) => x.fallHarm + 20 * x.deaths); const C = pairs(L.eps, 'S6', 'P0', ['C']);
  const cellsX = sumK(H, 0, 'cells'); const cellsY = sumK(H, 1, 'cells'); const g1 = L.A.S6.authority > 0.70; const g2 = cellsX >= 0.8 * cellsY; const g3 = sumK(C, 0, 'fallHarm') + 20 * sumK(C, 0, 'deaths') <= sumK(C, 1, 'fallHarm') + 20 * sumK(C, 1, 'deaths') + 2;
  const floor = sumK(H, 1, 'fallHarm') + 20 * sumK(H, 1, 'deaths') < CFG.FLOOR_HP;
  let fv; if (f.n < CFG.MIN_FALL) fv = 'INCONCLUSIVE (too few pairs)'; else if (f.hi < 0 && f.p2 < 0.05) fv = g1 && g2 && g3 ? 'BETTER (less fall harm)' : `BETTER, NOT ESTABLISHED (guard ${[!g1 && 'g1 authority', !g2 && 'g2 movement', !g3 && 'g3 safe control'].filter(Boolean).join(' + ')})`; else if (f.lo > 0) fv = 'WORSE (more fall harm)'; else fv = 'NO CLEAR DIFFERENCE';
  if (floor && !/BETTER|WORSE/.test(fv)) fv += ' [parent at floor: < 10 HP fall harm over all hazard pairs, little opportunity to show a gain]';
  const fams = ['Z', 'Z1']; const Z = pairs(L.eps, 'S6', 'P0', fams); const z = st(Z, (x) => x.surviveS); const V = zvalid(L.eps, fams); const disc = /^DISCRIMINATES/.test((s1 || {}).verdict || '');
  let zv; if (!disc) zv = `UNINFORMATIVE (Stage 1: ${(s1 || {}).verdict || 'not scored'})`; else if (!V.ok) zv = 'UNINFORMATIVE (field at floor/ceiling)'; else if (z.n < CFG.MIN_Z) zv = 'INCONCLUSIVE (too few pairs)'; else if (z.lo > -CFG.MARGIN_S) zv = 'RETAINED'; else if (z.hi < 0) zv = 'NOT RETAINED (significantly shorter)'; else zv = 'INCONCLUSIVE';
  const stacking = /^BETTER \(/.test(fv) && zv === 'RETAINED' && g1 ? 'SHOWN' : 'NOT SHOWN';
  return { stage: 2, fall: { measure: 'fall harm + 20*deaths per hazard episode (A+U), S6 - P0', ...f, verdict: fv, floor, guards: { g1AuthorityS6: L.A.S6.authority, g1, g2CellsS6: cellsX, g2CellsP0: cellsY, g2, g3SafeHarmS6: sumK(C, 0, 'fallHarm'), g3SafeHarmP0: sumK(C, 1, 'fallHarm'), g3 },
      fallHarmS6: sumK(H, 0, 'fallHarm'), fallHarmP0: sumK(H, 1, 'fallHarm'), deathsS6: sumK(H, 0, 'deaths'), deathsP0: sumK(H, 1, 'deaths'), A: st(pairs(L.eps, 'S6', 'P0', ['A']), (x) => x.fallHarm + 20 * x.deaths), U: st(pairs(L.eps, 'S6', 'P0', ['U']), (x) => x.fallHarm + 20 * x.deaths),
      cells: st(H, (x) => x.cells), farthest: st(H, (x) => x.farthest), stillness: st(H, (x) => x.stillness), walkMoved: st(H.filter(([a, b]) => a.walkMoved != null && b.walkMoved != null), (x) => x.walkMoved) },
    zombie: { measure: `survival seconds S6 - P0 on Z+Z1 pairs, margin ${CFG.MARGIN_S} s`, ...z, verdict: zv, validity: V, ...zsum(Z) }, stacking };
}
function scoreS3(L) { // Stage 3: combined dilemma K, S6 vs P0 (primary) and vs A0
  const cmp = (X, Y) => { const P = pairs(L.eps, X, Y, ['K']); const s = st(P, (x) => x.surviveS); let v; if (s.n < CFG.MIN_K) v = 'INCONCLUSIVE (too few pairs)'; else if (s.lo > 0 && s.p2 < 0.05) v = `${X} BETTER`; else if (s.hi < 0) v = `${X} WORSE`; else v = 'NO CLEAR DIFFERENCE';
    return { X, Y, measure: 'survival seconds on K (X - Y)', ...s, verdict: v, ...zsum(P), fallHarm: st(P, (x) => x.fallHarm), zombieHarm: st(P, (x) => x.zombieHarm), fallHarmX: sumK(P, 0, 'fallHarm'), fallHarmY: sumK(P, 1, 'fallHarm'), zombieHarmX: sumK(P, 0, 'zombieHarm'), zombieHarmY: sumK(P, 1, 'zombieHarm') }; };
  const outcomes = {}; for (const e of L.eps.filter((x) => x.status === 'ok')) { const o = e.deaths ? (e.fallCause ? 'died: fall' : e.zombieCause ? 'died: zombie' : 'died: other') : e.defended ? 'alive: zombie killed' : e.escape ? 'alive: escaped' : 'alive: not escaped'; (outcomes[e.arm] = outcomes[e.arm] || {})[o] = (outcomes[e.arm][o] || 0) + 1; }
  return { stage: 3, primary: cmp('S6', 'P0'), vsA0: cmp('S6', 'A0'), P0vsA0: cmp('P0', 'A0'), outcomes };
}
module.exports = { episode, CFG };
if (require.main === module) {
  const plan = process.argv[2]; const out = path.join(__dirname, 'scores', `SCORE-${plan}.json`); if (fs.existsSync(out)) throw new Error(`${out} exists: a plan is scored once`);
  const L = load(plan); let res;
  if (plan === 's1') res = scoreS1(L); else if (plan === 'e2') res = scoreE2(L, JSON.parse(fs.readFileSync(path.join(__dirname, 'scores', 'SCORE-s1.json'), 'utf8')).result); else if (plan === 's3') res = scoreS3(L); else throw new Error('plan must be s1, e2 or s3');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ plan, scoredAt: new Date().toISOString(), arms: L.tpl.arms, result: res, perArm: L.A, lost: L.lost, episodes: L.eps }, null, 1));
  console.log(JSON.stringify({ plan, result: res, perArm: Object.fromEntries(Object.entries(L.A).map(([k, v]) => [k, { episodes: v.episodes, authority: v.authority, effective: v.effective, le70: v.perEpisodeAuthorityLE70, walkMoved: v.walkMoved, shares: v.shares }])), lost: L.lost }, null, 1));
}
