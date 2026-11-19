// Starting rows for a new model layer (docs/design-three-layers-and-a-teacher.md):
// before the teacher, a layer is first taught what the hand-written layers it
// replaces did, so it starts competent instead of dying every night.
//
//   node agent/src/learn/starter.js --layer survival --days 2026-11-20,2026-11-21
//     -> logs/layers/write/survival-rows-<day>.jsonl
//
// The days must have run with the layer in shadow (STACK=three, SURVIVAL_MODE=shadow):
// each tick's shadow entry names the exact question its answer came from (q), and
// that question is in logs/questions-<day>.jsonl as asked. The label is what the
// hand-written layers did on that tick, if one of them acted ("nothing" otherwise).
// One row per question: the first tick that used its answer.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
// Which hand-written layers each new layer stands in for.
const REPLACES = { survival: ['shelter', 'forage'] };

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (_) { /* partial */ }
  }
  return out;
}

/**
 * starterRows({ layer, ticks, questions, mcDayOf, day }) -> { rows, tally }
 * Pure: ticks and questions as read from the day's logs.
 */
function starterRows({ layer = 'survival', ticks, questions, mcDayOf = () => null, day = null }) {
  const { keyOf } = require('../brain/layers');
  const replaces = REPLACES[layer] || [];
  const byTs = new Map(questions.filter((q) => q.layer === layer).map((q) => [q.ts, q]));
  const seen = new Set();
  const rows = [];
  const tally = { rows: 0, noQuestion: 0, notOnMenu: 0, ownAct: 0 };
  ticks.forEach((t, i) => {
    const sh = t.action && t.action.shadow && t.action.shadow[layer];
    if (!sh || !sh.q || seen.has(sh.q)) return;
    seen.add(sh.q);
    if (t.action.learned === layer) { tally.ownAct += 1; return; } // the layer acted itself: not a starter row
    const q = byTs.get(sh.q);
    if (!q) { tally.noQuestion += 1; return; }
    const label = replaces.includes(t.action.layer) ? keyOf(t.action) : 'nothing';
    if (!q.keys.includes(label)) { tally.notOnMenu += 1; return; }
    rows.push({ id: `${day || 'day'}-${i}`, ts: t.ts, day, mcDay: mcDayOf(t.ts), job: q.job, situation: q.situation, memories: q.memories || [],
      keys: q.keys, acts: q.acts, label, why: label === 'nothing' ? 'the hand-written layers left it to others' : `the hand-written ${t.action.layer} did this`, source: 'starter' });
  });
  tally.rows = rows.length;
  tally.labels = rows.reduce((m, r) => { m[r.label] = (m[r.label] || 0) + 1; return m; }, {});
  return { rows, tally };
}

function main() {
  const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
  const layer = arg('layer', 'survival');
  const days = (arg('days', '') || '').split(',').filter(Boolean);
  const logs = arg('logs', path.join(ROOT, 'logs'));
  const out = path.join(logs, 'layers', 'write');
  const { splitDays, readTicks } = require('../tools/days');
  const mc = new Map();
  splitDays(readTicks()).forEach((d, k) => { for (const t of d) mc.set(t.ts, k + 1); });
  fs.mkdirSync(out, { recursive: true });
  for (const day of days) {
    const { rows, tally } = starterRows({ layer, day, ticks: readJsonl(path.join(logs, `ticks-${day}.jsonl`)), questions: readJsonl(path.join(logs, `questions-${day}.jsonl`)), mcDayOf: (ts) => mc.get(ts) || null });
    fs.writeFileSync(path.join(out, `${layer}-rows-${day}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
    console.log(`[starter] ${layer} ${day}: ${JSON.stringify(tally)}`);
  }
}

if (require.main === module) main();
module.exports = { starterRows, REPLACES };
