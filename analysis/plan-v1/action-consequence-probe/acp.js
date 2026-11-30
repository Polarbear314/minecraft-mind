// Action-consequence probe (brief: C:/Users/hrisch/Documents/mindbot-action-consequence-probe-execution-20261129.md; DESIGN.md).
// DIAGNOSTIC forced-action interventions at matched 3-D starts. NOT training data, NOT a controller, NOT learned skill, NOT authority.
// A raw mineflayer bot with the creature's identity (player data from the world snapshot) and the creature's OWN executor
// (claude/native3d actions.js) in the n3d sandbox world copy. Per start: terrain saved with /clone, then every arm runs from the same
// restored terrain, the same body position/facing, full health/saturation, and a zombie summoned at the same recorded point.
//   node acp.js <phase>      phase = dev (seed 5001, 2 starts; body checks) | main (seed 5101, 28 starts; needs DESIGN-FROZEN.json)
process.env.MINDBOT_NATIVE = 'n1';
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawn } = require('child_process');
const N = require('../native-3d-learning/n3d');
const { execute } = require(path.join(N.CODE, 'actions', 'actions'));
const AG = 'C:/Users/hrisch/Documents/minecraft-mind/agent/node_modules/';
const mineflayer = require(AG + 'mineflayer'); const { pathfinder, Movements } = require(AG + 'mineflayer-pathfinder');

const PH = { dev: { seed: 5001, starts: 2, check: true }, main: { seed: 5101, starts: 28, check: false } };
const ARMS = ['stay', 'walkAway', 'sprintAway', 'sprintPerp', 'attack', 'climb'];
const TRIAL_S = 20; const SLOT_MS = 1500; // one forced decision per 1.5 s slot (the creature's median gap between native executions)
const BUDGET_MS = 88 * 60e3; // hard gameplay stop (brief: <= 90 min real gameplay in total)
const BOX = { r: 10, down: 4, up: 10 }; const STORE_DX = 400;
const OUT = (ph) => path.join('C:/Users/hrisch/Documents/minecraft-mind/sandbox/acp', ph);
const HOSTILES = ['zombie', 'skeleton', 'spider', 'creeper', 'enderman', 'witch', 'zombie_villager', 'drowned', 'husk', 'slime', 'cave_spider', 'phantom'];

function starts(seed, n) { // L/D balanced per consecutive pair, positions/bearings/distances from the seed; arm order shuffled per start
  const r = N.prng(seed); const out = []; let coin = false;
  for (let i = 0; i < n; i++) {
    if (i % 2 === 0) coin = r() < 0.5; const cond = (i % 2 === 0) === coin ? 'L' : 'D';
    const s = { id: `s${seed}-${String(i).padStart(2, '0')}`, cond, x: Math.round((-191.5 + (r() * 2 - 1) * 26) * 10) / 10, z: Math.round((608.5 + (r() * 2 - 1) * 26) * 10) / 10,
      bearing: Math.round(r() * 3600) / 10, dist: Math.round((4 + r() * 4) * 10) / 10, perpPick: r() < 0.5 ? 0 : 1 };
    const order = ARMS.slice(); for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    s.order = order; out.push(s);
  }
  return out;
}
function axes(S, Z, perpPick) { // forced FIXED world axes for this start, from the start geometry only (never re-aimed during a trial)
  const dx = Z[0] - S[0]; const dz = Z[2] - S[2];
  if (Math.abs(dx) >= Math.abs(dz)) return { away: dx > 0 ? '-x' : '+x', toward: dx > 0 ? '+x' : '-x', perp: ['+z', '-z'][perpPick] };
  return { away: dz > 0 ? '-z' : '+z', toward: dz > 0 ? '+z' : '-z', perp: ['+x', '-x'][perpPick] };
}
const YAW = { '+x': -Math.PI / 2, '-x': Math.PI / 2, '+z': Math.PI, '-z': 0 };
const nearestZombie = (bot) => { let best = null; let bd = Infinity; const me = bot.entity && bot.entity.position; for (const e of Object.values(bot.entities || {})) { if (!e || e.name !== 'zombie' || !me) continue; const d = e.position.distanceTo(me); if (d < bd) { bd = d; best = e; } } return best; };

(async () => {
  const ph = process.argv[2]; const P = PH[ph]; if (!P) throw new Error('phase dev|main');
  const H = path.join(__dirname); const out = OUT(ph);
  if (ph === 'main') {
    const fz = N.readJson(path.join(H, 'DESIGN-FROZEN.json')); if (!fz) throw new Error('DESIGN-FROZEN.json missing');
    for (const [f, sha] of Object.entries(fz.shas)) { const got = crypto.createHash('sha256').update(fs.readFileSync(path.join(H, f))).digest('hex'); if (got !== sha) throw new Error(`${f} changed since freeze`); }
  }
  fs.mkdirSync(out, { recursive: true });
  const TR = path.join(out, 'trials.jsonl'); const done = new Set(fs.existsSync(TR) ? fs.readFileSync(TR, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).start) : []);
  const lock = path.join(out, 'run.lock'); if (fs.existsSync(lock)) throw new Error('run.lock exists'); fs.writeFileSync(lock, N.iso());
  const log = (s) => { const l = `[acp] ${N.iso()} ${s}`; console.log(l); fs.appendFileSync(path.join(out, 'acp.log'), l + '\n'); };
  const world = path.join(N.SERVER, 'terrarium'); if (fs.existsSync(world)) fs.renameSync(world, path.join(out, `world-left-before-${Date.now()}`));
  N.copyDir(N.SNAP, world, (n) => n === 'session.lock');
  const srvLog = path.join(out, `server-${Date.now()}.log`); fs.writeFileSync(srvLog, '');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: N.SERVER, stdio: ['pipe', fs.openSync(srvLog, 'a'), fs.openSync(srvLog, 'a')] });
  const t00 = Date.now(); let bot; let rcon;
  try {
    if (!(await N.waitFor(async () => /Done \(/.test(fs.readFileSync(srvLog, 'utf8')) && N.portOpen(N.RCON_PORT), 240000))) throw new Error('server did not start');
    rcon = N.createRcon({ port: N.RCON_PORT, password: N.rconPassword() }); const c = (x) => rcon.command(x).then(String).catch((e) => `err ${e.message}`);
    for (const g of ['gamerule doDaylightCycle false', 'time set 18000', 'gamerule doMobSpawning false', 'gamerule doImmediateRespawn true', 'gamerule keepInventory true', 'weather clear', 'gamerule doWeatherCycle false']) await c(g);
    bot = mineflayer.createBot({ host: '127.0.0.1', port: N.PORT, username: N.BOT, auth: 'offline' }); bot.loadPlugin(pathfinder);
    await new Promise((res, rej) => { bot.once('spawn', res); bot.once('error', rej); setTimeout(() => rej(new Error('spawn timeout')), 60000); });
    bot.pathfinder.setMovements(new Movements(bot)); await c(`gamemode survival ${N.BOT}`); await N.sleep(1500);
    const hev = []; bot.on('health', () => hev.push([Date.now(), bot.health])); const dev = []; bot.on('death', () => dev.push(Date.now()));
    const held = () => { const it = bot.heldItem; return it ? it.name : null; };
    log(`phase ${ph} seed ${P.seed}; held item ${held()}; inventory ${bot.inventory.items().map((i) => `${i.name}x${i.count}`).join(',')}; food ${bot.food}`);
    for (const s of starts(P.seed, P.starts)) {
      if (done.has(s.id)) continue;
      if (Date.now() - t00 > BUDGET_MS) { log(`budget stop before ${s.id}`); break; }
      const errs = [];
      const cmd = async (x, want) => { const o = await c(x); if (want && !want.test(o)) errs.push(`${x.split(' ')[0]}: ${o.slice(0, 100)}`); return o; };
      for (const h of HOSTILES) await cmd(`kill @e[type=minecraft:${h}]`);
      await cmd(`forceload add ${Math.floor(s.x) - 40} ${Math.floor(s.z) - 40} ${Math.floor(s.x) + 40} ${Math.floor(s.z) + 40}`);
      await cmd(`forceload add ${Math.floor(s.x) + STORE_DX - 16} ${Math.floor(s.z) - 16} ${Math.floor(s.x) + STORE_DX + 16} ${Math.floor(s.z) + 16}`);
      await cmd(`spreadplayers ${s.x} ${s.z} 0 1 false ${N.BOT}`, /Spread/i); await N.sleep(1500);
      const p = await N.entPos(rcon, N.BOT); if (!p) { log(`${s.id} no position; skipped`); continue; }
      const [bx, by, bz] = p.map(Math.floor); let S = [bx + 0.5, by, bz + 0.5];
      if (s.cond === 'D') { await cmd(`fill ${bx} ${by - 3} ${bz} ${bx} ${by - 1} ${bz} minecraft:air`); S = [bx + 0.5, by - 3, bz + 0.5]; }
      const th = (s.bearing * Math.PI) / 180; const zx = Math.round((p[0] + s.dist * Math.cos(th)) * 10) / 10; const zz = Math.round((p[2] + s.dist * Math.sin(th)) * 10) / 10;
      await cmd(`summon minecraft:zombie ${zx} 300 ${zz} {PersistenceRequired:1b,IsBaby:0b,NoAI:1b,Tags:["acpz"]}`, /Summoned/i);
      await cmd(`spreadplayers ${zx} ${zz} 0 1 false @e[type=minecraft:zombie,tag=acpz,limit=1]`, /Spread/i); await N.sleep(400);
      const Z = await N.entPos(rcon, '@e[type=minecraft:zombie,tag=acpz,limit=1]'); await cmd('kill @e[type=minecraft:zombie,tag=acpz]');
      if (!Z) { log(`${s.id} zombie point not found; skipped`); continue; }
      const box = [S[0] - BOX.r, S[1] - BOX.down, S[2] - BOX.r, S[0] + BOX.r, S[1] + BOX.up, S[2] + BOX.r].map(Math.floor);
      await cmd(`clone ${box[0]} ${box[1]} ${box[2]} ${box[3]} ${box[4]} ${box[5]} ${box[0] + STORE_DX} ${box[1]} ${box[2]}`, /cloned/i);
      const ax = axes(S, Z, s.perpPick);
      log(`${s.id} ${s.cond} start ${S.map((v) => v.toFixed(1))} zombie ${Z.map((v) => v.toFixed(1))} axes ${JSON.stringify(ax)} order ${s.order.join(',')}`);
      for (const arm of s.order) {
        const te = []; const terr = (m) => te.push(m);
        for (const h of HOSTILES) await c(`kill @e[type=minecraft:${h}]`); await c('kill @e[type=minecraft:item]');
        const cl = await c(`clone ${box[0] + STORE_DX} ${box[1]} ${box[2]} ${box[3] + STORE_DX} ${box[4]} ${box[5]} ${box[0]} ${box[1]} ${box[2]}`); if (!/cloned/i.test(cl)) terr(`restore: ${cl.slice(0, 80)}`);
        bot.clearControlStates(); bot.pathfinder.setGoal(null);
        await c(`tp ${N.BOT} ${S[0]} ${S[1]} ${S[2]} 0 0`); await c(`effect clear ${N.BOT}`);
        await c(`effect give ${N.BOT} minecraft:instant_health 1 5 true`); await c(`effect give ${N.BOT} minecraft:saturation 1 10 true`); await N.sleep(1500);
        const S1 = await N.entPos(rcon, N.BOT); const h0 = await N.entHealth(rcon, N.BOT);
        if (!S1 || Math.hypot(S1[0] - S[0], S1[2] - S[2]) > 0.5 || Math.abs(S1[1] - S[1]) > 0.6) terr(`not at start: ${S1}`); if (h0 == null || h0 < 19.9) terr(`health0 ${h0}`);
        const sm = await c(`summon minecraft:zombie ${Z[0]} ${Z[1]} ${Z[2]} {PersistenceRequired:1b,IsBaby:0b,Tags:["acp"]}`); if (!/Summoned/i.test(sm)) terr(`summon: ${sm.slice(0, 80)}`);
        const zH0 = await N.entHealth(rcon, '@e[type=minecraft:zombie,tag=acp,limit=1]');
        const t0 = Date.now(); const h0i = hev.length; const d0i = dev.length; const calls = []; const track = [];
        for (let slot = 0; t0 + slot * SLOT_MS < t0 + TRIAL_S * 1000; slot++) {
          const due = t0 + slot * SLOT_MS; if (Date.now() < due) await N.sleep(due - Date.now());
          if (dev.length > d0i) break; // died: the trial's remaining time is not played (outcome is the death)
          const s0 = P.check ? await N.entPos(rcon, N.BOT) : null; const z0h = P.check && arm === 'attack' ? await N.entHealth(rcon, '@e[type=minecraft:zombie,tag=acp,limit=1]') : null;
          let act;
          if (arm === 'stay') act = { type: 'nativeStep', dir: 'stay' };
          else if (arm === 'walkAway') act = { type: 'nativeStep', dir: ax.away };
          else if (arm === 'sprintAway') act = { type: 'nativeSprint', dir: ax.away };
          else if (arm === 'sprintPerp') act = { type: 'nativeSprint', dir: ax.perp };
          else if (arm === 'attack') { const z = nearestZombie(bot); act = z ? { type: 'swingAt', target: { name: 'zombie', position: z.position.clone() } } : { type: 'swingAt', target: null }; }
          else if (arm === 'climb') { if (slot === 0) await bot.look(YAW[ax.away], 0, true); act = { type: 'stepUp' }; }
          const ta = Date.now(); let r; try { r = await execute(bot, act); } catch (e) { r = { ok: false, reason: `threw ${e.message}` }; }
          const call = { slot, t: ta - t0, ms: Date.now() - ta, act: act.type + (act.dir ? ` ${act.dir}` : ''), ok: r ? r.ok !== false : null, moved: r && r.moved, dy: r && r.dy, blocked: !!(r && r.blocked), text: r && (r.did || r.reason) };
          if (P.check) { await N.sleep(300); const s1 = await N.entPos(rcon, N.BOT); call.server = s0 && s1 ? { moved: Math.round(Math.hypot(s1[0] - s0[0], s1[2] - s0[2]) * 100) / 100, dy: Math.round((s1[1] - s0[1]) * 100) / 100 } : null;
            if (arm === 'attack') { call.zombieHealthBefore = z0h; call.zombieHealthAfter = await N.entHealth(rcon, '@e[type=minecraft:zombie,tag=acp,limit=1]'); } }
          calls.push(call);
          track.push({ t: Date.now() - t0, bot: await N.entPos(rcon, N.BOT), zombie: await N.entPos(rcon, '@e[type=minecraft:zombie,tag=acp,limit=1]'), hp: await N.entHealth(rcon, N.BOT) });
        }
        bot.clearControlStates(); bot.pathfinder.setGoal(null);
        const end = t0 + TRIAL_S * 1000; if (Date.now() < end && dev.length === d0i) await N.sleep(end - Date.now());
        const zH1 = await N.entHealth(rcon, '@e[type=minecraft:zombie,tag=acp,limit=1]'); await c('kill @e[type=minecraft:zombie,tag=acp]');
        const healthEvents = hev.slice(h0i).map(([t, h]) => [t - t0, h]); const deathT = dev.length > d0i ? dev[d0i] - t0 : null;
        const rec = { start: s.id, phase: ph, cond: s.cond, arm, axes: ax, startPos: S, zombiePos: Z, t0: new Date(t0).toISOString(), h0, zombieH0: zH0, zombieH1: zH1, deathT, healthEvents, calls, track, errors: te, heldItem: held() };
        fs.appendFileSync(TR, JSON.stringify(rec) + '\n');
        log(`${s.id} ${arm}: death ${deathT}, hp events ${healthEvents.length}, calls ${calls.length} (ok ${calls.filter((x) => x.ok).length}), errors ${te.length}`);
        await N.sleep(1500); // respawn settles (immediate respawn on)
      }
      if (errs.length) log(`${s.id} setup notes: ${errs.join(' | ')}`);
    }
  } catch (e) { log(`ERROR ${e.stack}`); process.exitCode = 1; }
  finally {
    try { bot && bot.quit(); } catch (_) { /* gone */ }
    try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
    await N.waitFor(async () => java.exitCode !== null, 90000, 1000); if (java.exitCode === null) N.killTree(java.pid);
    try { fs.renameSync(world, path.join(out, `world-after-${Date.now()}`)); } catch (_) { /* kept */ }
    try { fs.unlinkSync(lock); } catch (_) { /* gone */ }
    log(`phase ${ph} finished; gameplay ${Math.round((Date.now() - t00) / 60000)} min`);
  }
})();
