// v1.16 whole-system audit, part 1: per-role decision funnel on DEVELOPMENT data only (ticks before the v1.15 FREEZE).
//   node funnel.js --from ISO --until ISO [--out file.json]
// Refuses an --until after 2026-11-26T19:45:00Z (reserved prospective data). Reads logs/ticks-*.jsonl and
// logs/questions-*.jsonl from MINDBOT_ROOT. Counts only control/menu facts; no outcome comparison between acts.
const fs = require('fs');
const path = require('path');
const ROOT = process.env.MINDBOT_ROOT || path.resolve(__dirname, '../../..');
const FREEZE = '2026-11-26T19:45:00.000Z';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const FROM = new Date(arg('--from', '2026-11-25T08:17:00Z')).toISOString();
const UNTIL = new Date(arg('--until', FREEZE)).toISOString();
if (UNTIL > FREEZE) throw new Error('--until is after the v1.15 FREEZE: reserved prospective data');
const SURE = 0.35;
const days = (pre) => fs.readdirSync(path.join(ROOT, 'logs')).filter((f) => f.startsWith(pre) && f.endsWith('.jsonl'))
  .filter((f) => { const d = f.slice(pre.length, pre.length + 10); return d >= FROM.slice(0, 10) && d <= UNTIL.slice(0, 10); }).sort();
const read = (f) => fs.readFileSync(path.join(ROOT, 'logs', f), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
const inW = (ts) => ts && ts >= FROM && ts < UNTIL;
const ticks = days('ticks-').flatMap(read).filter((t) => inW(t.ts) && t.action);
const Q = new Map(); for (const q of days('questions-').flatMap(read)) if (inW(q.ts)) Q.set(`${q.layer}|${q.ts}`, q);
const qs = [...Q.values()];
const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const pct = (a, b) => (b ? Math.round(1000 * a / b) / 10 : null);
const WOOD = /_(log|stem|planks|wood)\b|stick|crafting_table/;

const out = { window: { from: FROM, until: UNTIL }, ticks: ticks.length, questions: qs.length };
// ---- context / physical opportunity
const ctx = { sky: 0, day: 0, dayUnderground: 0, woodCarried: 0, wheat3: 0, foodCarried: 0, starving: 0 };
const patches = {};
for (const t of ticks) {
  const a = t.aff || {};
  if (a.sky) ctx.sky++; if (t.isDay) ctx.day++; if (t.isDay && !a.sky) ctx.dayUnderground++;
  if (WOOD.test(t.inv || '')) ctx.woodCarried++; if (/wheat x([3-9]|\d\d)/.test(t.inv || '')) ctx.wheat3++;
  if (t.foodCarried > 0) ctx.foodCarried++; if (t.food === 0) ctx.starving++;
  const sh = (t.action && t.action.shadow) || {};
  for (const r of ['survival', 'gather', 'make']) if (sh[r] && sh[r].patch) inc(patches, `${r}:${sh[r].patch}`);
}
out.context = Object.fromEntries(Object.entries(ctx).map(([k, v]) => [k, { n: v, pct: pct(v, ticks.length) }]));
out.servingPatchesSeen = patches;
// Wood seen by the body: Gather's menu offers "dig log" when a log block is in the scan.
const logQ = qs.filter((q) => q.layer === 'gather' && q.keys.includes('dig log'));
const topOf = (q) => Object.entries(q.probs).sort((x, y) => y[1] - x[1])[0][0];
out.woodSeen = { gatherQuestionsWithDigLog: logQ.length, ofGatherQuestions: qs.filter((q) => q.layer === 'gather').length,
  minutesWithLogInView: new Set(logQ.map((q) => q.ts.slice(0, 16))).size,
  digLogTopPick: logQ.filter((q) => topOf(q) === 'dig log').length };

// ---- per-role funnel
const second = (q) => (q ? Object.entries(q.probs).sort((x, y) => y[1] - x[1])[1] : null);
function funnel(role) {
  const f = { noAnswerYet: 0, noMenu: 0, gated: 0, standingAnswer: 0, uniqueQuestions: 0, top: {}, explored: 0, nothing: 0, unsure: 0, gone: 0, actable: 0, effective: {}, won: 0, wonExplored: 0, lostTo: {}, wonKeys: {}, result: {} };
  const seenQ = new Set();
  for (const t of ticks) {
    const s = (t.action.shadow || {})[role];
    if (!s) { f.noAnswerYet++; continue; }
    if (s.ms == null && !s.q) { if (s.gated) f.gated++; else f.noMenu++; continue; }
    f.standingAnswer++; if (s.q) seenQ.add(s.q);
    inc(f.top, s.pick);
    let eff = s.pick;
    if (s.explored) { f.explored++; const sc = second(Q.get(`${role}|${s.q}`)); eff = sc ? sc[0] : '?'; }
    if (eff === 'nothing') { f.nothing++; continue; }
    if (!s.explored && s.p < SURE) { f.unsure++; continue; }
    if (s.gone) { f.gone++; continue; }
    f.actable++; inc(f.effective, eff);
    if (t.action.layer === role) {
      f.won++; if (s.explored) f.wonExplored++; inc(f.wonKeys, eff);
      const r = t.result; inc(f.result, r == null ? 'none' : r.ok === false ? 'refused' : 'ok');
    } else inc(f.lostTo, t.action.layer === 'survive' ? `survive:${t.action.type}` : t.action.layer);
  }
  f.uniqueQuestions = seenQ.size;
  f.questionsLogged = qs.filter((q) => q.layer === role).length;
  return f;
}
out.funnel = { survival: funnel('survival'), make: funnel('make'), gather: funnel('gather') };

// ---- who acts: layer, model authority, idle
const who = {}; const idle = {}; const auth = { modelTop: 0, modelExplored: 0, handWritten: 0 };
for (const t of ticks) {
  const a = t.action; inc(who, a.layer === 'survive' ? `survive:${a.type}` : `${a.layer}:${a.type}`);
  const model = a.learned && ['survival', 'make', 'gather'].includes(a.learned);
  const ex = model && a.shadow && a.shadow[a.learned] && a.shadow[a.learned].explored;
  if (model && ex) auth.modelExplored++; else if (model) auth.modelTop++; else auth.handWritten++;
  if (a.type === 'idle') inc(idle, `${a.layer}${model ? ':model' : ''}${ex ? ':explored' : ''}${t.aff && t.aff.sky ? ':sky' : ':underground'}${t.isDay ? ':day' : ':night'}`);
}
out.actedBy = Object.fromEntries(Object.entries(who).sort((x, y) => y[1] - x[1]).map(([k, v]) => [k, { n: v, pct: pct(v, ticks.length) }]));
out.authority = Object.fromEntries(Object.entries(auth).map(([k, v]) => [k, { n: v, pct: pct(v, ticks.length) }]));
out.idleActs = idle;
// ---- Survival quiet (nothing / unsure / gone / explored-to-nothing): who acts instead
const rel = {};
for (const t of ticks) {
  const s = (t.action.shadow || {}).survival; if (!s || !s.q) continue;
  const quiet = s.explored ? (second(Q.get(`survival|${s.q}`)) || [''])[0] === 'nothing' : (s.pick === 'nothing' || s.p < SURE);
  if (quiet || s.gone) inc(rel, t.action.layer === 'survive' ? `survive:${t.action.type}` : `${t.action.layer}:${t.action.type}`);
}
out.survivalQuietThenActedBy = rel;
const stay = {}; for (const t of ticks) { const a = t.action; if (a.layer === 'survival' && a.type === 'idle') inc(stay, `${t.aff && t.aff.enclosed ? 'enclosed' : 'open'}:${t.aff && t.aff.sky ? 'sky' : 'underground'}:${t.isDay ? 'day' : 'night'}`); }
out.survivalStay = stay;
// ---- Make questions: menu content and answer shape
const mq = qs.filter((q) => q.layer === 'make');
const shape = { twoOption: 0, twoOptionHalf: 0, twoOptionCertain: 0 }; const mkeys = {};
for (const q of mq) {
  for (const k of q.keys) if (k !== 'nothing') inc(mkeys, k);
  if (q.keys.length === 2) { shape.twoOption++; const v = Object.values(q.probs); if (v.some((x) => Math.abs(x - 0.5) < 0.02)) shape.twoOptionHalf++; else if (v.some((x) => x > 0.98)) shape.twoOptionCertain++; }
}
out.make = { questions: mq.length, minutesAsked: new Set(mq.map((q) => q.ts.slice(0, 16))).size, menuKeys: Object.fromEntries(Object.entries(mkeys).sort((x, y) => y[1] - x[1]).slice(0, 25)), answerShape: shape };
const file = arg('--out', null);
if (file) fs.writeFileSync(file, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
