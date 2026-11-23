// Outcome labels for the Gather model layer (docs/design-subsumption.md, nightly
// weight writes): what each of its questions should have been answered with,
// judged only by what happened to the creature afterwards. Nothing is fed in.
//
//   node agent/src/learn/gatherLabels.js --days 2026-11-17,2026-11-18
//     -> logs/layers/write/gather-rows-<day>.jsonl
//
// For every tick where Gather's model was asked (shadow entry, not gated) and its
// menu offered something to gather:
//   - the body gathered (pickup / dig, whichever layer chose it) and it went well
//     (no harm in 30 s, and the pack grew in what that act yields: the broken
//     block's drop for a dig, anything for a pickup) -> that act
//   - the body gathered and it went badly (hurt 4+ or died in 30 s) -> "nothing"
//   - no label (the 2026-11-19 audit, logs/layers/patches/runs/labelaudit-*): an act
//     the world refused ("there was only air ahead": the block was gone or the body
//     had turned, a fault of the action, not of the choice); a dig whose block yields
//     nothing known; and the 30 s window ends at a gap in the log (a disconnect), for
//     the pack as well as for harm
//   - the body did something else and nothing bad came of it (1 in 5, the
//     stage-4 convention for "stayed quiet")      -> "nothing"
// The question is the one the live layer was really asked (logs/questions-<day>.jsonl),
// or, for days before those were logged, rebuilt the way the 7b trial did. Each row
// carries its Minecraft day (mcDay, as npm run days numbers them): the nightly write
// learns from the days up to its last run and is gated on the days since.
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '..', '.env') });
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const cli = (n) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : null);
// --logs / --out: read another log folder, write the rows elsewhere (a sandbox write never touches the live rows).
const LOGS = cli('logs') ? path.resolve(cli('logs')) : path.join(ROOT, 'logs');
const OUT = cli('out') ? path.resolve(cli('out')) : path.join(LOGS, 'layers', 'write');
const WINDOW = 20; // ticks (30 s)
const DEATH_WINDOW = 80; // ticks (2 min): a death this soon after also makes the act "bad"
const QUIET_SAMPLE = 5;

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (_) { /* partial */ }
  }
  return out;
}

/** The pack as { item: count } (the tick log keeps the inventory as text, "dirt x28, oak_planks x11"). */
const invItems = (inv) => String(inv || '').split(',').reduce((m, x) => {
  const g = x.trim().match(/^(.+) x(\d+)$/);
  if (g) m[g[1]] = (m[g[1]] || 0) + Number(g[2]);
  return m;
}, {});

// What breaking a block puts in the pack, when it isn't the block itself (null: nothing to count on).
const DROPS = {
  grass_block: ['dirt'], dirt_path: ['dirt'], farmland: ['dirt'], mycelium: ['dirt'], podzol: ['dirt'],
  stone: ['cobblestone'], deepslate: ['cobbled_deepslate'], gravel: ['gravel', 'flint'],
  coal_ore: ['coal'], iron_ore: ['raw_iron'], copper_ore: ['raw_copper'], gold_ore: ['raw_gold'],
  short_grass: ['wheat_seeds'], tall_grass: ['wheat_seeds'], fern: ['wheat_seeds'],
  glass: null, ice: null,
};

/** The items a gathering act should add: a Set of names, 'any' (a pickup), or null (unknown, or nothing). */
function yields(t) {
  const a = t.action || {};
  if (a.type === 'pickup') return 'any';
  let name = a.target && a.target.name;
  if (!name) {
    const m = String((t.result && t.result.did) || '').match(/breaking the (.+?)(?: (?:below|above|ahead|behind|left|right)\S*)?$/);
    if (m) name = m[1].trim().replace(/ /g, '_');
  }
  if (!name) return null;
  if (name in DROPS) return DROPS[name] && new Set(DROPS[name]);
  if (/_leaves$/.test(name)) return new Set([name.replace(/_leaves$/, '_sapling'), 'stick', 'apple']);
  return new Set([name]);
}

/** What came of tick i: 'good' | 'bad' | 'refused' (the world refused the act) | null (no clear outcome). */
function outcome(ticks, i, gathered) {
  const t = ticks[i];
  if (t.result && t.result.ok === false) return 'refused';
  let hurt = 0; let died = false;
  let end = i;
  for (let k = i + 1; k <= Math.min(ticks.length - 1, i + WINDOW); k++) {
    const p = ticks[k - 1]; const c = ticks[k];
    if (Date.parse(c.ts) - Date.parse(p.ts) > 30000) break; // a gap (a disconnect): the window ends here
    end = k;
    if (p.health != null && c.health != null) {
      if (c.health < p.health) hurt += p.health - c.health;
      if (p.health <= 6 && c.health === 20) died = true;
    }
  }
  if (died || hurt >= 4) return 'bad';
  // A death soon after the 30 s window counts too (2026-11-24 label audit, analysis/whole-agent/
  // label_validity.js): water let in by a dig drowns the body a minute later, and good-labelled
  // gathers at night were followed by death within 2 minutes 41% of the time (3% by day). The
  // 30 s window called the 2026-11-23 22:00 drowning-loop digs "good".
  if (end === i + WINDOW) { // the 30 s window ran whole (no gap): look on to DEATH_WINDOW, stopping at a gap
    for (let k = end + 1; k <= Math.min(ticks.length - 1, i + DEATH_WINDOW); k++) {
      const p = ticks[k - 1]; const c = ticks[k];
      if (Date.parse(c.ts) - Date.parse(p.ts) > 30000) break;
      if (p.health != null && c.health != null && p.health <= 6 && c.health === 20) return 'bad';
    }
  }
  if (!gathered) return 'good';
  // Gathering went well if the pack grew in what this act yields, before any gap.
  const want = yields(t);
  if (!want) return null;
  const before = invItems(t.inv);
  const grew = (x) => {
    const now = invItems(x.inv);
    return Object.keys(now).some((k) => now[k] > (before[k] || 0) && (want === 'any' || want.has(k)));
  };
  return ticks.slice(i + 1, end + 1).filter((x) => x.inv != null).some(grew) ? 'good' : null;
}

/** The body's act as a Gather menu key, or null if it wasn't gathering. */
function gatherKey(a) {
  if (a.type === 'pickup') return 'pickup';
  if (a.type === 'dig') return a.at && !['below', 'above'].includes(a.at) ? `dig ${a.at}` : (a.at ? null : 'dig log');
  return null;
}

async function rebuildQuestion(t, memory) {
  const { menuFor, JOB, itemsWords } = require('../brain/modelLayers');
  const { situationWords } = require('../brain/narrator');
  const { isEvening } = require('../decision/reflexes');
  const { observation } = require('../tools/steerCases');
  const o = observation(t);
  const situation = situationWords(o, t.drives) + (isEvening(o) ? ' Evening is here or coming.' : '') + itemsWords(o);
  let memories = [];
  if (memory) {
    try { memories = (await memory.retrieve(situation, { layer: 'gather', k: 3 })).map((h) => `${h.title}: ${h.text.replace(/\s+/g, ' ').slice(0, 160)}`); } catch (_) { /* none */ }
  }
  const menu = menuFor('gather', o);
  return { job: JOB.gather, situation, memories, keys: menu.map((m) => m.key), acts: menu.map((m) => m.text) };
}

/** Each tick's Minecraft day number, as npm run days counts them (tools/days.js). */
let mcDayOf = null;
function mcDays() {
  if (!mcDayOf) {
    const { splitDays, readTicks } = require('../tools/days');
    mcDayOf = new Map();
    splitDays(readTicks(LOGS)).forEach((d, i) => { for (const t of d) mcDayOf.set(t.ts, i + 1); });
  }
  return mcDayOf;
}

async function labelDay(day, memory) {
  const ticks = readJsonl(path.join(LOGS, `ticks-${day}.jsonl`)).filter((t) => t.action && t.aff && t.tod != null);
  const mc = mcDays();
  const questions = readJsonl(path.join(LOGS, `questions-${day}.jsonl`)).filter((q) => q.layer === 'gather');
  const qTimes = questions.map((q) => Date.parse(q.ts));
  const nearest = (ts) => { // the question asked within 3 s before this tick
    const t = Date.parse(ts);
    let best = null;
    for (let k = 0; k < qTimes.length; k++) if (qTimes[k] <= t && t - qTimes[k] < 3000) best = questions[k];
    return best;
  };
  const rows = [];
  let quiet = 0;
  for (let i = 0; i < ticks.length - WINDOW; i++) {
    const t = ticks[i];
    const sh = (t.action.shadow || {}).gather;
    if (!sh || sh.gated) continue;
    const a = t.action;
    const key = gatherKey(a);
    let label = null; let why = null;
    if (key) {
      const o = outcome(ticks, i, true);
      if (o === 'bad') { label = 'nothing'; why = 'gathered, then hurt'; } else if (o === 'good') { label = key; why = 'gathered, the pack grew, unharmed'; }
    } else if (quiet++ % QUIET_SAMPLE === 0 && outcome(ticks, i, false) === 'good') {
      label = 'nothing'; why = 'did something else, nothing bad came of it';
    }
    if (!label) continue;
    const q = nearest(t.ts) || await rebuildQuestion(t, memory);
    if (!q.keys || !q.keys.some((k) => k !== 'nothing')) continue; // nothing to gather on the menu
    if (label !== 'nothing' && !q.keys.includes(label)) label = q.keys.find((k) => k !== 'nothing'); // the menu named it differently
    rows.push({ id: `${day}-${i}`, ts: t.ts, day, mcDay: mc.get(t.ts) || null, job: q.job, situation: q.situation, memories: q.memories || [], keys: q.keys, acts: q.acts, label, why, source: questions.length && nearest(t.ts) ? 'asked' : 'rebuilt' });
  }
  return rows;
}

async function main() {
  const i = process.argv.indexOf('--days');
  const days = i >= 0 ? process.argv[i + 1].split(',') : [];
  const { createMemory, ollamaEmbedder } = require('../vault/memory');
  const model = (process.env.EMBED_MODEL || '').trim();
  const cache = path.join(OUT, 'memory-embeddings.json'); // a private copy: never write the live bot's cache
  fs.mkdirSync(OUT, { recursive: true });
  const live = path.join(LOGS, 'memory-embeddings.json');
  if (!fs.existsSync(cache) && fs.existsSync(live)) fs.copyFileSync(live, cache);
  const memory = createMemory({ vaultPath: process.env.VAULT_PATH, embed: model ? ollamaEmbedder({ model }) : null, cacheFile: model ? cache : null });
  try { memory.refresh(); } catch (_) { /* empty vault */ }
  for (const day of days) {
    const rows = await labelDay(day, memory);
    fs.writeFileSync(path.join(OUT, `gather-rows-${day}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
    const tally = rows.reduce((m, r) => { const k = `${r.label === 'nothing' ? 'nothing' : 'gather'} (${r.why})`; m[k] = (m[k] || 0) + 1; return m; }, {});
    console.log(`[labels] gather ${day}: ${rows.length} rows ${JSON.stringify(tally)}; asked ${rows.filter((r) => r.source === 'asked').length}, rebuilt ${rows.filter((r) => r.source === 'rebuilt').length}`);
  }
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });
module.exports = { labelDay, outcome, gatherKey, yields, invItems };
