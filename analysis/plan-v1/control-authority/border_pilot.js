// B2: matched whole-agent SANDBOX pilot of the border control-path fix (PILOT-PROTOCOL.md; frozen before any episode).
// Arms differ ONLY by MINDBOT_BORDER (B = unset = the live code path; H = 'hard'). Same agent code copy (branch claude/border-audit,
// default-off flag), the LIVE model weights (the live layer service on :3010 serves survivala a0 / gathera v5+a0 / makea a0 to both
// arms; read back each episode), the same world snapshot (live terrarium copied 2026-11-29 06:18:12Z), same .env (the live one minus
// anything that reaches outside the sandbox, trains or writes weights), same starts. Nothing touches the live world, logs, vault or weights.
//   node border_pilot.js --setup     (once)      node border_pilot.js --run (resumable)     node border_pilot.js --score (once)
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const B = path.join(M, 'sandbox', 'border'); const SERVER = path.join(B, 'server'); const SNAP = path.join(B, 'snapshot', 'terrarium');
const AGENT = path.join(B, 'agent'); const VAULT_SNAP = path.join(B, 'vault-snapshot'); const VAULT = path.join(B, 'vault'); const LOGS = path.join(B, 'logs');
const EP = path.join(B, 'episodes'); const STATE = path.join(B, 'state.json'); const CODE = path.join(M, '.claude', 'worktrees', 'border-audit', 'agent', 'src');
const PORT = 25566; const RCON_PORT = 25576; const BOT = 'MindBot'; const SERVICE = 'http://127.0.0.1:3010';
const { createRcon } = require(path.join(M, 'agent', 'src', 'brain', 'rcon'));
const PLAN = [ // ABBA; pit = the copied live state (no teleport); ord = ordinary surface start by its bed at morning, both arms identical
  { id: 'e1-pit-B', arm: 'B', start: 'pit' }, { id: 'e2-pit-H', arm: 'H', start: 'pit' },
  { id: 'e3-ord-H', arm: 'H', start: 'ord' }, { id: 'e4-ord-B', arm: 'B', start: 'ord' }];
const MINUTES = 30; const ORD_POS = '-157.6 71 634.4'; const ORD_TIME = 1000;
const ARM_ENV = { B: {}, H: { MINDBOT_BORDER: 'hard' } };
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => { const l = `[border-pilot] ${iso()} ${s}`; console.log(l); fs.mkdirSync(B, { recursive: true }); fs.appendFileSync(path.join(B, 'pilot.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const n of fs.readdirSync(src)) { if (skip(n)) continue; const s = path.join(src, n); const d = path.join(dst, n); if (fs.statSync(s).isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
const rconPassword = () => { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; };
function treeSha(dir) { const h = crypto.createHash('sha256'); const walk = (d) => { for (const n of fs.readdirSync(d).sort()) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else if (n.endsWith('.js')) { h.update(path.relative(dir, p)); h.update(fs.readFileSync(p)); } } }; walk(dir); return h.digest('hex'); }

// .env: the live one minus outside-reaching / training / writing keys; live model configuration kept verbatim
const DROP = /^(MC_PORT|RCON_PORT|RCON_PASSWORD|VAULT_PATH|DECISION_MODE|VIEWER_PORT|NIGHTLY_[A-Z_]+|TEACHER[A-Z_]*|WRITE_[A-Z_]+|DREAM_[A-Z_]+|CONVERSE|SERVER_DIR|CORTEX_BAT|MINDBOT_BORDER)=/;
function sandboxEnv(liveLines, pw) {
  const kept = liveLines.filter((l) => !DROP.test(l));
  return [...kept, '', '# border pilot (analysis/plan-v1/control-authority/PILOT-PROTOCOL.md)', `MC_PORT=${PORT}`, `RCON_PORT=${RCON_PORT}`, `RCON_PASSWORD=${pw}`,
    `VAULT_PATH=${VAULT}`, 'DECISION_MODE=rules', 'VIEWER_PORT=0', 'CONVERSE=off', `SERVER_DIR=${SERVER}`];
}

async function setup() {
  if (fs.existsSync(path.join(B, 'SETUP-DONE.json'))) { say('setup exists (kept)'); return; }
  copyDir(path.join(M, 'sandbox', 'server'), SERVER, (n) => ['terrarium', 'world', 'logs', 'crash-reports'].includes(n) || /^(hs_err|replay)_pid/.test(n));
  let props = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8');
  props = props.replace(/^server-port=.*$/m, `server-port=${PORT}`).replace(/^query\.port=.*$/m, `query.port=${PORT}`).replace(/^rcon\.port=.*$/m, `rcon.port=${RCON_PORT}`)
    .replace(/^level-name=.*$/m, 'level-name=terrarium').replace(/^motd=.*$/m, 'motd=MindBot border pilot SANDBOX');
  fs.writeFileSync(path.join(SERVER, 'server.properties'), props);
  copyDir(CODE, path.join(AGENT, 'src'));
  for (const f of ['package.json', 'brain-map.json']) fs.copyFileSync(path.join(M, 'agent', f), path.join(AGENT, f));
  execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  const live = fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').split(/\r?\n/);
  const realVault = (live.find((l) => l.startsWith('VAULT_PATH=')) || '').slice('VAULT_PATH='.length).trim();
  copyDir(realVault, VAULT_SNAP);
  fs.writeFileSync(path.join(AGENT, '.env'), sandboxEnv(live, rconPassword()).join('\n') + '\n');
  fs.mkdirSync(path.join(LOGS, 'layers'), { recursive: true });
  for (const f of fs.readdirSync(path.join(M, 'logs', 'layers'))) { const s = path.join(M, 'logs', 'layers', f); if (f.endsWith('.json') && f !== 'moment-embeddings.json' && fs.statSync(s).isFile()) fs.copyFileSync(s, path.join(LOGS, 'layers', f)); }
  const cache = path.join(M, 'logs', 'memory-embeddings.json'); if (fs.existsSync(cache)) fs.copyFileSync(cache, path.join(LOGS, 'memory-embeddings.json'));
  try { fs.unlinkSync(path.join(SNAP, 'session.lock')); } catch (_) { /* none */ }
  writeJson(path.join(B, 'SETUP-DONE.json'), { at: iso(), agentCodeSha: treeSha(path.join(AGENT, 'src')), borderAuditCommit: execSync(`git -C "${path.dirname(path.dirname(CODE))}" rev-parse HEAD`).toString().trim(),
    snapshotTakenAt: fs.readFileSync(path.join(B, 'snapshot', 'TAKEN_AT'), 'utf8').trim(), envKeys: fs.readFileSync(path.join(AGENT, '.env'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => l.split('=')[0]) });
  say('setup done');
}

async function servicePatches() { try { const h = await (await fetch(`${SERVICE}/health`)).json(); return h.patches || null; } catch (e) { return { error: e.message }; } }
async function serverPos(rcon) { const out = String(await rcon.command(`data get entity ${BOT} Pos`).catch(() => '')); const m = out.match(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/); return m ? m.slice(1).map(Number) : null; }

async function episode(e) {
  const dir = path.join(EP, e.id); fs.mkdirSync(dir, { recursive: true });
  const world = path.join(SERVER, 'terrarium'); if (fs.existsSync(world)) fs.renameSync(world, path.join(dir, `world-left-before-${Date.now()}`));
  copyDir(SNAP, world, (n) => n === 'session.lock');
  if (fs.existsSync(VAULT)) fs.renameSync(VAULT, path.join(dir, `vault-left-before-${Date.now()}`)); copyDir(VAULT_SNAP, VAULT);
  for (const f of fs.readdirSync(LOGS)) if (/^(ticks|decisions|deaths|nights|dreams|questions)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, `prev-${f}`));
  const rec = { ...e, minutes: MINUTES, start: iso(), errors: [], restarts: 0, patchesStart: await servicePatches() };
  const srvLog = path.join(dir, 'server.log'); const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', fs.openSync(srvLog, 'a'), fs.openSync(srvLog, 'a')] });
  let agent = null; let rcon = null;
  try {
    if (!(await waitFor(async () => /Done \(/.test(fs.readFileSync(srvLog, 'utf8')) && portOpen(RCON_PORT), 240000))) throw new Error('server did not start in 4 minutes');
    rcon = createRcon({ port: RCON_PORT, password: rconPassword() });
    rec.border = String(await rcon.command('worldborder get').catch((x) => `err ${x.message}`)).trim();
    const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(SURVIVAL_|NIGHTLY_|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|MINDBOT_BORDER|WRITE_|DREAM_)/.test(k)) delete env[k];
    Object.assign(env, ARM_ENV[e.arm]);
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', fs.openSync(agentLog, 'a'), fs.openSync(agentLog, 'a')] }); };
    startAgent();
    if (!(await waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start ticking in 3 minutes');
    if (e.start === 'ord') { for (const c of [`tp ${BOT} ${ORD_POS}`, `time set ${ORD_TIME}`]) { const out = String(await rcon.command(c).catch((x) => `err ${x.message}`)); if (c.startsWith('tp') && !/Teleported/i.test(out)) rec.errors.push(`tp not confirmed: ${out.slice(0, 80)}`); } await sleep(3000); }
    rec.time = String(await rcon.command('time query daytime').catch(() => '')).trim();
    rec.playStart = iso(); rec.posLog = []; say(`${e.id} playing ${MINUTES} min`);
    const end = Date.now() + MINUTES * 60000;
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
    for (const f of fs.readdirSync(LOGS)) if (/^ticks-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, f));
  }
  rec.patchesEnd = await servicePatches(); rec.end = iso();
  writeJson(path.join(dir, 'episode.json'), rec); return rec;
}

async function run() {
  if (!fs.existsSync(path.join(B, 'PILOT-PROTOCOL-FROZEN'))) { say('WAIT protocol not frozen'); return; }
  if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const st = readJson(STATE, { created: iso(), done: {} });
  for (const e of PLAN) {
    if (st.done[e.id]) continue;
    const rec = await episode(e); st.done[e.id] = { at: iso(), errors: rec.errors, restarts: rec.restarts }; writeJson(STATE, st);
    say(`${e.id} done ${JSON.stringify(st.done[e.id])}`);
  }
  if (!st.scored) { const v = require('./border_score').scoreAll(EP, PLAN); writeJson(path.join(B, 'verdict-pilot.json'), v); st.scored = iso(); writeJson(STATE, st); say(`VERDICT ${JSON.stringify(v.summary)}`); }
}

if (require.main === module) {
  const cmd = process.argv[2];
  (cmd === '--setup' ? setup() : cmd === '--run' ? run() : Promise.resolve(console.log('usage: --setup | --run'))).catch((e) => { say(`error ${e.stack}`); process.exitCode = 1; });
}
module.exports = { sandboxEnv, DROP, PLAN, ARM_ENV };
