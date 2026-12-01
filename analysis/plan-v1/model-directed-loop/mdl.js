// Model-directed learning loop (DESIGN.md / PROTOCOL.md in this dir): SANDBOX runner, derived from whole-survival wss.js by make_mdl.py.
// Own home sandbox/mdl (MC 25567 / RCON 25577 / service :3023). Env, vault snapshot, server and patches are copied from sandbox/wss
// (already sanitised there; .env is never read here). Arms: H (hybrid, live-like), A (atomic model-directed body), AP (A + Survival
// own-distribution sampling, collection), D (A + the ONE dream candidate).
// Own dirs sandbox/wss (server MC 25569 / RCON 25579, model service :3021, agent copy, vault copy, worlds). Never the live world,
// logs, vault, pointers or service. Mechanics derived from sp1.js (world generation, nature centre, service reload) + ca2 provenance.
//   node wss.js --setup | --gen | --run <plan.json> | --status | --stop
// DECLARED ARRANGED CONDITIONS (all arms identical): a freshly generated world per seed; the body's first spawn there (empty
// inventory, full health/food, a new player); the live creature's own nature settings (border 75 centred on the world spawn,
// animal restock, hostile cap) with the centre set to the world spawn; weather clear and fixed; difficulty easy (as live);
// mob spawning and daylight cycle ON; time set to START_TIME once at play start. No mid-episode help, rescue, teleport,
// heal, item or kill by the runner. An agent crash is restarted (counted). Ground truth: RCON health/food/pos every 10 s + server log.
const fs = require('fs'); const path = require('path'); const net = require('net'); const crypto = require('crypto');
const { spawn, execSync, execFileSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'mdl'); const WSS = path.join(M, 'sandbox', 'wss');
const SRC_AGENT = path.join(M, '.claude', 'worktrees', 'model-directed', 'agent', 'src');
const CODE = path.join(HOME, 'code'); const AGENT = path.join(CODE, 'agent');
const PATCHES = path.join(CODE, 'logs', 'layers', 'patches');
const SERVER = path.join(HOME, 'server'); const WORLD = path.join(SERVER, 'terrarium');
const WORLDS = path.join(HOME, 'worlds'); const RUNS = path.join(HOME, 'runs');
const VAULT_SNAP = path.join(HOME, 'vault-snapshot'); const VAULT = path.join(HOME, 'vault');
const LOCK = path.join(HOME, 'mdl.lock'); const LEDGER = path.join(HOME, 'episodes.jsonl'); const MANIFEST = path.join(HOME, 'manifest.json');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const CFG = { MC_PORT: 25567, RCON_PORT: 25577, CORTEX_PORT: 3023, BOT: 'MindBot', START_TIME: 10000, GAME_TICKS: 15000, WALL_CAP_MIN: 14.5, GT_EVERY_MS: 10000 };
const SEEDS = { smoke: ['1201301', '1201302'], pilot: Array.from({ length: 4 }, (_, i) => String(1201311 + i)), collect: Array.from({ length: 12 }, (_, i) => String(1201321 + i)), eval: Array.from({ length: 10 }, (_, i) => String(1201341 + i)) };
// Live creature config keys carried into the sandbox (same filter as sp1.js); secrets and outward/training keys are never copied.
const KEEP = /^(MIND|STACK|SURVIVAL_MODE|MAKE_MODE|GATHER_MODE|OWN_LIFE|SURVIVAL_REACH|GATHER_RULE|EXPLORE|SURVIVAL_SERVICE|SURVIVAL_VIEW|MAKE_SERVICE|MAKE_VIEW|GATHER_VIEW|OBS_SCHEMA|ACT_STEP_UP|MAKE_FEASIBLE|TICK_INTERVAL_MS|MC_VERSION|MC_USERNAME|MC_AUTH|MC_HOST|EMBED_MODEL|LEARNED_LAYERS|UPPER_LAYERS|ACT_SCORING|DECISION_MODE)=/;
const FORCED = { DECISION_MODE: 'rules', VIEWER_PORT: '0', CONVERSE: 'off', NIGHTLY_DREAM: 'off', TEACHER: '', TEACHER_TRAIN: 'off', NIGHTLY_WRITE: '', DREAM_INTERVAL_MS: '0', MINDBOT_BORDER: 'hard', EMBED_MODEL: '' }; // EMBED_MODEL '': memory recall by words (TF-IDF) in every arm (no Ollama)
// Arms: identical except these keys (and, for D, the Survival adapter the sandbox service serves).
const ARMS = {
  H: { env: {}, survival: 'a0' }, // live-like hybrid (EXPLORE 0.2 from live, hand layers, fear flee), border hard: ENGINEERING baseline only
  A: { env: { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic' }, survival: 'a0' }, // model-directed atomic body, parent weights
  AP: { env: { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic', SURVIVAL_SAMPLE: 'on' }, survival: 'a0' }, // collection: A + Survival own-distribution sampling
  D: { env: { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic' }, survival: 'd1' }, // A body + the ONE dream candidate (only if gated GO)
};
const ADAPTER = { a0: 'survival-a0-empty.pt', d1: 'survival-mdl-d1.pt' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (t = Date.now()) => new Date(t).toISOString();
const say = (s) => { const l = `[mdl] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'mdl.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(`${f}.tmp`, JSON.stringify(x, null, 1)); fs.renameSync(`${f}.tmp`, f); };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function alive(pid) { try { process.kill(Number(pid), 0); return true; } catch (e) { return e.code === 'EPERM'; } }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { if (skip(e.name)) continue; const s = path.join(src, e.name); const d = path.join(dst, e.name); if (e.isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }
function treeHash(dir, skip = () => false) { const h = crypto.createHash('sha256'); const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (skip(e.name)) continue; const p = path.join(d, e.name); const r = `${rel}/${e.name}`; if (e.isDirectory()) walk(p, r); else { h.update(r); h.update(fs.readFileSync(p)); } } }; walk(dir, ''); return h.digest('hex'); }
function moveAside(p, dir, name) { if (fs.existsSync(p)) { fs.mkdirSync(dir, { recursive: true }); fs.renameSync(p, path.join(dir, name)); } }
function setProp(k, v) { const f = path.join(SERVER, 'server.properties'); const s = fs.readFileSync(f, 'utf8'); const re = new RegExp(`^${k}=.*$`, 'm'); fs.writeFileSync(f, re.test(s) ? s.replace(re, `${k}=${v}`) : `${s.trimEnd()}\n${k}=${v}\n`); }
function rconPassword() { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; }
const snapOf = (seed) => path.join(WORLDS, `mdl-${seed}`);
const noPyc = (n) => n === '__pycache__' || n === 'node_modules';

function takeLock(what) {
  const l = readJson(LOCK);
  if (l && alive(l.pid)) throw new Error(`mdl.lock held by pid ${l.pid} (${l.what}) since ${l.ts}`);
  if (l) say(`stale mdl.lock (pid ${l.pid} gone) taken over`);
  writeJson(LOCK, { pid: process.pid, what, ts: iso() });
}
function dropLock() { const l = readJson(LOCK); if (l && l.pid === process.pid) fs.rmSync(LOCK, { force: true }); }

async function startServer(logFile) {
  const { createRcon } = require(path.join(AGENT, 'src', 'brain', 'rcon'));
  const out = fs.openSync(logFile, 'a');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', out, out], windowsHide: true });
  const up = await waitFor(async () => /Done \(/.test(fs.readFileSync(logFile, 'utf8')) && portOpen(CFG.RCON_PORT), 300000);
  if (!up) { killTree(java.pid); throw new Error('server did not start in 5 minutes'); }
  return { java, rcon: serialRcon(createRcon({ port: CFG.RCON_PORT, password: rconPassword() })) };
}
// RCON replies are not matched to requests: every command goes through ONE queue (DEV 18:25Z: the observer's 'daytime' reply was
// read as the episode clock's 'gametime', ending d1 early). Exported for the fixture.
function serialRcon(r) { let q = Promise.resolve(); return { ...r, command: (c) => { const p = q.then(() => r.command(c)); q = p.catch(() => {}); return p; } }; }
async function stopServer(java, rcon) {
  if (rcon) { await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {}); }
  try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
  if (!(await waitFor(async () => java.exitCode !== null, 90000, 1000))) killTree(java.pid);
  await sleep(2000);
}
async function spawnOf(dir) { const nbt = require(path.join(M, 'agent', 'node_modules', 'prismarine-nbt')); const { parsed } = await nbt.parse(fs.readFileSync(path.join(dir, 'level.dat'))); const d = parsed.value.Data.value; return [d.SpawnX.value, d.SpawnZ.value]; }

async function setup() {
  for (const p of [CFG.MC_PORT, CFG.RCON_PORT, CFG.CORTEX_PORT]) if (await portOpen(p)) throw new Error(`port ${p} is busy`);
  fs.mkdirSync(HOME, { recursive: true });
  // 1. Agent copy: the exact whole-survival branch tree (committed), node_modules junction.
  const commit = execSync(`git -C "${path.dirname(path.dirname(SRC_AGENT))}" rev-parse HEAD`).toString().trim();
  const dirty = execSync(`git -C "${path.dirname(path.dirname(SRC_AGENT))}" status --porcelain agent/src`).toString().trim();
  if (dirty) throw new Error(`model-directed agent/src has uncommitted changes:\n${dirty}`);
  fs.rmSync(path.join(AGENT, 'src'), { recursive: true, force: true });
  copyDir(SRC_AGENT, path.join(AGENT, 'src'), noPyc);
  fs.copyFileSync(path.join(M, 'agent', 'package.json'), path.join(AGENT, 'package.json'));
  if (!fs.existsSync(path.join(AGENT, 'node_modules'))) execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  // 2. Service patches: exactly the files sandbox/wss served (gathera v5+a0, makea a0, survivala a0); sha-checked into the manifest.
  const wssPatches = path.join(WSS, 'code', 'logs', 'layers', 'patches'); fs.mkdirSync(PATCHES, { recursive: true });
  for (const f of fs.readdirSync(wssPatches)) if (f.endsWith('.pt') || f.endsWith('-current.json')) if (!fs.existsSync(path.join(PATCHES, f)) || f.endsWith('.json')) fs.copyFileSync(path.join(wssPatches, f), path.join(PATCHES, f));
  const serving = Object.fromEntries(['gathera', 'makea', 'survivala'].map((v) => [v, readJson(path.join(PATCHES, `${v}-current.json`))]));
  if (!serving.survivala || serving.survivala.adapter !== ADAPTER.a0) throw new Error('survivala pointer is not a0');
  // 3. Server dir (from sandbox/wss/server, without worlds/logs), own ports.
  if (!fs.existsSync(path.join(SERVER, 'server.jar'))) copyDir(path.join(WSS, 'server'), SERVER, (n) => ['terrarium', 'logs', 'world', 'crash-reports'].includes(n) || /\.bak$/.test(n) || /^(hs_err|replay)_pid/.test(n));
  setProp('server-port', CFG.MC_PORT); setProp('query.port', CFG.MC_PORT); setProp('rcon.port', CFG.RCON_PORT); setProp('difficulty', 'easy'); setProp('level-name', 'terrarium');
  setProp('motd', 'MindBot model-directed SANDBOX');
  // 4. Vault snapshot + nature: the copies sandbox/wss took (read-only; refreshed into VAULT before every episode).
  if (!fs.existsSync(VAULT_SNAP)) copyDir(path.join(WSS, 'vault-snapshot'), VAULT_SNAP);
  fs.copyFileSync(path.join(WSS, 'brain-map.live.json'), path.join(HOME, 'brain-map.live.json'));
  // 5. Env: the non-secret keys sandbox/wss recorded, with this home's ports and paths.
  const env = { ...readJson(path.join(WSS, 'manifest.json')).env, MC_PORT: String(CFG.MC_PORT), RCON_PORT: String(CFG.RCON_PORT), CORTEX_PORT: String(CFG.CORTEX_PORT), VAULT_PATH: VAULT, SERVER_DIR: SERVER, LEARNED_LAYERS: 'shadow' };
  const pat = Object.fromEntries(fs.readdirSync(PATCHES).filter((f) => f.endsWith('.pt')).map((f) => [f, sha(fs.readFileSync(path.join(PATCHES, f)))]));
  const prevWorlds = (readJson(MANIFEST) || {}).worlds;
  writeJson(MANIFEST, { ...(prevWorlds ? { worlds: prevWorlds } : {}), setup: iso(), agentCommit: commit, agentTreeSha: treeHash(path.join(AGENT, 'src'), noPyc), vaultSnapSha: treeHash(VAULT_SNAP),
    env, arms: ARMS, servingAtSetup: serving, patches: pat, cfg: CFG, seeds: SEEDS, jar: sha(fs.readFileSync(path.join(SERVER, 'server.jar'))).slice(0, 16) });
  say(`setup done: agent ${commit.slice(0, 8)} tree ${treeHash(path.join(AGENT, 'src'), noPyc).slice(0, 12)}`);
}

async function gen(groups) {
  for (const p of [CFG.MC_PORT, CFG.RCON_PORT]) if (await portOpen(p)) throw new Error(`port ${p} is busy`);
  const want = (groups ? groups.split(',') : Object.keys(SEEDS)).flatMap((g) => SEEDS[g]);
  const all = Object.values(SEEDS).flat().filter((s) => fs.existsSync(path.join(snapOf(s), 'center.json')) || want.includes(s));
  for (const seed of all) {
    if (fs.existsSync(path.join(snapOf(seed), 'center.json')) || !want.includes(seed)) continue;
    setProp('level-seed', seed); moveAside(WORLD, path.join(RUNS, `before-gen-${Date.now()}`), 'terrarium');
    const dir = path.join(RUNS, `gen-${seed}`); fs.mkdirSync(dir, { recursive: true });
    const { java, rcon } = await startServer(path.join(dir, 'server.log')); await sleep(15000); await stopServer(java, rcon);
    copyDir(WORLD, snapOf(seed), (n) => n === 'session.lock'); fs.rmSync(WORLD, { recursive: true, force: true });
    writeJson(path.join(snapOf(seed), 'center.json'), await spawnOf(snapOf(seed)));
    say(`world ${seed} generated, spawn ${JSON.stringify(readJson(path.join(snapOf(seed), 'center.json')))}`);
  }
  setProp('level-seed', '');
  const man = readJson(MANIFEST); man.worlds = Object.fromEntries(all.map((s) => [s, { sha: treeHash(snapOf(s), (n) => n === 'session.lock'), center: readJson(path.join(snapOf(s), 'center.json')) }]));
  writeJson(MANIFEST, man); say(`worlds: ${all.length} hashed into manifest`);
}

let service = null;
async function startService() {
  if (service && service.exitCode === null) return;
  if (await portOpen(CFG.CORTEX_PORT)) throw new Error(`port ${CFG.CORTEX_PORT} busy before the mdl service started`);
  const out = fs.openSync(path.join(HOME, 'service.log'), 'a');
  service = spawn(PY, [path.join(AGENT, 'src', 'cortex', 'layer_service.py'), '--port', String(CFG.CORTEX_PORT), '--layers', 'gather'], { cwd: path.join(AGENT, 'src', 'cortex'), stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1', HF_HUB_DISABLE_PROGRESS_BARS: '1' } });
  writeJson(path.join(HOME, 'service.pid.json'), { pid: service.pid, ts: iso() });
  if (!(await waitFor(async () => { try { const r = await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/health`); return r.ok; } catch (_) { return false; } }, 600000, 5000))) { killTree(service.pid); throw new Error('mdl model service did not come up in 10 minutes'); }
}
async function stopService() { if (service) { killTree(service.pid); service = null; await sleep(3000); } }
async function health() { return (await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/health`)).json(); }
async function pointSurvival(which) {
  const file = ADAPTER[which];
  if (!fs.existsSync(path.join(PATCHES, file))) throw new Error(`no adapter ${file} in the mdl patches dir`);
  fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), JSON.stringify({ adapter: file, version: which, ts: iso(), by: 'mdl', note: `model-directed sandbox arm survival=${which} (sandbox service only)` }, null, 1));
  const r = await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/reload`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await health();
  const got = h.patches && h.patches.survivala;
  return { file, fileSha: sha(fs.readFileSync(path.join(PATCHES, file))), reloadOk: r.ok, patch: got, patches: h.patches, ok: r.ok && String(got) === which };
}

async function runEpisode(ep, plan) {
  const man = readJson(MANIFEST);
  if (treeHash(path.join(AGENT, 'src'), noPyc) !== man.agentTreeSha) throw new Error('agent copy changed since setup');
  if (!man.worlds || !man.worlds[ep.seed]) throw new Error(`world ${ep.seed} not generated`);
  for (const p of [CFG.MC_PORT, CFG.RCON_PORT]) if (await portOpen(p)) throw new Error(`port ${p} busy`);
  const dir = path.join(RUNS, plan.name, ep.id); fs.mkdirSync(dir, { recursive: true });
  const logs = path.join(dir, 'logs'); fs.mkdirSync(logs, { recursive: true });
  moveAside(WORLD, dir, 'world-left-before'); copyDir(snapOf(ep.seed), WORLD, (n) => n === 'center.json');
  if (treeHash(WORLD, (n) => n === 'session.lock') !== treeHash(snapOf(ep.seed), (n) => n === 'session.lock' || n === 'center.json')) throw new Error('world copy differs from its snapshot');
  moveAside(VAULT, dir, 'vault-left-before'); copyDir(VAULT_SNAP, VAULT);
  const center = man.worlds[ep.seed].center;
  const bm = readJson(path.join(HOME, 'brain-map.live.json')); bm.nature = { ...(bm.nature || {}), fixedCenter: center };
  fs.writeFileSync(path.join(AGENT, 'brain-map.json'), JSON.stringify(bm, null, 2));
  const arm = ARMS[ep.arm]; if (!arm) throw new Error(`unknown arm ${ep.arm}`);
  if (arm.survival === 'd1' && !(plan.needFrozen && fs.existsSync(path.join(__dirname, plan.needFrozen)))) throw new Error('arm D only in a plan that needs a frozen eval file');
  const rec = { id: ep.id, plan: plan.name, split: plan.split, seed: ep.seed, arm: ep.arm, armEnv: arm.env, survival: arm.survival, dir: path.relative(M, dir), start: iso(), restarts: 0, errors: [], interventions: 0, center };
  let agent = null; let java = null; let rcon = null; let gtTimer = null;
  try {
    await startService();
    const sv = await pointSurvival(arm.survival); rec.servingStart = sv;
    if (!sv.ok) throw new Error(`service did not confirm survival=${arm.survival} (patch ${sv.patch})`);
    ({ java, rcon } = await startServer(path.join(dir, 'server.log')));
    for (const c of ['gamerule doWeatherCycle false', 'weather clear', 'gamerule doMobSpawning true', 'gamerule doDaylightCycle true', 'gamerule keepInventory false', 'difficulty easy', `time set ${CFG.START_TIME}`]) await rcon.command(c).catch((e) => rec.errors.push(`rcon ${c}: ${e.message}`));
    const env = {};
    for (const [k, v] of Object.entries(process.env)) if (!/^(SURVIVAL_|SURVIVE_|SHELTER_|NIGHTLY_|TEACHER|DECISION_|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|OWN_LIFE|UPPER_LAYERS|LEARNED_LAYERS|CORTEX_PORT|OBS_|ACT_|DREAM_|MINDBOT_|WRITE_)/.test(k)) env[k] = v;
    Object.assign(env, man.env, arm.env, { RCON_PASSWORD: rconPassword(), DECISION_LOG_DIR: logs });
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { const out = fs.openSync(agentLog, 'a'); agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', out, out], windowsHide: true }); rec.agentPids = [...(rec.agentPids || []), agent.pid]; };
    startAgent();
    if (!(await waitFor(async () => fs.existsSync(agentLog) && /\[tick\]|\[layers\]|Spawned/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start in 3 minutes');
    await sleep(5000);
    const q = async (c) => String(await rcon.command(c).catch((e) => `error ${e.message}`));
    rec.startState = { health: await q(`data get entity ${CFG.BOT} Health`), food: await q(`data get entity ${CFG.BOT} foodLevel`), pos: await q(`data get entity ${CFG.BOT} Pos`), inventory: await q(`data get entity ${CFG.BOT} Inventory`), spawnCenter: center };
    await rcon.command(`time set ${CFG.START_TIME}`).catch((e) => rec.errors.push(`rcon time: ${e.message}`));
    const gt = async () => { const r = String(await rcon.command('time query gametime').catch(() => '')); return /^The time is \d+/.test(r.trim()) ? Number(r.match(/(\d+)/)[1]) : NaN; };
    const g0 = await gt(); rec.playStart = iso();
    const gtf = path.join(dir, 'gt.jsonl');
    const num = (s) => { const m = String(s).match(/(-?\d+(?:\.\d+)?)[fd]?\s*$/); return m ? Number(m[1]) : null; };
    const pos = (s) => { const m = String(s).match(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
    const observe = async () => { try { const t = String(await rcon.command('time query daytime').catch(() => '')); if (!/^The time is \d+/.test(t.trim())) return; fs.appendFileSync(gtf, JSON.stringify({ ts: iso(), tod: num(t), health: num(await q(`data get entity ${CFG.BOT} Health`)), food: num(await q(`data get entity ${CFG.BOT} foodLevel`)), pos: pos(await q(`data get entity ${CFG.BOT} Pos`)) }) + '\n'); } catch (_) { /* observer gap */ } };
    await observe(); gtTimer = setInterval(observe, CFG.GT_EVERY_MS);
    say(`${plan.name} ${ep.id} (seed ${ep.seed}, arm ${ep.arm}, survival ${arm.survival}) playing ${CFG.GAME_TICKS} game ticks from ${CFG.START_TIME}`);
    const end = Date.now() + CFG.WALL_CAP_MIN * 60000; let g = g0; const w0 = Date.now();
    while (Date.now() < end) {
      await sleep(10000); if (agent.exitCode !== null) { rec.restarts += 1; rec.errors.push(`agent exited ${agent.exitCode} at ${iso()}`); await sleep(5000); startAgent(); }
      const gn = await gt(); if (!Number.isFinite(gn)) continue;
      if (gn - g0 > (Date.now() - w0) / 50 * 1.25 + 200) { rec.errors.push(`implausible gametime ${gn} (start ${g0}) ignored at ${iso()}`); continue; } // > 25 tps: not a real clock reading
      g = gn; if (Number.isFinite(g0) && g - g0 >= CFG.GAME_TICKS) break;
    }
    rec.gameTicks = Number.isFinite(g) && Number.isFinite(g0) ? g - g0 : null; rec.playEnd = iso();
    clearInterval(gtTimer); gtTimer = null; await observe();
    rec.endState = { inventory: await q(`data get entity ${CFG.BOT} Inventory`), pos: await q(`data get entity ${CFG.BOT} Pos`) };
    killTree(agent.pid); agent = null;
    rec.servingEnd = { patches: (await health()).patches };
  } catch (err) { rec.errors.push(err.message); say(`${ep.id} error: ${err.message}`); } finally {
    if (gtTimer) clearInterval(gtTimer);
    if (agent) killTree(agent.pid);
    if (java) await stopServer(java, rcon);
    moveAside(WORLD, dir, 'world-after'); moveAside(VAULT, dir, 'vault-after');
  }
  rec.end = iso();
  rec.status = rec.playStart && rec.gameTicks != null && rec.gameTicks >= 0.9 * CFG.GAME_TICKS && rec.restarts <= 1 && !rec.errors.some((e) => /did not|changed|busy|confirm|differs/.test(e)) ? 'ok' : 'failed';
  writeJson(path.join(dir, 'episode.json'), rec);
  return rec;
}

async function runPlan(planFile) {
  const plan = readJson(path.resolve(planFile)); if (!plan) throw new Error(`no plan ${planFile}`);
  if (plan.needFrozen && !fs.existsSync(path.join(__dirname, plan.needFrozen))) throw new Error(`plan ${plan.name} needs ${plan.needFrozen}`);
  takeLock(`run ${plan.name}`);
  try {
    const done = new Set(fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.plan === plan.name).map((r) => r.id) : []);
    for (const ep of plan.episodes) {
      if (done.has(ep.id)) continue; // resumable: never replays an attempted episode (failures stay in the ledger)
      if (fs.existsSync(path.join(HOME, 'STOP'))) { say('STOP file present: stopping before the next episode'); break; }
      const rec = await runEpisode(ep, plan);
      fs.appendFileSync(LEDGER, JSON.stringify({ plan: plan.name, id: rec.id, seed: rec.seed, arm: rec.arm, status: rec.status, start: rec.start, end: rec.end, errors: rec.errors }) + '\n');
      say(`${plan.name} ${rec.id}: ${rec.status} (${rec.gameTicks} game ticks, ${rec.restarts} restarts${rec.errors.length ? `, errors: ${rec.errors.join(' | ').slice(0, 200)}` : ''})`);
      if (plan.harmStop) { const v = require('./mdl_score').harmStop(plan); if (v.stop) { say(`HARM STOP: ${v.why}`); writeJson(path.join(HOME, `HARM-STOP-${plan.name}.json`), v); break; } }
    }
  } finally { await stopService(); dropLock(); }
  say(`plan ${plan.name} finished`);
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === '--setup') { takeLock('setup'); try { await setup(); } finally { dropLock(); } }
  else if (cmd === '--gen') { takeLock('gen'); try { await gen(arg); } finally { dropLock(); } }
  else if (cmd === '--run') await runPlan(arg);
  else if (cmd === '--status') { console.log(JSON.stringify({ lock: readJson(LOCK), ledger: fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').slice(-6) : [] }, null, 1)); }
  else console.log('usage: node mdl.js --setup | --gen [groups] | --run <plan.json> | --status');
}
if (require.main === module) main().catch((e) => { say(`FATAL ${e.stack || e.message}`); dropLock(); process.exit(1); });
module.exports = { serialRcon, CFG, SEEDS, ARMS, ADAPTER, HOME, RUNS, M };
