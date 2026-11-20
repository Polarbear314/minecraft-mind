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
async function restock({ rcon, center, size, add = { cow: 5, pig: 5 }, cap = 30, why = 'with the weight write', log = console, now = new Date() }) {
  const had = {}; const added = {};
  const reach = Math.max(4, Math.floor(size / 2) - 4);
  for (const [type, n] of Object.entries(add)) {
    had[type] = await count(rcon, type, center, size);
    added[type] = Math.max(0, Math.min(n, cap - had[type]));
    for (let k = 0; k < added[type]; k++) await rcon.command(`summon minecraft:${type} ${center[0]} 120 ${center[1]} {Tags:["mm_new"],NoAI:0b}`);
  }
  if (Object.values(added).some((n) => n > 0)) {
    await rcon.command(`spreadplayers ${center[0]} ${center[1]} 2 ${reach} false @e[tag=mm_new]`);
    await rcon.command('tag @e[tag=mm_new] remove mm_new');
  }
  const ev = { ts: now.toISOString(), event: 'restock', why, added, had, cap, center, size };
  try { fs.mkdirSync(path.dirname(EVENTS), { recursive: true }); fs.appendFileSync(EVENTS, JSON.stringify(ev) + '\n'); } catch (_) { /* the top-up still happened */ }
  log.log(`[world] food added ${why}: ${Object.entries(added).map(([t, n]) => `${n} ${t}${n === 1 ? '' : 's'} (had ${had[t]})`).join(', ')}`);
  return { added, had };
}

/** The configured top-up (nature.restock), if this world is held and RCON is set: else null. */
async function scheduledRestock({ log = console, why } = {}) {
  const nature = readNature();
  const r = nature.restock;
  if (!r || !nature.fixedBorder || !process.env.RCON_PASSWORD) return null;
  const { createRcon } = require('./rcon');
  const rcon = createRcon({ port: Number(process.env.RCON_PORT || 25575), password: process.env.RCON_PASSWORD });
  return restock({ rcon, center: nature.fixedCenter || [0, 0], size: nature.fixedBorder, add: { cow: r.cows || 0, pig: r.pigs || 0 }, cap: r.cap || 30, why, log });
}

module.exports = { restock, scheduledRestock, count };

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
