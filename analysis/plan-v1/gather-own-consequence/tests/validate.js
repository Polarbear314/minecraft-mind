// Gather own-consequence: REAL-SERVER validation of the attribution tracker (PREFLIGHT.md section A2). Diagnostic only, never training.
// A raw MindBot body (the creature's player data from the world snapshot) driven by the creature's OWN executor (claude/gather-oc
// actions.js == live actions.js) on a stone pad at y=150 in a copy of the sandbox world. Every case is arranged with setblock/summon,
// the Gather act is issued every 1.5 s exactly as the loop would (layer 'gather'), the tracker (brain/gatherOutcome.js) records the
// attempt, and RCON reads the ground truth: is the block air on the server, which item entities lie there, what the body's inventory holds.
//   node validate.js [old]   'old' = RED: report only the executor's own result text (the pre-instrumentation signal)
const fs = require('fs'); const path = require('path'); const { spawn } = require('child_process');
const N = require('../../native-3d-learning/n3d');
const GOC = 'C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/gather-oc/agent/src';
const { execute } = require(path.join(GOC, 'actions', 'actions'));
const { resolve } = require(path.join(GOC, 'actions', 'bodyFrame'));
const { createGatherOutcome } = require(path.join(GOC, 'brain', 'gatherOutcome'));
const AG = 'C:/Users/hrisch/Documents/minecraft-mind/agent/node_modules/';
const mineflayer = require(AG + 'mineflayer'); const { pathfinder, Movements } = require(AG + 'mineflayer-pathfinder');
const OUT = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/goc/' + (process.argv[2] || 'validate');
const PAD = { x: -191, y: 149, z: 608 }; const TIMEOUT = 16000;

const sleep = N.sleep;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const log = (s) => { const l = `[val] ${N.iso()} ${s}`; console.log(l); fs.appendFileSync(path.join(OUT, 'validate.log'), l + '\n'); };
  const world = path.join(N.SERVER, 'terrarium'); if (fs.existsSync(world)) fs.renameSync(world, path.join(OUT, `world-left-before-${Date.now()}`));
  N.copyDir(N.SNAP, world, (n) => n === 'session.lock');
  const srvLog = path.join(OUT, `server-${Date.now()}.log`); fs.writeFileSync(srvLog, '');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: N.SERVER, stdio: ['pipe', fs.openSync(srvLog, 'a'), fs.openSync(srvLog, 'a')] });
  let bot; let other; let rcon; const recs = []; const rows = [];
  try {
    if (!(await N.waitFor(async () => /Done \(/.test(fs.readFileSync(srvLog, 'utf8')) && N.portOpen(N.RCON_PORT), 240000))) throw new Error('server did not start');
    rcon = N.createRcon({ port: N.RCON_PORT, password: N.rconPassword() }); const c = (x) => rcon.command(x).then(String).catch((e) => `err ${e.message}`);
    for (const g of ['gamerule doDaylightCycle false', 'time set 1000', 'gamerule doMobSpawning false', 'gamerule keepInventory false', 'weather clear', 'gamerule doWeatherCycle false', 'difficulty peaceful']) await c(g);
    const mk = (name) => new Promise((res, rej) => { const b = mineflayer.createBot({ host: '127.0.0.1', port: N.PORT, username: name, auth: 'offline', version: '1.21.4' }); b.loadPlugin(pathfinder); b.once('spawn', () => res(b)); b.once('error', rej); b.once('kicked', (r) => rej(new Error(`kicked ${r}`))); });
    bot = await mk('MindBot'); await sleep(2000);
    bot.pathfinder.setMovements(new Movements(bot)); bot.pathfinder.thinkTimeout = 2000;
    const P = PAD; await c(`forceload add ${P.x - 16} ${P.z - 16} ${P.x + 16} ${P.z + 16}`);
    await c(`fill ${P.x - 4} ${P.y} ${P.z - 4} ${P.x + 4} ${P.y} ${P.z + 4} minecraft:polished_andesite`); await c(`fill ${P.x - 4} ${P.y + 1} ${P.z - 4} ${P.x + 4} ${P.y + 4} ${P.z + 4} minecraft:air`);
    await c(`gamemode survival MindBot`); await c('clear MindBot');
    const recOf = []; const tracker = createGatherOutcome({ bot, write: (r) => recOf.push(r), timeoutMs: TIMEOUT, episode: () => 'validate', serverCheck: async (q) => { const o = await c(`execute if block ${Math.floor(q.x)} ${Math.floor(q.y)} ${Math.floor(q.z)} minecraft:air`); return /passed/i.test(o) ? true : /failed/i.test(o) ? false : null; } });
    const invOf = async (who) => { const s = await c(`data get entity ${who} Inventory`); const m = {}; for (const x of s.matchAll(/id: "minecraft:([a-z_]+)"[^}]*?count: (\d+)/g)) m[x[1]] = (m[x[1]] || 0) + Number(x[2]); for (const x of s.matchAll(/count: (\d+)[^}]*?id: "minecraft:([a-z_]+)"/g)) if (!m[x[2]]) m[x[2]] = Number(x[1]); return m; };
    const isAir = async (p) => /passed/i.test(await c(`execute if block ${p.x} ${p.y} ${p.z} minecraft:air`));
    const itemsNear = async (p) => { const s = await c(`execute if entity @e[type=item,x=${p.x + 0.5},y=${p.y + 0.5},z=${p.z + 0.5},distance=..3]`); return /passed/i.test(s) ? Number((s.match(/Count: (\d+)/i) || [0, 1])[1]) : 0; };
    const reset = async () => { await c('kill @e[type=item]'); await c(`fill ${P.x - 4} ${P.y + 1} ${P.z - 4} ${P.x + 4} ${P.y + 4} ${P.z + 4} minecraft:air`); await c(`fill ${P.x - 4} ${P.y} ${P.z - 4} ${P.x + 4} ${P.y} ${P.z + 4} minecraft:polished_andesite`);
      await c('clear MindBot'); await c(`gamemode survival MindBot`); await c(`tp MindBot ${P.x + 0.5} ${P.y + 1} ${P.z + 0.5} 180 0`); await sleep(1500); bot.pathfinder.setGoal(null); await bot.look(Math.PI, 0, true); await sleep(300); };
    const ahead = () => { const p = resolve(bot, 'ahead'); return { x: p.x, y: p.y, z: p.z }; };
    const V = (p) => bot.entity.position.constructor ? new bot.entity.position.constructor(p.x, p.y, p.z) : p;
    const blockAct = (p, name) => ({ type: 'dig', target: { name, position: V(p), distance: bot.entity.position.distanceTo(V({ x: p.x + 0.5, y: p.y + 0.5, z: p.z + 0.5 })) } });
    async function issue(act, ms, { mid } = {}) { // the loop's cadence: one Gather act per 1.5 s tick; mid(t) may do something mid-way
      const end = Date.now() + ms; let k = 0; const texts = [];
      while (Date.now() < end) {
        const a = { ...(typeof act === 'function' ? act() : act), layer: 'gather', learned: 'gather', shadow: { gather: { pick: 'case', p: 1, q: `val-${k}` } } };
        let r = null; try { r = await execute(bot, a); } catch (e) { r = { ok: false, reason: e.message }; } a.result = r; texts.push(r ? (r.ok ? r.did : `FAIL ${r.reason}`) : 'undefined');
        let stop = false; if (mid) stop = await mid(k, a); tracker.noteTick({ action: stop ? { type: 'idle', layer: 'wander' } : a }); if (stop) break;
        k += 1; await sleep(1500);
      }
      return texts;
    }
    async function finish(name, target, expect, texts) {
      const t0 = Date.now(); while (tracker.openCount() && Date.now() - t0 < TIMEOUT + 3000) { await sleep(500); tracker.poll(); }
      const r = recOf.splice(0); const gt = { blockAir: target ? await isAir(target) : null, itemsNear: target ? await itemsNear(target) : null, inv: await invOf('MindBot') };
      const row = { case: name, expect, texts: texts.slice(0, 4), records: r.map((x) => ({ status: x.status, acquired: x.acquired, drops: x.drops, serverBreakAt: x.serverBreakAt, clientDoneAt: x.clientDoneAt, preemptedBy: x.preemptedBy, otherPickups: x.otherPickups, invDelta: x.invDelta, prov: x.prov })), gt };
      row.statuses = r.map((x) => x.status); row.expectMet = expect.includes(row.statuses[0]);
      // GROUND-TRUTH agreement (the verdict): the tracker's break claim at the target == the server's block state; what it says the body
      // acquired is in the server inventory, and it claims nothing when the server inventory is empty.
      const claimBreak = target ? r.some((x) => x.serverBreakAt != null && x.target.pos && x.target.pos.map(Math.floor).join() === [target.x, target.y, target.z].join()) : null;
      const acq = r.flatMap((x) => x.acquired || []).map((i) => i.name);
      row.gtAgree = (target ? claimBreak === gt.blockAir : true) && acq.every((n) => (gt.inv[n] || 0) > 0) && (Object.keys(gt.inv).length ? acq.length > 0 || !target : acq.length === 0);
      rows.push(row); log(`${name}: texts=${JSON.stringify(texts.slice(0, 2))} status=${row.statuses.join(',')} expect=${expect.join('|')} gt=${JSON.stringify(gt)} expectMet=${row.expectMet} ${row.gtAgree ? 'GT-AGREE' : 'GT-DISAGREE'}`);
    }
    const sb = (p, b) => c(`setblock ${p.x} ${p.y} ${p.z} minecraft:${b}`);

    // 1 log beside the body (own break, drop, own pickup by contact)
    await reset(); let p = ahead(); await sb(p, 'oak_log'); await finish('log_adjacent', p, ['acquired'], await issue(blockAct(p, 'oak_log'), 6000));
    // 2 dirt by the body-relative form (dig ahead)
    await reset(); p = ahead(); await sb(p, 'dirt'); await finish('dirt_ahead', p, ['acquired'], await issue({ type: 'dig', at: 'ahead' }, 4500));
    // 3 stone by hand: breaks, the server drops nothing (tool-limited); the old result text says ok
    await reset(); p = ahead(); await sb(p, 'stone'); await finish('stone_by_hand', p, ['broken_no_drop'], await issue({ type: 'dig', at: 'ahead' }, 12000));
    // 4 iron ore by hand: tool-limited, no drop
    await reset(); p = ahead(); await sb(p, 'iron_ore'); await finish('iron_ore_by_hand', p, ['broken_no_drop'], await issue({ type: 'dig', at: 'ahead' }, 13500));
    // 5 bedrock: unbreakable, the body refuses
    await reset(); p = ahead(); await sb(p, 'bedrock'); await finish('bedrock', p, ['failed'], await issue({ type: 'dig', at: 'ahead' }, 3000));
    // 6 unreachable log on a pillar across a 10-block gap
    await reset(); p = { x: P.x, y: P.y + 1, z: P.z - 12 }; await sb({ ...p, y: p.y - 1 }, 'stone'); await sb(p, 'oak_log');
    await finish('unreachable_log', p, ['timeout_no_break'], await issue(blockAct(p, 'oak_log'), TIMEOUT - 1000)); await sb(p, 'air'); await sb({ ...p, y: p.y - 1 }, 'air');
    // 7 preemption: another layer's act wins 1.5 s into a dig of stone
    await reset(); p = ahead(); await sb(p, 'stone'); await finish('preempted', p, ['preempted'], await issue({ type: 'dig', at: 'ahead' }, 6000, { mid: async (k) => { if (k === 1) { bot.stopDigging && bot.stopDigging(); return true; } return false; } }));
    // 8 a drop collected by ANOTHER player standing on it
    await reset(); other = await mk('Other'); await sleep(1500); p = { x: P.x + 2, y: P.y + 1, z: P.z }; await sb(p, 'oak_log'); await c(`tp Other ${p.x + 0.5} ${p.y + 1} ${p.z + 1.3}`); await c(`clear Other`);
    // the log is 2 blocks to the side of MindBot (within reach); Other stands on the side away from MindBot
    await finish('taken_by_other', p, ['drop_taken_by_other', 'drop_not_collected'], await issue(blockAct(p, 'oak_log'), 6000));
    const otherInv = await invOf('Other'); rows[rows.length - 1].gt.otherInv = otherInv; log(`  Other inventory: ${JSON.stringify(otherInv)}`);
    // 9 pickup act: summoned item 3 blocks away
    await reset(); await c(`summon item ${P.x + 0.5} ${P.y + 1} ${P.z + 3.5} {Item:{id:"minecraft:wheat_seeds",count:2}}`); await sleep(1500);
    const seeds = Object.values(bot.entities).find((e) => e.name === 'item' && e.position.distanceTo(V({ x: P.x + 0.5, y: P.y + 1, z: P.z + 3.5 })) < 1.5);
    await finish('pickup_item', null, ['acquired'], await issue({ type: 'pickup', target: { name: 'wheat_seeds', position: seeds ? seeds.position.clone() : V({ x: P.x + 0.5, y: P.y + 1, z: P.z + 3.5 }) } }, 5000));
    // 10 server/client mismatch: adventure mode, the server refuses the break
    await reset(); p = ahead(); await sb(p, 'oak_log'); await c('gamemode adventure MindBot'); await sleep(500);
    await finish('server_refuses', p, ['client_only_break', 'timeout_no_break', 'aborted'], await issue(blockAct(p, 'oak_log'), 6000)); await c('gamemode survival MindBot');
    // 11 overlapping: two logs stacked, dug in turn quickly
    await reset(); p = ahead(); const p2 = { ...p, y: p.y + 1 }; await sb(p, 'oak_log'); await sb(p2, 'oak_log');
    let turn = 0; await finish('overlap_two_logs', p, ['acquired', 'ambiguous_drop', 'drop_not_collected'], await issue(() => { turn += 1; return blockAct(turn <= 2 ? p : p2, 'oak_log'); }, 9000));
  } catch (err) { log(`ERROR ${err.stack}`); }
  finally {
    fs.writeFileSync(path.join(OUT, 'validate.json'), JSON.stringify({ at: N.iso(), rows }, null, 1));
    try { other && other.quit(); } catch (_) { /* */ } try { bot && bot.quit(); } catch (_) { /* */ }
    try { java.stdin.write('stop\n'); } catch (_) { /* */ }
    await N.waitFor(async () => java.exitCode !== null, 90000, 1000); if (java.exitCode === null) N.killTree(java.pid);
    try { fs.renameSync(path.join(N.SERVER, 'terrarium'), path.join(OUT, `world-after-${Date.now()}`)); } catch (_) { /* */ }
    log(`done: ${rows.filter((r) => r.gtAgree).length}/${rows.length} agree with server ground truth`); process.exit(0);
  }
})();
