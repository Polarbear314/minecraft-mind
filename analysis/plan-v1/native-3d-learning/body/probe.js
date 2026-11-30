// Server-observed body probes for N1 (PREFLIGHT.md, A3). DIAGNOSTICS ONLY: scripted motor calls on a built test course in a sandbox
// world copy; never training rows, never learned gameplay. Uses the agent's own executor and perception (claude/native3d) on a raw
// mineflayer bot; every displacement is read from the server (RCON entity Pos) before and after.
//   node probe.js   -> body/probe-report.json
process.env.MINDBOT_NATIVE = 'n1';
const fs = require('fs'); const path = require('path'); const { spawn } = require('child_process');
const N = require('../n3d');
const { execute } = require(path.join(N.CODE, 'actions', 'actions'));
const { perceive } = require(path.join(N.CODE, 'perception', 'perceive'));
const mineflayer = require('C:/Users/hrisch/Documents/minecraft-mind/agent/node_modules/mineflayer');
const OUT = path.join(__dirname, 'probe-report.json');
const O = [-191, 150, 640]; // course origin, high above the terrain (built on its own stone pads)
const PAD = (k) => [O[0] + 12 * k, O[1], O[2]];

(async () => {
  const world = path.join(N.SERVER, 'terrarium'); if (fs.existsSync(world)) fs.renameSync(world, path.join(N.B, `world-left-before-probe-${Date.now()}`));
  N.copyDir(N.SNAP, world, (n) => n === 'session.lock');
  const log = path.join(N.B, 'probe-server.log'); fs.writeFileSync(log, '');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: N.SERVER, stdio: ['pipe', fs.openSync(log, 'a'), fs.openSync(log, 'a')] });
  const rep = { at: N.iso(), course: O, probes: [], perception: [] };
  let bot;
  try {
    if (!(await N.waitFor(async () => /Done \(/.test(fs.readFileSync(log, 'utf8')) && N.portOpen(N.RCON_PORT), 240000))) throw new Error('server did not start');
    const rcon = N.createRcon({ port: N.RCON_PORT, password: N.rconPassword() });
    const c = (x) => rcon.command(x);
    for (const g of ['gamerule doDaylightCycle false', 'time set 18000', 'gamerule doMobSpawning false', 'kill @e[type=minecraft:zombie]']) await c(g);
    await c(`forceload add ${O[0] - 10} ${O[2] - 10} ${O[0] + 70} ${O[2] + 10}`);
    // pads: 0 open, 1 wall at +x, 2 step at -x, 3 drop of 2 at +z, 4 shaft 3 deep
    for (let k = 0; k < 5; k++) { const [x, y, z] = PAD(k); await c(`fill ${x - 3} ${y - 1} ${z - 3} ${x + 3} ${y - 1} ${z + 3} minecraft:stone`); await c(`fill ${x - 3} ${y} ${z - 3} ${x + 3} ${y + 4} ${z + 3} minecraft:air`); }
    { const [x, y, z] = PAD(1); await c(`fill ${x + 1} ${y} ${z} ${x + 1} ${y + 1} ${z} minecraft:stone`); }
    { const [x, y, z] = PAD(2); await c(`setblock ${x - 1} ${y} ${z} minecraft:stone`); }
    { const [x, y, z] = PAD(3); await c(`fill ${x - 3} ${y - 1} ${z + 1} ${x + 3} ${y - 1} ${z + 3} minecraft:air`); await c(`fill ${x - 3} ${y - 3} ${z + 1} ${x + 3} ${y - 3} ${z + 3} minecraft:stone`); }
    { const [x, y, z] = PAD(4); await c(`fill ${x - 2} ${y - 4} ${z - 2} ${x + 2} ${y - 1} ${z + 2} minecraft:dirt`); await c(`fill ${x} ${y - 3} ${z} ${x} ${y - 1} ${z} minecraft:air`); }
    bot = mineflayer.createBot({ host: '127.0.0.1', port: N.PORT, username: N.BOT, auth: 'offline' });
    await new Promise((res, rej) => { bot.once('spawn', res); bot.once('error', rej); setTimeout(() => rej(new Error('spawn timeout')), 60000); });
    await c(`gamemode survival ${N.BOT}`); await N.sleep(1500);
    const place = async (k, dy = 0) => { const [x, y, z] = PAD(k); await c(`tp ${N.BOT} ${x + 0.5} ${y + dy} ${z + 0.5} 0 0`); await N.sleep(1500); };
    const probe = async (name, k, act, dy = 0, expect = {}) => {
      await place(k, dy); const o = perceive(bot); const s0 = await N.entPos(rcon, N.BOT);
      const r = await execute(bot, act); await N.sleep(400); const s1 = await N.entPos(rcon, N.BOT);
      const srvMoved = s0 && s1 ? Math.round(Math.hypot(s1[0] - s0[0], s1[2] - s0[2]) * 100) / 100 : null; const srvDy = s0 && s1 ? Math.round((s1[1] - s0[1]) * 100) / 100 : null;
      const row = { name, act, facts: o.nativeRaw && o.nativeRaw.dirs, result: r, server: { moved: srvMoved, dy: srvDy }, expect };
      row.resultMatchesServer = r && r.moved != null && srvMoved != null ? Math.abs(r.moved - srvMoved) <= 0.35 && (r.ok === (srvMoved >= 0.3) || act.dir === 'stay') : null;
      row.pass = Object.entries(expect).every(([k2, v]) => (typeof v === 'function' ? v(row) : row[k2] === v));
      rep.probes.push(row); console.log(JSON.stringify({ name, ok: r && r.ok, moved: r && r.moved, srvMoved, srvDy, facts: row.facts, pass: row.pass }));
    };
    for (const d of ['+x', '-x', '+z', '-z']) await probe(`open ${d}`, 0, { type: 'nativeStep', dir: d }, 0, { srv: (r) => r.server.moved >= 1 && r.result.ok === true });
    await probe('wall +x (blocked)', 1, { type: 'nativeStep', dir: '+x' }, 0, { f: (r) => r.facts['+x'] === 'wall', srv: (r) => r.server.moved < 0.3 && r.result.ok === false && r.result.blocked === true });
    await probe('step -x (climb by walking+jump)', 2, { type: 'nativeStep', dir: '-x' }, 0, { f: (r) => r.facts['-x'] === 'step', srv: (r) => r.server.dy >= 0.9 && r.result.ok === true });
    await probe('drop +z (2 blocks)', 3, { type: 'nativeStep', dir: '+z' }, 0, { f: (r) => r.facts['+z'] === 'drop2', srv: (r) => r.server.dy <= -1.5 && r.result.ok === true });
    for (const d of ['+x', '-z']) await probe(`shaft ${d} (blocked)`, 4, { type: 'nativeStep', dir: d }, -3, { f: (r) => r.facts[d] === 'wall', srv: (r) => r.server.moved < 0.3 && r.result.ok === false });
    await probe('shaft stay', 4, { type: 'nativeStep', dir: 'stay' }, -3, { srv: (r) => r.result.ok === true && r.server.moved < 0.3 });
    // climbing out of the shaft with the existing stepUp primitive (multi-call: dig, then jump), facing +x
    { await place(4, -3); await bot.look(-Math.PI / 2, 0, true); const s0 = await N.entPos(rcon, N.BOT); const calls = [];
      for (let i = 0; i < 16; i++) { const r = await execute(bot, { type: 'stepUp' }); calls.push(r); await N.sleep(700); }
      const s1 = await N.entPos(rcon, N.BOT); const row = { name: 'shaft climb (stepUp x16, facing +x)', calls: calls.map((r) => r && (r.did || r.reason)), server: { dy: s0 && s1 ? Math.round((s1[1] - s0[1]) * 100) / 100 : null } };
      row.pass = row.server.dy >= 0.9; rep.probes.push(row); console.log(JSON.stringify({ name: row.name, dy: row.server.dy, pass: row.pass, last: row.calls.slice(-3) })); }
    // perception: a zombie on the rim above the shaft -> dy about +3
    { await place(4, -3); const [x, y, z] = PAD(4); await c(`summon minecraft:zombie ${x + 2.5} ${y} ${z + 0.5} {NoAI:1b,Tags:["probe"]}`); await N.sleep(1500);
      const o = perceive(bot); const zr = o.nativeRaw && o.nativeRaw.zombie; rep.perception.push({ name: 'zombie on the rim above the shaft', zombie: zr, headroom: o.nativeRaw && o.nativeRaw.headroom, pass: !!zr && zr.dy >= 2.5 && zr.dy <= 3.5 });
      console.log(JSON.stringify(rep.perception[rep.perception.length - 1])); await c('kill @e[type=minecraft:zombie,tag=probe]'); }
    rep.allPass = rep.probes.every((p) => p.pass !== false) && rep.perception.every((p) => p.pass);
  } catch (e) { rep.error = e.message; console.error(e); }
  finally {
    try { bot && bot.quit(); } catch (_) { /* gone */ }
    try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
    await N.waitFor(async () => java.exitCode !== null, 90000, 1000); if (java.exitCode === null) N.killTree(java.pid);
    try { fs.renameSync(path.join(N.SERVER, 'terrarium'), path.join(N.B, `world-after-probe-${Date.now()}`)); } catch (_) { /* kept */ }
    N.writeJson(OUT, rep); console.log('allPass', rep.allPass);
  }
})();
