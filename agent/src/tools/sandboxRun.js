// The sandbox trial (docs/sandbox-plan-2026-11-22.md): does the learned Survival play better than the
// hand-written layers, in a COPY of the world? Run from the main checkout:
//
//   node src/tools/sandboxRun.js --setup                 copy server, world snapshot, agent, vault, .env into sandbox/
//   node src/tools/sandboxRun.js --smoke                 one 4-minute episode per arm (not counted)
//   node src/tools/sandboxRun.js --run [--restore-real]  the counted episodes (H L L H x 4, 25 min each)
//   node src/tools/sandboxRun.js --report                per-arm results, intervals, the pre-registered verdict
//
// Add --v2 to smoke/run/report for trial v2 (docs/sandbox-plan-v2-2026-11-22.md): the same snapshot, but the
// creature is moved to the surface by its bed in the morning (pigs and cows in reach), 20-minute episodes, and
// the primary measure counts every tick after the first death as an empty food bar (a respawn refills the
// bar, which made v1's primary measure reward dying). v2 writes its own episodes-v2.jsonl and report-v2.md.
//
// Nothing here touches the real world, logs or vault: the sandbox bot runs from sandbox/agent (its own
// logs/ and vault copy), on its own server (port 25566, RCON 25576), restored from the snapshot each episode.
// The world after each episode is kept in its episode folder (nothing is deleted).
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn, execSync } = require('child_process');
const { createRcon } = require('../brain/rcon');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SB = path.join(ROOT, 'sandbox');
const SERVER = path.join(SB, 'server');
const SNAP = path.join(SB, 'snapshot', 'terrarium');
const AGENT = path.join(SB, 'agent');
const EPISODES = path.join(SB, 'episodes');
// --v3 (docs/sandbox-plan-v3-2026-11-22.md): v2's start and measures; arm L becomes the split handover
// (learned Survival by day, the hand-written Shelter and Forage from dusk to dawn), 24 episodes.
// --v4 (docs/sandbox-plan-v4-2026-11-23.md): v3's arms, plus SURVIVAL_REACH=border in L (the learned layer is
// offered only prey and food drops the body can reach inside the border, as the hand-written hunt already is).
// --v4b (docs/sandbox-plan-v4b-2026-11-23.md): v4 exactly, rerun after three fixes to the hand-written night that
// both arms share (no digging down beside water; only solid full blocks count as walls; no deeper digging in an
// unroofable shaft). Arms, start, size and rules are v4's; only the tag and files differ.
const V4B = process.argv.includes('--v4b');
const V4 = V4B || process.argv.includes('--v4');
const V3 = V4 || process.argv.includes('--v3');
// --whole (docs/whole-agent-mission-progress.md, staged comparison W1): v2's start and primary measure, three arms:
//   B = the hand-written layers and the vault's plans (both model layers in shadow), U = the same with Survival and
//   Gather acting on UNEDITED weights, L = the same with the LEARNED weights acting (Survival r8replay, Gather's
//   learned patch, fixed for the trial). U and L share every setting but the weights. 12 episodes BULLUB x 2.
const WHOLE = process.argv.includes('--whole') || process.argv.includes('--w2') || process.argv.includes('--w3') || process.argv.includes('--x1');
// --w2 (three-layer redesign, milestone 1, docs/whole-agent-mission-progress.md): the Gather loop alone. Survival in
// shadow in every arm (attribution: one learned layer at a time); B = Gather in shadow, U = Gather acting on the
// unedited open base (view gatheru), L = Gather acting through its experience-trained adapter (view gathera).
const W3 = process.argv.includes('--w3');
// --x1 (specialist isolation X1-S, pre-declared 08:38 UTC 11-24; exploratory): every arm talks to the sandbox-only
// proxy agent/src/cortex/x1_proxy.py on port 3011 (CORTEX_PORT), which answers the Gather views x1safe / x1sel with
// the frozen specialists and forwards everything else to the live service. B = Gather shadow (x1sel), U = SAFE (v5)
// acting, L = the learned combination acting. Report: W2's (L - U is the exploratory primary C - S).
const X1S = process.argv.includes('--x1');
// --w3 (three-layer redesign, milestone 2, pre-declared 04:35 UTC): the Survival layer on the open Qwen3-1.7B. Gather in
// shadow in every arm; B = Survival in shadow, U = Survival acting on the unedited base (view gatheru),
// L = Survival acting through its experience-trained adapter S-a1 (view survivala). Uses W2's measures and report.
const W2 = process.argv.includes('--w2') || W3 || X1S;
const V2 = WHOLE || V3 || process.argv.includes('--v2');
const TAG = X1S ? 'x1s' : W3 ? 'w3' : W2 ? 'w2' : WHOLE ? 'whole' : V4B ? 'v4b' : V4 ? 'v4' : V3 ? 'v3' : 'v2';
const LOG = path.join(SB, X1S ? 'episodes-x1s.jsonl' : W3 ? 'episodes-w3.jsonl' : W2 ? 'episodes-w2.jsonl' : WHOLE ? 'episodes-whole.jsonl' : V4B ? 'episodes-v4b.jsonl' : V4 ? 'episodes-v4.jsonl' : V3 ? 'episodes-v3.jsonl' : V2 ? 'episodes-v2.jsonl' : 'episodes.jsonl');
const PORT = 25566;
const RCON_PORT = 25576;
const START_TIME = process.argv.includes('--time') ? Number(process.argv[process.argv.indexOf('--time') + 1]) : (V2 ? 1000 : 11000); // --time: smoke tests only
const START_POS = V2 ? '-157.6 71 634.4' : null; // v2: the grass by its bed, where pigs and cows graze (seen in v1 episode 1)
const BOT = 'MindBot';
const COMMON = { STACK: 'three', MIND: 'layers', GATHER_RULE: 'off', SURVIVAL_SCORING: 'act', SURVIVAL_NIGHT: 'hand', SURVIVAL_REACH: 'border' };
const WHOLE_ARMS = {
  B: { ...COMMON, SURVIVAL_MODE: 'shadow', GATHER_MODE: 'shadow' },
  U: { ...COMMON, SURVIVAL_MODE: 'on', SURVIVAL_VIEW: 'sandboxu', GATHER_MODE: 'on', GATHER_VIEW: 'gatheru' },
  L: { ...COMMON, SURVIVAL_MODE: 'on', SURVIVAL_VIEW: 'sandbox', GATHER_MODE: 'on', GATHER_VIEW: 'gatherl' },
};
const W2_ARMS = {
  B: { ...COMMON, SURVIVAL_MODE: 'shadow', GATHER_MODE: 'shadow' },
  U: { ...COMMON, SURVIVAL_MODE: 'shadow', GATHER_MODE: 'on', GATHER_VIEW: 'gatheru' },
  L: { ...COMMON, SURVIVAL_MODE: 'shadow', GATHER_MODE: 'on', GATHER_VIEW: (process.argv.includes('--l-view') ? process.argv[process.argv.indexOf('--l-view') + 1] : 'gathera') }, // --l-view: which learned Gather (rule at 00:58 UTC)
};
const W3_ARMS = {
  B: { ...COMMON, SURVIVAL_MODE: 'shadow', GATHER_MODE: 'shadow', SURVIVAL_SERVICE: 'gather', SURVIVAL_VIEW: 'gatheru' },
  U: { ...COMMON, SURVIVAL_MODE: 'on', GATHER_MODE: 'shadow', SURVIVAL_SERVICE: 'gather', SURVIVAL_VIEW: 'gatheru' },
  L: { ...COMMON, SURVIVAL_MODE: 'on', GATHER_MODE: 'shadow', SURVIVAL_SERVICE: 'gather', SURVIVAL_VIEW: 'survivala' },
};
const X1S_ARMS = {
  B: { ...COMMON, CORTEX_PORT: '3011', SURVIVAL_MODE: 'shadow', GATHER_MODE: 'shadow', GATHER_VIEW: 'x1sel' },
  U: { ...COMMON, CORTEX_PORT: '3011', SURVIVAL_MODE: 'shadow', GATHER_MODE: 'on', GATHER_VIEW: 'x1safe' },
  L: { ...COMMON, CORTEX_PORT: '3011', SURVIVAL_MODE: 'shadow', GATHER_MODE: 'on', GATHER_VIEW: 'x1sel' },
};
const ARMS = X1S ? X1S_ARMS : W3 ? W3_ARMS : W2 ? W2_ARMS : WHOLE ? WHOLE_ARMS : {
  H: { SURVIVAL_MODE: 'shadow' },
  L: { SURVIVAL_MODE: 'on', SURVIVAL_VIEW: 'sandbox', SURVIVAL_SCORING: 'act', ...(V3 ? { SURVIVAL_NIGHT: 'hand' } : {}), ...(V4 ? { SURVIVAL_REACH: 'border' } : {}) },
};
const ORDER = (W2 ? 'BULLUBBUL' : WHOLE ? 'BULLUB'.repeat(2) : V3 ? 'HLLH'.repeat(6) : 'HLLHHLLHHLLHHLLH').split('');
const has = (f) => process.argv.includes(`--${f}`);
const arg = (f, d) => { const i = process.argv.indexOf(`--${f}`); return i >= 0 ? process.argv[i + 1] : d; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = () => new Date().toISOString();
const say = (...a) => console.log(`[sandbox] ${stamp()}`, ...a);

function rconPassword() {
  const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m);
  return p ? p[1].trim() : null;
}

function copyDir(src, dst, skip = () => false) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (skip(e.name)) continue;
    const s = path.join(src, e.name); const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}

function portOpen(port) {
  return new Promise((res) => {
    const c = net.connect(port, '127.0.0.1');
    c.on('connect', () => { c.destroy(); res(true); });
    c.on('error', () => res(false));
  });
}

// ---------------------------------------------------------------- setup
async function setup() {
  if (await portOpen(25565)) throw new Error('the real server is running: stop it cleanly first, so the snapshot is a saved world');
  if (fs.existsSync(SNAP)) throw new Error(`${SNAP} exists already: setup runs once (set the sandbox folder aside to redo it)`);
  const real = path.join(ROOT, 'server');
  copyDir(real, SERVER, (n) => ['terrarium', 'world', 'logs', 'crash-reports'].includes(n) || /^(hs_err|replay)_pid/.test(n));
  let props = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8');
  props = props.replace(/^server-port=.*$/m, `server-port=${PORT}`).replace(/^query\.port=.*$/m, `query.port=${PORT}`)
    .replace(/^rcon\.port=.*$/m, `rcon.port=${RCON_PORT}`).replace(/^motd=.*$/m, 'motd=Minecraft Mind SANDBOX');
  fs.writeFileSync(path.join(SERVER, 'server.properties'), props);
  copyDir(path.join(real, 'terrarium'), SNAP);
  say('server and world snapshot copied');

  copyDir(path.join(ROOT, 'agent', 'src'), path.join(AGENT, 'src'));
  for (const f of ['package.json', 'brain-map.json']) fs.copyFileSync(path.join(ROOT, 'agent', f), path.join(AGENT, f));
  execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(ROOT, 'agent', 'node_modules')}"`);
  const vault = path.join(SB, 'vault');
  const env = fs.readFileSync(path.join(ROOT, 'agent', '.env'), 'utf8').split(/\r?\n/);
  const realVault = (env.find((l) => l.startsWith('VAULT_PATH=')) || '').slice('VAULT_PATH='.length).trim();
  copyDir(realVault, vault);
  // The sandbox .env: the real one, minus everything that reaches outside the sandbox or costs usage.
  const drop = /^(MC_PORT|RCON_PORT|RCON_PASSWORD|VAULT_PATH|DECISION_MODE|VIEWER_PORT|NIGHTLY_WRITE|TEACHER|TEACHER_TRAIN|WRITE_[A-Z]+|EXPLORE|SURVIVAL_[A-Z]+|DREAM_INTERVAL_MS|CONVERSE|SERVER_DIR)=/;
  const kept = env.filter((l) => !drop.test(l));
  kept.push('', '# sandbox trial (docs/sandbox-plan-2026-11-22.md)', `MC_PORT=${PORT}`, `RCON_PORT=${RCON_PORT}`, `RCON_PASSWORD=${rconPassword()}`,
    `VAULT_PATH=${vault}`, 'DECISION_MODE=rules', 'VIEWER_PORT=0', 'EXPLORE=0', 'CONVERSE=off', `SERVER_DIR=${SERVER}`);
  fs.writeFileSync(path.join(AGENT, '.env'), kept.join('\n') + '\n');
  // The learned forage/wander files (shadow only) and the memory embedding cache, so retrieval matches the real bot's.
  const layers = path.join(SB, 'logs', 'layers');
  fs.mkdirSync(layers, { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, 'logs', 'layers'))) {
    const s = path.join(ROOT, 'logs', 'layers', f);
    if (f.endsWith('.json') && f !== 'moment-embeddings.json' && fs.statSync(s).isFile()) fs.copyFileSync(s, path.join(layers, f));
  }
  const cache = path.join(ROOT, 'logs', 'memory-embeddings.json');
  if (fs.existsSync(cache)) fs.copyFileSync(cache, path.join(SB, 'logs', 'memory-embeddings.json'));
  // The sandbox view's patch on the model service: the r8replay candidate, unchanged.
  const patches = path.join(ROOT, 'logs', 'layers', 'patches');
  fs.copyFileSync(path.join(ROOT, 'logs', 'layers', 'eval', 'survival-seq-r8replay.pt'), path.join(patches, 'sandbox-r8replay.pt'));
  fs.writeFileSync(path.join(patches, 'sandbox-current.json'), JSON.stringify({ file: 'sandbox-r8replay.pt', version: 'r8replay',
    note: 'sandbox trial only (docs/sandbox-plan-2026-11-22.md); never the real creature' }, null, 1));
  say('agent, vault, .env, layer files and the sandbox patch in place');
}

// ---------------------------------------------------------------- the real writer's lock (W1)
// The real creature's automatic writer pauses the shared model service for ~25 min; mid-episode that would
// silence U's and L's models and not B's. During W1 the runner holds the writer's own lock (refreshed every
// episode; learn/nightlyWrite.js skips a due write while a lock is under an hour old) and frees it at the end.
// It never takes a lock another process holds: it waits for that write to finish.
const WRITE_LOCK = path.join(ROOT, 'logs', 'layers', 'write', 'write.lock');
const LOCK_NOTE = 'sandbox staged comparison W1 (docs/whole-agent-mission-progress.md): writer paused for the trial';
async function holdWriterLock() {
  for (;;) {
    let held = null; try { held = JSON.parse(fs.readFileSync(WRITE_LOCK, 'utf8')); } catch (_) { /* none */ }
    if (!held || held.note === LOCK_NOTE || Date.now() - Date.parse(held.ts) >= 60 * 60 * 1000) break;
    say(`the real writer holds its lock (pid ${held.pid}, since ${held.ts}): waiting`);
    await sleep(60000);
  }
  fs.writeFileSync(WRITE_LOCK, JSON.stringify({ pid: process.pid, ts: new Date().toISOString(), note: LOCK_NOTE }));
}
function releaseWriterLock() {
  try { const held = JSON.parse(fs.readFileSync(WRITE_LOCK, 'utf8')); if (held.note === LOCK_NOTE) { fs.unlinkSync(WRITE_LOCK); say('writer lock released'); } } catch (_) { /* none */ }
}

// ---------------------------------------------------------------- one episode

function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }

async function waitFor(fn, ms, every = 2000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(every); }
  return false;
}

async function episode(n, arm, minutes, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const world = path.join(SERVER, 'terrarium');
  if (fs.existsSync(world)) fs.renameSync(world, path.join(dir, 'world-left-before'));
  copyDir(SNAP, world);
  if (WHOLE) await holdWriterLock();
  const rec = { n, arm, minutes, dir: path.relative(ROOT, dir), start: stamp(), restarts: 0, errors: [], ...(WHOLE ? { env: ARMS[arm] } : {}) };
  const srvOut = fs.openSync(path.join(dir, 'server.log'), 'a');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', srvOut, srvOut] });
  let agent = null;
  try {
    const up = await waitFor(async () => /Done \(/.test(fs.readFileSync(path.join(dir, 'server.log'), 'utf8')) && portOpen(RCON_PORT), 240000);
    if (!up) throw new Error('server did not start in 4 minutes');
    const rcon = createRcon({ port: RCON_PORT, password: rconPassword() });
    for (const c of ['gamerule doWeatherCycle false', 'weather clear', `time set ${START_TIME}`]) await rcon.command(c).catch((e) => rec.errors.push(`rcon ${c}: ${e.message}`));
    const env = { ...process.env };
    for (const k of Object.keys(env)) if (/^(SURVIVAL_|NIGHTLY_WRITE|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|STACK|MIND)/.test(k)) delete env[k];
    Object.assign(env, ARMS[arm]);
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => {
      const out = fs.openSync(agentLog, 'a');
      agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', out, out] });
    };
    startAgent();
    const ticked = await waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000);
    if (!ticked) throw new Error('the bot did not start ticking in 3 minutes');
    if (START_POS) {
      for (const c of [`tp ${BOT} ${START_POS}`, `time set ${START_TIME}`]) {
        const out = await rcon.command(c).catch((e) => { rec.errors.push(`rcon ${c}: ${e.message}`); return ''; });
        if (c.startsWith('tp') && !/Teleported/i.test(String(out))) rec.errors.push(`tp not confirmed: ${String(out).slice(0, 80)}`);
      }
      await sleep(3000);
    }
    rec.playStart = stamp();
    rec.deathTimes = [];
    const deathsSoFar = () => { try { return (fs.readFileSync(agentLog, 'utf8').match(/\[mind\] Died\./g) || []).length; } catch (_) { return 0; } };
    let seenDeaths = deathsSoFar();
    say(`episode ${n} (${arm}) playing for ${minutes} min`);
    const end = Date.now() + minutes * 60000;
    while (Date.now() < end) {
      await sleep(5000);
      const d = deathsSoFar();
      while (seenDeaths < d) { rec.deathTimes.push(stamp()); seenDeaths += 1; }
      if (agent.exitCode !== null) { rec.restarts += 1; await sleep(5000); startAgent(); }
    }
    rec.playEnd = stamp();
    killTree(agent.pid);
    agent = null;
    await rcon.command('save-all flush').catch(() => {});
    await rcon.command('stop').catch(() => {});
  } catch (err) {
    rec.errors.push(err.message);
    say(`episode ${n} failed: ${err.message}`);
  } finally {
    if (agent) killTree(agent.pid);
    try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
    if (!(await waitFor(async () => java.exitCode !== null, 90000, 1000))) { killTree(java.pid); rec.errors.push('server killed after 90 s'); }
    await sleep(2000);
    try { fs.renameSync(world, path.join(dir, 'world-after')); } catch (e) { rec.errors.push(`world not moved: ${e.message}`); }
  }
  rec.end = stamp();
  Object.assign(rec, measure(rec));
  fs.appendFileSync(LOG, JSON.stringify(rec) + '\n');
  say(`episode ${n} (${arm}) done: ${JSON.stringify(summaryOf(rec))}`);
  return rec;
}

// ---------------------------------------------------------------- measures
function ticksBetween(a, b) {
  const dir = path.join(SB, 'logs');
  const out = [];
  if (!a || !b) return out;
  for (const f of fs.readdirSync(dir).filter((x) => /^ticks-.*\.jsonl$/.test(x)).sort()) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!line) continue;
      try { const t = JSON.parse(line); if (t.ts >= a && t.ts <= b) out.push(t); } catch (_) { /* partial line */ }
    }
  }
  return out.sort((x, y) => (x.ts < y.ts ? -1 : 1));
}

function measure(rec) {
  const ts = ticksBetween(rec.playStart, rec.playEnd);
  let deaths = 0;
  try { deaths = (fs.readFileSync(path.join(ROOT, rec.dir, 'agent.log'), 'utf8').match(/\[mind\] Died\./g) || []).length; } catch (_) { /* none */ }
  if (!ts.length) return { ticks: 0, deaths };
  const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  const food = ts.map((t) => t.food).filter((x) => typeof x === 'number');
  let eats = 0; let firstEat = null;
  for (let i = 1; i < ts.length; i++) {
    if (typeof ts[i].food === 'number' && typeof ts[i - 1].food === 'number' && ts[i].food > ts[i - 1].food) {
      eats += 1;
      if (firstEat === null) firstEat = (Date.parse(ts[i].ts) - Date.parse(ts[0].ts)) / 60000;
    }
  }
  // v2 primary: the food bar with every tick from the first death on counted as 0 (a dead creature is not fed;
  // the respawn's full bar is not food it found). The first death is the runner's timestamp of the bot's
  // death event (5 s resolution); failing that, the project's own respawn rule (health <= 6, then 20).
  let firstDeath = (rec.deathTimes || [])[0] || null;
  if (!firstDeath) { // the tick of the death itself has no health: compare with the last tick that had one
    let last = null;
    for (const t of ts) {
      if (typeof t.health !== 'number') { if (last !== null && last <= 6 && !firstDeath) firstDeath = t.ts; continue; }
      if (last !== null && last <= 6 && t.health === 20 && !firstDeath) firstDeath = t.ts;
      last = t.health;
    }
  }
  const alive = firstDeath ? ts.filter((t) => t.ts < firstDeath) : ts;
  const fedAlive = ts.map((t) => (firstDeath && t.ts >= firstDeath ? 0 : (typeof t.food === 'number' ? t.food : 0)));
  let eatsAlive = 0;
  for (let i = 1; i < alive.length; i++) if (typeof alive[i].food === 'number' && typeof alive[i - 1].food === 'number' && alive[i].food > alive[i - 1].food) eatsAlive += 1;
  const hunts = ts.filter((t) => t.action && t.action.type === 'swingAt').length;
  const night = ts.filter((t) => t.isDay === false);
  const surv = ts.filter((t) => t.action && t.action.shadow && t.action.shadow.survival);
  const r = (x, k = 3) => (x == null ? null : Math.round(x * 10 ** k) / 10 ** k);
  return {
    ticks: ts.length, deaths,
    fedAlive: r(mean(fedAlive)), minutesAlive: r(firstDeath ? (Date.parse(firstDeath) - Date.parse(ts[0].ts)) / 60000 : (Date.parse(ts[ts.length - 1].ts) - Date.parse(ts[0].ts)) / 60000, 1),
    eatsAlive, survivedAll: firstDeath ? 0 : 1, huntTicks: hunts,
    meanHealthAlive: r(mean(alive.map((t) => t.health).filter((x) => typeof x === 'number'))),
    meanFood: r(mean(food)), meanHealth: r(mean(ts.map((t) => t.health).filter((x) => typeof x === 'number'))),
    starvingShare: r(food.filter((x) => x === 0).length / (food.length || 1)),
    eats, minutesToFirstEat: r(firstEat, 1),
    nightTicks: night.length, nightShelteredShare: night.length ? r(night.filter((t) => t.aff && (t.aff.roof || t.aff.enclosed)).length / night.length) : null,
    survivalAnswered: r(surv.length / ts.length),
    // v4: a hand-written dusk-prep act wins as the survival layer but is not the model acting.
    survivalActed: r(ts.filter((t) => t.action && t.action.layer === 'survival' && !(t.action.shadow && t.action.shadow.survival && t.action.shadow.survival.duskPrep)).length / ts.length),
    duskPrepTicks: ts.filter((t) => t.action && t.action.layer === 'survival' && t.action.shadow && t.action.shadow.survival && t.action.shadow.survival.duskPrep).length,
    // v4 mechanism measures (the v3 diagnosis D2): hunts cut short by the border reflex, and how often a swing lands.
    swingToReturnInside: ts.filter((t, i) => i > 0 && t.action && t.action.type === 'returnInside' && ts[i - 1].action && ts[i - 1].action.type === 'swingAt').length,
    swungShare: hunts ? r(ts.filter((t) => t.action && t.action.type === 'swingAt' && t.result && /^swung at/.test(t.result.did || '')).length / hunts) : null,
    survivalPatch: [...new Set(surv.map((t) => t.action.shadow.survival.patch).filter(Boolean))],
    survivalMeanP: r(mean(surv.map((t) => t.action.shadow.survival.p))),
    ...(WHOLE ? wholeMeasures(ts, alive, r, mean) : {}),
  };
}

// W1: who chose each move, entrapment, what was gathered, and the models' latency.
function wholeMeasures(ts, alive, r, mean) {
  const n = ts.length || 1;
  const share = (f) => r(ts.filter(f).length / n);
  const learnedBy = (l) => (t) => t.action && t.action.learned === l;
  // Entrapment: a live daytime tick whose position stayed within 3 blocks over the previous 200 ticks (5 min).
  let stuck = 0; let dayAlive = 0;
  for (let i = 0; i < alive.length; i++) {
    const t = alive[i]; if (t.isDay === false || !t.pos) continue;
    dayAlive += 1; if (i < 200) continue;
    let far = 0; for (let k = i - 200; k < i; k++) { const p = alive[k].pos; if (p) far = Math.max(far, Math.hypot(p.x - t.pos.x, p.y - t.pos.y, p.z - t.pos.z)); }
    if (far < 3) stuck += 1;
  }
  const inv = (x) => String(x || '').split(',').reduce((m, y) => { const g = y.trim().match(/^(.+) x(\d+)$/); if (g) m[g[1]] = (m[g[1]] || 0) + Number(g[2]); return m; }, {});
  const last = alive.length ? inv(alive[alive.length - 1].inv) : {};
  const ms = ts.flatMap((t) => Object.values((t.action && t.action.shadow) || {}).map((s) => s && s.ms).filter((x) => typeof x === 'number'));
  return {
    survivalModelActed: share(learnedBy('survival')), gatherModelActed: share(learnedBy('gather')),
    planShare: share((t) => t.action && t.action.source === 'plan'), handShare: share((t) => t.action && !t.action.learned && t.action.source !== 'plan'),
    stuckShareDayAlive: dayAlive ? r(stuck / dayAlive) : null,
    itemsAtEndAlive: Object.values(last).reduce((a, b) => a + b, 0), kindsAtEndAlive: Object.keys(last).length,
    gatherDigsPickups: ts.filter((t) => t.action && (t.action.type === 'pickup' || (t.action.type === 'dig' && t.result && t.result.ok))).length,
    modelMsMean: r(mean(ms), 0), modelCallsPerTick: r(ms.length / n),
  };
}

const summaryOf = (r) =>  ({ ticks: r.ticks, deaths: r.deaths, fedAlive: r.fedAlive, eatsAlive: r.eatsAlive, meanFood: r.meanFood, eats: r.eats, acted: r.survivalActed, ...(WHOLE ? { gatherActed: r.gatherModelActed, stuck: r.stuckShareDayAlive } : {}), patch: r.survivalPatch, errors: r.errors });

// ---------------------------------------------------------------- report
// W1's pre-declared report: three arms, pairwise differences per episode measure with 95% bootstrap intervals.
function reportWhole() {
  const recs = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => !r.smoke) : [];
  const counted = recs.filter((r) => r.ticks > 0 && !r.errors.some((e) => /did not start/.test(e)));
  const by = { B: counted.filter((r) => r.arm === 'B'), U: counted.filter((r) => r.arm === 'U'), L: counted.filter((r) => r.arm === 'L') };
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const boot = (a, b) => { const ds = []; for (let i = 0; i < 10000; i++) ds.push(mean(b.map(() => b[Math.floor(rnd() * b.length)])) - mean(a.map(() => a[Math.floor(rnd() * a.length)]))); ds.sort((x, y) => x - y); return [ds[249], ds[9749]]; };
  const permMore = (a, b) => { const all = a.concat(b); const obs = mean(b) - mean(a); let k = 0; for (let i = 0; i < 10000; i++) { const s2 = all.slice().sort(() => rnd() - 0.5); if (mean(s2.slice(a.length)) - mean(s2.slice(0, a.length)) >= obs) k += 1; } return k / 10000; };
  const keys = ['fedAlive', 'deaths', 'minutesAlive', 'survivedAll', 'eatsAlive', 'meanHealthAlive', 'stuckShareDayAlive', 'itemsAtEndAlive', 'kindsAtEndAlive', 'gatherDigsPickups', 'nightShelteredShare', 'starvingShare', 'survivalModelActed', 'gatherModelActed', 'planShare', 'handShare', 'modelMsMean', 'modelCallsPerTick'];
  const vals = (arm, k) => by[arm].map((r) => r[k]).filter((x) => x != null);
  const pair = (a, b, k) => { const x = vals(a, k); const y = vals(b, k); return x.length && y.length ? { d: mean(y) - mean(x), ci: x.length > 1 && y.length > 1 ? boot(x, y) : null } : null; };
  const f = (x, k = 3) => (x == null ? '-' : Number(x).toFixed(k));
  const pd = (p) => (p ? `${p.d >= 0 ? '+' : ''}${f(p.d)}${p.ci ? ` (${f(p.ci[0])} to ${f(p.ci[1])})` : ''}` : '-');
  const lb = pair('B', 'L', 'fedAlive');
  const pDeaths = vals('B', 'deaths').length && vals('L', 'deaths').length ? permMore(vals('B', 'deaths'), vals('L', 'deaths')) : null;
  const verdict = lb && lb.ci ? (lb.ci[0] > 0 && (pDeaths == null || pDeaths >= 0.05) ? 'PASSED' : 'NOT PASSED') : 'no data';
  const lu = pair('U', 'L', 'fedAlive');
  const lines = [`# Sandbox ${X1S ? 'X1-S (EXPLORATORY): Gather specialists, U = SAFE v5 acting, L = learned combination acting, via the sandbox proxy' : W3 ? 'W3: the Survival adapter on the open base (three-layer redesign, milestone 2)' : W2 ? 'W2: the Gather adapter loop (three-layer redesign, milestone 1)' : 'staged whole-agent comparison W1'} (${stamp()})`, '',
    `Counted episodes: B ${by.B.length}, U ${by.U.length}, L ${by.L.length} (of ${recs.length}).`, '',
    '| Measure (per episode) | B hand+plans | U unedited acting | L learned acting | L - B (95%) | U - B (95%) | L - U (95%) |', '|---|---|---|---|---|---|---|',
    ...keys.map((k) => `| ${k} | ${f(mean(vals('B', k)))} | ${f(mean(vals('U', k)))} | ${f(mean(vals('L', k)))} | ${pd(pair('B', 'L', k))} | ${pd(pair('B', 'U', k))} | ${pd(pair('U', 'L', k))} |`), '',
    `Deaths, one-sided permutation test that L dies more than B: p = ${f(pDeaths)}.`, '',
    `**Pre-declared primary verdict: ${verdict}** (L - B fedAlive interval above zero, and L not dying significantly more than B).`,
    `Attribution (pre-declared secondary): L - U fedAlive ${pd(lu)}; above zero would credit the learned weights, not merely letting model layers act.`, '',
    '| # | Arm | Ticks | Deaths | fedAlive | Eats alive | Min alive | Stuck | Items | Surv acted | Gather acted | Plan | Errors |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...recs.map((r) => `| ${r.n} | ${r.arm} | ${r.ticks} | ${r.deaths} | ${f(r.fedAlive, 2)} | ${r.eatsAlive ?? '-'} | ${f(r.minutesAlive, 1)} | ${f(r.stuckShareDayAlive, 2)} | ${r.itemsAtEndAlive ?? '-'} | ${f(r.survivalModelActed, 2)} | ${f(r.gatherModelActed, 2)} | ${f(r.planShare, 2)} | ${(r.errors || []).join('; ')} |`)];
  const out = path.join(SB, X1S ? 'report-x1s.md' : W3 ? 'report-w3.md' : W2 ? 'report-w2.md' : 'report-whole.md');
  fs.writeFileSync(out, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  return { verdict, out };
}

function report() {
  if (WHOLE) return reportWhole();
  const recs = fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => !r.smoke);
  const counted = recs.filter((r) => r.ticks > 0 && !r.errors.some((e) => /did not start/.test(e)));
  const excluded = recs.filter((r) => !counted.includes(r));
  const by = { H: counted.filter((r) => r.arm === 'H'), L: counted.filter((r) => r.arm === 'L') };
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
  const PRIMARY = V2 ? 'fedAlive' : 'meanFood';
  const keys = [...(V2 ? ['fedAlive', 'eatsAlive', 'minutesAlive', 'survivedAll', 'meanHealthAlive', 'huntTicks'] : []), 'meanFood', 'deaths', 'meanHealth', 'starvingShare', 'eats', 'minutesToFirstEat', 'nightShelteredShare', 'survivalActed', 'survivalMeanP', ...(V4 ? ['swingToReturnInside', 'swungShare'] : [])];
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const boot = (h, l) => {
    const ds = [];
    for (let i = 0; i < 10000; i++) ds.push(mean(l.map(() => l[Math.floor(rnd() * l.length)])) - mean(h.map(() => h[Math.floor(rnd() * h.length)])));
    ds.sort((a, b) => a - b);
    return [ds[249], ds[9749]];
  };
  const permWorse = (h, l) => { // one-sided: P(L - H >= observed) under shuffled arms
    const all = h.concat(l); const obs = mean(l) - mean(h); let k = 0;
    for (let i = 0; i < 10000; i++) {
      const s = all.slice().sort(() => rnd() - 0.5);
      if (mean(s.slice(h.length)) - mean(s.slice(0, h.length)) >= obs) k += 1;
    }
    return k / 10000;
  };
  const rows = keys.map((k) => {
    const h = by.H.map((r) => r[k]).filter((x) => x != null); const l = by.L.map((r) => r[k]).filter((x) => x != null);
    if (!h.length || !l.length) return { k, h: h.length ? mean(h) : null, l: l.length ? mean(l) : null };
    return { k, h: mean(h), l: mean(l), d: mean(l) - mean(h), ci: boot(h, l) };
  });
  const food = rows.find((x) => x.k === PRIMARY);
  const dh = by.H.map((r) => r.deaths); const dl = by.L.map((r) => r.deaths);
  const pDeathsWorse = dh.length && dl.length ? permWorse(dh, dl) : null;
  const verdict = food && food.ci ? (food.ci[0] > 0 && (pDeathsWorse == null || pDeathsWorse >= 0.05) ? 'PASSED' : 'NOT PASSED') : 'no data';
  const f = (x, k = 3) => (x == null ? '-' : Number(x).toFixed(k));
  const lines = [`# Sandbox trial ${V2 ? TAG + ' ' : ''}results (${stamp()})`, '', `Counted episodes: H ${by.H.length}, L ${by.L.length}. Excluded: ${excluded.length}${excluded.length ? ` (${excluded.map((r) => `#${r.n} ${r.arm}: ${r.errors.join('; ') || 'no ticks'}`).join(' | ')})` : ''}.`, '',
    '| Measure (per episode) | H (hand-written) | L (learned) | L - H | 95% interval |', '|---|---|---|---|---|',
    ...rows.map((x) => `| ${x.k} | ${f(x.h)} | ${f(x.l)} | ${x.d == null ? '-' : (x.d >= 0 ? '+' : '') + f(x.d)} | ${x.ci ? `${f(x.ci[0])} to ${f(x.ci[1])}` : '-'} |`), '',
    `Deaths, one-sided permutation test that L dies more: p = ${f(pDeathsWorse)}.`, '',
    `**Pre-registered verdict: ${verdict}** (primary: the L - H ${V2 ? 'food bar counted 0 after the first death (fedAlive)' : 'mean food bar'} interval above zero, and L not dying significantly more).`, '',
    '| # | Arm | Ticks | Deaths | fedAlive | Eats alive | Min alive | Mean food | Mean health | Survival acted | Patch | Errors |', '|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...recs.map((r) => `| ${r.n} | ${r.arm} | ${r.ticks} | ${r.deaths} | ${f(r.fedAlive, 2)} | ${r.eatsAlive ?? '-'} | ${f(r.minutesAlive, 1)} | ${f(r.meanFood, 2)} | ${f(r.meanHealth, 2)} | ${f(r.survivalActed, 2)} | ${(r.survivalPatch || []).join(',')} | ${(r.errors || []).join('; ')} |`)];
  const out = path.join(SB, V2 ? `report-${TAG}.md` : 'report.md');
  fs.writeFileSync(out, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  return { verdict, out };
}

// ---------------------------------------------------------------- main
async function main() {
  if (has('setup')) return setup();
  if (has('report')) return report();
  fs.mkdirSync(EPISODES, { recursive: true });
  if (has('smoke')) {
    const mins = Number(arg('minutes', 4));
    for (const arm of WHOLE ? ['L', 'U', 'B'] : ['L', 'H']) {
      const r = await episode(0, arm, mins, path.join(EPISODES, `${V2 ? TAG + '-' : ''}smoke-${arm}-${Date.now()}`));
      const lines = fs.readFileSync(LOG, 'utf8').trim().split('\n');
      lines[lines.length - 1] = JSON.stringify({ ...r, smoke: true });
      fs.writeFileSync(LOG, lines.join('\n') + '\n');
    }
    if (WHOLE) releaseWriterLock();
    return;
  }
  if (has('run')) {
    const mins = Number(arg('minutes', V2 ? 20 : 25));
    const done = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => !r.smoke).length : 0;
    for (let i = done; i < ORDER.length; i++) { // resumable: continues after the last finished episode
      await episode(i + 1, ORDER[i], mins, path.join(EPISODES, `${V2 ? TAG + '-' : ''}${String(i + 1).padStart(2, '0')}-${ORDER[i]}`));
    }
    if (WHOLE) releaseWriterLock();
    const { verdict } = report();
    say(`all ${ORDER.length} episodes done; verdict ${verdict}`);
    if (has('restore-real')) say('restore-real: note that windows started from a background shell can close with it; check the real creature');
    if (has('restore-real')) {
      const w = path.join(ROOT, 'windows');
      spawn('powershell', ['-NoProfile', '-Command', `Start-Process powershell -ArgumentList '-NoExit','-NoProfile','-ExecutionPolicy','Bypass','-File','${path.join(w, 'start-server.ps1')}'`], { detached: true, stdio: 'ignore' }).unref();
      await sleep(45000);
      spawn('powershell', ['-NoProfile', '-Command', `Start-Process powershell -ArgumentList '-NoExit','-NoProfile','-ExecutionPolicy','Bypass','-File','${path.join(w, 'start-agent.ps1')}'`], { detached: true, stdio: 'ignore' }).unref();
      say('the real creature restarted (server, then agent)');
    }
  }
}

main().catch((err) => { console.error(`[sandbox] ${err.stack || err}`); process.exit(1); });
