// Learned-avoidance integration: whole-agent SANDBOX runner (derived from control-authority-v2/ca2.js; same episode mechanics).
// Arms: M0 = M controller + bridge B1 + Survival a0; M1 = identical + Survival S1; H = border-fixed hybrid (legacy interface), all on the
// isolated sandbox service :3015 (sandbox/la-int/SERVICE-SETUP.json). COMPATIBILITY.md / PROTOCOL.md.
// (original header follows)
// Control-authority v2: whole-agent SANDBOX runner for H (border-fixed hybrid) vs M (model-first controller).
// Brief: C:/Users/hrisch/Documents/mindbot-model-heavy-controller-execution-20261129.md. Protocol: PROTOCOL.md (frozen before the fresh pilot).
// Arms differ ONLY by MINDBOT_CONTROL (H unset, M 'model'); both MINDBOT_BORDER=hard; same agent code copy (branch claude/control-v2),
// the LIVE model service :3010 (survivala a0 / gathera v5+a0 / makea a0, read back each episode), same world snapshot (live terrarium
// copied 2026-11-29 06:18:12Z), same .env (live minus outside-reaching/training/writing keys). Nothing touches live world, logs, vault, weights.
//   node ca2.js --setup | --dev (feasibility, resumable) | --run (fresh pilot, resumable; needs PROTOCOL-FROZEN) | --score
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const B = path.join(M, 'sandbox', 'la-int'); const SERVER = path.join(B, 'server'); const SNAP = path.join(M, 'sandbox', 'border', 'snapshot', 'terrarium');
const SNAP_TAKEN = path.join(M, 'sandbox', 'border', 'snapshot', 'TAKEN_AT');
const AGENT = path.join(B, 'agent'); const VAULT_SNAP = path.join(M, 'sandbox', 'border', 'vault-snapshot'); const VAULT = path.join(B, 'vault'); const LOGS = path.join(B, 'logs');
const CODE = path.join(M, '.claude', 'worktrees', 'la-bridge', 'agent', 'src');
const PORT = 25568; const RCON_PORT = 25578; const BOT = 'MindBot'; const SERVICE = 'http://127.0.0.1:3015';
const { createRcon } = require(path.join(M, 'agent', 'src', 'brain', 'rcon'));
const COMMON = { CORTEX_PORT: '3015', SURVIVAL_SERVICE: 'gather', SURVIVAL_MODE: 'on', SURVIVAL_REACH: 'border', MINDBOT_BORDER: 'hard' };
const ARM_ENV = { H: { ...COMMON, SURVIVAL_VIEW: 'survivala' }, M0: { ...COMMON, MINDBOT_CONTROL: 'model', MINDBOT_AVOID_BRIDGE: 's1', SURVIVAL_VIEW: 'survivala' },
  M1: { ...COMMON, MINDBOT_CONTROL: 'model', MINDBOT_AVOID_BRIDGE: 's1', SURVIVAL_VIEW: 'survivals1' } };
const BED = '-157.6 71 634.4';
// Development feasibility (NOT the result): 4 x 10 min, matched pit (copied live state as is) and ordinary (by the bed, time 1000).
// Development feasibility (NOT the result; COMPATIBILITY.md gate A6): 3 x 10 min at night (time 13000), reproduction starts of the control-v2
// failures (the copied pit = p4's start; o1's recorded landing point). Never scored as evidence.
const DEV = [
  { id: 'd1-pit-M1', arm: 'M1', start: { kind: 'pit', time: 13000 }, minutes: 10 }, { id: 'd2-pit-M0', arm: 'M0', start: { kind: 'pit', time: 13000 }, minutes: 10 },
  { id: 'd3-ord-M1', arm: 'M1', start: { kind: 'tp', pos: '-175.5 67 594.5', time: 13000 }, minutes: 10 }];
// Fresh pilot: 8 independent pairs (4 pit, 4 ordinary), 30 min per arm. Arm order fixed prospectively (balanced: 2 H-first and
// 2 M-first per condition; generated once from seed 20261129 by makeOrder below and written into PROTOCOL.md). Ordinary starts:
// 4 different surface points (spreadplayers, range 1) inside the 75-wide border centred (-191.5, 608.5); the first arm's exact
// landing position is recorded and the second arm is teleported to the same coordinates. Pit pairs: the copied pit, different times.
const PIT_TIMES = [null, 1000, 7000, 13000]; // null = the copied state's own time
const ORD = [{ x: -176, z: 594, time: 1000 }, { x: -206, z: 594, time: 7000 }, { x: -206, z: 623, time: 13000 }, { x: -176, z: 623, time: 19000 }];
function makeOrder(seed = 20261129) {
  let s = seed >>> 0; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const firsts = (k) => { const a = ['H', 'H', 'M', 'M']; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pit = firsts(); const ord = firsts();
  const plan = [];
  for (let i = 0; i < 4; i++) {
    const pf = pit[i]; const po = pf === 'H' ? ['H', 'M'] : ['M', 'H'];
    for (const arm of po) plan.push({ id: `p${i + 1}-pit-${arm}`, pair: `p${i + 1}`, cond: 'pit', arm, start: { kind: 'pit', time: PIT_TIMES[i] }, minutes: 30 });
    const of = ord[i]; const oo = of === 'H' ? ['H', 'M'] : ['M', 'H'];
    for (const arm of oo) plan.push({ id: `o${i + 1}-ord-${arm}`, pair: `o${i + 1}`, cond: 'ord', arm, start: { kind: 'spread', x: ORD[i].x, z: ORD[i].z, time: ORD[i].time }, minutes: 30 });
  }
  return plan;
}
const PLAN = makeOrder();

const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => { const l = `[lai] ${iso()} ${s}`; console.log(l); fs.mkdirSync(B, { recursive: true }); fs.appendFileSync(path.join(B, 'lai.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const n of fs.readdirSync(src)) { if (skip(n)) continue; const s = path.join(src, n); const d = path.join(dst, n); if (fs.statSync(s).isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
const rconPassword = () => { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; };
function treeSha(dir) { const h = crypto.createHash('sha256'); const walk = (d) => { for (const n of fs.readdirSync(d).sort()) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else if (n.endsWith('.js')) { h.update(path.relative(dir, p)); h.update(fs.readFileSync(p)); } } }; walk(dir); return h.digest('hex'); }

const DROP = /^(MC_PORT|RCON_PORT|RCON_PASSWORD|VAULT_PATH|DECISION_MODE|VIEWER_PORT|NIGHTLY_[A-Z_]+|TEACHER[A-Z_]*|WRITE_[A-Z_]+|DREAM_[A-Z_]+|CONVERSE|SERVER_DIR|CORTEX_BAT|MINDBOT_[A-Z_]+)=/;
function sandboxEnv(liveLines, pw) {
  const kept = liveLines.filter((l) => !DROP.test(l));
  return [...kept, '', '# learned-avoidance integration (analysis/plan-v1/learned-avoidance-integration/)', `MC_PORT=${PORT}`, `RCON_PORT=${RCON_PORT}`, `RCON_PASSWORD=${pw}`,
    `VAULT_PATH=${VAULT}`, 'DECISION_MODE=rules', 'VIEWER_PORT=0', 'CONVERSE=off', `SERVER_DIR=${SERVER}`];
}

async function setup() {
  if (fs.existsSync(path.join(B, 'SETUP-DONE.json'))) { say('setup exists (kept)'); return; }
  copyDir(path.join(M, 'sandbox', 'server'), SERVER, (n) => ['terrarium', 'world', 'logs', 'crash-reports'].includes(n) || /^(hs_err|replay)_pid/.test(n));
  let props = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8');
  props = props.replace(/^server-port=.*$/m, `server-port=${PORT}`).replace(/^query\.port=.*$/m, `query.port=${PORT}`).replace(/^rcon\.port=.*$/m, `rcon.port=${RCON_PORT}`)
    .replace(/^level-name=.*$/m, 'level-name=terrarium').replace(/^motd=.*$/m, 'motd=MindBot la-int SANDBOX');
  fs.writeFileSync(path.join(SERVER, 'server.properties'), props);
  copyDir(CODE, path.join(AGENT, 'src'));
  for (const f of ['package.json', 'brain-map.json']) fs.copyFileSync(path.join(M, 'agent', f), path.join(AGENT, f));
  execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  const live = fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').split(/\r?\n/);
  fs.writeFileSync(path.join(AGENT, '.env'), sandboxEnv(live, rconPassword()).join('\n') + '\n');
  fs.mkdirSync(path.join(LOGS, 'layers'), { recursive: true });
  for (const f of fs.readdirSync(path.join(M, 'sandbox', 'border', 'logs', 'layers'))) { const s = path.join(M, 'sandbox', 'border', 'logs', 'layers', f); if (fs.statSync(s).isFile()) fs.copyFileSync(s, path.join(LOGS, 'layers', f)); }
  const cache = path.join(M, 'sandbox', 'border', 'logs', 'memory-embeddings.json'); if (fs.existsSync(cache)) fs.copyFileSync(cache, path.join(LOGS, 'memory-embeddings.json'));
  writeJson(path.join(B, 'SETUP-DONE.json'), { at: iso(), agentCodeSha: treeSha(path.join(AGENT, 'src')), bridgeCommit: execSync(`git -C "${path.dirname(path.dirname(CODE))}" rev-parse HEAD`).toString().trim(),
    snapshotTakenAt: fs.readFileSync(SNAP_TAKEN, 'utf8').trim(), envKeys: fs.readFileSync(path.join(AGENT, '.env'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => l.split('=')[0]) });
  say('setup done');
}

async function servicePatches() { try { const h = await (await fetch(`${SERVICE}/health`)).json(); return h.patches || null; } catch (e) { return { error: e.message }; } }
async function serverPos(rcon) { const out = String(await rcon.command(`data get entity ${BOT} Pos`).catch(() => '')); const m = out.match(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/); return m ? m.slice(1).map(Number) : null; }

async function episode(e, EP, st) {
  const dir = path.join(EP, e.id); fs.mkdirSync(dir, { recursive: true });
  const world = path.join(SERVER, 'terrarium'); if (fs.existsSync(world)) fs.renameSync(world, path.join(dir, `world-left-before-${Date.now()}`));
  copyDir(SNAP, world, (n) => n === 'session.lock');
  if (fs.existsSync(VAULT)) fs.renameSync(VAULT, path.join(dir, `vault-left-before-${Date.now()}`)); copyDir(VAULT_SNAP, VAULT);
  for (const f of fs.readdirSync(LOGS)) if (/^(ticks|decisions|deaths|nights|dreams|questions)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, `prev-${f}`));
  const rec = { ...e, start0: iso(), errors: [], restarts: 0, patchesStart: await servicePatches() };
  const srvLog = path.join(dir, 'server.log'); const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', fs.openSync(srvLog, 'a'), fs.openSync(srvLog, 'a')] });
  let agent = null; let rcon = null;
  try {
    if (!(await waitFor(async () => /Done \(/.test(fs.readFileSync(srvLog, 'utf8')) && portOpen(RCON_PORT), 240000))) throw new Error('server did not start in 4 minutes');
    rcon = createRcon({ port: RCON_PORT, password: rconPassword() });
    rec.border = String(await rcon.command('worldborder get').catch((x) => `err ${x.message}`)).trim();
    const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(SURVIVAL_|NIGHTLY_|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|MINDBOT_|WRITE_|DREAM_)/.test(k)) delete env[k];
    Object.assign(env, ARM_ENV[e.arm]);
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', fs.openSync(agentLog, 'a'), fs.openSync(agentLog, 'a')] }); };
    startAgent();
    if (!(await waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start ticking in 3 minutes');
    const cmd = async (c, want) => { const out = String(await rcon.command(c).catch((x) => `err ${x.message}`)); if (want && !want.test(out)) rec.errors.push(`${c.split(' ')[0]} not confirmed: ${out.slice(0, 100)}`); return out; };
    const s = e.start;
    if (s.kind === 'tp') { await cmd(`tp ${BOT} ${s.pos}`, /Teleported/i); }
    if (s.kind === 'spread') {
      const pairPos = st.pairStart && st.pairStart[e.pair];
      if (pairPos) await cmd(`tp ${BOT} ${pairPos.join(' ')}`, /Teleported/i);
      else { await cmd(`spreadplayers ${s.x} ${s.z} 0 1 false ${BOT}`, /Spread/i); await sleep(1500); const p = await serverPos(rcon); if (p) { st.pairStart = st.pairStart || {}; st.pairStart[e.pair] = p; rec.pairStartSet = p; } else rec.errors.push('spread position not read'); }
    }
    if (s.time != null) await cmd(`time set ${s.time}`, /Set the time/i);
    await sleep(3000);
    rec.time = String(await rcon.command('time query daytime').catch(() => '')).trim();
    rec.playStart = iso(); rec.posLog = []; say(`${e.id} playing ${e.minutes} min (${rec.time})`);
    const end = Date.now() + e.minutes * 60000;
    while (Date.now() < end) {
      const p = await serverPos(rcon); rec.posLog.push({ ts: iso(), pos: p });
      await sleep(30000);
      if (agent.exitCode !== null) { rec.restarts += 1; await sleep(5000); startAgent(); }
    }
    rec.playEnd = iso(); rec.posLog.push({ ts: iso(), pos: await serverPos(rcon) });
    killTree(agent.pid); agent = null;
    await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {});
  } catch (err) { rec.errors.push(err.message); say(`${e.id} failed: ${err.message}`); }
  finally {
    if (agent) killTree(agent.pid);
    try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
    if (!(await waitFor(async () => java.exitCode !== null, 90000, 1000))) { killTree(java.pid); rec.errors.push('server killed after 90 s'); }
    await sleep(2000);
    try { fs.renameSync(world, path.join(dir, 'world-after')); } catch (x) { rec.errors.push(`world not moved: ${x.message}`); }
    for (const f of fs.readdirSync(LOGS)) if (/^(ticks|deaths)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, f));
  }
  rec.patchesEnd = await servicePatches(); rec.end = iso();
  writeJson(path.join(dir, 'episode.json'), rec); return rec;
}

async function runPlan(plan, name, { needFrozen, onPair } = {}) {
  if (needFrozen && !fs.existsSync(path.join(B, 'PROTOCOL-FROZEN'))) { say('WAIT protocol not frozen'); return; }
  if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const EP = path.join(B, name); const STATE = path.join(B, `state-${name}.json`);
  const lock = path.join(B, 'run.lock'); if (fs.existsSync(lock)) throw new Error(`lock held: ${fs.readFileSync(lock, 'utf8')}`);
  fs.writeFileSync(lock, `${process.pid} ${name} ${iso()}`);
  try {
    const st = readJson(STATE, { created: iso(), done: {} });
    for (const e of plan) {
      if (st.done[e.id]) continue;
      if (st.stopped) { say(`stopped earlier: ${st.stopped}`); break; }
      const rec = await episode(e, EP, st); st.done[e.id] = { at: iso(), errors: rec.errors, restarts: rec.restarts }; writeJson(STATE, st);
      say(`${e.id} done ${JSON.stringify(st.done[e.id])}`);
      if (onPair) { const why = onPair(EP, plan, st); if (why) { st.stopped = why; writeJson(STATE, st); say(`STOP ${why}`); break; } }
    }
    if (name === 'fresh' && !st.scored && (st.stopped || plan.every((e) => st.done[e.id]))) {
      const v = require('./lai_score').scoreFresh(EP, plan, st); writeJson(path.join(B, 'verdict-fresh.json'), v); st.scored = iso(); writeJson(STATE, st); say(`VERDICT ${JSON.stringify(v.summary)}`);
    }
    if (name === 'dev' && plan.every((e) => st.done[e.id])) { const v = require('./feas').feasibility(EP, plan); writeJson(path.join(B, 'dev-feasibility.json'), v); say(`DEV ${JSON.stringify(v.summary)}`); }
  } finally { try { fs.unlinkSync(lock); } catch (_) { /* gone */ } }
}

if (require.main === module) {
  const c = process.argv[2];
  const go = c === '--setup' ? setup() : c === '--dev' ? runPlan(DEV, 'dev') : c === '--run' ? runPlan(PLAN, 'fresh', { needFrozen: true, onPair: (EP, plan, st) => require('./lai_score').harmStop(EP, plan, st) })
    : c === '--order' ? Promise.resolve(console.log(JSON.stringify(PLAN.map((e) => [e.id, e.start]), null, 0))) : Promise.resolve(console.log('usage: --setup | --dev | --run | --order'));
  go.catch((e) => { say(`error ${e.stack}`); process.exitCode = 1; });
}
module.exports = { sandboxEnv, DROP, PLAN, DEV, ARM_ENV, makeOrder };
