// v1.22 task 3: executed control-path inventory over a bounded development trace (counts only; nothing is changed).
//   node control_inventory.js <fromISO> <toISO> <out.json>
// Source of each rule: agent/src/brain/layers.js (ORDER_THREE 56, Make inhibition 403-404/420, set-aside 427,
// winner = first voice 428-429), agent/src/brain/modelLayers.js (SURE 0.35 line 43, second-choice exploration
// 276-277, Gather rule 195/254), agent/src/decision/reflexes.js (survive: flee/border/hazard), .env (STACK=three,
// EXPLORE=0.2, GATHER_RULE=off).
const fs = require('fs'); const path = require('path');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const [FROM, TO, OUT] = process.argv.slice(2); const f0 = Date.parse(FROM), f1 = Date.parse(TO);
const jl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const days = [...new Set([f0 - 864e5, f0, f1, f1 + 864e5].map((t) => new Date(t).toISOString().slice(0, 10)))];
const inW = (x) => { const t = Date.parse(x.ts); return t >= f0 && t < f1; };
const ticks = days.flatMap((d) => jl(`${M}/logs/ticks-${d}.jsonl`)).filter((t) => t.action && inW(t));
const qs = days.flatMap((d) => jl(`${M}/logs/questions-${d}.jsonl`)).filter(inW);
const inc = (m, k, n = 1) => { m[k] = (m[k] || 0) + n; };
const R = { N: { ticks: ticks.length, questions: qs.length }, winner: {}, winnerLearned: {}, handWrittenWinner: {}, survivalPick: {}, survivalFlags: {},
  makeWanted: 0, makeWantedBlockedBy: {}, makeWantedBlockedBySurvivalPick: {}, explored: {}, setAside: 0, gatherGated: 0, belowSure: {}, ties: {}, motorFail: {} };
for (const t of ticks) {
  const a = t.action; const w = (a.source || 'none').replace('layer:', ''); inc(R.winner, w);
  if (a.learned) inc(R.winnerLearned, a.learned); else inc(R.handWrittenWinner, `${w}:${a.type}`);
  const sh = a.shadow || {};
  if (sh.survival) { inc(R.survivalPick, sh.survival.pick); for (const k of ['duskPrep', 'nightHand', 'explored', 'gone']) if (sh.survival[k]) inc(R.survivalFlags, k); }
  for (const [n, s] of Object.entries(sh)) { if (s.explored) inc(R.explored, n); if (s.gated) R.gatherGated += n === 'gather'; if (s.pick && s.pick !== 'nothing' && s.p != null && s.p < 0.35 && !s.explored) inc(R.belowSure, n); }
  if (sh.make && sh.make.pick && sh.make.pick !== 'nothing' && (sh.make.p >= 0.35 || sh.make.explored)) {
    R.makeWanted++;
    if (a.learned !== 'make') { inc(R.makeWantedBlockedBy, `${w}${a.learned ? ' (model)' : ' (hand)'}`); if (w === 'survival' && sh.survival) inc(R.makeWantedBlockedBySurvivalPick, sh.survival.pick); }
  }
  if (a.setAside) R.setAside++;
  if (t.result && t.result.ok === false) inc(R.motorFail, `${w}:${a.type}`);
}
// exact-score ties at the top of a model's menu (the read-out then follows menu order)
for (const q of qs) {
  const p = Object.values(q.probs || {}).sort((x, y) => y - x);
  const k = q.layer; R.ties[k] = R.ties[k] || { questions: 0, topTie: 0 };
  R.ties[k].questions++; if (p.length > 1 && p[0] === p[1]) R.ties[k].topTie++;
}
const top = (m, n = 8) => Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n));
R.handWrittenWinner = top(R.handWrittenWinner, 12); R.motorFail = top(R.motorFail, 10);
R.window = [FROM, TO]; R.built = new Date().toISOString();
const learnedTicks = Object.values(R.winnerLearned).reduce((s, x) => s + x, 0);
R.shares = { modelActed: learnedTicks / R.N.ticks, handWritten: 1 - learnedTicks / R.N.ticks, makeWantedButBlocked: R.makeWanted ? (R.makeWanted - (R.winnerLearned.make || 0)) / R.makeWanted : null };
fs.writeFileSync(OUT, JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1));
