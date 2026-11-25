// N1, the S-a1 night test (pre-declared in docs/mission-plan-deadline-2026-11-29.md, 11-25 ~02:50 UTC).
// Does Survival's experience-trained adapter (S-a1) get the creature through the night better than the same open
// base unedited, with no hand-written night rule and no helper? Sandbox only. Run from the main checkout:
//
//   node src/tools/nightTest.js --worlds        generate the 3 untouched worlds (new seeds), snapshot each
//   node src/tools/nightTest.js --smoke         one 3-minute episode per arm on world 1 (not counted)
//   node src/tools/nightTest.js --run           the 18 counted episodes (resumable), then the report
//   node src/tools/nightTest.js --report        per-arm results and the pre-declared verdict
//
// Arms (Survival acting day and night in all; Gather and Make in shadow; EXPLORE 0; OWN_LIFE on; no Claude):
//   U = Survival on the unedited Qwen3-1.7B (view gatheru), L = the same base through S-a1 (view survivala),
//   C = the live 3B with its closed-form patch v29 (view survival). Everything else is identical: the same agent
//   code as the real creature (synced at --run), plans off, the same vault copy restored before every episode,
//   the same world snapshot per world, start at dusk (time 11500) at the border centre, 12 minutes (to dawn).
// Nothing here touches the real world, logs or vault. Worlds, vaults and logs after each episode are kept.
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn, execSync } = require('child_process');
const { createRcon } = require('../brain/rcon');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SB = path.join(ROOT, 'sandbox');
const SERVER = path.join(SB, 'server');
const AGENT = path.join(SB, 'agent');
const VAULT = path.join(SB, 'vault');
const PRISTINE = path.join(SB, 'vault-n1-pristine');
const EPISODES = path.join(SB, 'episodes');
const LOG = path.join(SB, 'episodes-n1.jsonl');
const REPORT = path.join(SB, 'report-n1.md');
const snapOf = (seed) => path.join(SB, 'snapshot', `n1-${seed}`);
const RCON_PORT = 25576;
const BOT = 'MindBot';
const SEEDS = ['1125001', '1125002', '1125003'];
// Each new world has its own centre: the real world's (-192, 608) is ocean in a new seed. --worlds finds safe land
// near the world's spawn (spreadplayers of a probe), keeps it in the snapshot's center.json, and every episode in that
// world sets the sandbox agent's nature.fixedCenter (border, restock, mob cap) to it and starts the bot there.
const centerOf = (seed) => JSON.parse(fs.readFileSync(path.join(snapOf(seed), 'center.json'), 'utf8'));
const START_TIME = 11500; // dusk
const MINUTES = 12;
const COMMON = { STACK: 'three', MIND: 'layers', GATHER_RULE: 'off', SURVIVAL_REACH: 'border', OWN_LIFE: 'on', GATHER_MODE: 'shadow', MAKE_MODE: 'shadow', SURVIVAL_MODE: 'on', EXPLORE: '0' };
const ARMS = {
  U: { ...COMMON, SURVIVAL_SERVICE: 'gather', SURVIVAL_VIEW: 'gatheru' },
  L: { ...COMMON, SURVIVAL_SERVICE: 'gather', SURVIVAL_VIEW: 'survivala' },
  C: { ...COMMON },
};
const ORDER = SEEDS.flatMap((s) => 'ULCCLU'.split('').map((a) => ({ seed: s, arm: a })));
const has = (f) => process.argv.includes(`--${f}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = () => new Date().toISOString();
const say = (...a) => console.log(`[n1] ${stamp()}`, ...a);

function copyDir(src, dst, skip = () => false) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (skip(e.name)) continue;
    const s = path.join(src, e.name); const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}
function portOpen(port) {
  return new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
}
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function rconPassword() { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; }
function setProp(k, v) {
  const f = path.join(SERVER, 'server.properties');
  const s = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, new RegExp(`^${k}=.*$`, 'm').test(s) ? s.replace(new RegExp(`^${k}=.*$`, 'm'), `${k}=${v}`) : `${s.trimEnd()}\n${k}=${v}\n`);
}
function moveAside(p, dir, name) { if (fs.existsSync(p)) { fs.mkdirSync(dir, { recursive: true }); fs.renameSync(p, path.join(dir, name)); } }

// The real writer's lock (as sandboxRun.js W1): a write mid-episode would silence the models for one arm only.
const WRITE_LOCK = path.join(ROOT, 'logs', 'layers', 'write', 'write.lock');
const LOCK_NOTE = 'sandbox N1 night test (docs/mission-plan-deadline-2026-11-29.md): writer paused for the trial';
async function holdWriterLock() {
  for (;;) {
    let held = null; try { held = JSON.parse(fs.readFileSync(WRITE_LOCK, 'utf8')); } catch (_) { /* none */ }
    if (!held || held.note === LOCK_NOTE || Date.now() - Date.parse(held.ts) >= 60 * 60 * 1000) break;
    say(`the real writer holds its lock (pid ${held.pid}, since ${held.ts}): waiting`);
    await sleep(60000);
  }
  fs.writeFileSync(WRITE_LOCK, JSON.stringify({ pid: process.pid, ts: new Date().toISOString(), note: LOCK_NOTE }));
}
function releaseWriterLock() { try { const h = JSON.parse(fs.readFileSync(WRITE_LOCK, 'utf8')); if (h.note === LOCK_NOTE) fs.unlinkSync(WRITE_LOCK); } catch (_) { /* none */ } }

async function startServer(logFile) {
  const out = fs.openSync(logFile, 'a');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', out, out] });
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

// ---------------------------------------------------------------- the untouched worlds
async function worlds() {
  if (await portOpen(25566)) throw new Error('something already serves the sandbox port 25566');
  const world = path.join(SERVER, 'terrarium');
  moveAside(world, path.join(EPISODES, `n1-before-${Date.now()}`), 'terrarium');
  for (const seed of SEEDS) {
    if (fs.existsSync(path.join(snapOf(seed), 'center.json'))) { say(`world ${seed}: snapshot and centre exist`); continue; }
    const dir = path.join(EPISODES, `n1-gen-${seed}-${Date.now()}`); fs.mkdirSync(dir, { recursive: true });
    const hadSnap = fs.existsSync(snapOf(seed));
    if (hadSnap) copyDir(snapOf(seed), world); else setProp('level-seed', seed);
    const { java, rcon } = await startServer(path.join(dir, 'server.log'));
    let center = null;
    try {
      // A safe dry spot near the world's spawn (spreadplayers refuses liquids): the border centre for this world.
      await rcon.command('summon minecraft:armor_stand 0 120 0 {Tags:["n1probe"],NoGravity:1b,Invisible:1b}').catch(() => {});
      const sp = String(await rcon.command('spreadplayers 0 0 0 64 false @e[tag=n1probe]').catch((e) => `error ${e.message}`));
      const pos = String(await rcon.command('data get entity @e[tag=n1probe,limit=1] Pos').catch(() => ''));
      await rcon.command('kill @e[tag=n1probe]').catch(() => {});
      const xyz = ((pos.match(/\[([^\]]+)\]/) || [])[1] || '').split(',').map((v) => parseFloat(v));
      if (/Could not/i.test(sp) || xyz.length !== 3 || xyz.some((v) => !Number.isFinite(v))) throw new Error(`world ${seed}: no safe centre (spread: ${sp.slice(0, 100)}; pos: ${pos.slice(0, 100)})`);
      center = [Math.floor(xyz[0]), Math.floor(xyz[2])];
      // Generate the border area once, so every episode starts from the same terrain.
      const [x, z] = center;
      // The server can be too busy generating to answer RCON in time: a slow reply is not a failure here.
      await rcon.command(`forceload add ${x - 48} ${z - 48} ${x + 48} ${z + 48}`).catch((e) => say(`world ${seed}: forceload reply: ${e.message}`));
      await sleep(60000);
      await rcon.command('forceload remove all').catch((e) => say(`world ${seed}: forceload remove reply: ${e.message}`));
      await sleep(5000);
    } finally { await stopServer(java, rcon); }
    if (hadSnap) moveAside(snapOf(seed), dir, 'snapshot-without-centre'); // kept, never deleted
    copyDir(world, snapOf(seed));
    fs.writeFileSync(path.join(snapOf(seed), 'center.json'), JSON.stringify(center));
    moveAside(world, dir, 'world-generated');
    say(`world ${seed}: generated and snapshotted, centre ${center}`);
  }
  setProp('level-seed', '');
}

// ---------------------------------------------------------------- one episode
function syncAgent() {
  // The same decision code and nature as the real creature (plans off, border, restock), into the sandbox agent.
  copyDir(path.join(ROOT, 'agent', 'src'), path.join(AGENT, 'src'), (n) => n === '__pycache__');
  fs.copyFileSync(path.join(ROOT, 'agent', 'brain-map.json'), path.join(AGENT, 'brain-map.json'));
  if (!fs.existsSync(PRISTINE)) {
    const live = (fs.readFileSync(path.join(ROOT, 'agent', '.env'), 'utf8').match(/^VAULT_PATH=(.*)$/m) || [])[1];
    copyDir(live.trim(), PRISTINE);
    say(`vault copied from the real creature's vault into ${path.relative(ROOT, PRISTINE)} (used for every episode)`);
  }
}

async function episode(n, seed, arm, minutes, dir, smoke = false) {
  fs.mkdirSync(dir, { recursive: true });
  const world = path.join(SERVER, 'terrarium');
  moveAside(world, dir, 'world-left-before');
  copyDir(snapOf(seed), world);
  moveAside(VAULT, dir, 'vault-left-before');
  copyDir(PRISTINE, VAULT);
  // This world's centre for the border, restock and mob cap (the rest of nature as the real creature's).
  const center = centerOf(seed);
  const bm = JSON.parse(fs.readFileSync(path.join(ROOT, 'agent', 'brain-map.json'), 'utf8'));
  bm.nature = { ...(bm.nature || {}), fixedCenter: center };
  fs.writeFileSync(path.join(AGENT, 'brain-map.json'), JSON.stringify(bm, null, 2));
  await holdWriterLock();
  const rec = { n, seed, arm, minutes, smoke, dir: path.relative(ROOT, dir), start: stamp(), restarts: 0, errors: [], env: ARMS[arm] };
  let agent = null; let java = null; let rcon = null;
  try {
    ({ java, rcon } = await startServer(path.join(dir, 'server.log')));
    for (const c of ['gamerule doWeatherCycle false', 'weather clear', 'time set 1000']) await rcon.command(c).catch((e) => rec.errors.push(`rcon ${c}: ${e.message}`));
    const env = { ...process.env };
    for (const k of Object.keys(env)) if (/^(SURVIVAL_|NIGHTLY_WRITE|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|OWN_LIFE|UPPER_LAYERS|LEARNED_LAYERS|CORTEX_PORT)/.test(k)) delete env[k];
    Object.assign(env, ARMS[arm], { VAULT_PATH: VAULT });
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { const out = fs.openSync(agentLog, 'a'); agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', out, out] }); };
    startAgent();
    if (!(await waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start ticking in 3 minutes');
    const [x, z] = center;
    const spread = String(await rcon.command(`spreadplayers ${x} ${z} 0 10 false ${BOT}`).catch((e) => `error ${e.message}`));
    if (!/^Spread/i.test(spread.trim())) rec.errors.push(`spreadplayers failed: ${spread.slice(0, 100)}`);
    rec.center = center;
    await rcon.command(`time set ${START_TIME}`).catch((e) => rec.errors.push(`rcon time: ${e.message}`));
    rec.startPos = String(await rcon.command(`data get entity ${BOT} Pos`).catch(() => '')).slice(0, 120);
    await sleep(3000);
    rec.playStart = stamp();
    say(`episode ${n} (world ${seed}, ${arm}) playing ${minutes} min from dusk`);
    const end = Date.now() + minutes * 60000;
    while (Date.now() < end) {
      await sleep(5000);
      if (agent.exitCode !== null) { rec.restarts += 1; await sleep(5000); startAgent(); }
    }
    rec.playEnd = stamp();
    killTree(agent.pid); agent = null;
  } catch (err) {
    rec.errors.push(err.message);
    say(`episode ${n} failed: ${err.message}`);
  } finally {
    if (agent) killTree(agent.pid);
    if (java) await stopServer(java, rcon);
    moveAside(world, dir, 'world-after');
    moveAside(VAULT, dir, 'vault-after');
  }
  rec.end = stamp();
  Object.assign(rec, measure(rec));
  fs.appendFileSync(LOG, JSON.stringify(rec) + '\n');
  say(`episode ${n} (world ${seed}, ${arm}) done: deaths ${rec.deaths}, alive at dawn ${rec.aliveAtEnd}, health lost ${rec.healthLost}, survival model acted ${rec.survivalModelActed}, errors ${rec.errors.length}`);
  return rec;
}

// ---------------------------------------------------------------- measures
function ticksBetween(a, b) {
  const dir = path.join(AGENT, '..', 'logs');
  const out = [];
  if (!a || !b || !fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => /^ticks-.*\.jsonl$/.test(x)).sort()) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!line) continue;
      try { const t = JSON.parse(line); if (t.ts >= a && t.ts <= b) out.push(t); } catch (_) { /* partial */ }
    }
  }
  return out.sort((x, y) => (x.ts < y.ts ? -1 : 1));
}

function measure(rec) {
  const ts = ticksBetween(rec.playStart, rec.playEnd);
  let deaths = 0;
  try { deaths = (fs.readFileSync(path.join(ROOT, rec.dir, 'agent.log'), 'utf8').match(/\[mind\] Died\./g) || []).length; } catch (_) { /* none */ }
  const r = (x, k = 3) => (x == null ? null : Math.round(x * 10 ** k) / 10 ** k);
  if (!ts.length) return { ticks: 0, deaths, aliveAtEnd: deaths ? 0 : null };
  let lost = 0;
  for (let i = 1; i < ts.length; i++) if (typeof ts[i].health === 'number' && typeof ts[i - 1].health === 'number' && ts[i].health < ts[i - 1].health) lost += ts[i - 1].health - ts[i].health;
  const n = ts.length;
  const share = (f) => r(ts.filter(f).length / n);
  const act = (t) => t.action || {};
  const last = ts[ts.length - 1];
  const night = ts.filter((t) => t.isDay === false);
  return {
    ticks: n, deaths, aliveAtEnd: deaths ? 0 : 1, healthLost: r(lost, 1),
    foodAtEnd: typeof last.food === 'number' ? last.food : null, healthAtEnd: typeof last.health === 'number' ? last.health : null,
    nightTicks: night.length, nightShelteredShare: night.length ? r(night.filter((t) => t.aff && (t.aff.roof || t.aff.enclosed)).length / night.length) : null,
    // Attribution: who chose each move (the floor and the hand fallbacks are the same in every arm).
    survivalModelActed: share((t) => act(t).learned === 'survival'),
    floorShare: share((t) => act(t).layer === 'survive' || act(t).layer === 'border'),
    handShare: share((t) => !act(t).learned && act(t).layer !== 'survive' && act(t).layer !== 'border' && act(t).source !== 'plan'),
    planShare: share((t) => act(t).source === 'plan'),
    survivalSaidNothing: r(ts.filter((t) => act(t).shadow && act(t).shadow.survival && act(t).shadow.survival.pick === 'nothing').length / (ts.filter((t) => act(t).shadow && act(t).shadow.survival).length || 1)),
    survivalPicks: Object.entries(ts.reduce((m, t) => { const s = act(t).shadow && act(t).shadow.survival; if (s && s.pick) m[s.pick] = (m[s.pick] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 6),
  };
}

// ---------------------------------------------------------------- report (pre-declared)
function boot(xs, B = 4000) {
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const ms = [];
  for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < xs.length; i++) s += xs[Math.floor(rnd() * xs.length)]; ms.push(s / xs.length); }
  ms.sort((a, b) => a - b);
  return [ms[Math.floor(0.025 * B)], ms[Math.floor(0.975 * B)]];
}
function report() {
  const recs = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => !x.smoke && !x.errors.some((e) => /did not start|failed/.test(e))) : [];
  const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  const by = (a) => recs.filter((x) => x.arm === a);
  const keys = ['deaths', 'aliveAtEnd', 'healthLost', 'foodAtEnd', 'nightShelteredShare', 'survivalModelActed', 'floorShare', 'handShare', 'survivalSaidNothing'];
  const lines = ['# N1 night test report', '', `Episodes counted: ${recs.length} of ${ORDER.length}`, '', '| measure | U (unedited 1.7B) | L (S-a1) | C (3B v29) |', '|---|---|---|---|'];
  for (const k of keys) lines.push(`| ${k} | ${['U', 'L', 'C'].map((a) => { const v = mean(by(a).map((x) => x[k]).filter((x) => typeof x === 'number')); return v == null ? '-' : v.toFixed(3); }).join(' | ')} |`);
  // Paired by world and replicate: the k-th episode of an arm in a world against the k-th of the other.
  const pairs = (a, b) => {
    const out = [];
    for (const s of SEEDS) { const A = by(a).filter((x) => x.seed === s); const Bs = by(b).filter((x) => x.seed === s); for (let i = 0; i < Math.min(A.length, Bs.length); i++) out.push(A[i].deaths - Bs[i].deaths); }
    return out;
  };
  const lu = pairs('L', 'U'); const lc = pairs('L', 'C');
  const ciLU = lu.length >= 2 ? boot(lu) : null; const ciLC = lc.length >= 2 ? boot(lc) : null;
  lines.push('', `L - U deaths per night: ${lu.length ? mean(lu).toFixed(3) : '-'} (95% ${ciLU ? ciLU.map((x) => x.toFixed(3)).join(' to ') : '-'}), pairs ${lu.length}`);
  lines.push(`L - C deaths per night: ${lc.length ? mean(lc).toFixed(3) : '-'} (95% ${ciLC ? ciLC.map((x) => x.toFixed(3)).join(' to ') : '-'}), pairs ${lc.length}`);
  const complete = recs.length === ORDER.length;
  // L must beat U (CI entirely below 0) and must not be shown worse than C (the CI of L - C reaches 0 or below).
  const pass = complete && ciLU && ciLU[1] < 0 && ciLC && ciLC[0] <= 0;
  const verdict = !complete ? 'INCOMPLETE' : pass ? 'PASSED (L fewer deaths than U, CI excludes 0; not shown worse than C)' : 'NOT PASSED';
  lines.push('', `Pre-declared verdict: **${verdict}**`, '', 'Rule (declared before any episode): L - U < 0 with the 95% CI excluding 0, and L not shown worse than C (the 95% CI of L - C reaches 0 or below). No live promotion from this result without the user\'s OK.');
  fs.writeFileSync(REPORT, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  return { verdict };
}

async function main() {
  if (has('report')) return report();
  fs.mkdirSync(EPISODES, { recursive: true });
  if (has('worlds')) return worlds();
  if (await portOpen(25566)) throw new Error('something already serves the sandbox port 25566');
  for (const s of SEEDS) if (!fs.existsSync(path.join(snapOf(s), 'center.json'))) throw new Error(`world ${s} has no snapshot with a centre: run --worlds first`);
  syncAgent();
  try {
    if (has('smoke')) {
      for (const arm of ['L', 'U', 'C']) await episode(0, SEEDS[0], arm, Number(process.argv.includes('--minutes') ? process.argv[process.argv.indexOf('--minutes') + 1] : 3), path.join(EPISODES, `n1-smoke-${arm}-${Date.now()}`), true);
      return;
    }
    if (has('run')) {
      const done = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => !x.smoke).length : 0;
      for (let i = done; i < ORDER.length; i++) await episode(i + 1, ORDER[i].seed, ORDER[i].arm, MINUTES, path.join(EPISODES, `n1-${String(i + 1).padStart(2, '0')}-${ORDER[i].seed}-${ORDER[i].arm}`));
      const { verdict } = report();
      say(`all ${ORDER.length} episodes done; verdict ${verdict}`);
    }
  } finally { releaseWriterLock(); }
}

main().catch((err) => { console.error(`[n1] ${err.stack || err}`); releaseWriterLock(); process.exit(1); });
