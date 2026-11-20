// Night danger for a controlled experiment (brain-map.json nature.hostileCap, 2026-11-20).
//
// Minecraft spawns no mob outside the world border, so a small held world gets the whole
// night's quota of monsters (about 70) inside it. In the 75-block village that was 71 hostiles
// in the square on the first night: about 13 times the 128-block world's density. The bot
// respawned among them and died 10 times in one Minecraft day. So the night is kept to a set
// danger, like the food: every THIN_MS the hostiles inside the border are counted, and those
// beyond the cap are removed, the ones furthest from the bot first (the near danger stays).
// Each night's thinning is logged in logs/world-events.jsonl.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const EVENTS = path.join(ROOT, 'logs', 'world-events.jsonl');
const HOSTILE = ['zombie', 'zombie_villager', 'husk', 'drowned', 'skeleton', 'stray', 'creeper', 'spider', 'cave_spider', 'witch', 'enderman', 'slime', 'phantom', 'pillager'];
const THIN_MS = 20000;

const box = (center, size) => {
  const h = Math.ceil(size / 2) + 2;
  return `x=${center[0] - h},z=${center[1] - h},y=-64,dx=${2 * h},dz=${2 * h},dy=400`;
};
const countOf = (out) => { const m = String(out).match(/count:?\s*(\d+)/i); return m ? Number(m[1]) : 0; };

/** One pass: { total, removed }. */
async function thin({ rcon, center, size, cap, bot = 'MindBot' }) {
  const b = box(center, size);
  const counts = {};
  for (const t of HOSTILE) counts[t] = countOf(await rcon.command(`execute if entity @e[type=minecraft:${t},${b}]`));
  const total = Object.values(counts).reduce((s, n) => s + n, 0);
  if (total <= cap) return { total, removed: 0 };
  let removed = 0;
  const excess = total - cap;
  for (const t of HOSTILE) {
    const k = Math.min(counts[t], Math.round((excess * counts[t]) / total));
    if (k > 0) {
      await rcon.command(`execute at ${bot} run tp @e[type=minecraft:${t},${b},sort=furthest,limit=${k}] ~ -200 ~`); // into the void: no drops, no fight
      removed += k;
    }
  }
  return { total, removed };
}

/** Starts the keeper (every THIN_MS); returns stop(). Logs one line per hour of thinning. */
function startThinning({ rcon, center, size, cap, log = console, every = THIN_MS }) {
  let sum = { removed: 0, passes: 0, peak: 0, since: new Date().toISOString() };
  let busy = false;
  const flush = () => {
    if (!sum.removed) return;
    const ev = { ts: new Date().toISOString(), event: 'thin', cap, ...sum };
    try { fs.appendFileSync(EVENTS, JSON.stringify(ev) + '\n'); } catch (_) { /* fine */ }
    log.log(`[world] night kept to ${cap} hostiles: ${sum.removed} removed since ${sum.since.slice(11, 16)} (peak ${sum.peak})`);
    sum = { removed: 0, passes: 0, peak: 0, since: new Date().toISOString() };
  };
  const tick = async () => {
    if (busy) return;
    busy = true;
    try { const r = await thin({ rcon, center, size, cap }); sum.passes += 1; sum.removed += r.removed; sum.peak = Math.max(sum.peak, r.total); } catch (_) { /* server busy: next pass */ }
    busy = false;
  };
  const a = setInterval(tick, every);
  const f = setInterval(flush, 60 * 60 * 1000);
  tick();
  return () => { clearInterval(a); clearInterval(f); flush(); };
}

module.exports = { thin, startThinning, HOSTILE };

if (require.main === module) { // a one-off pass: node src/brain/thinMobs.js
  require('dotenv').config({ path: path.join(ROOT, 'agent', '.env') });
  const nature = JSON.parse(fs.readFileSync(path.join(ROOT, 'agent', 'brain-map.json'), 'utf8')).nature || {};
  const { createRcon } = require('./rcon');
  const rcon = createRcon({ port: Number(process.env.RCON_PORT || 25575), password: process.env.RCON_PASSWORD });
  thin({ rcon, center: nature.fixedCenter, size: nature.fixedBorder, cap: Number(process.argv[2]) || nature.hostileCap || 10 })
    .then((r) => console.log(`[world] hostiles inside: ${r.total}, removed ${r.removed}`))
    .catch((err) => { console.log(`[world] thinning failed: ${err.message}`); process.exitCode = 1; });
}
