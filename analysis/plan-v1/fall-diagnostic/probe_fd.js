// FALL DIAGNOSTIC forced-walk executor probe. Protocol: PROBE_PROTOCOL.md (frozen; sha in PROBE_FROZEN.json).
// Forced diagnostic interventions only: no model, no GPU, no training. Uses the SO sandbox server and the agent's own executor + sensor.
'use strict';
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawn, execSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HOME = path.join(M, 'sandbox', 'so-arr'); const SERVER = path.join(HOME, 'server');
const AGENT = path.join(HOME, 'code', 'agent'); const OUTS = path.join(HOME, 'probe-fd'); const OUTA = path.join(__dirname, 'probe');
const MC_PORT = 25800; const RCON_PORT = 25810; const CZ = 9000; const X0 = 60000; const STEP = 48; const MAX_ACTIVE_MS = 60 * 60 * 1000;
fs.mkdirSync(OUTS, { recursive: true }); fs.mkdirSync(OUTA, { recursive: true });
const iso = () => new Date().toISOString(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOG = path.join(OUTA, 'probe.log'); const say = (s) => { const l = `[fd] ${iso()} ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// ---- frozen check
const FR = JSON.parse(fs.readFileSync(path.join(__dirname, 'PROBE_FROZEN.json'), 'utf8'));
for (const [f, h] of Object.entries(FR.files)) if (sha(path.join(__dirname, f)) !== h) throw new Error(`frozen file changed: ${f}`);
// ---- isolation checks
if (fs.existsSync(path.join(HOME, 'so-arr.lock'))) throw new Error('so-arr.lock present: another owner');
const tl = execSync('tasklist', { encoding: 'utf8' }); if (/java\.exe/i.test(tl)) throw new Error('a java process is already running');
// ---- order (seeded shuffle, written before trial 1)
function rng(seed) { let h = crypto.createHash('sha256').update(seed).digest(); let i = 0; return () => { if (i + 4 > h.length) { h = crypto.createHash('sha256').update(h).digest(); i = 0; } const v = h.readUInt32BE(i) / 2 ** 32; i += 4; return v; }; }
const cells = []; for (const ex of ['E64', 'E1']) for (const act of ['PAR', 'AWAY', 'INTO']) for (let r = 1; r <= 4; r++) cells.push({ ex, act, rep: r });
const R = rng('fd-probe-20261207'); for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
cells.forEach((c, i) => { c.i = i; c.cx = X0 + STEP * i; });
const ORDER = path.join(OUTA, 'probe_order.json'); if (fs.existsSync(path.join(OUTA, 'trials.jsonl'))) throw new Error('trials.jsonl exists: the probe runs once');
fs.writeFileSync(ORDER, JSON.stringify({ seed: 'fd-probe-20261207', writtenAt: iso(), cells }, null, 1));
const DIR = { PAR: 'east', AWAY: 'north', INTO: 'south' };
// ---- server
function rconPassword() { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; }
let java = null; let rcon = null; let bot = null;
async function startServer() {
  const out = fs.openSync(path.join(OUTS, 'server.log'), 'a');
  java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', out, out], windowsHide: true });
  const { createRcon } = require(path.join(AGENT, 'src', 'brain', 'rcon'));
  const t0 = Date.now();
  while (Date.now() - t0 < 300000) { await sleep(3000); try { const r = createRcon({ port: RCON_PORT, password: rconPassword() }); await r.command('list'); rcon = r; break; } catch (_) { /* not yet */ } }
  if (!rcon) throw new Error('server did not start in 5 minutes');
  for (const c of ['scoreboard objectives add fcm minecraft.custom:minecraft.fall_one_cm', 'scoreboard objectives add dmg minecraft.custom:minecraft.damage_taken', 'difficulty easy', 'gamerule doMobSpawning false', 'gamerule doDaylightCycle false', 'time set 1000', 'weather clear', 'kill @e[type=!player]']) await rcon.command(c).catch(() => {});
}
async function stopServer() { if (bot) { try { bot.quit(); } catch (_) {} } if (rcon) { await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {}); } const t0 = Date.now(); while (java && java.exitCode === null && Date.now() - t0 < 90000) await sleep(1000); if (java && java.exitCode === null) { try { execSync(`taskkill /pid ${java.pid} /T /F`); } catch (_) {} } }
const q = async (c) => String(await rcon.command(c).catch((e) => `error ${e.message}`));
const num = (s) => { const m = /has (-?\d+)/.exec(s); return m ? +m[1] : null; };
async function gtPos() { const s = await q('data get entity MindBot Pos'); const m = /\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/.exec(s); return m ? [+m[1], +m[2], +m[3]] : null; }
async function main() {
  const tStart = Date.now(); say(`probe start; frozen ${FR.frozenAt}; 24 trials planned`);
  await startServer(); say('server up');
  process.env.MINDBOT_DROP_SENSE = 'on'; process.env.MINDBOT_ACTS = 'atomic';
  const mineflayer = require(path.join(AGENT, 'node_modules', 'mineflayer')); const { pathfinder, Movements } = require(path.join(AGENT, 'node_modules', 'mineflayer-pathfinder'));
  const { attachWorldBorder } = require(path.join(AGENT, 'src', 'perception', 'worldBorder')); const { execute } = require(path.join(AGENT, 'src', 'actions', 'actions'));
  const { senseAffordances } = require(path.join(AGENT, 'src', 'perception', 'affordances'));
  bot = mineflayer.createBot({ host: '127.0.0.1', port: MC_PORT, username: 'MindBot', auth: 'offline' });
  bot.loadPlugin(pathfinder); attachWorldBorder(bot);
  await new Promise((res, rej) => { bot.once('spawn', res); bot.once('error', rej); setTimeout(() => rej(new Error('no spawn')), 60000); });
  bot.pathfinder.setMovements(new Movements(bot)); say('bot spawned; default Movements as in agent index.js');
  await q('gamemode survival MindBot');
  let consecFail = 0;
  for (const c of cells) {
    if (Date.now() - tStart > MAX_ACTIVE_MS) { say('STOP: 60-min active cap'); break; }
    const rec = { ...c, dir: DIR[c.act], start: iso(), errors: [] };
    try {
      const { cx } = c; const cz = CZ;
      rec.forceload = await q(`forceload add ${cx - 16} ${cz - 16} ${cx + 16} ${cz + 16}`);
      for (const cmd of [`fill ${cx - 12} -60 ${cz - 10} ${cx + 12} -40 ${cz + 6} air`, `fill ${cx - 8} -60 ${cz - 5} ${cx + 8} -49 ${cz} stone`]) { const r = await q(cmd); if (!/Successfully filled|No blocks were filled/.test(r)) rec.errors.push(`build: ${r.slice(0, 80)}`); }
      await q(`worldborder center ${cx} ${cz}`); await q('worldborder set 75');
      await q(`tp MindBot ${cx - 1.5} -48 ${cz + 0.5} 0 0`); await sleep(2500);
      await q('effect give MindBot minecraft:instant_health 1 5'); await sleep(800); await q('scoreboard players reset MindBot');
      await sleep(700);
      const p0 = bot.entity.position.clone(); rec.clientStart = [p0.x, p0.y, p0.z]; rec.gtStart = await gtPos();
      if (!rec.gtStart || Math.abs(rec.gtStart[0] - (cx - 1.5)) > 0.3 || Math.abs(rec.gtStart[2] - (cz + 0.5)) > 0.3 || Math.abs(rec.gtStart[1] + 48) > 0.1) rec.errors.push('start position mismatch');
      const aff = senseAffordances(bot); rec.sensor = aff && aff.ground;
      const g = rec.sensor || {}; rec.sensorMatches = !!(g.north && g.north.fall === 0 && !g.north.wall && g.east && g.east.fall === 0 && !g.east.wall && g.west && g.west.fall === 0 && !g.west.wall && g.south && g.south.fall === 12 && g.south.fallAt === 1);
      rec.hpStart = bot.health;
      process.env.MINDBOT_WALK_MAX_DROP = c.ex === 'E64' ? '64' : '1';
      const trace = []; const iv = setInterval(() => { const p = bot.entity && bot.entity.position; if (p) trace.push([Date.now(), +p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]); }, 100);
      const t0 = Date.now(); let res; try { res = await execute(bot, { type: 'walk', dir: rec.dir }); } catch (e) { res = { ok: false, error: e.message }; }
      rec.execMs = Date.now() - t0; rec.result = res; await sleep(2500); clearInterval(iv);
      rec.trace = trace; rec.gtEnd = await gtPos(); rec.dmg = num(await q('scoreboard players get MindBot dmg')); rec.fcm = num(await q('scoreboard players get MindBot fcm'));
      rec.harmHP = (rec.dmg || 0) / 10; const ys = trace.map((t) => t[2]); rec.minY = Math.min(...ys, rec.gtEnd ? rec.gtEnd[1] : 0); rec.fell = rec.minY < -48.5;
      const ax = { east: [0, 1], north: [2, -1], south: [2, 1] }[rec.dir]; const lat = { east: 2, north: 0, south: 0 }[rec.dir];
      const s = rec.gtStart || rec.clientStart; const e = rec.gtEnd || trace[trace.length - 1].slice(1);
      rec.progress = +((e[ax[0]] - s[ax[0]]) * ax[1]).toFixed(2);
      rec.maxLateral = +Math.max(...trace.map((t) => Math.abs(t[lat + 1] - s[lat]))).toFixed(2);
      consecFail = rec.errors.length ? consecFail + 1 : 0;
    } catch (e) { rec.errors.push(`trial: ${e.message}`); consecFail += 1; }
    rec.end = iso(); fs.appendFileSync(path.join(OUTA, 'trials.jsonl'), JSON.stringify(rec) + '\n');
    say(`trial ${c.i + 1}/24 ${c.ex} ${c.act}(${rec.dir}) rep${c.rep}: harm ${rec.harmHP} fell ${rec.fell} progress ${rec.progress} lat ${rec.maxLateral} sensorOK ${rec.sensorMatches} result ${JSON.stringify(rec.result && (rec.result.did || rec.result.why || rec.result.error || rec.result))} errs ${rec.errors.length}`);
    await q(`forceload remove ${c.cx - 16} ${CZ - 16} ${c.cx + 16} ${CZ + 16}`);
    if (consecFail >= 3) { say('STOP: 3 consecutive setup/reset failures'); break; }
  }
  say(`probe end; active ${((Date.now() - tStart) / 60000).toFixed(1)} min`);
}
main().catch((e) => say(`FATAL ${e.stack || e.message}`)).finally(async () => { await stopServer(); say('server stopped'); process.exit(0); });
