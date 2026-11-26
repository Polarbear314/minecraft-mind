// Plan v1.17 B: the frozen matched sandbox no-harm check of the sky-word correction (OBS_SKY off vs on).
// Design and rules: analysis/plan-v1/v117/SKY-CHECK-v117.md (frozen before any run). Sandbox only: its own server
// (port 25566), its own agent copy built from commit 748047c, its own logs/vault; never the live world, logs or vault.
//
//   node skyCheck.js prepare     build the agent copy, the vault snapshot and the 4 seed worlds; write manifest.json (once)
//   node skyCheck.js run-next    the next run in the frozen order (resumable; prints SKY {"done":n})
//   node skyCheck.js verdict     the frozen rule over all recorded runs (prints VERDICT {...}); writes verdict.json
// Execution is gated by the coordinator (after v1.15 closes, outside the dream window, no GPU job running).
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const SB = path.join(M, 'sandbox');
const SERVER = path.join(SB, 'server');
const HOME = path.join(SB, 'sky-v117');
const CODE = path.join(HOME, 'code'); // git archive of COMMIT: code/agent/src..., the agent writes code/logs
const AGENT = path.join(CODE, 'agent');
const VAULT_SNAP = path.join(HOME, 'vault-snapshot');
const VAULT = path.join(HOME, 'vault');
const EPIS = path.join(HOME, 'runs');
const MANIFEST = path.join(HOME, 'manifest.json');
const LEDGER = path.join(HOME, 'runs.jsonl');
const COMMIT = '748047c';
const SEEDS = ['1127101', '1127102', '1127103', '1127104'];
const ORDER = [['1127101', 'off'], ['1127101', 'on'], ['1127102', 'on'], ['1127102', 'off'], ['1127103', 'on'], ['1127103', 'off'], ['1127104', 'off'], ['1127104', 'on']];
const GAME_TICKS = 48000; const WALL_CAP_MIN = 60; const START_TIME = 1000;
const RCON_PORT = 25576; const BOT = 'MindBot';
const snapOf = (seed) => path.join(HOME, 'worlds', `sky-${seed}`);
// Behaviour keys copied from the live agent/.env at prepare (frozen in the manifest); everything that reaches outside
// the sandbox, writes weights or dreams is dropped or turned off; the same in both arms.
const KEEP = /^(MIND|STACK|SURVIVAL_MODE|MAKE_MODE|GATHER_MODE|OWN_LIFE|SURVIVAL_REACH|GATHER_RULE|EXPLORE|SURVIVAL_SERVICE|SURVIVAL_VIEW|MAKE_SERVICE|MAKE_VIEW|GATHER_VIEW|OBS_SCHEMA|ACT_STEP_UP|MAKE_FEASIBLE|TICK_INTERVAL_MS|MC_VERSION|MC_USERNAME|MC_AUTH|MC_HOST|EMBED_MODEL|LEARNED_LAYERS|UPPER_LAYERS)=/;
const FORCED = { DECISION_MODE: 'rules', VIEWER_PORT: '0', CONVERSE: 'off', NIGHTLY_DREAM: 'off', TEACHER: '', TEACHER_TRAIN: 'off', NIGHTLY_WRITE: '', DREAM_INTERVAL_MS: '0' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = () => new Date().toISOString();
const say = (s) => { const l = `[sky] ${stamp()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'sky.log'), l + '\n'); };
function copyDir(src, dst, skip = () => false) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (skip(e.name)) continue;
    const s = path.join(src, e.name); const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d);
  }
}
function treeHash(dir, skip = () => false) {
  const h = crypto.createHash('sha256');
  const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (skip(e.name)) continue; const p = path.join(d, e.name); const r = `${rel}/${e.name}`; if (e.isDirectory()) walk(p, r); else { h.update(r); h.update(fs.readFileSync(p)); } } };
  walk(dir, ''); return h.digest('hex');
}
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function rconPassword() { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; }
function setProp(k, v) { const f = path.join(SERVER, 'server.properties'); const s = fs.readFileSync(f, 'utf8'); const re = new RegExp(`^${k}=.*$`, 'm'); fs.writeFileSync(f, re.test(s) ? s.replace(re, `${k}=${v}`) : `${s.trimEnd()}\n${k}=${v}\n`); }
function moveAside(p, dir, name) { if (fs.existsSync(p)) { fs.mkdirSync(dir, { recursive: true }); fs.renameSync(p, path.join(dir, name)); } }
async function startServer(logFile) {
  const { createRcon } = require(path.join(AGENT, 'src', 'brain', 'rcon'));
  const out = fs.openSync(logFile, 'a');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', out, out], windowsHide: true });
  const up = await waitFor(async () => /Done \(/.test(fs.readFileSync(logFile, 'utf8')) && portOpen(RCON_PORT), 300000);
  if (!up) { killTree(java.pid); throw new Error('server did not start in 5 minutes'); }
  return { java, rcon: createRcon({ port: RCON_PORT, password: rconPassword() }) };
}
async function stopServer(java, rcon) {
  if (rcon) { await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {}); }
  try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
  if (!(await waitFor(async () => java.exitCode !== null, 90000, 1000))) killTree(java.pid);
  await sleep(2000);
}
async function spawnOf(dir) {
  const nbt = require(path.join(M, 'agent', 'node_modules', 'prismarine-nbt'));
  const { parsed } = await nbt.parse(fs.readFileSync(path.join(dir, 'level.dat')));
  const d = parsed.value.Data.value; return [d.SpawnX.value, d.SpawnZ.value];
}

// ---------------------------------------------------------------- prepare (once; frozen)
async function prepare() {
  if (fs.existsSync(MANIFEST)) throw new Error('manifest.json exists: the check is frozen (prepare runs once)');
  if (await portOpen(25566)) throw new Error('something already serves the sandbox port 25566');
  fs.mkdirSync(HOME, { recursive: true });
  // 1. The agent at COMMIT (git archive: exact tracked files), node_modules by junction, the live brain-map (nature).
  if (!fs.existsSync(AGENT)) {
    fs.mkdirSync(CODE, { recursive: true });
    execSync(`git -C "${M}" archive ${COMMIT} agent/src agent/package.json | tar --force-local -x -C "${CODE}"`, { shell: 'bash' });
    execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
    fs.copyFileSync(path.join(M, 'agent', 'brain-map.json'), path.join(HOME, 'brain-map.live.json'));
  }
  // 2. The sandbox .env: the live behaviour keys + forced sandbox settings (no secrets copied; RCON from the sandbox server).
  const live = fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').split(/\r?\n/).filter((l) => KEEP.test(l));
  const env = Object.fromEntries(live.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
  Object.assign(env, FORCED, { MC_PORT: '25566', RCON_PORT: String(RCON_PORT), VAULT_PATH: VAULT, SERVER_DIR: SERVER });
  // 3. The vault snapshot (the live creature's vault now; copied fresh into VAULT before every run).
  if (!fs.existsSync(VAULT_SNAP)) {
    const v = (fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').match(/^VAULT_PATH=(.*)$/m) || [])[1];
    copyDir(v.trim(), VAULT_SNAP, (n) => n === '.obsidian' || n === '.trash');
  }
  // 4. The seed worlds (generated once, snapshotted; both arms of a seed start from the same files).
  const world = path.join(SERVER, 'terrarium');
  moveAside(world, path.join(EPIS, `before-prepare-${Date.now()}`), 'terrarium');
  for (const seed of SEEDS) {
    if (!fs.existsSync(snapOf(seed))) {
      setProp('level-seed', seed);
      const dir = path.join(EPIS, `gen-${seed}`); fs.mkdirSync(dir, { recursive: true });
      const { java, rcon } = await startServer(path.join(dir, 'server.log'));
      await sleep(20000);
      await stopServer(java, rcon);
      copyDir(world, snapOf(seed));
      moveAside(world, dir, 'world-generated');
      fs.writeFileSync(path.join(snapOf(seed), 'center.json'), JSON.stringify(await spawnOf(snapOf(seed))));
      say(`world ${seed} generated, centre ${fs.readFileSync(path.join(snapOf(seed), 'center.json'), 'utf8')}`);
    }
  }
  setProp('level-seed', '');
  const serving = Object.fromEntries(fs.readdirSync(path.join(M, 'logs', 'layers', 'patches')).filter((f) => /-current\.json$/.test(f)).map((f) => [f, JSON.parse(fs.readFileSync(path.join(M, 'logs', 'layers', 'patches', f), 'utf8'))]));
  const man = {
    frozen: stamp(), design: 'analysis/plan-v1/v117/SKY-CHECK-v117.md', commit: COMMIT,
    commitFull: execSync(`git -C "${M}" rev-parse ${COMMIT}`).toString().trim(),
    agentTreeSha: treeHash(path.join(AGENT, 'src'), (n) => n === '__pycache__'),
    vaultSnapSha: treeHash(VAULT_SNAP), brainMapSha: crypto.createHash('sha256').update(fs.readFileSync(path.join(HOME, 'brain-map.live.json'))).digest('hex'),
    worlds: Object.fromEntries(SEEDS.map((s) => [s, { sha: treeHash(snapOf(s), (n) => n === 'session.lock'), center: JSON.parse(fs.readFileSync(path.join(snapOf(s), 'center.json'), 'utf8')) }])),
    env, arms: { off: { OBS_SKY: 'off' }, on: { OBS_SKY: 'on' } }, order: ORDER, gameTicks: GAME_TICKS, wallCapMin: WALL_CAP_MIN, startTime: START_TIME,
    servingAtFreeze: serving, rescues: 'none in either arm (no intervention of any kind during a run)',
    server: { dir: SERVER, jar: crypto.createHash('sha256').update(fs.readFileSync(path.join(SERVER, 'server.jar'))).digest('hex').slice(0, 16) },
  };
  fs.writeFileSync(MANIFEST, JSON.stringify(man, null, 1));
  say(`frozen: manifest.json (agent ${man.agentTreeSha.slice(0, 12)}, vault ${man.vaultSnapSha.slice(0, 12)}, worlds ${SEEDS.map((s) => man.worlds[s].sha.slice(0, 8)).join(' ')})`);
}

// ---------------------------------------------------------------- one run
function ledger() { return fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; }
async function runNext() {
  const man = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const done = ledger();
  if (done.length >= ORDER.length) { console.log(`SKY ${JSON.stringify({ done: done.length })}`); return; }
  // Integrity: the frozen inputs are unchanged.
  if (treeHash(path.join(AGENT, 'src'), (n) => n === '__pycache__') !== man.agentTreeSha) throw new Error('agent copy changed since the freeze');
  const n = done.length + 1; const [seed, arm] = ORDER[n - 1];
  if (await portOpen(25566)) throw new Error('the sandbox port is busy');
  const dir = path.join(EPIS, `${String(n).padStart(2, '0')}-${seed}-${arm}`); fs.mkdirSync(dir, { recursive: true });
  const world = path.join(SERVER, 'terrarium');
  moveAside(world, dir, 'world-left-before'); copyDir(snapOf(seed), world);
  moveAside(VAULT, dir, 'vault-left-before'); copyDir(VAULT_SNAP, VAULT);
  const center = man.worlds[seed].center;
  const bm = JSON.parse(fs.readFileSync(path.join(HOME, 'brain-map.live.json'), 'utf8'));
  bm.nature = { ...(bm.nature || {}), fixedCenter: center };
  fs.writeFileSync(path.join(AGENT, 'brain-map.json'), JSON.stringify(bm, null, 2));
  const rec = { n, seed, arm, dir: path.relative(M, dir), start: stamp(), restarts: 0, errors: [], interventions: 0 };
  let agent = null; let java = null; let rcon = null;
  try {
    ({ java, rcon } = await startServer(path.join(dir, 'server.log')));
    for (const c of ['gamerule doWeatherCycle false', 'weather clear', `time set ${START_TIME}`]) await rcon.command(c).catch((e) => rec.errors.push(`rcon ${c}: ${e.message}`));
    const env = {};
    for (const [k, v] of Object.entries(process.env)) if (!/^(SURVIVAL_|NIGHTLY_|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|OWN_LIFE|UPPER_LAYERS|LEARNED_LAYERS|CORTEX_PORT|OBS_|ACT_|DREAM_|MINDBOT_ROOT|WRITE_)/.test(k)) env[k] = v;
    Object.assign(env, man.env, man.arms[arm], { RCON_PASSWORD: rconPassword() });
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { const out = fs.openSync(agentLog, 'a'); agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', out, out], windowsHide: true }); };
    startAgent();
    if (!(await waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start ticking in 3 minutes');
    const [x, z] = center;
    const spread = String(await rcon.command(`spreadplayers ${x} ${z} 0 10 false ${BOT}`).catch((e) => `error ${e.message}`));
    if (!/^Spread/i.test(spread.trim())) rec.errors.push(`spreadplayers failed: ${spread.slice(0, 100)}`);
    await rcon.command(`time set ${START_TIME}`).catch((e) => rec.errors.push(`rcon time: ${e.message}`));
    const gt = async () => Number((String(await rcon.command('time query gametime').catch(() => '')).match(/(\d+)/) || [])[1]);
    const g0 = await gt();
    rec.playStart = stamp(); rec.center = center;
    say(`run ${n} (seed ${seed}, OBS_SKY ${arm}) playing ${GAME_TICKS} game ticks (cap ${WALL_CAP_MIN} min)`);
    const end = Date.now() + WALL_CAP_MIN * 60000; let g = g0;
    while (Date.now() < end) {
      await sleep(10000);
      if (agent.exitCode !== null) { rec.restarts += 1; await sleep(5000); startAgent(); }
      g = await gt(); if (Number.isFinite(g) && Number.isFinite(g0) && g - g0 >= GAME_TICKS) break;
    }
    rec.gameTicks = Number.isFinite(g) && Number.isFinite(g0) ? g - g0 : null;
    rec.playEnd = stamp();
    killTree(agent.pid); agent = null;
  } catch (err) {
    rec.errors.push(err.message); say(`run ${n} error: ${err.message}`);
  } finally {
    if (agent) killTree(agent.pid);
    if (java) await stopServer(java, rcon);
    moveAside(world, dir, 'world-after');
    moveAside(VAULT, dir, 'vault-after');
  }
  rec.end = stamp();
  rec.m = measure(rec);
  fs.appendFileSync(LEDGER, JSON.stringify(rec) + '\n'); // every run stays in the primary ledger, failed or not
  say(`run ${n} recorded: ${JSON.stringify({ seed, arm, gameTicks: rec.gameTicks, restarts: rec.restarts, errors: rec.errors.length, ...rec.m && { aliveH: rec.m.aliveH, deaths: rec.m.deaths, stalls: rec.m.stalls, traps: rec.m.traps } })}`);
  console.log(`SKY ${JSON.stringify({ done: n })}`);
}

// ---------------------------------------------------------------- measures (frozen in SKY-CHECK-v117.md)
function readTicks(a, b) {
  const dir = path.join(CODE, 'logs'); const out = [];
  if (!a || !b || !fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => /^ticks-.*\.jsonl$/.test(x)).sort()) for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) { if (!l) continue; try { const t = JSON.parse(l); if (t.ts >= a && t.ts <= b && t.action) out.push(t); } catch (_) { /* partial */ } }
  return out.sort((x, y) => (x.ts < y.ts ? -1 : 1));
}
function readQuestions(a, b) {
  const dir = path.join(CODE, 'logs'); const out = [];
  if (!a || !b || !fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => /^questions-.*\.jsonl$/.test(x)).sort()) for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) { if (!l) continue; try { const q = JSON.parse(l); if (q.ts >= a && q.ts <= b) out.push(q); } catch (_) { /* partial */ } }
  return out;
}
const hd = (p, q) => (p && q ? Math.hypot(p.x - q.x, p.z - q.z) : 0);
const isDay = (t) => (t.tod == null ? t.isDay !== false : t.tod < 11500 || t.tod >= 23000);
const WOOD = /(_log|_planks|_wood)\b/;
function measureTicks(ts, deathCount = null) {
  const T = ts.map((t) => Date.parse(t.ts)); const N = ts.length;
  let aliveMs = 0; let dayMs = 0; let deaths = 0; const brk = new Array(N).fill(false);
  for (let k = 1; k < N; k++) {
    const p = ts[k - 1]; const c = ts[k]; const dt = T[k] - T[k - 1];
    const died = p.health != null && c.health != null && p.health <= 6 && c.health === 20;
    if (died) deaths += 1;
    if (died || dt > 30e3 || (p.pos && c.pos && Math.hypot(p.pos.x - c.pos.x, p.pos.y - c.pos.y, p.pos.z - c.pos.z) > 20)) { brk[k] = true; continue; }
    if (c.health == null || c.health > 0) { aliveMs += dt; if (isDay(c)) dayMs += dt; }
  }
  // Sustained trap (v1.15 measure_audit definition): a stationary spell (3-block horizontal box anchored at its first
  // tick, broken by a gap > 30 s, death or jump > 20) >= 15 min with >= 5 min of daytime in it. Counted once per spell.
  // Stall alert (sandbox scale of stall_watch STALL, frozen): >= 20 min within 6 blocks x/z of the spell's first tick,
  // inventory string unchanged, >= 10 min of it daylight. Counted once per spell.
  const trapEv = []; trapEv.check = (len, day) => len >= 15 * 60e3 && day >= 5 * 60e3;
  const stallEv = []; stallEv.check = (len, day) => len >= 20 * 60e3 && day >= 10 * 60e3;
  const run =(radius, inv, ev) => { let s = 0; let day = 0; let counted = false;
    for (let k = 1; k <= N; k++) {
      const end = k === N || brk[k] || !ts[k].pos || !ts[s].pos || hd(ts[s].pos, ts[k].pos) > radius || (inv && String(ts[k].inv) !== String(ts[s].inv));
      if (!end) { if (isDay(ts[k])) day += T[k] - T[k - 1]; if (!counted && ev.check(T[k] - T[s], day)) { ev.push(ts[s].ts); counted = true; } } else { s = k; day = 0; counted = false; }
    }
    return ev.length; };
  const nTraps = run(3, false, trapEv); const nStalls = run(6, true, stallEv);
  const a = (t) => t.action || {}; const sky = (t) => !!(t.aff && t.aff.sky);
  let exits = 0; let covered = 0; let open = 0;
  for (let k = 0; k < N; k++) { // unaided exit: >= 60 s observed under cover, then >= 60 s observed under real sky (no rescue exists here)
    const dt = k ? Math.min(T[k] - T[k - 1], 30e3) : 0;
    if (sky(ts[k])) { open += dt; if (covered >= 60e3 && open >= 60e3) { exits += 1; covered = 0; } } else { if (open >= 60e3) covered = 0; covered += dt; open = 0; }
  }
  const woodPick = ts.filter((t, k) => k && WOOD.test(String(t.inv)) && !WOOD.test(String(ts[k - 1].inv))).length;
  const foodUp = ts.filter((t, k) => k && (t.foodCarried || 0) > (ts[k - 1].foodCarried || 0)).length;
  const r = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
  return {
    ticks: N, aliveH: r(aliveMs / 3600e3), dayAliveH: r(dayMs / 3600e3), deaths: deathCount == null ? deaths : deathCount, deathsFromHealth: deaths, stalls: nStalls, traps: nTraps,
    realSkyShare: N ? r(ts.filter(sky).length / N) : null, daylightSkyShare: N ? r(ts.filter((t) => sky(t) && isDay(t)).length / N) : null,
    coveredDigTicks: ts.filter((t) => !sky(t) && a(t).type === 'dig').length, coveredDigBelow: ts.filter((t) => !sky(t) && a(t).type === 'dig' && a(t).at === 'below').length,
    foodPickups: foodUp, ateOk: ts.filter((t) => a(t).type === 'eat' && t.result && t.result.ok).length, woodNewlyCarried: woodPick, woodCarriedShare: N ? r(ts.filter((t) => WOOD.test(String(t.inv))).length / N) : null,
    makeOpportunityTicks: ts.filter((t) => ((a(t).shadow || {}).make || {}).pick && a(t).shadow.make.pick !== 'nothing').length,
    makeExecuted: ts.filter((t) => a(t).layer === 'make').length, makeOk: ts.filter((t) => a(t).layer === 'make' && t.result && t.result.ok).length,
    unaidedExits: exits,
    modelActed: N ? r(ts.filter((t) => a(t).learned).length / N) : null, handActed: N ? r(ts.filter((t) => !a(t).learned).length / N) : null,
  };
}
function measure(rec) {
  const ts = readTicks(rec.playStart, rec.playEnd || rec.end);
  let deaths = null; try { deaths = (fs.readFileSync(path.join(M, rec.dir, 'agent.log'), 'utf8').match(/\[mind\] Died\./g) || []).length; } catch (_) { /* none */ }
  const m = measureTicks(ts, deaths);
  // Words actually shown: the corrected phrase may appear only in the "on" arm; the old wrong phrase under cover only in "off".
  const qs = readQuestions(rec.playStart, rec.playEnd || rec.end);
  m.questions = qs.length;
  m.saidCoveredHigherUp = qs.filter((q) => /covered higher up/.test(q.situation || '')).length;
  m.saidOpenSky = qs.filter((q) => /Open sky above/.test(q.situation || '')).length;
  return m;
}

// ---------------------------------------------------------------- verdict (frozen rule)
function verdictOf(runs) {
  const why = [];
  const byArm = { off: runs.filter((r) => r.arm === 'off'), on: runs.filter((r) => r.arm === 'on') };
  const sum = (xs, k) => xs.reduce((s, r) => s + ((r.m && r.m[k]) || 0), 0);
  const pool = Object.fromEntries(Object.entries(byArm).map(([k, xs]) => [k, { runs: xs.length, aliveH: sum(xs, 'aliveH'), deaths: sum(xs, 'deaths'), stalls: sum(xs, 'stalls'), traps: sum(xs, 'traps'),
    realSkyShare: xs.length ? sum(xs, 'realSkyShare') / xs.length : null, coveredDigBelow: sum(xs, 'coveredDigBelow'), foodPickups: sum(xs, 'foodPickups'), ateOk: sum(xs, 'ateOk'), woodNewlyCarried: sum(xs, 'woodNewlyCarried'),
    makeOpportunityTicks: sum(xs, 'makeOpportunityTicks'), makeExecuted: sum(xs, 'makeExecuted'), makeOk: sum(xs, 'makeOk'), unaidedExits: sum(xs, 'unaidedExits'), restarts: xs.reduce((s, r) => s + r.restarts, 0), errors: xs.reduce((s, r) => s + r.errors.length, 0) }]));
  if (runs.length < ORDER.length) why.push(`${runs.length} of ${ORDER.length} runs recorded`);
  for (const r of runs) {
    if (!r.m || r.m.aliveH < 0.5) why.push(`run ${r.n}: under 30 observed alive minutes (${r.m ? r.m.aliveH : 'no measure'} h)`);
    if (r.gameTicks == null || r.gameTicks < 0.8 * GAME_TICKS) why.push(`run ${r.n}: ${r.gameTicks} game ticks (< 80 % of 2 days)`);
    if (r.arm === 'off' && r.m && r.m.saidCoveredHigherUp > 0) why.push(`run ${r.n}: the off arm showed the corrected words (tooling)`);
  }
  const onCovered = byArm.on.reduce((s, r) => s + ((r.m && r.m.saidCoveredHigherUp) || 0), 0);
  const onCoveredTicks = byArm.on.reduce((s, r) => s + ((r.m && r.m.ticks) ? Math.round(r.m.ticks * (1 - (r.m.realSkyShare || 0))) : 0), 0);
  if (onCoveredTicks > 100 && onCovered === 0) why.push('the on arm never showed the corrected words although it spent time under cover (tooling)');
  for (const k of ['off', 'on']) if (pool[k].aliveH < 2.0) why.push(`${k} arm: ${pool[k].aliveH.toFixed(2)} alive hours (< 2.0)`);
  const rate = (p, n) => (p.aliveH > 0 ? n / p.aliveH : null);
  const g1 = { off: rate(pool.off, pool.off.deaths + pool.off.stalls), on: rate(pool.on, pool.on.deaths + pool.on.stalls) };
  const g2 = { off: rate(pool.off, pool.off.traps), on: rate(pool.on, pool.on.traps) };
  const guards = { deathsPlusStalls: g1.off != null && g1.on != null ? g1.on <= 1.2 * g1.off : null, traps: g2.off != null && g2.on != null ? g2.on <= g2.off : null };
  const seeds = SEEDS.map((s) => { const o = runs.find((r) => r.seed === s && r.arm === 'off'); const n = runs.find((r) => r.seed === s && r.arm === 'on'); const f = (r, k) => (r && r.m ? r.m[k] : null);
    return { seed: s, off: o ? { aliveH: f(o, 'aliveH'), deaths: f(o, 'deaths'), stalls: f(o, 'stalls'), traps: f(o, 'traps'), sky: f(o, 'realSkyShare') } : null, on: n ? { aliveH: f(n, 'aliveH'), deaths: f(n, 'deaths'), stalls: f(n, 'stalls'), traps: f(n, 'traps'), sky: f(n, 'realSkyShare') } : null }; });
  // Uncertainty (reported, not gated): conditional binomial 95 % interval for the on/off rate ratio of deaths+stalls.
  const ratioCI = (() => { const x = pool.on.deaths + pool.on.stalls; const y = pool.off.deaths + pool.off.stalls; const n = x + y; if (!n || !pool.on.aliveH || !pool.off.aliveH) return null;
    const cp = (k, nn, q) => { let lo = 0; let hi = 1; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; let c = 0; for (let j = 0; j <= k; j++) c += Math.exp(lnC(nn, j) + j * Math.log(mid) + (nn - j) * Math.log(1 - mid)); if (c > q) lo = mid; else hi = mid; } return (lo + hi) / 2; };
    const lnC = (nn, k) => lnF(nn) - lnF(k) - lnF(nn - k); const lnF = (k) => { let s = 0; for (let i = 2; i <= k; i++) s += Math.log(i); return s; };
    const pLo = x === 0 ? 0 : 1 - cp(n - x, n, 0.975); const pHi = x === n ? 1 : cp(x, n, 0.025);
    const e = pool.off.aliveH / pool.on.aliveH; const toR = (p) => (p >= 1 ? Infinity : (p / (1 - p)) * e);
    return { events: [x, y], ratio95: [toR(pLo), toR(pHi)] }; })();
  let verdict;
  if (why.length) verdict = 'INCONCLUSIVE';
  else if (guards.deathsPlusStalls === true && guards.traps === true) verdict = 'PASS';
  else if (guards.deathsPlusStalls === false || guards.traps === false) verdict = 'FAIL';
  else { verdict = 'INCONCLUSIVE'; why.push('a guard is undefined (no alive exposure)'); }
  return { verdict, why, guards, rates: { deathsPlusStallsPerH: g1, trapsPerH: g2 }, pool, seeds, ratioCI, note: 'a small safety screen, not proof of equivalence and not learning' };
}

if (require.main === module) {
  const cmd = process.argv[2];
  (async () => {
    if (cmd === 'prepare') return prepare();
    if (cmd === 'run-next') return runNext();
    if (cmd === 'verdict') { const v = verdictOf(ledger()); fs.writeFileSync(path.join(HOME, 'verdict.json'), JSON.stringify(v, null, 1)); console.log(`VERDICT ${JSON.stringify({ verdict: v.verdict, why: v.why, guards: v.guards, rates: v.rates })}`); return null; }
    if (cmd === 'check-words') { // smoke of the measures on a recorded window (no run)
      console.log(JSON.stringify(measure({ dir: process.argv[3], playStart: process.argv[4], playEnd: process.argv[5] }))); return null;
    }
    console.log('usage: node skyCheck.js prepare|run-next|verdict'); return null;
  })().catch((e) => { say(`failed: ${e.stack || e.message}`); process.exitCode = 1; });
}
module.exports = { measureTicks, verdictOf, ORDER, SEEDS, GAME_TICKS };
