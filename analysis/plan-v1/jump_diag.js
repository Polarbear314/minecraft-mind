// Plan v1.9 (a): root cause of the first-jump-after-spawn/teleport failure. Sandbox server only; no model.
// Records every physics tick (y, vel.y, onGround, controls) for: a plain manual jump right after spawn, after a
// teleport, and later; and stepUp right after a teleport vs later. Output: analysis/plan-v1/stepup/jump_diag.json
const fs = require('fs'); const path = require('path'); const net = require('net'); const { spawn } = require('child_process');
const MAIN = 'C:/Users/hrisch/Documents/minecraft-mind'; const WT = path.resolve(__dirname, '..', '..');
const SERVER = `${MAIN}/sandbox/server`; const SNAP = `${MAIN}/sandbox/snapshot/terrarium`;
const stamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15); const KEEP = `${MAIN}/sandbox/episodes/jumpdiag-${stamp}`;
const OUT = path.join(__dirname, 'stepup'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => { const l = `[diag] ${new Date().toISOString()} ${s}`; console.log(l); fs.appendFileSync(path.join(OUT, 'jump_diag.log'), l + '\n'); };
const mineflayer = require('mineflayer'); const { Vec3 } = require('vec3');
const { createRcon } = require(path.join(WT, 'agent/src/brain/rcon'));
const actions = require(path.join(WT, 'agent/src/actions/actions'));
const portOpen = (p) => new Promise((r) => { const s = net.connect(p, '127.0.0.1'); s.on('connect', () => { s.destroy(); r(true); }); s.on('error', () => r(false)); });
function copyDir(a, b) { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { const x = path.join(a, e.name); const y = path.join(b, e.name); if (e.isDirectory()) copyDir(x, y); else fs.copyFileSync(x, y); } }
(async () => {
  if (await portOpen(25566)) { say('sandbox busy'); return; }
  fs.mkdirSync(KEEP, { recursive: true });
  if (fs.existsSync(`${SERVER}/terrarium`)) fs.renameSync(`${SERVER}/terrarium`, `${KEEP}/world-left-before`);
  copyDir(SNAP, `${SERVER}/terrarium`);
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', fs.openSync(`${KEEP}/server.log`, 'a'), fs.openSync(`${KEEP}/server.log`, 'a')] });
  const out = { trials: [] }; let bot;
  try {
    for (let k = 0; k < 120 && !(await portOpen(25576)); k++) await sleep(2000);
    await sleep(3000);
    const pw = (fs.readFileSync(`${SERVER}/server.properties`, 'utf8').match(/^rcon\.password=(.*)$/m) || [])[1].trim();
    const rcon = createRcon({ port: 25576, password: pw, timeoutMs: 30000 }); const cmd = (c) => rcon.command(c);
    bot = mineflayer.createBot({ host: '127.0.0.1', port: 25566, username: 'JumpDiag', auth: 'offline' });
    let ticks = 0; let rec = null; let forced = 0;
    bot.on('physicsTick', () => { ticks += 1; if (rec) rec.push({ t: ticks, y: +bot.entity.position.y.toFixed(3), vy: +bot.entity.velocity.y.toFixed(3), g: bot.entity.onGround, j: bot.controlState.jump, f: bot.controlState.forward }); });
    bot.on('forcedMove', () => { forced += 1; });
    await new Promise((r, j) => { bot.once('spawn', r); setTimeout(() => j(new Error('no spawn')), 60000); });
    const spawnTicks = ticks;
    await cmd('gamerule doDaylightCycle false'); await cmd('time set noon'); await cmd('difficulty peaceful'); await cmd('gamerule doMobSpawning false');
    const p = bot.entity.position; const CX = Math.floor(p.x) + 8; const CZ = Math.floor(p.z);
    const state = () => ({ ticks, forced, onGround: bot.entity.onGround, physicsEnabled: bot.physicsEnabled, y: +bot.entity.position.y.toFixed(3), vy: +bot.entity.velocity.y.toFixed(3) });
    async function manualJump(label) {
      const before = state(); rec = []; bot.setControlState('jump', true); await sleep(600); bot.setControlState('jump', false); await sleep(300);
      const tr = rec; rec = null; const maxY = Math.max(...tr.map((x) => x.y)); const t = { label, kind: 'manual jump', before, after: state(), rose: +(maxY - before.y).toFixed(3), physicsTicksDuring: tr.length, trace: tr.slice(0, 20) };
      out.trials.push(t); say(`${label}: rose ${t.rose}, ticks during ${t.physicsTicksDuring}, before ${JSON.stringify(before)}`); return t;
    }
    async function stepTrial(label) {
      const before = state(); rec = []; let r; const calls = [];
      for (let k = 0; k < 8; k++) { await bot.look(Math.PI, 0, true); r = await actions.stepUp(bot); calls.push(r.ok ? r.did : `FAIL ${r.reason}`); if (!r.ok || /stepped up/.test(r.did)) break; await sleep(1200); }
      const tr = rec; rec = null; const t = { label, kind: 'stepUp', before, after: state(), rose: +(bot.entity.position.y - before.y).toFixed(3), calls, jumpTrace: tr.slice(-30) };
      out.trials.push(t); say(`${label}: rose ${t.rose}; ${calls.join(' | ')}; before ${JSON.stringify(before)}`); return t;
    }
    const arena = async () => { await cmd(`fill ${CX - 6} 149 ${CZ - 6} ${CX + 6} 178 ${CZ + 6} air`); await cmd(`fill ${CX - 4} 150 ${CZ - 4} ${CX + 4} 170 ${CZ + 4} dirt`); await cmd(`fill ${CX} 151 ${CZ} ${CX} 178 ${CZ} air`); };
    say(`spawned; physics ticks before spawn event ${spawnTicks}; ${JSON.stringify(state())}`);
    // 0. Does the bot's own view of the world match the server's right after a large /fill? (roof cell of the shaft)
    for (const wait of [0, 500, 1500, 4000]) {
      await arena(); await cmd(`tp JumpDiag ${CX + 0.5} 151 ${CZ + 0.5}`); if (wait) await sleep(wait);
      const cells = [[CX, 153, CZ], [CX, 152, CZ]];
      const view = cells.map(([x, y, z]) => (bot.blockAt(new Vec3(x, y, z)) || {}).name);
      const server = []; for (const [x, y, z] of cells) server.push(/passed/i.test(String(await cmd(`execute if block ${x} ${y} ${z} air`))) ? 'air' : 'not air');
      const t = { label: `V wait ${wait} ms after fill+tp`, kind: 'view vs server', cells, botView: view, server, feet: [Math.floor(bot.entity.position.x), Math.floor(bot.entity.position.z)], shaft: [CX, CZ] };
      out.trials.push(t); say(`${t.label}: bot sees ${JSON.stringify(view)}, server has ${JSON.stringify(server)}; feet block ${JSON.stringify(t.feet)} shaft ${JSON.stringify(t.shaft)}`);
    }
    // 1. right after spawn, on the ground where it spawned: plain jump, twice
    await manualJump('A1 plain jump right after spawn (no wait)');
    await manualJump('A2 plain jump again');
    // 2. right after a teleport into a shaft: plain jump first (no wait), then again
    await arena(); await cmd(`tp JumpDiag ${CX + 0.5} 151 ${CZ + 0.5}`);
    await manualJump('B1 plain jump right after teleport (no wait)');
    await manualJump('B2 plain jump again, same place');
    // 3. right after a teleport: stepUp first
    await arena(); await cmd(`tp JumpDiag ${CX + 0.5} 151 ${CZ + 0.5}`);
    await stepTrial('C1 stepUp right after teleport (no wait)');
    await stepTrial('C2 stepUp again (ordinary operation)');
    // 4. teleport, wait 3 s standing, then stepUp
    await arena(); await cmd(`tp JumpDiag ${CX + 0.5} 151 ${CZ + 0.5}`); await sleep(3000);
    await stepTrial('D1 stepUp after teleport + 3 s standing');
  } catch (err) { say(`error ${err.message}`); out.error = err.message; }
  finally {
    try { bot && bot.quit(); } catch (_) {} try { java.stdin.write('stop\n'); } catch (_) {}
    for (let k = 0; k < 45 && java.exitCode === null; k++) await sleep(2000);
    try { fs.renameSync(`${SERVER}/terrarium`, `${KEEP}/world-after`); } catch (_) {}
    fs.writeFileSync(path.join(OUT, 'jump_diag.json'), JSON.stringify(out, null, 1)); say('done'); process.exit(0);
  }
})();
