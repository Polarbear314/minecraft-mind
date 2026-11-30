// Native 3-D learning: whole-agent SANDBOX encounter runner (episode mechanics derived from learned-avoidance-integration/lai.js).
// Brief: C:/Users/hrisch/Documents/mindbot-native-3d-learning-execution-20261129.md. PREFLIGHT.md / PROTOCOL.md.
// The full creature (all three roles, M controller, native interface N1, zombie-only flee release) runs continuously within a job; the
// runner arranges ENCOUNTERS (disclosed curriculum): night held, natural mob spawning off, the body placed on a surface point (L) or at the
// bottom of a dug 3-deep shaft at that point (D), one zombie placed on the surface 4-8 blocks away, health/saturation topped up at the
// start of each encounter (arranged start), 60 s of play, the zombie removed. No mid-encounter help, no rescue, no scripted actions.
//   node n3d.js --setup | --plan <name> (resumable; needs the plan file) | --order <name>
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const B = path.join(M, 'sandbox', 'n3d'); const SERVER = path.join(B, 'server'); const SNAP = path.join(M, 'sandbox', 'border', 'snapshot', 'terrarium');
const AGENT = path.join(B, 'agent'); const VAULT_SNAP = path.join(M, 'sandbox', 'border', 'vault-snapshot'); const VAULT = path.join(B, 'vault'); const LOGS = path.join(B, 'logs');
const CODE = path.join(M, '.claude', 'worktrees', 'native3d', 'agent', 'src');
const PORT = 25569; const RCON_PORT = 25579; const BOT = 'MindBot'; const SVC_PORT = 3016; const SERVICE = `http://127.0.0.1:${SVC_PORT}`;
const { createRcon } = require(path.join(M, 'agent', 'src', 'brain', 'rcon'));
const CENTER = [-191.5, 608.5]; const SPREAD = 26; const ENC_SEC = 60;
const HOSTILES = ['zombie', 'skeleton', 'spider', 'creeper', 'enderman', 'witch', 'zombie_villager', 'drowned', 'husk', 'slime', 'cave_spider', 'phantom'];
const COMMON = { CORTEX_PORT: String(SVC_PORT), SURVIVAL_SERVICE: 'gather', SURVIVAL_MODE: 'on', SURVIVAL_REACH: 'border', MINDBOT_BORDER: 'hard', MINDBOT_CONTROL: 'model', MINDBOT_NATIVE: 'n1', MINDBOT_ZOMBIE_FLEE: 'off' };
const armEnv = (job) => ({ ...COMMON, SURVIVAL_VIEW: job.view, ...(job.sample ? { NATIVE_SAMPLE: 'on' } : {}) });

function prng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
/** Encounter starts for one phase, generated once from its seed (balanced L/D in each consecutive pair). */
function makeEncounters(seed, n, phase) {
  const r = prng(seed); const out = []; let coin = false;
  for (let i = 0; i < n; i++) {
    if (i % 2 === 0) coin = r() < 0.5; const cond = (i % 2 === 0) === coin ? 'L' : 'D'; // each consecutive pair = one L + one D, random order
    out.push({ id: `${phase}-${String(i).padStart(3, '0')}`, phase, cond, x: Math.round((CENTER[0] + (r() * 2 - 1) * SPREAD) * 10) / 10, z: Math.round((CENTER[1] + (r() * 2 - 1) * SPREAD) * 10) / 10,
      bearing: Math.round(r() * 3600) / 10, dist: Math.round((4 + r() * 4) * 10) / 10 });
  }
  return out;
}

const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => { const l = `[n3d] ${iso()} ${s}`; console.log(l); fs.mkdirSync(B, { recursive: true }); fs.appendFileSync(path.join(B, 'n3d.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const n of fs.readdirSync(src)) { if (skip(n)) continue; const s = path.join(src, n); const d = path.join(dst, n); if (fs.statSync(s).isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
const rconPassword = () => { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; };
function treeSha(dir) { const h = crypto.createHash('sha256'); const walk = (d) => { for (const n of fs.readdirSync(d).sort()) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else if (n.endsWith('.js')) { h.update(path.relative(dir, p)); h.update(fs.readFileSync(p)); } } }; walk(dir); return h.digest('hex'); }
const DROP = /^(MC_PORT|RCON_PORT|RCON_PASSWORD|VAULT_PATH|DECISION_MODE|VIEWER_PORT|NIGHTLY_[A-Z_]+|TEACHER[A-Z_]*|WRITE_[A-Z_]+|DREAM_[A-Z_]+|CONVERSE|SERVER_DIR|CORTEX_BAT|CORTEX_PORT|MINDBOT_[A-Z_]+|NATIVE_[A-Z_]+)=/;

async function setup() {
  if (fs.existsSync(path.join(B, 'SETUP-DONE.json'))) { say('setup exists (kept)'); return; }
  copyDir(path.join(M, 'sandbox', 'server'), SERVER, (n) => ['terrarium', 'world', 'logs', 'crash-reports'].includes(n) || /^(hs_err|replay)_pid/.test(n));
  let props = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8');
  props = props.replace(/^server-port=.*$/m, `server-port=${PORT}`).replace(/^query\.port=.*$/m, `query.port=${PORT}`).replace(/^rcon\.port=.*$/m, `rcon.port=${RCON_PORT}`)
    .replace(/^level-name=.*$/m, 'level-name=terrarium').replace(/^motd=.*$/m, 'motd=MindBot n3d SANDBOX');
  fs.writeFileSync(path.join(SERVER, 'server.properties'), props);
  copyDir(CODE, path.join(AGENT, 'src'));
  for (const f of ['package.json', 'brain-map.json']) fs.copyFileSync(path.join(M, 'agent', f), path.join(AGENT, f));
  execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  const live = fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').split(/\r?\n/).filter((l) => !DROP.test(l));
  fs.writeFileSync(path.join(AGENT, '.env'), [...live, '', '# native 3-D learning sandbox (analysis/plan-v1/native-3d-learning/)', `MC_PORT=${PORT}`, `RCON_PORT=${RCON_PORT}`, `RCON_PASSWORD=${rconPassword()}`,
    `VAULT_PATH=${VAULT}`, 'DECISION_MODE=rules', 'VIEWER_PORT=0', 'CONVERSE=off', `SERVER_DIR=${SERVER}`].join('\n') + '\n');
  fs.mkdirSync(path.join(LOGS, 'layers'), { recursive: true });
  for (const f of fs.readdirSync(path.join(M, 'sandbox', 'border', 'logs', 'layers'))) { const s = path.join(M, 'sandbox', 'border', 'logs', 'layers', f); if (fs.statSync(s).isFile()) fs.copyFileSync(s, path.join(LOGS, 'layers', f)); }
  const cache = path.join(M, 'sandbox', 'border', 'logs', 'memory-embeddings.json'); if (fs.existsSync(cache)) fs.copyFileSync(cache, path.join(LOGS, 'memory-embeddings.json'));
  writeJson(path.join(B, 'SETUP-DONE.json'), { at: iso(), agentCodeSha: treeSha(path.join(AGENT, 'src')), nativeCommit: execSync(`git -C "${path.dirname(path.dirname(CODE))}" rev-parse HEAD`).toString().trim(),
    snapshotTakenAt: fs.readFileSync(path.join(M, 'sandbox', 'border', 'snapshot', 'TAKEN_AT'), 'utf8').trim() });
  say('setup done');
}

async function servicePatches() { try { const h = await (await fetch(`${SERVICE}/health`)).json(); return h.patches || null; } catch (e) { return { error: e.message }; } }
async function entPos(rcon, sel) { const out = String(await rcon.command(`data get entity ${sel} Pos`).catch(() => '')); const m = out.match(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/); return m ? m.slice(1).map(Number) : null; }
async function entHealth(rcon, sel) { const out = String(await rcon.command(`data get entity ${sel} Health`).catch(() => '')); const m = out.match(/(-?[\d.]+)f/); return m ? Number(m[1]) : null; }

async function encounter(rcon, e, rec) {
  const cmd = async (c, want) => { const out = String(await rcon.command(c).catch((x) => `err ${x.message}`)); if (want && !want.test(out)) rec.errors.push(`${e.id}: ${c.split(' ')[0]} not confirmed: ${out.slice(0, 120)}`); return out; };
  for (const h of HOSTILES) await cmd(`kill @e[type=minecraft:${h}]`);
  await cmd(`spreadplayers ${e.x} ${e.z} 0 1 false ${BOT}`, /Spread/i); await sleep(1500);
  const p = await entPos(rcon, BOT); if (!p) { rec.errors.push(`${e.id}: bot position not read`); return null; }
  let start = p;
  if (e.cond === 'D') { const [x, y, z] = p.map(Math.floor); await cmd(`fill ${x} ${y - 3} ${z} ${x} ${y - 1} ${z} minecraft:air`); await cmd(`tp ${BOT} ${x + 0.5} ${y - 3} ${z + 0.5}`, /Teleported/i); await sleep(1000); start = await entPos(rcon, BOT) || [x + 0.5, y - 3, z + 0.5]; }
  await cmd(`effect give ${BOT} minecraft:instant_health 1 5 true`); await cmd(`effect give ${BOT} minecraft:saturation 1 10 true`);
  const th = (e.bearing * Math.PI) / 180; const zx = Math.round((p[0] + e.dist * Math.cos(th)) * 10) / 10; const zz = Math.round((p[2] + e.dist * Math.sin(th)) * 10) / 10;
  await cmd(`summon minecraft:zombie ${zx} 300 ${zz} {PersistenceRequired:1b,IsBaby:0b,Tags:["n3d"]}`, /Summoned/i);
  await cmd(`spreadplayers ${zx} ${zz} 0 1 false @e[type=minecraft:zombie,tag=n3d,limit=1]`, /Spread/i);
  await sleep(500);
  const zp = await entPos(rcon, '@e[type=minecraft:zombie,tag=n3d,limit=1]');
  const r = { id: e.id, cond: e.cond, t0: iso(), start, zombieStart: zp, health0: await entHealth(rcon, BOT), track: [] };
  const end = Date.now() + ENC_SEC * 1000;
  while (Date.now() < end) { await sleep(5000); r.track.push({ ts: iso(), bot: await entPos(rcon, BOT), zombie: await entPos(rcon, '@e[type=minecraft:zombie,tag=n3d,limit=1]'), hp: await entHealth(rcon, BOT) }); }
  r.t1 = iso();
  await cmd('kill @e[type=minecraft:zombie,tag=n3d]');
  return r;
}

async function runJob(job, dir, st) {
  fs.mkdirSync(dir, { recursive: true });
  const world = path.join(SERVER, 'terrarium'); if (fs.existsSync(world)) fs.renameSync(world, path.join(dir, `world-left-before-${Date.now()}`));
  copyDir(SNAP, world, (n) => n === 'session.lock');
  if (fs.existsSync(VAULT)) fs.renameSync(VAULT, path.join(dir, `vault-left-before-${Date.now()}`)); copyDir(VAULT_SNAP, VAULT);
  for (const f of fs.readdirSync(LOGS)) if (/^(ticks|decisions|deaths|nights|dreams|questions)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, `prev-${f}`));
  const rec = { ...job, encounters: undefined, start0: iso(), errors: [], restarts: 0, patchesStart: await servicePatches(), results: [] };
  const srvLog = path.join(dir, 'server.log'); const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', fs.openSync(srvLog, 'a'), fs.openSync(srvLog, 'a')] });
  let agent = null; let rcon = null;
  try {
    if (!(await waitFor(async () => /Done \(/.test(fs.readFileSync(srvLog, 'utf8')) && portOpen(RCON_PORT), 240000))) throw new Error('server did not start in 4 minutes');
    rcon = createRcon({ port: RCON_PORT, password: rconPassword() });
    for (const c of ['gamerule doDaylightCycle false', 'time set 18000', 'gamerule doMobSpawning false', 'gamerule doImmediateRespawn true', 'gamerule keepInventory true', 'weather clear', 'gamerule doWeatherCycle false']) await rcon.command(c);
    const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(SURVIVAL_|NIGHTLY_|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|MINDBOT_|NATIVE_|WRITE_|DREAM_|CORTEX_)/.test(k)) delete env[k];
    Object.assign(env, armEnv(job)); rec.env = armEnv(job);
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', fs.openSync(agentLog, 'a'), fs.openSync(agentLog, 'a')] }); };
    startAgent();
    if (!(await waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start ticking in 3 minutes');
    for (const e of job.encounters) {
      if (agent.exitCode !== null) { rec.restarts += 1; startAgent(); await sleep(20000); }
      const r = await encounter(rcon, e, rec); if (r) { rec.results.push(r); say(`${job.id} ${e.id} ${e.cond} done (hp ${r.health0} -> ${r.track.length ? r.track[r.track.length - 1].hp : '?'})`); }
    }
    killTree(agent.pid); agent = null;
    await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {});
  } catch (err) { rec.errors.push(err.message); say(`${job.id} failed: ${err.message}`); }
  finally {
    if (agent) killTree(agent.pid);
    try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
    if (!(await waitFor(async () => java.exitCode !== null, 90000, 1000))) { killTree(java.pid); rec.errors.push('server killed after 90 s'); }
    await sleep(2000);
    try { fs.renameSync(world, path.join(dir, 'world-after')); } catch (x) { rec.errors.push(`world not moved: ${x.message}`); }
    for (const f of fs.readdirSync(LOGS)) if (/^(ticks|deaths|questions)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, f));
  }
  rec.patchesEnd = await servicePatches(); rec.end = iso();
  writeJson(path.join(dir, 'job.json'), rec); return rec;
}

/** A plan file plans/<name>.json = { name, jobs: [{ id, arm, view, sample, encounters: [...] }], frozen?: bool }. */
async function runPlan(name, { onJob } = {}) {
  const planFile = path.join(__dirname, 'plans', `${name}.json`); const plan = readJson(planFile); if (!plan) throw new Error(`no plan ${planFile}`);
  if (plan.needFrozen && !fs.existsSync(path.join(__dirname, 'PROTOCOL-FROZEN.json'))) { say('WAIT protocol not frozen'); return; }
  if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const EP = path.join(B, name); const STATE = path.join(B, `state-${name}.json`);
  const lock = path.join(B, 'run.lock'); if (fs.existsSync(lock)) throw new Error(`lock held: ${fs.readFileSync(lock, 'utf8')}`);
  fs.writeFileSync(lock, `${process.pid} ${name} ${iso()}`);
  try {
    const st = readJson(STATE, { created: iso(), planSha: crypto.createHash('sha256').update(fs.readFileSync(planFile)).digest('hex'), done: {} });
    for (const job of plan.jobs) {
      if (st.done[job.id]) continue;
      if (st.stopped) { say(`stopped earlier: ${st.stopped}`); break; }
      const rec = await runJob(job, path.join(EP, job.id), st); st.done[job.id] = { at: iso(), errors: rec.errors, restarts: rec.restarts, n: rec.results.length }; writeJson(STATE, st);
      say(`${job.id} done ${JSON.stringify(st.done[job.id])}`);
      if (rec.errors.length && st.failedOnce && st.failedOnce[job.id]) { st.stopped = `operational: ${job.id} failed twice`; writeJson(STATE, st); break; }
      if (rec.errors.length) { st.failedOnce = { ...(st.failedOnce || {}), [job.id]: true }; }
      if (onJob) { const why = onJob(EP, plan, st); if (why) { st.stopped = why; writeJson(STATE, st); say(`STOP ${why}`); break; } }
    }
    st.finished = plan.jobs.every((j) => st.done[j.id]) || !!st.stopped; writeJson(STATE, st);
  } finally { try { fs.unlinkSync(lock); } catch (_) { /* gone */ } }
}

if (require.main === module) {
  const c = process.argv[2];
  const go = c === '--setup' ? setup() : c === '--plan' ? runPlan(process.argv[3]) : Promise.resolve(console.log('usage: --setup | --plan <name>'));
  go.catch((e) => { say(`error ${e.stack}`); process.exitCode = 1; });
}
module.exports = { makeEncounters, armEnv, COMMON, prng, B, SERVER, SNAP, PORT, RCON_PORT, BOT, copyDir, waitFor, portOpen, rconPassword, entPos, entHealth, killTree, sleep, iso, writeJson, readJson, createRcon, CODE };
