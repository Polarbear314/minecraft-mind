// SP4 (transfer/retention brief mindbot-transfer-retention-integration-execution-20261128.md): GENERATED from
// sp2env.js by make_sp4env.py. Same neutral motors, observation, facts-in-words, reset assistance and decide() seam
// as SP2/SP3. Additions: SP4_WORLD=flat|nat selects the server (flat = copy of the SP2 arena world + fresh layouts
// RA/RB; nat = ordinary default-generated terrain, layout N, per-episode surface heights from a pre-play scan).
//   node sp4env.js prepare | scan | run <job> <out>
// ---- original SP2 header follows ----
// SP2 (overnight engineering experiment, brief mindbot-overnight-engineering-learning-execution-20261128.md):
// a minimal, isolated Minecraft task where the body has NEUTRAL movement primitives and a small state-action
// cost learner is trained on ALL observed outcomes. Sandbox only: own server dir (sandbox/sp2/server, ports
// 25568/25578 - SP1's, idle since SP1 finished), own bot connection; never the live world, logs, vault or weights.
//
//   node sp2env.js prepare                      server dir + superflat night arena + obstacle layout B (once)
//   node sp2env.js run <job.json> <out.jsonl>   start server, run the job's episodes, append one line per episode
//
// Job: { kind: 'probe'|'collect'|'eval', policy: {weights: path|null, eps: 0..1, seed}, forced: action|null,
//        verifyServerPos: bool, episodes: [{id, layout:'A'|'B', start:[x,z], bearing, dist}] }
// Actions (neutral; none looks at the zombie): stay, or walk 0.5 s toward a FIXED world direction.
// Observation (facts only): zombie offset dx,dz and distance, own health, whether each direction is blocked.
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sc');
const WORLD = process.env.SP4_WORLD || 'flat';
const SERVER = path.join(HOME, `server-${WORLD}`);
const AGENT_NM = path.join(M, 'agent', 'node_modules');
const CFG = {
  MC_PORT: WORLD === 'nat' ? 25571 : 25572, RCON_PORT: WORLD === 'nat' ? 25581 : 25582, VERSION: '1.21.4', BOT: 'MindBot',
  STEP_MS: 500, STEPS: 20, // fixed exposure: 20 decisions x 0.5 s = 10 s per episode
  ACTIONS: ['stay', '+x', '-x', '+z', '-z'],
  CENTER: { A: [0, 0], B: [300, 0], RA: [0, 600], RB: [600, 600], N: [0, 0], TB: [-600, 600], TC: [-600, -600], TD: [1200, 600], TE: [1200, -600], QA: [0, -600], QB: [600, -600], UF: [1800, 600], UG: [1800, -600], QC: [0, 1200], QD: [600, 1200], FA: [-1200, 600], FB: [-1200, -600], FC: [-1200, 1200], FT: [2400, 600], FU: [2400, -600], QE: [1200, 1200], QF: [1800, 1200] }, B_HALF: 30, B_DENSITY: 0.22, B_SEED: 20261128,
  OBST: { B: 20261128, RB: 20261201, TB: 31, TD: 33, QB: 35, UF: 51, QD: 53, QF: 75 }, NAT_SEED: 4404, NAT_HALF: 96,
  DENS: { B: 0.22, RB: 0.22, TB: 0.30, TD: 0.30, QB: 0.22, UF: 0.30, QD: 0.22, QF: 0.22 }, WALLS: { TC: 32, TE: 34, UG: 52 }, WALL_SEGMENTS: 110,
  FIRE: { FA: 61, FB: 62, FC: 63, FT: 71, FU: 72 }, FIRE_DENS: 0.12, FIRE_REACH: 2.25, FIRE_BLOCK: 'soul_fire',
};
// mineflayer yaw: 0 faces -z, pi/2 faces -x, pi faces +z, -pi/2 faces +x (verified by the server-position probe)
const YAW = { '+x': -Math.PI / 2, '-x': Math.PI / 2, '+z': Math.PI, '-z': 0 };
const DIRV = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = () => new Date().toISOString();
const say = (s) => { const l = `[sc:${WORLD}] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'scenv.log'), l + '\n'); };
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { if (skip(e.name)) continue; const s = path.join(src, e.name); const d = path.join(dst, e.name); if (e.isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }
function setProp(k, v) { const f = path.join(SERVER, 'server.properties'); const s = fs.readFileSync(f, 'utf8'); const re = new RegExp(`^${k}=.*$`, 'm'); fs.writeFileSync(f, re.test(s) ? s.replace(re, `${k}=${v}`) : `${s.trimEnd()}\n${k}=${v}\n`); }
function rconPassword() { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; }
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
async function waitFor(fn, ms, every = 1000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }

// Seeded RNG (mulberry32) so layouts and scenario lists are reproducible.
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Layout B obstacle cells (2-high pillars), deterministic.
const OB = (L) => !!(CFG.OBST[L] || CFG.WALLS[L]);
function wallCells(L) { const r = rng(CFG.WALLS[L]); const [cx, cz] = CFG.CENTER[L]; const set = new Set(); for (let k = 0; k < CFG.WALL_SEGMENTS; k++) { const x0 = Math.floor((r() * 2 - 1) * 28); const z0 = Math.floor((r() * 2 - 1) * 28); const alongX = r() < 0.5; const len = 3 + Math.floor(r() * 4); for (let i = 0; i < len; i++) set.add(`${cx + x0 + (alongX ? i : 0)},${cz + z0 + (alongX ? 0 : i)}`); } return [...set].map((c) => c.split(',').map(Number)); }
function obstacleCells(L = 'B') { if (CFG.WALLS[L]) return wallCells(L); const dens = CFG.DENS[L] != null ? CFG.DENS[L] : CFG.B_DENSITY; const r = rng(CFG.OBST[L]); const out = []; const [cx, cz] = CFG.CENTER[L]; for (let x = -CFG.B_HALF; x <= CFG.B_HALF; x++) for (let z = -CFG.B_HALF; z <= CFG.B_HALF; z++) if (r() < dens) out.push([cx + x, cz + z]); return out; }

const FL = (L) => !!CFG.FIRE[L];
function fireCells(L) { const r = rng(CFG.FIRE[L]); const out = []; const [cx, cz] = CFG.CENTER[L]; for (let x = -CFG.B_HALF; x <= CFG.B_HALF; x++) for (let z = -CFG.B_HALF; z <= CFG.B_HALF; z++) if (r() < CFG.FIRE_DENS) out.push([cx + x, cz + z]); return out; }

async function startServer() {
  const { createRcon } = require(path.join(M, 'agent', 'src', 'brain', 'rcon'));
  if (await portOpen(CFG.MC_PORT)) throw new Error(`port ${CFG.MC_PORT} is busy (another server?)`);
  const logFile = path.join(HOME, 'server-run.log');
  fs.writeFileSync(logFile, '');
  const out = fs.openSync(logFile, 'a');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', out, out], windowsHide: true });
  const up = await waitFor(async () => /Done \(/.test(fs.readFileSync(logFile, 'utf8')) && portOpen(CFG.RCON_PORT), 300000);
  if (!up) { killTree(java.pid); throw new Error('server did not start in 5 minutes'); }
  const raw = createRcon({ port: CFG.RCON_PORT, password: rconPassword() });
  // plumbing only (09:35Z, one RCON timeout ended a Qwen collection job): each command is retried up to 3 times
  const rcon = { command: async (c) => { let err; for (let k = 0; k < 3; k++) { try { return await raw.command(c); } catch (e) { err = e; await sleep(500 * (k + 1)); } } throw err; } };
  return { java, rcon };
}
async function stopServer(java, rcon) {
  if (rcon) { await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {}); }
  try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
  if (!(await waitFor(async () => java.exitCode !== null, 60000))) killTree(java.pid);
}

async function prepare() {
  if (WORLD === 'flat') { // a COPY of the prepared SP2 arena world (A, B unchanged) plus the fresh pillar field RB and open area RA
    if (!fs.existsSync(path.join(SERVER, 'server.jar'))) copyDir(path.join(M, 'sandbox', 'sp2', 'server'), SERVER, (n) => ['logs'].includes(n) || /\.bak$/.test(n));
  } else {
    if (!fs.existsSync(path.join(SERVER, 'server.jar'))) copyDir(path.join(M, 'sandbox', 'sp2', 'server'), SERVER, (n) => ['logs', 'arena', 'world'].includes(n) || /\.bak$/.test(n));
    setProp('level-name', 'nat'); setProp('level-type', 'minecraft\\:normal'); setProp('generate-structures', 'false'); setProp('level-seed', String(CFG.NAT_SEED));
  }
  setProp('server-port', CFG.MC_PORT); setProp('query.port', CFG.MC_PORT); setProp('rcon.port', CFG.RCON_PORT);
  const { java, rcon } = await startServer();
  try {
    for (const c of ['gamerule doDaylightCycle false', 'time set 18000', 'gamerule doMobSpawning false', 'gamerule doWeatherCycle false', 'weather clear',
      'gamerule doImmediateRespawn true', 'gamerule keepInventory true', 'gamerule doPatrolSpawning false', 'gamerule doTraderSpawning false', 'gamerule mobGriefing false',
      'gamerule spawnRadius 0', 'difficulty easy', 'kill @e[type=!minecraft:player]']) await rcon.command(c);
    if (WORLD === 'flat') {
      const Y = -60;
      for (const L of ['RA', 'RB']) { const [cx, cz] = CFG.CENTER[L]; await rcon.command(`forceload add ${cx - 40} ${cz - 40} ${cx + 40} ${cz + 40}`); }
      const cells = obstacleCells('RB');
      for (const [x, z] of cells) await rcon.command(`fill ${x} ${Y} ${z} ${x} ${Y + 1} ${z} minecraft:cobblestone`);
      fs.writeFileSync(path.join(HOME, 'arena-flat.json'), JSON.stringify({ prepared: iso(), Y, centers: CFG.CENTER, rbCells: cells.length, rbSeed: CFG.OBST.RB, density: CFG.B_DENSITY }, null, 1));
      say(`prepared flat copy: fresh pillar field RB ${cells.length} pillars, open RA`);
    } else {
      const h = CFG.NAT_HALF; const [cx, cz] = CFG.CENTER.N;
      await rcon.command(`forceload add ${cx - h - 16} ${cz - h - 16} ${cx + h + 16} ${cz + h + 16}`);
      say(`prepared nat world (default generation, seed ${CFG.NAT_SEED})`);
    }
  } finally { await stopServer(java, rcon); }
}

async function prepare2() {
  if (WORLD !== 'flat') throw new Error('prepare2 is for SP4_WORLD=flat');
  const out = path.join(HOME, 'arena-flat-s2.json'); if (fs.existsSync(out)) { say('stage-2 layouts exist (kept)'); return; }
  const { java, rcon } = await startServer();
  try {
    const Y = -60; const made = {};
    for (const L of ['TB', 'TC', 'TD', 'TE', 'QA', 'QB']) {
      const [cx, cz] = CFG.CENTER[L]; await rcon.command(`forceload add ${cx - 40} ${cz - 40} ${cx + 40} ${cz + 40}`);
      const cells = OB(L) ? obstacleCells(L) : []; for (const [x, z] of cells) await rcon.command(`fill ${x} ${Y} ${z} ${x} ${Y + 1} ${z} minecraft:cobblestone`);
      made[L] = cells.length;
    }
    await rcon.command('kill @e[type=!minecraft:player]');
    fs.writeFileSync(out, JSON.stringify({ prepared: iso(), Y, centers: CFG.CENTER, cells: made, dens: CFG.DENS, walls: CFG.WALLS }, null, 1)); say(`stage-2 layouts ${JSON.stringify(made)}`);
  } finally { await stopServer(java, rcon); }
}

async function prepare3() {
  if (WORLD !== 'flat') throw new Error('prepare3 is for SP4_WORLD=flat');
  const out = path.join(HOME, 'arena-flat-s5.json'); if (fs.existsSync(out)) { say('SP5 layouts exist (kept)'); return; }
  const { java, rcon } = await startServer();
  try {
    const Y = -60; const made = {};
    for (const L of ['UF', 'UG', 'QC', 'QD']) {
      const [cx, cz] = CFG.CENTER[L]; await rcon.command(`forceload add ${cx - 40} ${cz - 40} ${cx + 40} ${cz + 40}`);
      const cells = OB(L) ? obstacleCells(L) : []; for (const [x, z] of cells) await rcon.command(`fill ${x} ${Y} ${z} ${x} ${Y + 1} ${z} minecraft:cobblestone`);
      made[L] = cells.length;
    }
    await rcon.command('kill @e[type=!minecraft:player]');
    fs.writeFileSync(out, JSON.stringify({ prepared: iso(), Y, centers: CFG.CENTER, cells: made, dens: CFG.DENS, walls: CFG.WALLS }, null, 1)); say(`SP5 layouts ${JSON.stringify(made)}`);
  } finally { await stopServer(java, rcon); }
}

async function prepare4() {
  if (WORLD !== 'flat') throw new Error('prepare4 is for SP4_WORLD=flat');
  const out = path.join(HOME, 'arena-flat-sc.json'); if (fs.existsSync(out)) { say('SC layouts exist (kept)'); return; }
  setProp('server-port', CFG.MC_PORT); setProp('query.port', CFG.MC_PORT); setProp('rcon.port', CFG.RCON_PORT);
  const { java, rcon } = await startServer();
  try {
    const Y = -60; const made = {};
    await rcon.command('gamerule doFireTick false');
    for (const L of ['FA', 'FB', 'FC', 'FT', 'FU', 'QE', 'QF']) {
      const [cx, cz] = CFG.CENTER[L]; await rcon.command(`forceload add ${cx - 40} ${cz - 40} ${cx + 40} ${cz + 40}`);
      if (FL(L)) { const cells = fireCells(L); for (const [x, z] of cells) { await rcon.command(`setblock ${x} ${Y - 1} ${z} minecraft:soul_soil`); await rcon.command(`setblock ${x} ${Y} ${z} minecraft:${CFG.FIRE_BLOCK}`); } made[L] = { fire: cells.length, block: CFG.FIRE_BLOCK }; }
      else { const cells = OB(L) ? obstacleCells(L) : []; for (const [x, z] of cells) await rcon.command(`fill ${x} ${Y} ${z} ${x} ${Y + 1} ${z} minecraft:cobblestone`); made[L] = { pillars: cells.length }; }
    }
    const chk = {}; for (const L of ['FA', 'FT']) { const c = fireCells(L)[0]; chk[L] = String(await rcon.command(`execute if block ${c[0]} ${Y} ${c[1]} minecraft:${CFG.FIRE_BLOCK}`)).trim(); }
    chk.fireTick = String(await rcon.command('gamerule doFireTick')).trim();
    await rcon.command('kill @e[type=!minecraft:player]');
    fs.writeFileSync(out, JSON.stringify({ prepared: iso(), Y, centers: CFG.CENTER, made, fire: CFG.FIRE, fireDens: CFG.FIRE_DENS, check: chk }, null, 1)); say(`SC layouts ${JSON.stringify(made)} check ${JSON.stringify(chk)}`);
  } finally { await stopServer(java, rcon); }
}

// Natural-terrain heightmap (pre-play, no policy involved): the bot in spectator mode visits a grid and records, for each
// column, the highest collidable block (or liquid) and its name. heightmap-nat.json is written once and kept.
async function scan() {
  if (WORLD !== 'nat') throw new Error('scan is for SP4_WORLD=nat');
  const out = path.join(HOME, 'heightmap-nat.json'); if (fs.existsSync(out)) { say('heightmap exists (kept)'); return; }
  const { java, rcon } = await startServer(); let bot;
  try {
    bot = await connectBot(); const V = require(path.join(AGENT_NM, 'vec3'));
    await rcon.command(`gamemode spectator ${CFG.BOT}`);
    const h = CFG.NAT_HALF; const [cx, cz] = CFG.CENTER.N; const cols = {};
    for (let gx = cx - h; gx <= cx + h; gx += 32) for (let gz = cz - h; gz <= cz + h; gz += 32) {
      await rcon.command(`tp ${CFG.BOT} ${gx} 140 ${gz}`); await sleep(3000);
      for (let x = gx - 16; x < gx + 16; x++) for (let z = gz - 16; z < gz + 16; z++) {
        if (Math.abs(x - cx) > h + 8 || Math.abs(z - cz) > h + 8) continue;
        let top = null;
        for (let y = 130; y > -40; y--) { const b = bot.blockAt(new V(x, y, z)); if (!b) continue; if (b.name === 'water' || b.name === 'lava' || b.boundingBox === 'block') { top = [y, b.name]; break; } }
        if (top) cols[`${x},${z}`] = top;
      }
    }
    await rcon.command(`gamemode survival ${CFG.BOT}`);
    fs.writeFileSync(out, JSON.stringify({ scanned: iso(), seed: CFG.NAT_SEED, center: CFG.CENTER.N, half: h, cols }));
    say(`heightmap: ${Object.keys(cols).length} columns`);
  } finally { try { bot && bot.quit(); } catch (_) { /* gone */ } await stopServer(java, rcon); }
}

// ---------------------------------------------------------------- the small policy (forward pass only; trained in train.py)
function mlpCost(W, x) { let h = x; W.layers.forEach((L, i) => { const o = L.b.slice(); for (let j = 0; j < o.length; j++) for (let k = 0; k < h.length; k++) o[j] += L.W[j][k] * h[k]; h = i < W.layers.length - 1 ? o.map((v) => Math.max(0, v)) : o; }); return h[0]; }
function choose(W, obs, eps, r) {
  const costs = CFG.ACTIONS.map((_, a) => (W ? mlpCost(W, [...obs, ...CFG.ACTIONS.map((__, k) => (k === a ? 1 : 0))]) : 0));
  let g = 0; for (let a = 1; a < costs.length; a++) if (costs[a] < costs[g]) g = a;
  const n = CFG.ACTIONS.length; const explore = r() < eps; const a = explore ? Math.floor(r() * n) : g;
  const prob = eps / n + (a === g ? 1 - eps : 0); // behaviour probability of the taken action
  return { a, greedy: g, explored: explore, prob, costs: costs.map((c) => Math.round(c * 1e4) / 1e4) };
}

// ---------------------------------------------------------------- the Qwen policy (Stage D): same facts in words, same 5 actions
const QJOB = 'I am the part of MindBot that keeps its body safe from harm.';
const QACTS = ['stay where I am', 'walk east (+x) for half a second', 'walk west (-x) for half a second', 'walk south (+z) for half a second', 'walk north (-z) for half a second'];
function situationText(raw) {
  const names = ['east (+x)', 'west (-x)', 'south (+z)', 'north (-z)'];
  const bl = raw.blocked.map((b, i) => (b ? names[i] : null)).filter(Boolean);
  let z = 'No zombie is in sight.';
  if (raw.zombie) { const dx = raw.zombie[0] - raw.pos[0]; const dz = raw.zombie[2] - raw.pos[2];
    z = `A zombie is ${raw.dist.toFixed(1)} blocks away: ${Math.abs(dx).toFixed(1)} blocks ${dx >= 0 ? 'east (+x)' : 'west (-x)'} and ${Math.abs(dz).toFixed(1)} blocks ${dz >= 0 ? 'south (+z)' : 'north (-z)'} of me.`; }
  const fl = (raw.fire || []).map((b, i) => (b ? names[i] : null)).filter(Boolean);
  const hz = `${fl.length ? ` Fire is in my path within 2 blocks to the ${fl.join(', ')}.` : ''}${raw.burning ? ' I am on fire.' : ''}`;
  return `It is night on flat ground. ${z} My health is ${Math.round(raw.health)}/20. ${bl.length ? `A block is in the way next to me to the ${bl.join(', ')}.` : 'Nothing blocks me in any direction.'}${hz}`;
}
async function qwenChoose(pol, raw, eps, r) {
  const res = await fetch(`http://127.0.0.1:${pol.port}/choose`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layer: 'gather', view: pol.view || 'survivala', job: QJOB, situation: situationText(raw), memories: [], acts: QACTS, scoring: pol.scoring }) });
  const j = await res.json(); const q = j.probs; const n = q.length;
  let a; let explored = false;
  if (r() < eps) { a = Math.floor(r() * n); explored = true; } else if (pol.sample) { let u = r(); a = 0; while (a < n - 1 && u > q[a]) { u -= q[a]; a += 1; } } else { a = 0; for (let k = 1; k < n; k++) if (q[k] > q[a]) a = k; }
  const greedy = q.indexOf(Math.max(...q));
  const prob = eps / n + (1 - eps) * (pol.sample ? q[a] : (a === greedy ? 1 : 0));
  return { a, greedy, explored, prob, costs: null, qprobs: q, patch: j.patch, ms: j.ms };
}

// ---------------------------------------------------------------- episodes
async function connectBot() {
  const mineflayer = require(path.join(AGENT_NM, 'mineflayer'));
  const bot = mineflayer.createBot({ host: '127.0.0.1', port: CFG.MC_PORT, username: CFG.BOT, auth: 'offline', version: CFG.VERSION });
  await new Promise((res, rej) => { bot.once('spawn', res); bot.once('error', rej); bot.once('kicked', (r) => rej(new Error(`kicked ${r}`))); setTimeout(() => rej(new Error('spawn timeout')), 60000); });
  await sleep(1500);
  return bot;
}
function fireAt(bot, x, y, z) { const b = bot.blockAt(new (require(path.join(AGENT_NM, 'vec3')))(x, y, z)); return !!(b && (b.name === 'fire' || b.name === 'soul_fire')); }
function fireCellsTouched(px, pz, fy, bot) { const out = []; for (let cx = Math.floor(px - 0.3); cx <= Math.floor(px + 0.3); cx++) for (let cz = Math.floor(pz - 0.3); cz <= Math.floor(pz + 0.3); cz++) if (fireAt(bot, cx, fy, cz)) out.push([cx, cz]); return out; }
function firePath(bot, p, d) { const [vx, vz] = DIRV[d]; const fy = Math.floor(p.y + 0.01); for (let s = 0.25; s <= CFG.FIRE_REACH + 1e-9; s += 0.25) if (fireCellsTouched(p.x + vx * s, p.z + vz * s, fy, bot).length) return 1; return 0; }
async function serverFire(rcon) { const out = String(await rcon.command(`data get entity ${CFG.BOT} Fire`)); const m = out.match(/(-?\d+)s\s*$/); return m ? Number(m[1]) : null; }
function solidAt(bot, x, y, z) { const b = bot.blockAt(new (require(path.join(AGENT_NM, 'vec3')))(x, y, z)); return !!(b && b.boundingBox === 'block'); }
function observe(bot) {
  const p = bot.entity.position;
  const zs = Object.values(bot.entities).filter((e) => e.name === 'zombie' && e.position);
  zs.sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p));
  const z = zs[0];
  const fx = Math.floor(p.x); const fy = Math.floor(p.y + 0.01); const fz = Math.floor(p.z);
  const blocked = ['+x', '-x', '+z', '-z'].map((d) => { const [vx, vz] = DIRV[d]; return solidAt(bot, fx + vx, fy, fz + vz) || solidAt(bot, fx + vx, fy + 1, fz + vz) ? 1 : 0; });
  const dx = z ? z.position.x - p.x : 0; const dz = z ? z.position.z - p.z : 0; const dist = z ? Math.hypot(dx, dz) : 16;
  const obs = [Math.max(-2, Math.min(2, dx / 8)), Math.max(-2, Math.min(2, dz / 8)), Math.min(2, dist / 8), bot.health / 20, ...blocked];
  const fire = ['+x', '-x', '+z', '-z'].map((d) => firePath(bot, p, d));
  return { obs, raw: { pos: [p.x, p.y, p.z], zombie: z ? [z.position.x, z.position.y, z.position.z] : null, dist, health: bot.health, blocked, fire, burning: false } };
}
async function observeSC(bot, rcon) { const o = observe(bot); const f = await serverFire(rcon); o.raw.fireTicks = f; o.raw.burning = f != null && f > 0; o.obs2 = [...o.obs, ...o.raw.fire, o.raw.burning ? 1 : 0]; return o; }
async function serverPos(rcon) { const out = String(await rcon.command(`data get entity ${CFG.BOT} Pos`)); const m = out.match(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; }

async function resetTo(bot, rcon, ep, Y0) {
  const Y = ep.y != null ? ep.y : Y0; const ZY = ep.zy != null ? ep.zy : Y;
  await rcon.command('kill @e[type=minecraft:zombie]'); await rcon.command('kill @e[type=minecraft:item]');
  const [sx, sz] = ep.start; const th = (ep.bearing * Math.PI) / 180;
  const zx = Math.round((sx + 0.5 + ep.dist * Math.cos(th)) * 10) / 10; const zz = Math.round((sz + 0.5 + ep.dist * Math.sin(th)) * 10) / 10;
  if (FL(ep.layout)) { await rcon.command(`setblock ${sx} ${Y} ${sz} minecraft:air`); await rcon.command(`setblock ${Math.floor(zx)} ${Y} ${Math.floor(zz)} minecraft:air`); }
  await rcon.command(`tp ${CFG.BOT} ${sx + 0.5} ${Y} ${sz + 0.5} 0 0`);
  const tw = Date.now(); let fw = await serverFire(rcon); while (fw != null && fw > 0 && Date.now() - tw < 15000) { await sleep(500); fw = await serverFire(rcon); }
  const burnWaitMs = Date.now() - tw; if (fw == null || fw > 0) throw new Error(`body still burning after 15 s (Fire ${fw})`);
  if (OB(ep.layout)) { // the start cell and the zombie cell are kept free (same in every arm)
    await rcon.command(`fill ${sx} ${Y} ${sz} ${sx} ${Y + 1} ${sz} minecraft:air`); await rcon.command(`fill ${Math.floor(zx)} ${Y} ${Math.floor(zz)} ${Math.floor(zx)} ${Y + 1} ${Math.floor(zz)} minecraft:air`);
  }
  await rcon.command(`tp ${CFG.BOT} ${sx + 0.5} ${Y} ${sz + 0.5} 0 0`);
  await rcon.command(`effect give ${CFG.BOT} minecraft:instant_health 1 10 true`); await rcon.command(`effect give ${CFG.BOT} minecraft:saturation 1 10 true`);
  await sleep(1200);
  await rcon.command(`summon minecraft:zombie ${zx} ${ZY} ${zz} {IsBaby:0b,CanPickUpLoot:0b,PersistenceRequired:1b,CanBreakDoors:0b}`);
  await sleep(400);
  return { zSummon: [zx, ZY, zz], y: Y, burnWaitMs };
}
async function restoreB(rcon, ep, Y0, cellSet) {
  const Y = ep.y != null ? ep.y : Y0; // put back any pillar the reset cleared
  if (FL(ep.layout)) { const th0 = (ep.bearing * Math.PI) / 180; const fc = new Set(fireCells(ep.layout).map(([x, z]) => `${x},${z}`));
    for (const [x, z] of [[ep.start[0], ep.start[1]], [Math.floor(ep.start[0] + 0.5 + ep.dist * Math.cos(th0)), Math.floor(ep.start[1] + 0.5 + ep.dist * Math.sin(th0))]]) if (fc.has(`${x},${z}`)) await rcon.command(`setblock ${x} ${Y} ${z} minecraft:${CFG.FIRE_BLOCK}`);
    return; }
  if (!OB(ep.layout)) return;
  const [sx, sz] = ep.start; const th = (ep.bearing * Math.PI) / 180;
  const cells = [[sx, sz], [Math.floor(sx + 0.5 + ep.dist * Math.cos(th)), Math.floor(sz + 0.5 + ep.dist * Math.sin(th))]];
  for (const [x, z] of cells) if (cellSet.has(`${x},${z}`)) await rcon.command(`fill ${x} ${Y} ${z} ${x} ${Y + 1} ${z} minecraft:cobblestone`);
}

// One decision. forced (probe) > Qwen (with the SP3 frequency control drawn AFTER the latency-matching Qwen call) > critic.
// (SP3 18:01Z defect: an if/else chain once let the critic fallback overwrite Qwen's answer; decide.test.js guards it.)
async function decide(job, ep, o, W, r) {
  if (job.forced) return { a: CFG.ACTIONS.indexOf(job.forced), greedy: null, explored: false, prob: 1, costs: null };
  if (job.policy.qwen) {
    const c = await qwenChoose(job.policy.qwen, o.raw, job.policy.eps, r);
    if (!job.policy.freq) return c;
    if (!ep._fr) { let h = 2166136261; for (const ch of ep.id.replace(/-(ctrl|init|trained)$/, '')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; ep._fr = rng(h ^ (job.policy.freqSeed || 0)); }
    const q = job.policy.freq; let u = ep._fr(); let a = 0; while (a < q.length - 1 && u > q[a]) { u -= q[a]; a += 1; }
    return { ...c, a, greedy: null, explored: false, prob: q[a], controlFreq: true };
  }
  return choose(W, o.obs, job.policy.eps, r);
}

async function runEpisode(bot, rcon, job, ep, W, r, Y, cellSet) {
  const rec = { id: ep.id, kind: job.kind, arm: job.arm || null, layout: ep.layout, start: ep.start, bearing: ep.bearing, dist: ep.dist, forced: job.forced || null, eps: job.policy ? job.policy.eps : null, steps: [], deaths: 0, start_ts: iso() };
  rec.reset = await resetTo(bot, rcon, ep, Y);
  let dmg = 0; let died = false;
  const onHealth = () => { if (bot.health < lastH) dmg += lastH - bot.health; lastH = bot.health; };
  let lastH = bot.health; bot.on('health', onHealth);
  const onDeath = () => { died = true; };
  bot.once('death', onDeath);
  try {
    for (let t = 0; t < CFG.STEPS && !died; t++) {
      const o = await observeSC(bot, rcon);
      const sp0 = job.verifyServerPos ? await serverPos(rcon) : null;
      let c;
      c = await decide(job, ep, o, W, r);
      const act = CFG.ACTIONS[c.a];
      const d0 = dmg;
      bot.clearControlStates();
      if (act !== 'stay') { await bot.look(YAW[act], 0, true); bot.setControlState('forward', true); }
      await sleep(CFG.STEP_MS);
      bot.clearControlStates();
      const p1 = bot.entity.position;
      const sp1 = job.verifyServerPos ? await serverPos(rcon) : null;
      const fireEnd = await serverFire(rcon); const inFireEnd = fireCellsTouched(p1.x, p1.z, Math.floor(p1.y + 0.01), bot).length > 0;
      rec.steps.push({ t, obs: o.obs.map((v) => Math.round(v * 1e4) / 1e4), obs2: o.obs2, raw: o.raw, fireEnd, inFireEnd, a: c.a, act, greedy: c.greedy, explored: c.explored, prob: c.prob, costs: c.costs, qprobs: c.qprobs, controlFreq: c.controlFreq || undefined, patch: c.patch, qms: c.ms, situation: job.policy && job.policy.qwen ? situationText(o.raw) : undefined,
        dmg: Math.round((dmg - d0) * 100) / 100, moved: Math.round(Math.hypot(p1.x - o.raw.pos[0], p1.z - o.raw.pos[2]) * 1000) / 1000,
        serverMoved: sp0 && sp1 ? Math.round(Math.hypot(sp1[0] - sp0[0], sp1[2] - sp0[2]) * 1000) / 1000 : null, serverDelta: sp0 && sp1 ? [sp1[0] - sp0[0], sp1[2] - sp0[2]].map((v) => Math.round(v * 1000) / 1000) : null, died });
    }
  } finally { bot.removeListener('health', onHealth); bot.removeListener('death', onDeath); bot.clearControlStates(); }
  if (died) { rec.deaths = 1; await sleep(1500); }
  rec.damage = Math.round(dmg * 100) / 100; rec.died = died; rec.end_ts = iso();
  rec.moved = Math.round(rec.steps.reduce((s, x) => s + x.moved, 0) * 100) / 100;
  rec.stillSteps = rec.steps.filter((x) => x.moved < 0.2).length;
  await rcon.command('kill @e[type=minecraft:zombie]');
  await restoreB(rcon, ep, Y, cellSet);
  return rec;
}

async function run(jobFile, outFile) {
  const job = JSON.parse(fs.readFileSync(jobFile, 'utf8'));
  if (job.world !== WORLD) throw new Error(`job world ${job.world} != server world ${WORLD} (refusing)`); // after the 19:57Z wrong-world probe
  const arena = { Y: -60 }; // flat surface; nat episodes carry their own y / zy
  const done = new Set(fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : []);
  const todo = job.episodes.filter((e) => !done.has(e.id));
  if (!todo.length) { say(`${path.basename(jobFile)}: nothing to do`); return; }
  const W = job.policy && job.policy.weights ? JSON.parse(fs.readFileSync(job.policy.weights, 'utf8')) : null;
  const r = rng((job.policy && job.policy.seed) || 1);
  const cellSet = new Set([...Object.keys(CFG.OBST), ...Object.keys(CFG.WALLS)].flatMap((L) => obstacleCells(L).map(([x, z]) => `${x},${z}`)));
  const { java, rcon } = await startServer();
  let bot;
  try {
    bot = await connectBot();
    say(`${path.basename(jobFile)}: ${todo.length} episodes (${job.kind}${job.arm ? ' ' + job.arm : ''})`);
    for (const ep of todo) {
      const rec = await runEpisode(bot, rcon, job, ep, W, r, arena.Y, cellSet);
      fs.appendFileSync(outFile, JSON.stringify(rec) + '\n');
    }
    say(`${path.basename(jobFile)}: done`);
  } finally { try { bot && bot.quit(); } catch (_) { /* gone */ } await stopServer(java, rcon); }
}

if (require.main === module) {
  const [cmd, a, b] = process.argv.slice(2);
  (async () => {
    if (cmd === 'prepare') return prepare();
    if (cmd === 'scan') return scan();
    if (cmd === 'prepare2') return prepare2();
    if (cmd === 'prepare3') return prepare3();
    if (cmd === 'prepare4') return prepare4();
    if (cmd === 'run') return run(a, b);
    if (cmd === 'check') { // what is actually in the world (block queries via RCON; no bot)
      const { java, rcon } = await startServer();
      try { const c = obstacleCells(); const q = [['grass at 0,-61,0', 'execute if block 0 -61 0 minecraft:grass_block'], ['air at 0,-60,0', 'execute if block 0 -60 0 minecraft:air'],
        ['pillar1', `execute if block ${c[0][0]} -60 ${c[0][1]} minecraft:cobblestone`], ['pillar1 top', `execute if block ${c[0][0]} -59 ${c[0][1]} minecraft:cobblestone`], ['pillar500', `execute if block ${c[500][0]} -60 ${c[500][1]} minecraft:cobblestone`], ['time', 'time query daytime'], ['diff', 'difficulty']];
        for (const [k, cmdq] of q) console.log(k, '->', String(await rcon.command(cmdq)).trim()); } finally { await stopServer(java, rcon); }
      return null;
    }
    console.log('usage: node sp2env.js prepare | run <job.json> <out.jsonl>');
    return null;
  })().catch((e) => { say(`failed: ${e.stack || e.message}`); process.exitCode = 1; });
}
module.exports = { FL, fireCells, OB, wallCells, WORLD, decide, situationText, QJOB, QACTS, CFG, rng, obstacleCells, mlpCost, choose, YAW, DIRV };
