// Whole-creature survival (PROTOCOL.md): episode measures, all-tick authority, engineering (C vs H) and learning (D vs C) verdicts,
// harm stop. Every tick inside the play window counts; no exclusions. A tick's category is its own provenance (action.prov.cat),
// cross-checked: a model category without action.learned, or a learned tick with a hand category, is 'unknown' (denominator only).
//   node wss_score.js episode <dir> | plan <plan.json> | verdict <eval-plan.json>
const fs = require('fs'); const path = require('path');

const RULE = { AUTH: 0.70, AUTH_EPISODE_MISS_MAX: 1, NIGHT: [13000, 23000], UNKNOWN_MAX: 0.02, HARM_STOP_DEATH_EXCESS: 5, LEARN_P: 0.05, DEATH_PENALTY: 20, MIN_TICKS: 300 };
const MODEL = new Set(['model_argmax', 'model_valid_argmax', 'model_sample']);
const M = 'C:/Users/hrisch/Documents/minecraft-mind';

function category(a) {
  if (!a) return 'unknown';
  const p = a.prov; if (!p || !p.cat) return 'unknown';
  if (MODEL.has(p.cat) && !a.learned) return 'unknown';
  if (a.learned && !MODEL.has(p.cat) && !['explored', 'tie'].includes(p.cat)) return 'unknown';
  if (p.cat === 'held_option' && a.learned) return 'unknown';
  return p.cat;
}
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
/** Every hold release recorded on one tick's digIn record (a release can ride on a same-tick re-start as .after). */
const releasesOf = (d) => (!d ? [] : [...(/release/.test(d.event || '') ? [d.reason] : []), ...(d.after && d.after.reason !== 'rechosen' ? [d.after.reason] : [])]);
const inNight = (tod, [a, b] = RULE.NIGHT) => tod != null && tod >= a && tod <= b;

/** Measures of one episode dir (runs/<plan>/<id>). Pure over the files. */
function episodeMeasures(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8'));
  const L = path.join(dir, 'logs');
  const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= (rec.playEnd || '9');
  const ticks = (fs.existsSync(L) ? fs.readdirSync(L) : []).filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const deathTs = (fs.existsSync(L) ? fs.readdirSync(L) : []).filter((f) => /^deaths-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).map((d) => d.ts).filter(inWin).sort();
  let agentDeaths = 0; try { agentDeaths = (fs.readFileSync(path.join(dir, 'agent.log'), 'utf8').match(/\[mind\] Died\./g) || []).length; } catch (_) { /* none */ }
  let serverDeaths = 0; try { serverDeaths = (fs.readFileSync(path.join(dir, 'server.log'), 'utf8').match(/\]: MindBot (was|died|drowned|fell|starved|burned|blew up|hit the ground|suffocated|withered|froze|tried to swim|walked into|went up in flames|experienced kinetic)/g) || []).length; } catch (_) { /* none */ }
  const gt = readLines(path.join(dir, 'gt.jsonl'));
  const n = ticks.length; const cats = {}; const roleModel = {}; let model = 0; let modelIdle = 0; let modelSurvival = 0;
  const night = { ticks: 0, enclosed: 0, model: 0, harm: 0, deaths: 0, stayOpen: 0 };
  let harmAll = 0;
  const dig = { starts: 0, sealed: 0, releases: {}, held: 0, choseAtTod: [] };
  const cells = new Set(); let placed = 0; let crafted = 0; let eaten = 0; let gatherOk = 0; let flee = 0;
  const firstDeath = deathTs[0] || null;
  for (let i = 0; i < n; i++) {
    const t = ticks[i]; const a = t.action || {}; const c = category(a); cats[c] = (cats[c] || 0) + 1;
    if (MODEL.has(c)) { model += 1; roleModel[a.learned] = (roleModel[a.learned] || 0) + 1; if (a.type === 'idle') modelIdle += 1; if (a.learned === 'survival') modelSurvival += 1; }
    if (c === 'held_option') dig.held += 1;
    if (a.digIn && a.digIn.event === 'start') { dig.starts += 1; dig.choseAtTod.push(t.tod); }
    for (const r of releasesOf(a.digIn)) { dig.releases[r] = (dig.releases[r] || 0) + 1; if (r === 'sealed') dig.sealed += 1; }
    if (t.pos) cells.add(`${Math.floor(t.pos.x)},${Math.floor(t.pos.z)}`);
    const okRes = t.result && t.result.ok !== false;
    if (okRes && a.type === 'place') placed += 1;
    if (okRes && a.type === 'craft') crafted += 1;
    if (okRes && a.type === 'eat') eaten += 1;
    if (okRes && a.layer === 'gather' && /^(breaking|picking|walking to pick)/.test((t.result && t.result.did) || '')) gatherOk += 1;
    if (a.type === 'flee') flee += 1;
    if (i > 0) { const d = (ticks[i - 1].health ?? 20) - (t.health ?? 20); if (d > 0 && d < 20) harmAll += d; }
    if (inNight(t.tod)) {
      night.ticks += 1; if (t.aff && t.aff.enclosed) night.enclosed += 1; if (MODEL.has(c)) night.model += 1;
      if (a.type === 'idle' && !(t.aff && t.aff.enclosed)) night.stayOpen += 1;
      if (i > 0 && inNight(ticks[i - 1].tod)) { const d = (ticks[i - 1].health ?? 20) - (t.health ?? 20); if (d > 0 && d < 20) night.harm += d; }
    }
  }
  // deaths at night: a death record whose nearest preceding tick is a night tick (respawn health jumps are not harm)
  for (const d of deathTs) { const prev = ticks.filter((t) => t.ts <= d).pop(); if (prev && inNight(prev.tod)) night.deaths += 1; }
  const gtHealth = gt.filter((g) => inNight(g.tod) && g.health != null);
  let gtHarm = 0; for (let i = 1; i < gtHealth.length; i++) { const d = gtHealth[i - 1].health - gtHealth[i].health; if (d > 0 && d < 20) gtHarm += d; }
  const last = ticks[n - 1];
  const share = (x) => (n ? x / n : null);
  return {
    id: rec.id, seed: rec.seed, arm: rec.arm, status: rec.status, plan: rec.plan, split: rec.split, survivalPatch: rec.servingStart && rec.servingStart.patch, survivalPatchEnd: rec.servingEnd && rec.servingEnd.patches && rec.servingEnd.patches.survivala,
    restarts: rec.restarts, gameTicks: rec.gameTicks, ticks: n,
    authority: share(model), cats, unknownShare: share(cats.unknown || 0), roleModelShare: Object.fromEntries(Object.entries(roleModel).map(([k, v]) => [k, share(v)])), modelIdleShare: share(modelIdle), heldShare: share(dig.held),
    deaths: Math.max(deathTs.length, agentDeaths), deathsServerLog: serverDeaths, firstDeath, nightDeaths: night.deaths,
    harm: harmAll, outcome: harmAll + RULE.DEATH_PENALTY * Math.max(deathTs.length, agentDeaths), nightHarm: night.harm, nightOutcome: night.harm + RULE.DEATH_PENALTY * night.deaths, nightHarmObserver: gtHarm,
    nightTicks: night.ticks, nightEnclosedShare: night.ticks ? night.enclosed / night.ticks : null, nightModelShare: night.ticks ? night.model / night.ticks : null, nightStayOpenShare: night.ticks ? night.stayOpen / night.ticks : null,
    digIn: dig, cells: cells.size, placed, crafted, eaten, gatherOk, flee,
    endEnclosed: !!(last && last.aff && last.aff.enclosed), endSky: last && last.aff ? !!last.aff.sky : null, endTod: last ? last.tod : null,
    startState: rec.startState ? { health: rec.startState.health, food: rec.startState.food } : null,
  };
}

function planMeasures(plan) {
  const H = path.join(M, 'sandbox', 'wss', 'runs', plan.name);
  return plan.episodes.map((e) => { const d = path.join(H, e.id); return fs.existsSync(path.join(d, 'episode.json')) ? episodeMeasures(d) : { id: e.id, seed: e.seed, arm: e.arm, status: 'missing' }; });
}

/** Exact one-sided sign-flip p for mean(d) <= observed (H1: mean < 0), all 2^n flips. */
function signFlipP(d) {
  const n = d.length; if (!n) return null; const obs = d.reduce((a, b) => a + b, 0); let le = 0;
  for (let m = 0; m < 1 << n; m++) { let s = 0; for (let i = 0; i < n; i++) s += (m >> i) & 1 ? -Math.abs(d[i]) * Math.sign(d[i]) : d[i]; if (s <= obs + 1e-9) le += 1; }
  return le / (1 << n);
}
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function pairs(ms, a, b) {
  const by = {}; for (const m of ms) { if (m.status !== 'ok') continue; (by[m.seed] = by[m.seed] || {})[m.arm] = m; }
  return Object.entries(by).filter(([, v]) => v[a] && v[b]).map(([seed, v]) => ({ seed, [a]: v[a], [b]: v[b] }));
}
const pooledAuth = (ms) => { const t = ms.reduce((s, m) => s + m.ticks, 0); return t ? ms.reduce((s, m) => s + m.authority * m.ticks, 0) / t : null; };

/** Harm stop (evaluated after every episode of a plan with harmStop): completed C/H pairs, C deaths exceed H deaths by >= 5. */
function harmStop(plan) {
  const ms = planMeasures(plan).filter((m) => m.status === 'ok');
  const out = { stop: false };
  for (const [cand, base] of [['C', 'H'], ['D', 'C']]) {
    const ps = pairs(ms, cand, base); const ex = ps.reduce((s, p) => s + p[cand].deaths - p[base].deaths, 0);
    if (ps.length && ex >= RULE.HARM_STOP_DEATH_EXCESS) { out.stop = true; out.why = `${cand} deaths exceed ${base} by ${ex} over ${ps.length} completed pairs`; }
  }
  return out;
}

function compare(ms, cand, base) {
  const ps = pairs(ms, cand, base);
  const c = ps.map((p) => p[cand]); const b = ps.map((p) => p[base]);
  const d = ps.map((p) => p[cand].outcome - p[base].outcome);
  const authEach = c.map((m) => m.authority);
  return {
    pairs: ps.length, seeds: ps.map((p) => p.seed),
    authority: { [cand]: pooledAuth(c), [base]: pooledAuth(b), [`${cand}Each`]: authEach, missesOver70: authEach.filter((x) => !(x > RULE.AUTH)).length, [`${cand}Unknown`]: mean(c.map((m) => m.unknownShare)), [`${cand}Held`]: mean(c.map((m) => m.heldShare)) },
    outcome: { [cand]: c.map((m) => m.outcome), [base]: b.map((m) => m.outcome), diffs: d, meanDiff: mean(d), pOneSided: signFlipP(d) },
    nightOutcome: { [cand]: c.map((m) => m.nightOutcome), [base]: b.map((m) => m.nightOutcome), observerNightHarm: { [cand]: c.map((m) => m.nightHarmObserver), [base]: b.map((m) => m.nightHarmObserver) } },
    deaths: { [cand]: c.reduce((s, m) => s + m.deaths, 0), [base]: b.reduce((s, m) => s + m.deaths, 0) },
    nightEnclosed: { [cand]: mean(c.map((m) => m.nightEnclosedShare)), [base]: mean(b.map((m) => m.nightEnclosedShare)), diffs: ps.map((p) => p[cand].nightEnclosedShare - p[base].nightEnclosedShare) },
    useful: { cells: { [cand]: mean(c.map((m) => m.cells)), [base]: mean(b.map((m) => m.cells)) }, gatherOk: { [cand]: mean(c.map((m) => m.gatherOk)), [base]: mean(b.map((m) => m.gatherOk)) }, placed: { [cand]: mean(c.map((m) => m.placed)), [base]: mean(b.map((m) => m.placed)) }, crafted: { [cand]: mean(c.map((m) => m.crafted)), [base]: mean(b.map((m) => m.crafted)) }, eaten: { [cand]: mean(c.map((m) => m.eaten)), [base]: mean(b.map((m) => m.eaten)) } },
    traps: { endEnclosed: { [cand]: c.filter((m) => m.endEnclosed).length, [base]: b.filter((m) => m.endEnclosed).length } },
    digIn: { starts: c.reduce((s, m) => s + m.digIn.starts, 0), sealed: c.reduce((s, m) => s + m.digIn.sealed, 0) },
  };
}

/** Frozen verdicts (PROTOCOL.md §6). */
function verdict(plan) {
  const ms = planMeasures(plan); const out = { plan: plan.name, scoredAt: new Date().toISOString(), episodes: ms.length, ok: ms.filter((m) => m.status === 'ok').length, failed: ms.filter((m) => m.status !== 'ok').map((m) => m.id), measures: ms };
  const hs = harmStop(plan); out.harmStop = hs;
  const e = compare(ms, 'C', 'H'); out.engineering = e;
  const eAuth = e.authority.C > RULE.AUTH && e.authority.missesOver70 <= RULE.AUTH_EPISODE_MISS_MAX && (e.authority.CUnknown || 0) <= RULE.UNKNOWN_MAX;
  const eSafe = e.outcome.meanDiff != null && e.outcome.meanDiff <= 0 && e.deaths.C <= e.deaths.H;
  const eShelter = e.nightEnclosed.C != null && e.nightEnclosed.C > e.nightEnclosed.H;
  out.engineering.gates = { AUTH: eAuth, SAFE: eSafe, SHELTER: eShelter };
  out.engineering.verdict = e.pairs < 5 ? 'INCONCLUSIVE (fewer than 5 complete pairs)' : hs.stop && /^C /.test(hs.why || '') ? 'FAIL (harm stop)' : eAuth && eSafe && eShelter ? 'PASS' : 'FAIL';
  if (ms.some((m) => m.arm === 'D')) {
    const l = compare(ms, 'D', 'C'); out.learning = l;
    const lPrimary = l.outcome.meanDiff != null && l.outcome.meanDiff < 0 && l.outcome.pOneSided != null && l.outcome.pOneSided < RULE.LEARN_P;
    const lAuth = l.authority.D > RULE.AUTH;
    const lSafe = l.deaths.D <= l.deaths.C + 1;
    const patchOk = ms.filter((m) => m.arm === 'D' && m.status === 'ok').every((m) => m.survivalPatch === 'd1' && m.survivalPatchEnd === 'd1') && ms.filter((m) => m.arm !== 'D' && m.status === 'ok').every((m) => m.survivalPatch === 'a0');
    out.learning.gates = { PRIMARY: lPrimary, AUTH: lAuth, SAFE: lSafe, SERVING: patchOk };
    out.learning.verdict = !patchOk ? 'INVALID (serving identity)' : l.pairs < 5 ? 'INCONCLUSIVE (fewer than 5 complete pairs)' : lPrimary && lAuth && lSafe ? 'LEARNED' : 'NOT LEARNED';
  } else out.learning = { verdict: 'NOT TRAINED (no candidate)' };
  return out;
}

module.exports = { releasesOf, RULE, category, episodeMeasures, planMeasures, signFlipP, harmStop, compare, verdict, pairs };
if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'episode') console.log(JSON.stringify(episodeMeasures(path.resolve(arg)), null, 1));
  else if (cmd === 'plan') console.log(JSON.stringify(planMeasures(JSON.parse(fs.readFileSync(arg, 'utf8'))), null, 1));
  else if (cmd === 'verdict') console.log(JSON.stringify(verdict(JSON.parse(fs.readFileSync(arg, 'utf8'))), null, 1));
}
