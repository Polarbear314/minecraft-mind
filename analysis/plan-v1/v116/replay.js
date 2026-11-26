// v1.16 audit, part 2: recorded-state replay of the arbitration rule (control correctness only, NOT gameplay benefit).
//   node replay.js [--from ISO] [--until ISO]   (until <= v1.15 FREEZE)
// For every pre-freeze tick with standing model answers, predict the winner from the recorded answers with the
// documented STACK=three rule (survive reflex > Survival act > Make (unless inhibited) > Gather > Wander) and compare
// with the layer that actually acted. Also replays the corrected sky words on the recorded affordances.
const fs = require('fs');
const path = require('path');
const ROOT = process.env.MINDBOT_ROOT || path.resolve(__dirname, '../../..');
const FREEZE = '2026-11-26T19:45:00.000Z';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const FROM = new Date(arg('--from', '2026-11-25T08:17:00Z')).toISOString();
const UNTIL = new Date(arg('--until', FREEZE)).toISOString();
if (UNTIL > FREEZE) throw new Error('reserved prospective data');
const SURE = 0.35;
const files = (pre) => fs.readdirSync(path.join(ROOT, 'logs')).filter((f) => f.startsWith(pre) && f.slice(pre.length, pre.length + 10) >= FROM.slice(0, 10) && f.slice(pre.length, pre.length + 10) <= UNTIL.slice(0, 10));
const read = (f) => fs.readFileSync(path.join(ROOT, 'logs', f), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter((x) => x && x.ts >= FROM && x.ts < UNTIL);
const ticks = files('ticks-').flatMap(read).filter((t) => t.action);
const Q = new Map(); for (const q of files('questions-').flatMap(read)) Q.set(`${q.layer}|${q.ts}`, q);
const second = (q) => (q ? Object.entries(q.probs).sort((x, y) => y[1] - x[1])[1] : null);
// Effective act of a standing answer: null = quiet, a key = acts, undefined = no say (no answer / no menu).
function eff(role, s) {
  if (!s || (s.ms == null && !s.q)) return role === 'survival' ? undefined : null;
  let k = s.pick;
  if (s.explored) { const sc = second(Q.get(`${role}|${s.q}`)); if (!sc) return '?'; k = sc[0]; } else if (s.p < SURE) return null;
  if (k === 'nothing' || s.gone) return null;
  return k;
}
const res = { compared: 0, agree: 0, disagree: {}, skippedUnknown: 0 };
for (const t of ticks) {
  const a = t.action; const sh = a.shadow || {};
  if (a.layer === 'survive') continue; // reflex floor: not a model-arbitration case
  const sv = eff('survival', sh.survival); const mk = eff('make', sh.make); const ga = eff('gather', sh.gather);
  if ([sv, mk, ga].includes('?') || sv === undefined) { res.skippedUnknown++; continue; }
  // Make is also inhibited by urgent hunger (> 75) and by food in reach; the tick has hunger.
  const hungerInhibits = t.drives && t.drives.hunger > 75;
  let predicted;
  if (sv) predicted = 'survival';
  else if (mk && !hungerInhibits) predicted = 'make';
  else if (ga) predicted = 'gather';
  else predicted = 'wander-or-handwritten-make';
  const actual = a.layer === 'wander' || (a.layer === 'make' && !a.learned) ? 'wander-or-handwritten-make' : a.layer;
  res.compared++;
  if (predicted === actual) res.agree++; else { const k = `${predicted} -> ${actual}`; res.disagree[k] = (res.disagree[k] || 0) + 1; }
}
res.agreePct = Math.round(1000 * res.agree / res.compared) / 10;
// Corrected sky words on the recorded affordances (aff.sky = skyOverhead, 24-block scan).
const oldWords = (a) => (a.enclosed ? 'closed in' : a.roof ? 'Something is over my head' : 'Open sky above');
const { skyPhrase } = require(path.join(__dirname, '..', '..', '..', 'agent', 'src', 'brain', 'narrator.js'));
const sky = { ticks: 0, changed: 0, oldOpenSkyButCovered: 0, byNew: {} };
if (skyPhrase) {
  for (const t of ticks) {
    const a = t.aff; if (!a || a.sky == null) continue; sky.ticks++;
    const before = oldWords(a); const after = a.enclosed ? 'closed in' : skyPhrase({ skyOverhead: a.sky, roof: a.roof });
    if (before === 'Open sky above' && !a.sky) sky.oldOpenSkyButCovered++;
    if (before !== after) { sky.changed++; sky.byNew[after] = (sky.byNew[after] || 0) + 1; }
  }
}
console.log(JSON.stringify({ window: { from: FROM, until: UNTIL }, arbitration: res, skyWords: skyPhrase ? sky : 'skyPhrase not present in this checkout (fix branch only)' }, null, 1));
