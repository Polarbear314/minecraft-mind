// Food for a controlled experiment (brain-map.json nature.restock, 2026-11-20).
//
// In a small held world (nature.fixedBorder) the animals run out: passive animals hardly
// respawn in Minecraft, and the bot starved in the 128-block world within the hour. So food
// comes on a schedule the bot's records can rely on: with each weight write (every WRITE_EVERY
// Minecraft days, learn/nightlyWrite.js) a few cows and pigs are added at random places inside
// the border, never more than `cap` of each in the world. Every top-up is logged
// (logs/world-events.jsonl), so the learning can tell a better hunt from a fuller world.
//
//   node agent/src/brain/restock.js --cows 10 --pigs 10   (a one-off, logged the same way)
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const EVENTS = path.join(ROOT, 'logs', 'world-events.jsonl');

function readNature() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'agent', 'brain-map.json'), 'utf8')).nature || {}; } catch (_) { return {}; }
}

/** How many of `type` are inside the square of `size` around `center` (the server's own count). */
async function count(rcon, type, center, size) {
  const h = Math.floor(size / 2);
  const out = await rcon.command(`execute if entity @e[type=minecraft:${type},x=${center[0] - h},z=${center[1] - h},y=-64,dx=${2 * h},dz=${2 * h},dy=400]`);
  const m = String(out).match(/count:?\s*(\d+)/i);
  return m ? Number(m[1]) : 0;
}

/**
 * restock({ rcon, center, size, add: { cow, pig }, cap, why }) -> { added: { cow, pig }, had: { cow, pig } }.
 * Each animal is summoned at the centre with a tag, then spread to a random surface spot inside
 * the border (spreadplayers), then untagged.
 */
async function restock({ rcon, center, size, add = { cow: 5, pig: 5 }, cap = 30, floor = 0, why = 'with the weight write', log = console, now = new Date() }) {
  const had = {}; const added = {};
  const reach = Math.max(4, Math.floor(size / 2) - 4);
  for (const [type, n] of Object.entries(add)) {
    had[type] = await count(rcon, type, center, size);
    added[type] = Math.max(0, Math.min(Math.max(n, floor - had[type]), cap - had[type])); // at least back up to `floor`
    for (let k = 0; k < added[type]; k++) await rcon.command(`summon minecraft:${type} ${center[0]} 120 ${center[1]} {Tags:["mm_new"],NoAI:0b}`);
  }
  if (Object.values(added).some((n) => n > 0)) {
    await rcon.command(`spreadplayers ${center[0]} ${center[1]} 2 ${reach} false @e[tag=mm_new]`);
    await rcon.command('tag @e[tag=mm_new] remove mm_new');
  }
  const ev = { ts: now.toISOString(), event: 'restock', why, added, had, cap, floor, center, size };
  try { fs.mkdirSync(path.dirname(EVENTS), { recursive: true }); fs.appendFileSync(EVENTS, JSON.stringify(ev) + '\n'); } catch (_) { /* the top-up still happened */ }
  log.log(`[world] food added ${why}: ${Object.entries(added).map(([t, n]) => `${n} ${t}${n === 1 ? '' : 's'} (had ${had[t]})`).join(', ')}`);
  return { added, had };
}

/** The configured top-up (nature.restock), if this world is held and RCON is set: else null. */
async function scheduledRestock({ log = console, why, now = new Date() } = {}) {
  const nature = readNature();
  const r = nature.restock;
  if (!r || !nature.fixedBorder || !process.env.RCON_PASSWORD) return null;
  // Its own clock: once per EVERY_MS (3 Minecraft days of 20 minutes), whatever the write did
  // (a write that waits for rows is due again at the next dawn, and must not feed each time).
  const last = lastRestock();
  if (last && now.getTime() - Date.parse(last.ts) < EVERY_MS) return null;
  const add = adaptiveAmount(r, readHunger());
  const { createRcon } = require('./rcon');
  const rcon = createRcon({ port: Number(process.env.RCON_PORT || 25575), password: process.env.RCON_PASSWORD });
  // A floor of each kind (2026-11-21): the hunger share comes from fully scored past days, so a
  // top-up lags a famine (16:37 added 3 cows to the 3 left while the bot starved). Whatever the
  // hunger says, each kind is brought back up to FLOOR. Scaffolding, logged with each top-up.
  const floor = r.floor == null ? FLOOR : r.floor;
  return restock({ rcon, center: nature.fixedCenter || [0, 0], size: nature.fixedBorder, add: { cow: add.n, pig: add.n }, cap: r.cap || 30, floor, why: `${why}; ${add.why}; at least ${floor} of each`, log, now });
}

// 50, not 57: the writes come about an hour apart but not exactly (04:36 came 56.9 minutes
// after 03:39 and the top-up was skipped, 2026-11-21); anything well under an hour still
// means once per write, never twice.
const EVERY_MS = 50 * 60 * 1000;
// Food that follows the bot (2026-11-20): enough that choosing well matters, not so much that
// every act ends well, nor so little that every act ends badly. The share of ticks hungry over the
// experiment's last 3 Minecraft days (logs/layers/scoreboard.jsonl) sets the next top-up.
const EASY = 0.2; const HARD = 0.6;
const FLOOR = 8;
function adaptiveAmount(r, hunger) {
  const base = r.cows || 5;
  if (hunger == null) return { n: base, why: 'no full day of the experiment scored yet: the usual amount' };
  const pct = Math.round(100 * hunger);
  if (hunger < EASY) return { n: Math.max(1, Math.round(base / 2)), why: `hungry ${pct}% of the last days: fewer animals` };
  if (hunger > HARD) return { n: base * 2, why: `hungry ${pct}% of the last days: more animals` };
  return { n: base, why: `hungry ${pct}% of the last days: the usual amount` };
}

function lastRestock() {
  try {
    const lines = fs.readFileSync(EVENTS, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.event === 'restock');
    return lines[lines.length - 1] || null;
  } catch (_) { return null; }
}

/** Mean hungry share over the experiment's last 3 scored Minecraft days, or null. */
function readHunger() {
  try {
    const mark = JSON.parse(fs.readFileSync(path.join(ROOT, 'logs', 'layers', 'write', 'survival-experience.json'), 'utf8'));
    const days = fs.readFileSync(path.join(ROOT, 'logs', 'layers', 'scoreboard.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
      .filter((d) => mark.fromMcDay == null || d.mcDay > mark.fromMcDay).slice(-3);
    return days.length ? days.reduce((s, d) => s + d.hungryShare, 0) / days.length : null;
  } catch (_) { return null; }
}

module.exports = { restock, scheduledRestock, count, adaptiveAmount };

if (require.main === module) {
  require('dotenv').config({ path: path.join(ROOT, 'agent', '.env') });
  const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
  const nature = readNature();
  const { createRcon } = require('./rcon');
  const rcon = createRcon({ port: Number(process.env.RCON_PORT || 25575), password: process.env.RCON_PASSWORD });
  restock({ rcon, center: nature.fixedCenter || [0, 0], size: nature.fixedBorder || 128, add: { cow: Number(arg('cows', 0)), pig: Number(arg('pigs', 0)) },
    cap: Number(arg('cap', (nature.restock || {}).cap || 30)), why: arg('why', 'by hand') })
    .catch((err) => { console.log(`[world] restock failed: ${err.message}`); process.exitCode = 1; });
}
