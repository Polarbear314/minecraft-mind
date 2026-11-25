// Plan v1.6 candidate: physical test of the stepUp motor primitive (agent/src/actions/actions.js) in the SANDBOX
// server only (port 25566, RCON 25576; a fresh copy of the sandbox snapshot world; never the live world). No model,
// no layer: a test bot calls the primitive directly, as the body would when a model picks "step up".
// Cases: dirt shaft (empty inventory), stone shaft (no pickaxe), unbreakable block, water, lava, no step, world border.
// Output: analysis/plan-v1/stepup/results.json + log. The test world is kept in sandbox/episodes/stepup-test-<stamp>/.
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const MAIN = 'C:/Users/hrisch/Documents/minecraft-mind';
const WT = path.resolve(__dirname, '..', '..');
const SB = `${MAIN}/sandbox`;
const SERVER = `${SB}/server`;
const SNAP = `${SB}/snapshot/terrarium`;
const OUT = path.join(__dirname, 'stepup');
fs.mkdirSync(OUT, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15);
const KEEP = `${SB}/episodes/stepup-test-${stamp}`;
const logf = path.join(OUT, 'stepup.log');
const say = (s) => { const l = `[stepup] ${new Date().toISOString()} ${s}`; console.log(l); fs.appendFileSync(logf, l + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mineflayer = require('mineflayer');
const { Vec3 } = require('vec3');
const { createRcon } = require(path.join(WT, 'agent/src/brain/rcon'));
const actions = require(path.join(WT, 'agent/src/actions/actions'));
const { resolve } = require(path.join(WT, 'agent/src/actions/bodyFrame'));
const { attachWorldBorder } = require(path.join(WT, 'agent/src/perception/worldBorder'));

const portOpen = (port) => new Promise((r) => { const s = net.connect(port, '127.0.0.1'); s.on('connect', () => { s.destroy(); r(true); }); s.on('error', () => r(false)); });
function copyDir(src, dst) { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { const a = path.join(src, e.name); const b = path.join(dst, e.name); if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b); } }
const rconPw = () => (fs.readFileSync(`${SERVER}/server.properties`, 'utf8').match(/^rcon\.password=(.*)$/m) || [])[1].trim();

async function main() {
  if (await portOpen(25566) || await portOpen(25576)) { say('sandbox server already running: not starting (another sandbox owner?)'); return; }
  const world = `${SERVER}/terrarium`;
  fs.mkdirSync(KEEP, { recursive: true });
  if (fs.existsSync(world)) { fs.renameSync(world, `${KEEP}/world-left-before`); say('moved a leftover sandbox world aside (kept)'); }
  copyDir(SNAP, world);
  const srv = fs.openSync(`${KEEP}/server.log`, 'a');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', srv, srv] });
  const results = [];
  let bot = null;
  try {
    for (let k = 0; k < 120 && !(await portOpen(25576)); k++) await sleep(2000);
    await sleep(3000);
    const rcon = createRcon({ port: 25576, password: rconPw(), timeoutMs: 30000 });
    const cmd = async (c) => { const r = await rcon.command(c); fs.appendFileSync(logf, `  > ${c}\n    ${String(r).slice(0, 160)}\n`); return r; };
    bot = mineflayer.createBot({ host: '127.0.0.1', port: 25566, username: 'StepTest', auth: 'offline' });
    attachWorldBorder(bot);
    await new Promise((r, j) => { bot.once('spawn', r); bot.once('error', j); setTimeout(() => j(new Error('no spawn')), 60000); });
    say('bot spawned');
    await cmd('gamerule doDaylightCycle false'); await cmd('time set noon'); await cmd('gamerule doMobSpawning false');
    await cmd('difficulty peaceful'); await cmd('clear StepTest'); await cmd('effect give StepTest minecraft:resistance 600 4 true');
    const wb = String(await cmd('worldborder get'));
    const sp = bot.entity.position; const X0 = Math.floor(sp.x) + 6; const Z0 = Math.floor(sp.z) - 6;
    say(`arena base x ${X0} z ${Z0}; ${wb.trim()}`);

    // Build a case: a solid block (mat) x 0..4, y 150..175, z 0..12, a 1x1 shaft at (x+2, z+2) from y 151 up (open top).
    const CX = X0 + 6; const CZ = Z0 + 6; // shaft centre; solid 6 blocks every side
    async function arena(mat, extra = null) {
      await cmd(`fill ${CX - 8} 149 ${CZ - 8} ${CX + 8} 180 ${CZ + 8} air`);
      await cmd(`fill ${CX - 6} 150 ${CZ - 6} ${CX + 6} 175 ${CZ + 6} ${mat}`);
      await cmd(`fill ${CX} 151 ${CZ} ${CX} 180 ${CZ} air`);
      await cmd(`tp StepTest ${CX + 0.5} 151 ${CZ + 0.5}`);
      await sleep(1500);
      await bot.look(Math.PI, 0, true);
      const cells = { step: resolve(bot, 'ahead'), head: resolve(bot, 'ahead-up') };
      cells.over = { ...cells.head, y: cells.head.y + 1 };
      say(`facing yaw ${bot.entity.yaw.toFixed(2)}: step ${JSON.stringify(cells.step)}, head ${JSON.stringify(cells.head)}`);
      if (extra) for (const c of extra(cells)) await cmd(c);
      await sleep(800);
    }
    async function run(name, maxCalls, wantRise) {
      const y0 = bot.entity.position.y; const calls = [];
      for (let k = 0; k < maxCalls; k++) {
        await bot.look(Math.PI, 0, true); // keep the same facing
        const ys = []; const iv = setInterval(() => ys.push(Math.round(bot.entity.position.y * 100) / 100), 100);
        // run 3: what the bot sees vs what the server has, in the cells the step passes through (before each call)
        if (name.startsWith('V3')) {
          const f0 = { x: Math.floor(bot.entity.position.x), y: Math.floor(bot.entity.position.y), z: Math.floor(bot.entity.position.z) };
          const cells = [[0, 2, 0], [0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 3, 0]].map(([dx, dy, dz]) => ({ x: f0.x + dx, y: f0.y + dy, z: f0.z + dz }));
          const view = cells.map((p) => (bot.blockAt(new Vec3(p.x, p.y, p.z)) || {}).name);
          const srv = []; for (const p of cells) srv.push(/passed/i.test(String(await cmd(`execute if block ${p.x} ${p.y} ${p.z} air`))) ? 'air' : 'solid');
          say(`  cells (roof, step, head, over, over+1, roof+1) bot ${JSON.stringify(view)} server ${JSON.stringify(srv)} feet ${JSON.stringify(f0)}`);
        }
        const r = await actions.stepUp(bot);
        clearInterval(iv);
        if (!r.ok && /did not get (up|onto)/.test(r.reason)) say(`  jump trace y: ${ys.join(' ')}; pos ${JSON.stringify(bot.entity.position)}`);
        calls.push(r.ok ? r.did : `FAIL ${r.reason}`);
        if (!r.ok) break;
        if (/breaking|still breaking/.test(r.did)) await sleep(1200); else await sleep(400);
        if (bot.entity.position.y - y0 >= wantRise - 0.01 && bot.entity.onGround) break;
      }
      const rise = Math.round((bot.entity.position.y - y0) * 10) / 10;
      const rec = { name, y0, y1: Math.round(bot.entity.position.y * 10) / 10, rise, calls: calls.length, last: calls[calls.length - 1], steps: calls.filter((c) => /stepped up/.test(c)).length, failedJumps: calls.filter((c) => /did not get (up|onto)/.test(c)).length, inv: bot.inventory.items().map((i) => `${i.name}x${i.count}`) };
      results.push(rec); say(`${name}: ${JSON.stringify(rec)}`);
      return rec;
    }
    const at = (p) => `${p.x} ${p.y} ${p.z}`;
    await arena('dirt'); await run('V3 dirt shaft FIRST after spawn+teleport, empty inventory (want +4)', 60, 4);
    await arena('stone'); await run('V3 stone shaft, no pickaxe (want +2)', 80, 2);
    await arena('dirt'); await run('V3 dirt shaft again, ordinary operation (want +4)', 60, 4);
    await arena('dirt', (c) => [`setblock ${at(c.head)} bedrock`]); await run('unbreakable block at head height ahead: refuses', 5, 1);
    await arena('dirt', (c) => [`setblock ${at(c.head)} water`]); await run('water ahead at head height: refuses', 5, 1);
    await arena('dirt', (c) => [`setblock ${at(c.over)} lava`]); await run('lava above the step: refuses', 5, 1);
    await arena('dirt', (c) => [`setblock ${at(c.step)} air`]); await run('no solid step ahead: refuses', 5, 1);
    await arena('dirt', () => [`worldborder center ${CX + 0.5} ${CZ + 0.5}`, 'worldborder set 3']); await sleep(1500);
    await run('world border right ahead: refuses', 5, 1);
    await cmd('worldborder set 59999968'); await cmd(`worldborder center 0 0`);
    const possible = (() => { return null; })();
    results.push({ note: 'stepUpPossible is the same physical check without acting; it gates the menu', possible });
  } catch (err) {
    say(`error: ${err.message}`); results.push({ error: err.message });
  } finally {
    try { bot && bot.quit(); } catch (_) { /* gone */ }
    try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
    for (let k = 0; k < 45 && java.exitCode === null; k++) await sleep(2000);
    if (java.exitCode === null) { try { process.kill(java.pid); } catch (_) { /* gone */ } }
    await sleep(2000);
    try { fs.renameSync(`${SERVER}/terrarium`, `${KEEP}/world-after-test`); } catch (err) { say(`could not move the test world: ${err.message}`); }
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ ts: stamp, kept: KEEP, results }, null, 1));
    say('done');
    process.exit(0);
  }
}
main();
