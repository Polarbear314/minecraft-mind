// Gather own-consequence: opportunity funnel + all-tick authority accounting for one or more sandbox job dirs (read-only).
//   node funnel.js <jobDir> [<jobDir> ...] [--out file.json]
// Every tick is classified ONCE by who chose the executed act (mindbot-phase2 stack, fields already in the tick log):
//   model_argmax   an open-model role (survival/gather/make) won and its OWN top choice was executed (action.learned = layer, not explored)
//   explored       an open-model role won with its programmed SECOND choice (EXPLORE): forced, never model preference
//   small_learned  the old small learned classifiers (forage/wander, learnedBy)
//   hand_reflex    Survive reflex layer (flee, eat when starving, hazards)
//   hand_other     any hand-written layer (wander, shelter, forage, make plan, hand gather, ...)
// Gather funnel: questions asked (menu >= 2) -> standing answers present on ticks -> non-'nothing' picks -> confident own picks (not explored, p >= SURE)
//   -> arbitration wins (action.layer = gather & learned) -> executed ok -> attempts (tracker) -> server-confirmed break -> own acquisition.
const fs = require('fs'); const path = require('path');
const SURE = 0.35; // modelLayers.js SURE (line 43)
const rd = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const ROLES = ['survival', 'gather', 'make'];
function classify(a) {
  if (!a) return 'unknown';
  const L = a.layer; const sh = (a.shadow || {})[L] || {};
  if (ROLES.includes(L) && a.learned === L) return sh.explored ? 'explored' : 'model_argmax';
  if (L === 'survive') return 'hand_reflex';
  if ((L === 'forage' || L === 'wander') && a.learned === L) return 'small_learned';
  return 'hand_other';
}
function funnel(dirs) {
  const ticks = []; const qs = []; const att = [];
  for (const d of dirs) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (/^ticks-.*\.jsonl$/.test(f)) ticks.push(...rd(p)); if (/^questions-.*\.jsonl$/.test(f)) qs.push(...rd(p)); if (/^gather-attempts-.*\.jsonl$/.test(f)) att.push(...rd(p)); } }
  const cats = {}; const byLayer = {}; let gatherAns = 0; let gatherPickNonNothing = 0; let gatherConfident = 0; let gatherExploredAns = 0; let gatherGone = 0; let gatherGated = 0; let gatherWin = 0; let gatherWinExplored = 0; let gatherWinOk = 0; const lostTo = {};
  const roleWin = { survival: 0, gather: 0, make: 0 }; const roleAns = { survival: 0, gather: 0, make: 0 }; const roleOwn = { survival: 0, gather: 0, make: 0 };
  const ageMs = [];
  for (const t of ticks) {
    const a = t.action; const c = classify(a); cats[c] = (cats[c] || 0) + 1; byLayer[a && a.layer] = (byLayer[a && a.layer] || 0) + 1;
    for (const r of ROLES) { const s = a && a.shadow && a.shadow[r]; if (s) { roleAns[r] += 1; if (s.pick !== 'nothing') roleOwn[r] += 1; } if (a && a.layer === r && a.learned === r) roleWin[r] += 1; }
    const g = a && a.shadow && a.shadow.gather; if (!g) continue;
    gatherAns += 1; if (g.gated) gatherGated += 1; if (g.gone) gatherGone += 1; if (g.explored) gatherExploredAns += 1;
    if (g.q && t.ts) ageMs.push(Date.parse(t.ts) - Date.parse(g.q));
    if (g.pick !== 'nothing') { gatherPickNonNothing += 1; if (!g.explored && g.p >= SURE && !g.gone) { gatherConfident += 1; if (!(a.layer === 'gather')) lostTo[a.layer] = (lostTo[a.layer] || 0) + 1; } }
    if (a.layer === 'gather' && a.learned === 'gather') { gatherWin += 1; if (g.explored) gatherWinExplored += 1; if (t.result && t.result.ok) gatherWinOk += 1; }
  }
  const gq = qs.filter((q) => q.layer === 'gather'); const n = ticks.length;
  const st = {}; for (const x of att) st[x.status] = (st[x.status] || 0) + 1;
  const byProv = {}; for (const x of att) { const k = `${x.prov}:${x.status}`; byProv[k] = (byProv[k] || 0) + 1; }
  const own = att.filter((x) => x.prov === 'model');
  const acquiredItems = {}; for (const x of att) for (const it of x.acquired || []) acquiredItems[`${x.prov}:${it.name}`] = (acquiredItems[`${x.prov}:${it.name}`] || 0) + (it.count || 1);
  const indep = new Set(own.filter((x) => x.status === 'acquired').map((x) => `${x.episode}|${(x.target.pos || []).map(Math.floor).join(',')}|${x.type}`));
  const keyByStatus = {}; for (const x of own) { const k = x.key || '?'; keyByStatus[k] = keyByStatus[k] || {}; keyByStatus[k][x.status] = (keyByStatus[k][x.status] || 0) + 1; }
  const episodes = new Set(att.map((x) => x.episode).filter(Boolean));
  const med = (v) => { const s = v.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  return {
    ticks: n, categories: cats, shares: Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, Math.round((v / n) * 1000) / 1000])), byLayer,
    authority: { modelOwnTop: (cats.model_argmax || 0) / n, modelIncludingExplored: ((cats.model_argmax || 0) + (cats.explored || 0)) / n },
    roles: { answersOnTicks: roleAns, nonNothingAnswers: roleOwn, wins: roleWin },
    gather: { questions: gq.length, questionsMenu2plus: gq.filter((q) => (q.keys || []).length >= 2).length, menuKeys: (() => { const m = {}; for (const q of gq) for (const k of q.keys || []) m[k] = (m[k] || 0) + 1; return m; })(),
      answersOnTicks: gatherAns, gated: gatherGated, gone: gatherGone, exploredAnswers: gatherExploredAns, pickNonNothing: gatherPickNonNothing, confidentOwnPick: gatherConfident, confidentLostTo: lostTo,
      arbitrationWins: gatherWin, winsExplored: gatherWinExplored, winsResultOk: gatherWinOk, answerAgeMsMedian: med(ageMs) },
    attempts: { n: att.length, byStatus: st, byProvStatus: byProv, ownModel: own.length, ownModelAcquired: own.filter((x) => x.status === 'acquired').length, ownModelServerBreak: own.filter((x) => x.serverBreakAt != null).length,
      independentOwnAcquisitions: indep.size, episodesWithAttempts: episodes.size, keyByStatus: keyByStatus, acquiredItems },
  };
}
module.exports = { funnel, classify };
if (require.main === module) {
  const args = process.argv.slice(2); const oi = args.indexOf('--out'); const out = oi >= 0 ? args[oi + 1] : null; const dirs = args.filter((a, i) => !(oi >= 0 && (i === oi || i === oi + 1)));
  const r = funnel(dirs); if (out) fs.writeFileSync(out, JSON.stringify(r, null, 1)); console.log(JSON.stringify(r, null, 1));
}
