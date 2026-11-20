// The SCRIPT arm of step 1b's test (docs/design-three-layers-and-a-teacher.md,
// "four teachers, one editor"): Survival's targets decided mechanically, from what
// came of each moment, with no larger model reading anything.
//
//   node agent/src/learn/survivalLabels.js --days 2026-11-20 [--out <dir>]
//     -> logs/layers/arms/script/survival-rows-<day>.jsonl  (NOT where the nightly write reads)
//
// For each Survival question (one row per question, its first tick, matched by q):
//   - what Survival effectively chose: the hand-written Shelter or Forage act if one
//     of them had the body, else "nothing" (the other layers acted);
//   - what came of it over the next minute (two at dusk and at night):
//       BAD  = it died, lost 4+ health, spent most of the night ticks in the open, or
//              ended starving (food bar 3 or less);
//       GOOD = none of that, and something got better: the food bar or the food carried
//              went up, or it was closed in for most of the night ticks;
//   - the label:
//       GOOD -> what it effectively chose ("nothing" only 1 in 5, as for Gather);
//       BAD  -> the remedy on that menu, by need: at dusk or night out in the open, a bed,
//               then a roof, then digging in, then a wall; hungry, food: eat, harvest,
//               pick up, hunt, then look for food (at dusk and at night only eating what it
//               carries: never "go out after food in the dark"). No remedy on the menu, or the remedy
//               was what it did: no row (nothing to learn from).
// The needs order is fed in: that is what makes this arm the script.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WINDOW = 40; // ticks (~1 minute)
const NIGHT_WINDOW = 80; // at dusk and at night, ~2 minutes
const NOTHING_SAMPLE = 5;
const REPLACES = ['shelter', 'forage', 'survival'];
const SHELTER_REMEDY = ['use bed', 'place above', 'dig below', 'place ahead', 'place behind', 'place left', 'place right'];
const FOOD_REMEDY = ['eat', 'harvest', 'pickup', 'hunt', 'look for food'];

const isNight = (t) => t.tod != null && t.tod >= 13000 && t.tod < 23000;
const isDusk = (t) => t.tod != null && t.tod >= 12000 && t.tod < 13000;

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (_) { /* partial */ }
  }
  return out;
}

/** What came of tick i: { bad, good, why }. */
function outcome(ticks, i) {
  const t = ticks[i];
  const span = isNight(t) || isDusk(t) ? NIGHT_WINDOW : WINDOW;
  const after = ticks.slice(i + 1, i + span + 1);
  if (after.length < span / 2) return { bad: false, good: false, why: 'too little after it' };
  const end = after[after.length - 1];
  let lost = 0; let died = false;
  for (let k = 0; k < after.length; k++) {
    const p = k ? after[k - 1] : t; const c = after[k];
    if (Date.parse(c.ts) - Date.parse(p.ts) > 30000) break; // a gap: the bot was off
    if (p.health != null && c.health != null) {
      if (c.health < p.health) lost += p.health - c.health;
      if (p.health <= 6 && c.health === 20) died = true;
    }
  }
  const night = after.filter(isNight);
  const enclosed = night.length ? night.filter((c) => c.aff && c.aff.enclosed).length / night.length : null;
  const starving = end.food != null && end.food <= 3;
  if (died) return { bad: true, need: 'shelter', why: 'it died' };
  if (night.length >= 10 && enclosed < 0.5) return { bad: true, need: 'shelter', why: `out in the open for ${Math.round(100 * (1 - enclosed))}% of the night ticks` };
  if (lost >= 4) return { bad: true, need: isNight(t) || isDusk(t) ? 'shelter' : 'food', why: `lost ${Math.round(lost)} health` };
  if (starving) return { bad: true, need: 'food', why: `ended starving (food bar ${end.food})` };
  const fed = (end.food != null && t.food != null && end.food > t.food) || (end.foodCarried != null && t.foodCarried != null && end.foodCarried > t.foodCarried);
  if (fed) return { bad: false, good: true, why: 'it got food' };
  if (night.length >= 10 && enclosed >= 0.8) return { bad: false, good: true, why: 'closed in for the night' };
  return { bad: false, good: false, why: 'nothing much changed' };
}

/** scriptRows({ ticks, questions, day, mcDayOf }) -> { rows, tally }. Pure. */
function scriptRows({ ticks, questions, day = null, mcDayOf = () => null }) {
  const { keyOf } = require('../brain/layers');
  const byQ = new Map(questions.filter((q) => q.layer === 'survival').map((q) => [q.ts, q]));
  const seen = new Set();
  const rows = [];
  const tally = { questions: 0, good: 0, bad: 0, neither: 0, noRemedy: 0, rows: 0 };
  let quiet = 0;
  ticks.forEach((t, i) => {
    const sh = t.action && t.action.shadow && t.action.shadow.survival;
    if (!sh || !sh.q || seen.has(sh.q) || !byQ.has(sh.q)) return;
    seen.add(sh.q);
    tally.questions += 1;
    const q = byQ.get(sh.q);
    const chose = REPLACES.includes(t.action.layer) ? keyOf(t.action) : 'nothing';
    const o = outcome(ticks, i);
    let label = null;
    if (o.good) {
      tally.good += 1;
      if (chose !== 'nothing' || quiet++ % NOTHING_SAMPLE === 0) label = chose;
    } else if (o.bad) {
      tally.bad += 1;
      const dark = isNight(t) || isDusk(t);
      const remedy = (o.need === 'shelter' ? SHELTER_REMEDY : dark ? ['eat'] : FOOD_REMEDY).find((k) => q.keys.includes(k));
      if (!remedy || remedy === chose) tally.noRemedy += 1; else label = remedy;
    } else tally.neither += 1;
    if (!label || !q.keys.includes(label)) return;
    rows.push({ id: `script-${day || 'day'}-${i}`, ts: t.ts, day, mcDay: mcDayOf(t.ts), job: q.job, situation: q.situation, memories: q.memories || [],
      keys: q.keys, acts: q.acts, label, why: `${o.good ? 'went well' : 'went badly'}: ${o.why}`, source: 'script' });
  });
  tally.rows = rows.length;
  tally.labels = rows.reduce((m, r) => { m[r.label] = (m[r.label] || 0) + 1; return m; }, {});
  return { rows, tally };
}

/**
 * outcomeRecords({ ticks, questions }) -> one record per Survival question: what it
 * effectively chose and what came of it, with no label. The Laya arms fit on these
 * (cortex/laya_survival.py): outcomes only, none of this file's remedy rules.
 */
function outcomeRecords({ ticks, questions }) {
  const { keyOf } = require('../brain/layers');
  const byQ = new Map(questions.filter((q) => q.layer === 'survival').map((q) => [q.ts, q]));
  const seen = new Set();
  const out = [];
  ticks.forEach((t, i) => {
    const sh = t.action && t.action.shadow && t.action.shadow.survival;
    if (!sh || !sh.q || seen.has(sh.q) || !byQ.has(sh.q)) return;
    seen.add(sh.q);
    const q = byQ.get(sh.q);
    const o = outcome(ticks, i);
    out.push({ ts: t.ts, q: sh.q, job: q.job, situation: q.situation, memories: q.memories || [], keys: q.keys, acts: q.acts,
      chose: REPLACES.includes(t.action.layer) ? keyOf(t.action) : 'nothing', outcome: o.good ? 'good' : o.bad ? 'bad' : 'neither', why: o.why });
  });
  return out;
}

function main() {
  const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
  const days = (arg('days', '') || '').split(',').filter(Boolean);
  const logs = arg('logs', path.join(ROOT, 'logs'));
  const outcomes = process.argv.includes('--outcomes'); // the records the Laya arms fit on, not the script's rows
  const out = arg('out', path.join(logs, 'layers', 'arms', outcomes ? 'outcomes' : 'script'));
  const mc = new Map();
  try { const { splitDays, readTicks } = require('../tools/days'); splitDays(readTicks()).forEach((d, k) => { for (const t of d) mc.set(t.ts, k + 1); }); } catch (_) { /* no Minecraft days */ }
  fs.mkdirSync(out, { recursive: true });
  for (const day of days) {
    if (outcomes) {
      const recs = outcomeRecords({ ticks: readJsonl(path.join(logs, `ticks-${day}.jsonl`)).filter((t) => t.action), questions: readJsonl(path.join(logs, `questions-${day}.jsonl`)) });
      fs.writeFileSync(path.join(out, `survival-outcomes-${day}.jsonl`), recs.map((r) => JSON.stringify(r)).join('\n') + (recs.length ? '\n' : ''));
      console.log(`[outcomes] survival ${day}: ${recs.length} questions, ${recs.filter((r) => r.outcome === 'good').length} went well, ${recs.filter((r) => r.outcome === 'bad').length} badly`);
      continue;
    }
    const { rows, tally } = scriptRows({ day, ticks: readJsonl(path.join(logs, `ticks-${day}.jsonl`)).filter((t) => t.action), questions: readJsonl(path.join(logs, `questions-${day}.jsonl`)), mcDayOf: (ts) => mc.get(ts) || null });
    fs.writeFileSync(path.join(out, `survival-rows-${day}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
    console.log(`[script] survival ${day}: ${JSON.stringify(tally)}`);
  }
}

if (require.main === module) main();
module.exports = { scriptRows, outcomeRecords, outcome, SHELTER_REMEDY, FOOD_REMEDY };
