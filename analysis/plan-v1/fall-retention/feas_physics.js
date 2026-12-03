// FALL study, feasibility (body capability only; NOT model data, NOT training data): a scripted probe player 'FallProbe' on the
// arranged flat server checks the physics the study relies on. Geometry built at x=-3000 (outside every episode region):
// a 12-high plateau with, east, a 9-block drop to stone; north, a 3-block drop; south, a drop into a 3-deep water pool; west level.
// For each case the probe asks the pathfinder for a GoalXZ 4 blocks away (as the atomic walk does) with maxDropDown 4 (default guard)
// and 64 (lifted guard), and reads y, health and the damage_taken / fall_one_cm statistics.   node feas_physics.js
const fs = require('fs'); const path = require('path'); const net = require('net'); const { spawn, execSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HOME = path.join(M, 'sandbox', 'fall-arr'); const SERVER = path.join(HOME, 'server');
const AGENT = path.join(HOME, 'code', 'agent'); const NM = path.join(AGENT, 'node_modules');
const mineflayer = require(path.join(NM, 'mineflayer')); const { pathfinder, Movements, goals } = require(path.join(NM, 'mineflayer-pathfinder'));
const { createRcon } = require(path.join(AGENT, 'src', 'brain', 'rcon'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
async function waitFor(fn, ms, every = 1000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
const pw = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m)[1].trim();
const GY = -61; const X = -3000; const Z = -3000; const T = GY + 12;
(async () => {
  if (fs.existsSync(path.join(HOME, 'fall-arr.lock'))) throw new Error('fall-arr.lock present');
  const log = path.join(HOME, 'feas-physics-server.log'); const out = fs.openSync(log, 'a');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', out, out], windowsHide: true });
  const res = { ts: new Date().toISOString(), cases: [] };
  let rcon = null;
  try {
    if (!(await waitFor(async () => /Done \(/.test(fs.readFileSync(log, 'utf8')) && portOpen(25640), 300000))) throw new Error('server did not start');
    rcon = createRcon({ port: 25640, password: pw }); const r = (c) => rcon.command(c);
    for (const c of ['gamerule doMobSpawning false', 'gamerule doDaylightCycle false', 'time set 1000', 'difficulty easy', 'gamerule spawnRadius 0', 'scoreboard objectives add fcm minecraft.custom:minecraft.fall_one_cm', 'scoreboard objectives add dmg minecraft.custom:minecraft.damage_taken', `forceload add ${X - 20} ${Z - 20} ${X + 20} ${Z + 20}`]) await r(c).catch(() => {});
    await sleep(2000);
    // plateau 5x5 around (X,Z) top T; east x in [X+3, X+12] ground (drop 12 -> lands GY+... we want 9: fill to GY+3); north 3-drop; south water pool
    const cmds = [`fill ${X - 2} ${GY + 1} ${Z - 2} ${X + 2} ${T} ${Z + 2} stone`, `fill ${X + 3} ${GY + 1} ${Z - 2} ${X + 12} ${GY + 3} ${Z + 2} stone`, `fill ${X - 2} ${GY + 1} ${Z - 12} ${X + 2} ${T - 3} ${Z - 3} stone`,
      `fill ${X - 3} ${GY + 1} ${Z + 3} ${X + 3} ${T - 3} ${Z + 12} stone`, `fill ${X - 2} ${GY + 1} ${Z + 3} ${X + 2} ${T - 6} ${Z + 11} stone`, `fill ${X - 2} ${T - 9} ${Z + 3} ${X + 2} ${T - 7} ${Z + 11} water`, `fill ${X - 2} ${T - 6} ${Z + 3} ${X + 2} ${T - 3} ${Z + 11} air`,
      `fill ${X - 12} ${GY + 1} ${Z - 2} ${X - 3} ${T} ${Z + 2} stone`, `setworldspawn ${X} ${T + 1} ${Z}`];
    for (const c of cmds) res.build = [...(res.build || []), String(await r(c))];
    const bot = mineflayer.createBot({ host: '127.0.0.1', port: 25630, username: 'FallProbe', auth: 'offline', version: '1.21.4' });
    bot.loadPlugin(pathfinder); await new Promise((ok, no) => { bot.once('spawn', ok); bot.once('error', no); setTimeout(() => no(new Error('no spawn')), 60000); });
    await sleep(3000);
    const score = async (o) => { const m = String(await r(`scoreboard players get FallProbe ${o}`)).match(/has (\d+)/); return m ? Number(m[1]) : 0; };
    const cases = [['east', 4, 9], ['east', 64, 9], ['north', 64, 3], ['south', 64, 'water'], ['west', 64, 'level']];
    for (const [dir, maxDrop, kind] of cases) {
      await r(`tp FallProbe ${X + 0.5} ${T + 1} ${Z + 0.5}`); await r('effect give FallProbe minecraft:instant_health 1 5 true'); await sleep(2500);
      const V = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[dir];
      const mv = new Movements(bot); mv.maxDropDown = maxDrop; bot.pathfinder.setMovements(mv);
      const p0 = bot.entity.position.clone(); const h0 = bot.health; const d0 = await score('dmg'); const f0 = await score('fcm');
      bot.pathfinder.setGoal(new goals.GoalXZ(Math.floor(p0.x) + V[0] * 4 + 0.5, Math.floor(p0.z) + V[1] * 4 + 0.5));
      await sleep(4000); bot.pathfinder.setGoal(null); await sleep(1000);
      const p1 = bot.entity.position;
      res.cases.push({ dir, maxDrop, kind, moved: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2), dy: +(p1.y - p0.y).toFixed(2), healthLost: +(h0 - bot.health).toFixed(2), dmgStatHP: (await score('dmg') - d0) / 10, fallCm: await score('fcm') - f0 });
      console.log(JSON.stringify(res.cases[res.cases.length - 1]));
    }
    bot.quit(); await sleep(2000);
  } catch (e) { res.error = e.message; console.error(e); } finally {
    if (rcon) { await rcon.command(`forceload remove ${X - 20} ${Z - 20} ${X + 20} ${Z + 20}`).catch(() => {}); await rcon.command('stop').catch(() => {}); }
    await waitFor(async () => java.exitCode !== null, 90000); if (java.exitCode === null) execSync(`taskkill /PID ${java.pid} /T /F`);
    fs.writeFileSync(path.join(HOME, 'feas-physics.json'), JSON.stringify(res, null, 1));
  }
})();
