// Eat-feasibility matched trial (CONTROL-27-DIAGNOSIS §7): whole-creature SANDBOX runner. Protocol: PROTOCOL.md (frozen in FROZEN.json
// before any trial episode). Arms differ ONLY by env flags on ONE agent code copy (branch claude/eat-feasibility):
//   H  = live-equivalent creature (flags unset)       F1 = H + EAT_FEASIBLE=on       F2 = F1 + EXPLORE_ROLES=gather (stage 2, conditional)
// Own isolated sandbox: sandbox/eatf (server copy on 25568/25578, agent copy, vault copy) and its own model service :3017 serving the LIVE
// patch set (survivala a0 / gathera v5+a0 / makea a0, copied read-only from logs/layers/patches). Nothing touches live, sandbox/goc or :3016.
// Needs the GPU/gameplay lock: refuses to run while logs/layers/write/write.lock exists; holds it while running; renames it on exit.
//   node eft.js --setup | --gen | --run <stage1|stage2> | --stop-service
const fs = require('fs'); const path = require('path'); const net = require('net'); const crypto = require('crypto');
const { spawn, execSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const B = path.join(M, 'sandbox', 'eatf'); const SERVER = path.join(B, 'server'); const AGENT = path.join(B, 'agent'); const VAULT = path.join(B, 'vault'); const LOGS = path.join(B, 'logs');
const SVC = path.join(B, 'code'); const SVC_PORT = 3017; const PORT = 25568; const RCON_PORT = 25578; const BOT = 'MindBot';
const SNAP = path.join(M, 'sandbox', 'border', 'snapshot', 'terrarium'); const VAULT_SNAP = path.join(M, 'sandbox', 'border', 'vault-snapshot');
const CODE = path.join(M, '.claude', 'worktrees', 'eat-feasibility', 'agent', 'src');
const WRITE_LOCK = path.join(M, 'logs', 'layers', 'write', 'write.lock');
const EPFILE = path.join(B, 'episode.txt');
const HOSTILES = ['zombie', 'skeleton', 'spider', 'creeper', 'enderman', 'witch', 'zombie_villager', 'drowned', 'husk', 'slime', 'cave_spider', 'phantom'];
const PATCHES_WANT = { gathera: 'v5+a0', survivala: 'a0', makea: 'a0' };
const ARM_ENV = { H: {}, F1: { EAT_FEASIBLE: 'on' }, F2: { EAT_FEASIBLE: 'on', EXPLORE_ROLES: 'gather' } };
const DROP = /^(MC_PORT|RCON_PORT|RCON_PASSWORD|VAULT_PATH|DECISION_MODE|VIEWER_PORT|NIGHTLY_[A-Z_]+|TEACHER[A-Z_]*|WRITE_[A-Z_]+|DREAM_[A-Z_]+|CONVERSE|SERVER_DIR|CORTEX_BAT|CORTEX_PORT|MINDBOT_[A-Z_]+|NATIVE_[A-Z_]+|GATHER_OUTCOME|GOC_[A-Z_]+|EAT_FEASIBLE|EXPLORE_ROLES)=/;
const ENV_STRIP = /^(SURVIVAL_|NIGHTLY_|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|MINDBOT_|NATIVE_|WRITE_|DREAM_|CORTEX_|GOC_|EAT_)/;

// ---- the registered design (PROTOCOL.md): 4 matched pairs x 4 episodes x 6 min, ABBA pair order ----
const CENTER = [-191.5, 608.5]; const SPREAD = 26; const PIT = '-173.7 2 643.5';
const KIT = [['bread', 6], ['dirt', 16]];
const FOOD_TARGET = 11; const EPISODE_SEC = 360; const EPISODE_SEC_DEV = { v: null }; // dev check only (90 s)
const KINDS = [{ k: 'day', time: 1000 }, { k: 'day', time: 6000 }, { k: 'dusk', time: 11800 }, { k: 'pit', time: 13500 }];
const ORDER = [['H', 'F1'], ['F1', 'H'], ['F1', 'H'], ['H', 'F1']];
function prng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function makePlans() {
  const pairs = [];
  for (let p = 0; p < 4; p++) {
    const r = prng(7301 + p);
    const eps = KINDS.map((kd, i) => ({ id: `p${p + 1}-e${i + 1}-${kd.k}`, kind: kd.k, time: kd.time,
      ...(kd.k === 'pit' ? { tp: PIT } : { x: Math.round((CENTER[0] + (r() * 2 - 1) * SPREAD) * 10) / 10, z: Math.round((CENTER[1] + (r() * 2 - 1) * SPREAD) * 10) / 10 }) }));
    pairs.push({ pair: `p${p + 1}`, episodes: eps });
  }
  const stage1 = { name: 'stage1', jobs: [] }; const stage2 = { name: 'stage2', condition: 'run only if stage-1 is VALID, no harm stop, and F1 pooled own-choice share <= 0.70', jobs: [] };
  pairs.forEach((pp, i) => { for (const arm of ORDER[i]) stage1.jobs.push({ id: `${pp.pair}-${arm}`, pair: pp.pair, arm, episodes: pp.episodes }); stage2.jobs.push({ id: `${pp.pair}-F2`, pair: pp.pair, arm: 'F2', episodes: pp.episodes }); });
  return { stage1, stage2 };
}

// ---- helpers ----
const iso = () => new Date().toISOString(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => { const l = `[eft] ${iso()} ${s}`; console.log(l); fs.mkdirSync(B, { recursive: true }); fs.appendFileSync(path.join(B, 'eft.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const n of fs.readdirSync(src)) { if (skip(n)) continue; const s = path.join(src, n); const d = path.join(dst, n); if (fs.statSync(s).isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
const rconPassword = () => { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; };
function treeSha(dir) { const h = crypto.createHash('sha256'); const walk = (d) => { for (const n of fs.readdirSync(d).sort()) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) { if (n !== '__pycache__') walk(p); } else if (/\.(js|py)$/.test(n)) { h.update(path.relative(dir, p)); h.update(fs.readFileSync(p)); } } }; walk(dir); return h.digest('hex'); }
// RCON reply parsers (1.21.4 SNBT)
const parsePos = (out) => { const m = String(out).match(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/); return m ? m.slice(1).map(Number) : null; };
const parseNum = (out) => { const m = String(out).match(/entity data: (-?[\d.]+)[fdbsL]?\s*$/); return m ? Number(m[1]) : null; };
// Top-level items of the SNBT list (depth-aware, so nested components are kept inside their item); id/count read at the item's own depth.
function parseInventory(out) {
  const s = String(out); const start = s.indexOf('['); const inv = {}; if (start < 0) return inv;
  let depth = 0; let itemStart = -1;
  for (let i = start + 1; i < s.length; i++) {
    const ch = s[i];
    if (ch === '{' || ch === '[') { if (depth === 0 && ch === '{') itemStart = i; depth += 1; }
    else if (ch === '}' || ch === ']') {
      if (depth === 0) break; depth -= 1;
      if (depth === 0 && ch === '}' && itemStart >= 0) {
        const item = s.slice(itemStart + 1, i); let top = ''; let d = 0; for (const c of item) { if (c === '{' || c === '[') d += 1; else if (c === '}' || c === ']') d -= 1; else if (d === 0) top += c; }
        const id = (top.match(/id: "minecraft:([a-z0-9_]+)"/) || [])[1]; const c = (top.match(/count: (\d+)/) || [])[1];
        if (id) inv[id] = (inv[id] || 0) + (c ? Number(c) : 1); itemStart = -1;
      }
    }
  }
  return inv;
}

async function setup() {
  if (fs.existsSync(path.join(B, 'SETUP-DONE.json'))) { say('setup exists (kept)'); return; }
  const wt = path.dirname(path.dirname(CODE));
  if (execSync(`git -C "${wt}" status --porcelain -- agent/src`).toString().trim()) throw new Error('agent/src has uncommitted changes; commit first');
  copyDir(path.join(M, 'sandbox', 'server'), SERVER, (n) => ['terrarium', 'world', 'logs', 'crash-reports'].includes(n) || /^(hs_err|replay)_pid/.test(n));
  let props = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8');
  props = props.replace(/^server-port=.*$/m, `server-port=${PORT}`).replace(/^query\.port=.*$/m, `query.port=${PORT}`).replace(/^rcon\.port=.*$/m, `rcon.port=${RCON_PORT}`)
    .replace(/^level-name=.*$/m, 'level-name=terrarium').replace(/^motd=.*$/m, 'motd=MindBot eat-feasibility SANDBOX');
  fs.writeFileSync(path.join(SERVER, 'server.properties'), props);
  copyDir(CODE, path.join(AGENT, 'src'), (n) => n === '__pycache__');
  for (const f of ['package.json', 'brain-map.json']) fs.copyFileSync(path.join(M, 'agent', f), path.join(AGENT, f));
  execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  const live = fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').split(/\r?\n/).filter((l) => !DROP.test(l));
  fs.writeFileSync(path.join(AGENT, '.env'), [...live, '', '# eat-feasibility trial sandbox (analysis/plan-v1/eat-feasibility-trial/)', `MC_PORT=${PORT}`, `RCON_PORT=${RCON_PORT}`, `RCON_PASSWORD=${rconPassword()}`,
    `VAULT_PATH=${VAULT}`, 'DECISION_MODE=rules', 'VIEWER_PORT=0', 'CONVERSE=off', `SERVER_DIR=${SERVER}`, `CORTEX_PORT=${SVC_PORT}`, 'GATHER_OUTCOME=on', `GOC_EPISODE_FILE=${EPFILE}`].join('\n') + '\n');
  fs.mkdirSync(path.join(LOGS, 'layers'), { recursive: true });
  for (const f of fs.readdirSync(path.join(M, 'sandbox', 'border', 'logs', 'layers'))) { const s = path.join(M, 'sandbox', 'border', 'logs', 'layers', f); if (fs.statSync(s).isFile()) fs.copyFileSync(s, path.join(LOGS, 'layers', f)); }
  const cache = path.join(M, 'sandbox', 'border', 'logs', 'memory-embeddings.json'); if (fs.existsSync(cache)) fs.copyFileSync(cache, path.join(LOGS, 'memory-embeddings.json'));
  copyDir(path.join(M, 'agent', 'src', 'cortex'), path.join(SVC, 'agent', 'src', 'cortex'), (n) => n === '__pycache__');
  const PD = path.join(SVC, 'logs', 'layers', 'patches'); fs.mkdirSync(PD, { recursive: true }); const LP = path.join(M, 'logs', 'layers', 'patches');
  for (const f of ['gathera-current.json', 'survivala-current.json', 'makea-current.json', 'gather-v5.pt', 'gather-a0-empty.pt', 'survival-a0-empty.pt', 'make-a0-empty.pt']) fs.copyFileSync(path.join(LP, f), path.join(PD, f));
  writeJson(path.join(B, 'SETUP-DONE.json'), { at: iso(), agentCodeSha: treeSha(path.join(AGENT, 'src')), branchCommit: execSync(`git -C "${wt}" rev-parse HEAD`).toString().trim(),
    cortexSha: treeSha(path.join(SVC, 'agent', 'src', 'cortex')), patches: Object.fromEntries(fs.readdirSync(PD).map((f) => [f, sha(path.join(PD, f))])),
    snapshotTakenAt: fs.readFileSync(path.join(M, 'sandbox', 'border', 'snapshot', 'TAKEN_AT'), 'utf8').trim(),
    envKeys: fs.readFileSync(path.join(AGENT, '.env'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => l.split('=')[0]) });
  say('setup done');
}

async function health() { try { return await (await fetch(`http://127.0.0.1:${SVC_PORT}/health`)).json(); } catch (e) { return { error: e.message }; } }
const patchesOk = (h) => !!(h && h.patches && Object.entries(PATCHES_WANT).every(([k, v]) => h.patches[k] === v));
async function ensureService() {
  if (patchesOk(await health())) return;
  if (await portOpen(SVC_PORT)) throw new Error(`:${SVC_PORT} is open but does not serve the live patch set`);
  const log = fs.openSync(path.join(B, 'service.log'), 'a');
  const p = spawn(path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'), [path.join(SVC, 'agent', 'src', 'cortex', 'layer_service.py'), '--layers', 'gather', '--port', String(SVC_PORT)], { cwd: M, stdio: ['ignore', log, log], detached: true });
  p.unref(); fs.writeFileSync(path.join(B, 'service.pid'), String(p.pid)); say(`service starting pid ${p.pid}`);
  if (!(await waitFor(async () => patchesOk(await health()), 600000, 5000))) throw new Error('service did not come up with the live patch set in 10 minutes');
  say(`service up ${JSON.stringify((await health()).patches)}`);
}
function stopService() { const f = path.join(B, 'service.pid'); if (fs.existsSync(f)) { killTree(Number(fs.readFileSync(f, 'utf8'))); fs.renameSync(f, `${f}.stopped-${Date.now()}`); say('service stopped'); } }

async function episode(rcon, e, job, rec, st) {
  const errs = []; const cmd = async (c, want) => { const out = String(await rcon.command(c).catch((x) => `err ${x.message}`)); if (want && !want.test(out)) errs.push(`${e.id}: ${c.split(' ')[0]} not confirmed: ${out.slice(0, 120)}`); return out; };
  fs.writeFileSync(EPFILE, '');
  for (const h of HOSTILES) await cmd(`kill @e[type=minecraft:${h}]`);
  await cmd('kill @e[type=minecraft:item]');
  const key = `${job.pair}/${e.id}`;
  if (e.tp) await cmd(`tp ${BOT} ${e.tp}`, /Teleported/i);
  else if (st.starts && st.starts[key]) await cmd(`tp ${BOT} ${st.starts[key].join(' ')}`, /Teleported/i);
  else { await cmd(`spreadplayers ${e.x} ${e.z} 0 1 false ${BOT}`, /Spread/i); await sleep(1500); const p = parsePos(await cmd(`data get entity ${BOT} Pos`)); if (p) { st.starts = st.starts || {}; st.starts[key] = p; } else errs.push(`${e.id}: start position not read`); }
  await cmd(`time set ${e.time}`, /Set the time/i);
  await cmd(`clear ${BOT}`); for (const [it, n] of KIT) await cmd(`give ${BOT} minecraft:${it} ${n}`, /Gave/i);
  await cmd(`effect clear ${BOT}`); await cmd(`effect give ${BOT} minecraft:instant_health 1 5 true`);
  // Declared arranged start: drain the food bar to <= FOOD_TARGET (saturation drains first, so it ends at 0) with a strong Hunger effect.
  const food = async () => parseNum(await cmd(`data get entity ${BOT} foodLevel`));
  let f = await food(); const drainEnd = Date.now() + 90000;
  if (f != null && f > FOOD_TARGET) { await cmd(`effect give ${BOT} minecraft:hunger 90 79 true`); while (Date.now() < drainEnd) { f = await food(); if (f != null && f <= FOOD_TARGET) break; await sleep(150); } await cmd(`effect clear ${BOT} minecraft:hunger`); }
  const r = { id: e.id, kind: e.kind, t0: iso(), start: parsePos(await cmd(`data get entity ${BOT} Pos`)), food0: await food(), health0: parseNum(await cmd(`data get entity ${BOT} Health`)), inv0: parseInventory(await cmd(`data get entity ${BOT} Inventory`)), track: [] };
  if (!(r.food0 != null && r.food0 <= FOOD_TARGET)) errs.push(`${e.id}: food drain did not reach ${FOOD_TARGET} (food ${r.food0})`);
  fs.writeFileSync(EPFILE, `${job.id}/${e.id}`);
  r.playStart = iso(); const end = Date.now() + (EPISODE_SEC_DEV.v || EPISODE_SEC) * 1000;
  while (Date.now() < end) { await sleep(10000); r.track.push({ ts: iso(), pos: parsePos(await cmd(`data get entity ${BOT} Pos`)), hp: parseNum(await cmd(`data get entity ${BOT} Health`)), food: await food() }); }
  r.playEnd = iso(); fs.writeFileSync(EPFILE, '');
  r.food1 = await food(); r.inv1 = parseInventory(await cmd(`data get entity ${BOT} Inventory`)); r.end = parsePos(await cmd(`data get entity ${BOT} Pos`));
  r.errors = errs; rec.errors.push(...errs); return r;
}

async function runJob(job, dir, st) {
  fs.mkdirSync(dir, { recursive: true });
  const world = path.join(SERVER, 'terrarium'); if (fs.existsSync(world)) fs.renameSync(world, path.join(dir, `world-left-before-${Date.now()}`));
  copyDir(SNAP, world, (n) => n === 'session.lock');
  if (fs.existsSync(VAULT)) fs.renameSync(VAULT, path.join(dir, `vault-left-before-${Date.now()}`)); copyDir(VAULT_SNAP, VAULT);
  for (const f of fs.readdirSync(LOGS)) if (/^(ticks|decisions|deaths|nights|dreams|questions|gather-attempts)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, `prev-${f}`));
  const rec = { id: job.id, pair: job.pair, arm: job.arm, armEnv: ARM_ENV[job.arm], start0: iso(), errors: [], restarts: 0, serviceStart: await health(), results: [] };
  const srvLog = path.join(dir, 'server.log'); const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', fs.openSync(srvLog, 'a'), fs.openSync(srvLog, 'a')] });
  let agent = null; let rcon = null;
  try {
    if (!(await waitFor(async () => /Done \(/.test(fs.readFileSync(srvLog, 'utf8')) && portOpen(RCON_PORT), 240000))) throw new Error('server did not start in 4 minutes');
    const { createRcon } = require(path.join(M, 'agent', 'src', 'brain', 'rcon'));
    rcon = createRcon({ port: RCON_PORT, password: rconPassword() });
    for (const c of ['gamerule doDaylightCycle true', 'gamerule doMobSpawning true', 'gamerule doImmediateRespawn true', 'gamerule keepInventory false', 'weather clear', 'gamerule doWeatherCycle false']) await rcon.command(c);
    const env = { ...process.env }; for (const k of Object.keys(env)) if (ENV_STRIP.test(k)) delete env[k];
    Object.assign(env, ARM_ENV[job.arm]);
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', fs.openSync(agentLog, 'a'), fs.openSync(agentLog, 'a')] }); };
    startAgent();
    if (!(await waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start ticking in 3 minutes');
    for (const e of job.episodes) {
      if (agent.exitCode !== null) { rec.restarts += 1; startAgent(); await sleep(20000); }
      const r = await episode(rcon, e, job, rec, st); rec.results.push(r);
      say(`${job.id} ${e.id} done (food ${r.food0} -> ${r.food1}, hp ${r.health0} -> ${r.track.length ? r.track[r.track.length - 1].hp : '?'})`);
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
    for (const f of fs.readdirSync(LOGS)) if (/^(ticks|deaths|questions|gather-attempts)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, f));
  }
  rec.serviceEnd = await health(); rec.end = iso();
  writeJson(path.join(dir, 'job.json'), rec); return rec;
}

function checkFrozen() {
  const fz = readJson(path.join(__dirname, 'FROZEN.json')); if (!fz) throw new Error('protocol not frozen (FROZEN.json missing)');
  for (const [f, h] of Object.entries(fz.shas || {})) if (sha(path.join(__dirname, f)) !== h) throw new Error(`${f} changed since freeze`);
  const setupDone = readJson(path.join(B, 'SETUP-DONE.json')); if (!setupDone) throw new Error('setup not done');
  if (treeSha(path.join(AGENT, 'src')) !== setupDone.agentCodeSha) throw new Error('sandbox agent code changed since setup');
  if (fz.agentCodeSha && fz.agentCodeSha !== setupDone.agentCodeSha) throw new Error('sandbox agent code differs from the frozen sha');
  return fz;
}

async function runStage(name) {
  checkFrozen();
  const plan = readJson(path.join(__dirname, 'plans', `${name}.json`)); if (!plan) throw new Error(`no plan ${name}`);
  if (name === 'stage2') { const v = readJson(path.join(B, 'verdict-stage1.json')); if (!v || !v.stage2Allowed) { say(`stage2 not allowed by the stage-1 verdict (${v ? v.stage2Why : 'no verdict'})`); return; } }
  if (fs.existsSync(WRITE_LOCK)) throw new Error(`GPU/gameplay lock held: ${fs.readFileSync(WRITE_LOCK, 'utf8').slice(0, 200)}`);
  if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const lock = path.join(B, 'run.lock'); if (fs.existsSync(lock)) throw new Error(`run lock held: ${fs.readFileSync(lock, 'utf8')}`);
  fs.mkdirSync(path.dirname(WRITE_LOCK), { recursive: true });
  fs.writeFileSync(WRITE_LOCK, JSON.stringify({ pid: process.pid, by: 'eat-feasibility-trial', ts: iso(), why: `sandbox eat-feasibility matched trial ${name} (CONTROL-27-DIAGNOSIS §7)` }));
  fs.writeFileSync(lock, `${process.pid} ${name} ${iso()}`);
  const STATE = path.join(B, `state-${name}.json`); const st = readJson(STATE, { created: iso(), planSha: sha(path.join(__dirname, 'plans', `${name}.json`)), done: {} });
  if (name === 'stage2') st.starts = (readJson(path.join(B, 'state-stage1.json')) || {}).starts || {};
  try {
    await ensureService();
    const score = require('./eft_score');
    for (const job of plan.jobs) {
      if (st.done[job.id]) continue; if (st.stopped) break;
      const jdir = path.join(B, name, job.id); if (fs.existsSync(jdir)) fs.renameSync(jdir, `${jdir}-attempt-failed-${Date.now()}`); // keep a failed attempt's raw data
      const rec = await runJob(job, jdir, st); st.done[job.id] = { at: iso(), errors: rec.errors, restarts: rec.restarts, n: rec.results.length }; writeJson(STATE, st);
      say(`${job.id} done ${JSON.stringify(st.done[job.id])}`);
      if (rec.errors.length && st.failedOnce && st.failedOnce[job.id]) { st.stopped = `operational: ${job.id} failed twice`; writeJson(STATE, st); break; }
      if (rec.errors.some((x) => /did not start|killed|not moved/.test(x))) { st.failedOnce = { ...(st.failedOnce || {}), [job.id]: true }; delete st.done[job.id]; writeJson(STATE, st); continue; }
      const why = score.harmStop(path.join(B, name), plan, st, name === 'stage2' ? path.join(B, 'stage1') : null); if (why) { st.stopped = `harm: ${why}`; writeJson(STATE, st); say(`STOP ${why}`); break; }
    }
    st.finished = plan.jobs.every((j) => st.done[j.id]) || !!st.stopped; writeJson(STATE, st);
    if (st.finished && !st.scored) {
      const v = name === 'stage1' ? score.scoreStage1(path.join(B, 'stage1'), plan, st) : score.scoreStage2(path.join(B, 'stage2'), plan, st, path.join(B, 'stage1'), readJson(path.join(__dirname, 'plans', 'stage1.json')));
      writeJson(path.join(B, `verdict-${name}.json`), v); st.scored = iso(); writeJson(STATE, st); say(`VERDICT ${name} ${JSON.stringify(v.summary)}`);
    }
  } finally {
    try { fs.unlinkSync(lock); } catch (_) { /* gone */ }
    const s2next = name === 'stage1' && (readJson(path.join(B, 'verdict-stage1.json')) || {}).stage2Allowed;
    if (!s2next) stopService();
    try { fs.renameSync(WRITE_LOCK, `${WRITE_LOCK}.eat-feasibility-trial-released-${iso().replace(/[:.]/g, '')}`); } catch (_) { /* gone */ }
  }
}

// Harness check (never part of any verdict): ONE 90-s H episode at a start used by no stage (seed 7399), in sandbox/eatf/dev.
// Checks the in-game mechanics only (food drain, RCON reads, patch read-back, ticks in window, episode attribution); no outcome is compared.
async function devCheck() {
  checkFrozen();
  if (fs.existsSync(WRITE_LOCK)) throw new Error(`GPU/gameplay lock held: ${fs.readFileSync(WRITE_LOCK, 'utf8').slice(0, 200)}`);
  if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const out = path.join(B, 'dev-check.json'); if (readJson(out)) { say('dev check exists (kept)'); return readJson(out); }
  fs.writeFileSync(WRITE_LOCK, JSON.stringify({ pid: process.pid, by: 'eat-feasibility-trial', ts: iso(), why: 'harness dev check (one 90-s episode, not part of any verdict)' }));
  let res;
  try {
    await ensureService();
    const r = prng(7399); const ep = { id: 'dev-e1-day', kind: 'day', time: 1000, x: Math.round((CENTER[0] + (r() * 2 - 1) * SPREAD) * 10) / 10, z: Math.round((CENTER[1] + (r() * 2 - 1) * SPREAD) * 10) / 10 };
    const savedSec = EPISODE_SEC_DEV.v; EPISODE_SEC_DEV.v = 90;
    const job = { id: 'dev-H', pair: 'dev', arm: 'H', episodes: [ep] };
    const jdir = path.join(B, 'dev', 'dev-H'); if (fs.existsSync(jdir)) fs.renameSync(jdir, `${jdir}-earlier-${Date.now()}`);
    const rec = await runJob(job, jdir, {}); EPISODE_SEC_DEV.v = savedSec;
    const L = require('./eft_score').loadJob(jdir); const e = rec.results[0] || {};
    const st = e.playStart ? require('./eft_score').episodeStats(L, e) : null;
    const checks = { noJobErrors: rec.errors.length === 0, patchesStartEnd: patchesOk(rec.serviceStart) && patchesOk(rec.serviceEnd), foodDrained: e.food0 != null && e.food0 >= 6 && e.food0 <= FOOD_TARGET,
      inventoryRead: !!(e.inv0 && e.inv0.bread === 6 && e.inv0.dirt === 16), positionRead: !!(e.start && e.end), ticksInWindow: !!(st && st.ticks >= 20), unknownZero: !!(st && st.unknown === 0),
      obsV2: L.ticks.some((t) => t.aff && t.aff.obs === 'v2'), deathsFileOrNone: true };
    res = { at: iso(), pass: Object.values(checks).every(Boolean), checks, episode: e.id, food0: e.food0, inv0: e.inv0, ticks: st && st.ticks, errors: rec.errors };
  } catch (err) { res = { at: iso(), pass: false, error: err.message }; }
  finally { try { fs.renameSync(WRITE_LOCK, `${WRITE_LOCK}.eat-feasibility-dev-released-${iso().replace(/[:.]/g, '')}`); } catch (_) { /* gone */ } }
  writeJson(out, res); say(`DEV CHECK ${JSON.stringify(res)}`); return res;
}

if (require.main === module) {
  const c = process.argv[2];
  if (c === '--dev') { devCheck().then((r) => { process.exitCode = r && r.pass ? 0 : 2; }).catch((e) => { say(`error ${e.stack}`); process.exitCode = 1; }); return; }
  const go = c === '--setup' ? setup()
    : c === '--gen' ? Promise.resolve((() => { const p = makePlans(); writeJson(path.join(__dirname, 'plans', 'stage1.json'), p.stage1); writeJson(path.join(__dirname, 'plans', 'stage2.json'), p.stage2); console.log('plans written'); })())
      : c === '--run' ? runStage(process.argv[3]) : c === '--stop-service' ? Promise.resolve(stopService()) : Promise.resolve(console.log('usage: --setup | --gen | --run <stage1|stage2> | --stop-service'));
  go.catch((e) => { say(`error ${e.stack}`); process.exitCode = 1; });
}
module.exports = { makePlans, parsePos, parseNum, parseInventory, ARM_ENV, KIT, FOOD_TARGET, EPISODE_SEC, B };
