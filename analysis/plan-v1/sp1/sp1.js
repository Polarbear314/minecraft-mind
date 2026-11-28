// SP1: one narrow Survival proof of learning from own experience (analysis/plan-v1/sp1/PROTOCOL-SP1.md, frozen).
// Sandbox only: its own server (sandbox/sp1/server, MC 25568 / RCON 25578), its own agent copy and logs
// (sandbox/sp1/code), its own model-service instance (port 3011, its own patches dir). Never the live world, logs,
// vault, pointers or service. Never promotes anything.
//
//   node sp1.js tick       the bounded continuation (Windows task "MindBot SP1", every 30 min): one step machine
//                           wait -> prepare -> practice -> train -> eval -> score -> done | nogo | fail | expired
//   node sp1.js status     print state.json
// Gating (every tick): the coordinator's sky stage closed; outside 04:30-12:30Z; write.lock free; one SP1 tick at a time;
// expiry 2026-12-01T12:00Z.
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execSync, execFileSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sp1');
const CODE = path.join(HOME, 'code'); const AGENT = path.join(CODE, 'agent');
const SERVER = path.join(HOME, 'server'); const WORLD = path.join(SERVER, 'terrarium');
const PATCHES = path.join(CODE, 'logs', 'layers', 'patches'); // layer_service.py's own relative patches dir in the copy
const SB_LOGS = path.join(CODE, 'logs');
const VAULT_SNAP = path.join(HOME, 'vault-snapshot'); const VAULT = path.join(HOME, 'vault');
const RUNS = path.join(HOME, 'runs'); const LABELS = path.join(HOME, 'labels'); const ROWS = path.join(HOME, 'rows');
const ADAPTERS = path.join(HOME, 'adapters');
const STATE = path.join(HOME, 'state.json'); const LEDGER = path.join(HOME, 'episodes.jsonl'); const LOCK = path.join(HOME, 'tick.lock');
const MANIFEST = path.join(HOME, 'manifest.json');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const HERE = __dirname;
const CFG = {
  // Timing amendment 2026-11-27 23:50Z (mindbot-first-learning-morning-deadline-20261127.md items 3-4), scheduling only:
  // the blanket 04:30-12:30Z blackout is removed (was [4.5, 12.5]); write.lock, ports and every scientific rule unchanged.
  EXPIRY: Date.parse('2026-12-01T12:00:00Z'), BLACKOUT_UTC: null, TICK_MAX_MS: 2.5 * 3600e3, WRITE_LOCK_LIVE: 3 * 3600e3,
  MC_PORT: 25568, RCON_PORT: 25578, CORTEX_PORT: 3011, BOT: 'MindBot',
  START_TIME: 13000, GAME_TICKS: 10000, WALL_CAP_MIN: 12,
  PRACTICE_SEEDS: Array.from({ length: 12 }, (_, i) => String(1128201 + i)), PRACTICE_PER_SEED: 2, PRACTICE_CAP: 24,
  STOP_ROWS: 300, STOP_ENC: 60, NOGO_ROWS: 80, NOGO_ENC: 25,
  EVAL_SEEDS: Array.from({ length: 10 }, (_, i) => String(1128301 + i)), EVAL_CAP_H: 4,
  TRAIN_STEPS: 300, TRAIN_MAX_MS: 45 * 60e3, PARENT_ADAPTER: 'survival-a0-empty.pt',
  MIN_Q: 5, MIN_PAIRS: 6, AUTHORITY: 0.8, PREP_TRIES: 3, PREP_BACKOFF_MS: 5 * 60e3, EPISODE_RETRIES: 1,
};
const KEEP = /^(MIND|STACK|SURVIVAL_MODE|MAKE_MODE|GATHER_MODE|OWN_LIFE|SURVIVAL_REACH|GATHER_RULE|EXPLORE|SURVIVAL_SERVICE|SURVIVAL_VIEW|MAKE_SERVICE|MAKE_VIEW|GATHER_VIEW|OBS_SCHEMA|ACT_STEP_UP|MAKE_FEASIBLE|TICK_INTERVAL_MS|MC_VERSION|MC_USERNAME|MC_AUTH|MC_HOST|EMBED_MODEL|LEARNED_LAYERS|UPPER_LAYERS|ACT_SCORING|DECISION_MODE)=/;
const FORCED = { DECISION_MODE: 'rules', VIEWER_PORT: '0', CONVERSE: 'off', NIGHTLY_DREAM: 'off', TEACHER: '', TEACHER_TRAIN: 'off', NIGHTLY_WRITE: '', DREAM_INTERVAL_MS: '0', SURVIVE_FLEE: 'off' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (t = Date.now()) => new Date(t).toISOString();
const say = (s) => { const l = `[sp1] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'sp1.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(`${f}.tmp`, JSON.stringify(x, null, 1)); fs.renameSync(`${f}.tmp`, f); };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }
function inBlackout(now) { if (!CFG.BLACKOUT_UTC) return false; const d = new Date(now); const h = d.getUTCHours() + d.getUTCMinutes() / 60; return h >= CFG.BLACKOUT_UTC[0] && h < CFG.BLACKOUT_UTC[1]; }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { if (skip(e.name)) continue; const s = path.join(src, e.name); const d = path.join(dst, e.name); if (e.isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }
function treeHash(dir, skip = () => false) { const h = crypto.createHash('sha256'); const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (skip(e.name)) continue; const p = path.join(d, e.name); const r = `${rel}/${e.name}`; if (e.isDirectory()) walk(p, r); else { h.update(r); h.update(fs.readFileSync(p)); } } }; walk(dir, ''); return h.digest('hex'); }
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function moveAside(p, dir, name) { if (fs.existsSync(p)) { fs.mkdirSync(dir, { recursive: true }); fs.renameSync(p, path.join(dir, name)); } }
function setProp(k, v) { const f = path.join(SERVER, 'server.properties'); const s = fs.readFileSync(f, 'utf8'); const re = new RegExp(`^${k}=.*$`, 'm'); fs.writeFileSync(f, re.test(s) ? s.replace(re, `${k}=${v}`) : `${s.trimEnd()}\n${k}=${v}\n`); }
function rconPassword() { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; }
const ledger = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const snapOf = (seed) => path.join(HOME, 'worlds', `sp1-${seed}`);

// ---------------------------------------------------------------- the frozen schedules
function practiceSlots() { const out = []; for (const s of CFG.PRACTICE_SEEDS) for (let k = 0; k < CFG.PRACTICE_PER_SEED; k++) out.push({ kind: 'practice', seed: s, arm: 'parent', explore: '0.2' }); return out.slice(0, CFG.PRACTICE_CAP); }
function evalSlots() { const out = []; CFG.EVAL_SEEDS.forEach((s, i) => { const pair = i % 2 === 0 ? ['parent', 'candidate'] : ['candidate', 'parent']; for (const arm of pair) out.push({ kind: 'eval', seed: s, arm, explore: '0' }); }); return out; }

// ---------------------------------------------------------------- decision logic (pure; fixture-tested)
// The stop rule for practice (counts only; never outcomes by act).
function practiceDecision(eps, rowsTotal) {
  const done = eps.filter((e) => e.kind === 'practice' && e.status === 'ok');
  const tried = eps.filter((e) => e.kind === 'practice');
  const enc = done.reduce((s, e) => s + ((e.labels && e.labels.encountersWithRows) || 0), 0);
  if (rowsTotal >= CFG.STOP_ROWS && enc >= CFG.STOP_ENC) return { next: 'train', why: `stop rule met: ${rowsTotal} rows / ${enc} encounters` };
  const slots = practiceSlots();
  if (tried.length >= slots.length || nextSlot(eps, 'practice') == null) {
    if (rowsTotal < CFG.NOGO_ROWS || enc < CFG.NOGO_ENC) return { next: 'nogo', why: `collection cap reached with ${rowsTotal} rows / ${enc} encounters (need >= ${CFG.NOGO_ROWS} / ${CFG.NOGO_ENC})` };
    return { next: 'train', why: `cap reached: training on ${rowsTotal} rows / ${enc} encounters` };
  }
  return { next: 'practice', why: `${rowsTotal} rows / ${enc} encounters after ${done.length} episodes` };
}
// The next slot: a slot is consumed by an ok episode, or by 1 + EPISODE_RETRIES failed tries.
function nextSlot(eps, kind) {
  const slots = kind === 'practice' ? practiceSlots() : evalSlots();
  for (let i = 0; i < slots.length; i++) {
    const mine = eps.filter((e) => e.kind === kind && e.slot === i);
    if (mine.some((e) => e.status === 'ok')) continue;
    if (mine.length >= 1 + CFG.EPISODE_RETRIES) continue;
    return { ...slots[i], slot: i };
  }
  return null;
}
function evalHoursUsed(eps) { return eps.filter((e) => e.kind === 'eval').reduce((s, e) => s + Math.max(0, (Date.parse(e.playEnd || e.end) - Date.parse(e.playStart || e.start)) || 0), 0) / 3600e3; }

// Exact one-sided sign-flip permutation test: P(mean of randomly signed |d| <= observed mean).
function signFlipP(d) {
  const n = d.length; if (!n) return null; const obs = d.reduce((s, x) => s + x, 0); let le = 0;
  for (let m = 0; m < 1 << n; m++) { let s = 0; for (let i = 0; i < n; i++) s += (m >> i) & 1 ? -Math.abs(d[i]) : Math.abs(d[i]); if (s <= obs + 1e-12) le += 1; }
  return le / (1 << n);
}
// The frozen verdict over eval episodes (each with .m: { q, harmed, hostileQ, survivalQ, deaths, traps, stuckMs, aliveMs, patchOk }).
function verdictOf(eps) {
  const why = []; const ok = eps.filter((e) => e.kind === 'eval' && e.status === 'ok' && e.m);
  const pairs = [];
  for (const s of CFG.EVAL_SEEDS) {
    const p = ok.find((e) => e.seed === s && e.arm === 'parent'); const c = ok.find((e) => e.seed === s && e.arm === 'candidate');
    if (!p || !c) { pairs.push({ seed: s, valid: false, why: 'incomplete pair' }); continue; }
    if (p.m.q < CFG.MIN_Q || c.m.q < CFG.MIN_Q) { pairs.push({ seed: s, valid: false, why: `under ${CFG.MIN_Q} questions (${p.m.q}/${c.m.q})`, p: p.m, c: c.m }); continue; }
    pairs.push({ seed: s, valid: true, rateP: p.m.harmed / p.m.q, rateC: c.m.harmed / c.m.q, d: c.m.harmed / c.m.q - p.m.harmed / p.m.q, p: p.m, c: c.m });
  }
  const valid = pairs.filter((x) => x.valid); const d = valid.map((x) => x.d);
  const mean = d.length ? d.reduce((s, x) => s + x, 0) / d.length : null; const pval = signFlipP(d);
  const arm = (a) => ok.filter((e) => e.arm === a).reduce((s, e) => ({ deaths: s.deaths + e.m.deaths, traps: s.traps + e.m.traps, stuckMs: s.stuckMs + e.m.stuckMs, aliveMs: s.aliveMs + e.m.aliveMs, hostileQ: s.hostileQ + e.m.hostileQ, survivalQ: s.survivalQ + e.m.survivalQ, harmed: s.harmed + e.m.harmed, q: s.q + e.m.q, patchOk: s.patchOk && e.m.patchOk }), { deaths: 0, traps: 0, stuckMs: 0, aliveMs: 0, hostileQ: 0, survivalQ: 0, harmed: 0, q: 0, patchOk: true });
  const P = arm('parent'); const C = arm('candidate');
  const stuck = (x) => (x.aliveMs ? x.stuckMs / x.aliveMs : 0);
  const gates = {
    primary: mean != null && mean < 0 && pval != null && pval < 0.05,
    deaths: C.deaths <= 1.25 * P.deaths + 1,
    traps: C.traps <= P.traps,
    stuck: stuck(C) <= stuck(P) + 0.05,
    attribution: C.hostileQ > 0 && C.survivalQ / C.hostileQ >= CFG.AUTHORITY && C.patchOk,
  };
  if (valid.length < CFG.MIN_PAIRS) why.push(`${valid.length} valid pairs (< ${CFG.MIN_PAIRS}): insufficient evaluation support`);
  const verdict = why.length ? 'INSUFFICIENT' : Object.values(gates).every(Boolean) ? 'PASS' : 'FAIL';
  return { verdict, why, gates, meanPairedDiff: mean, signFlipP: pval, validPairs: valid.length, pairs, arms: { parent: { ...P, stuckShare: stuck(P), authority: P.hostileQ ? P.survivalQ / P.hostileQ : null }, candidate: { ...C, stuckShare: stuck(C), authority: C.hostileQ ? C.survivalQ / C.hostileQ : null } },
    note: 'a narrow sandbox result on one arranged night condition; not general Survival improvement; scored once' };
}

// The gate for acting at all this tick (pure).
function gate({ now, skyStatus, writeLock, state }) {
  if (now >= CFG.EXPIRY) return { act: false, why: 'expired' };
  if (['done', 'nogo', 'fail', 'expired', 'failed'].includes(state.phase)) return { act: false, why: `finished: ${state.phase}` };
  // "suspended" = the v117 coordinator acknowledged the SP1 suspension at a run boundary (no sky run is playing).
  if (!['done', 'failed', 'expired', 'blocked', 'suspended'].includes(skyStatus)) return { act: false, why: `sky stage ${skyStatus || 'unknown'}: the sandbox resources stay with it` };
  if (inBlackout(now)) return { act: false, why: 'dream window' };
  if (writeLock && now - Date.parse(writeLock.ts) < CFG.WRITE_LOCK_LIVE && writeLock.by !== 'sp1') return { act: false, why: `write.lock held by ${writeLock.by || writeLock.pid}` };
  return { act: true };
}

// ---------------------------------------------------------------- real operations
async function startServer(logFile) {
  const { createRcon } = require(path.join(AGENT, 'src', 'brain', 'rcon'));
  const out = fs.openSync(logFile, 'a');
  const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', out, out], windowsHide: true });
  const up = await waitFor(async () => /Done \(/.test(fs.readFileSync(logFile, 'utf8')) && portOpen(CFG.RCON_PORT), 300000);
  if (!up) { killTree(java.pid); throw new Error('server did not start in 5 minutes'); }
  return { java, rcon: createRcon({ port: CFG.RCON_PORT, password: rconPassword() }) };
}
async function stopServer(java, rcon) {
  if (rcon) { await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {}); }
  try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
  if (!(await waitFor(async () => java.exitCode !== null, 90000, 1000))) killTree(java.pid);
  await sleep(2000);
}
async function spawnOf(dir) { const nbt = require(path.join(M, 'agent', 'node_modules', 'prismarine-nbt')); const { parsed } = await nbt.parse(fs.readFileSync(path.join(dir, 'level.dat'))); const d = parsed.value.Data.value; return [d.SpawnX.value, d.SpawnZ.value]; }

async function prepare(st) {
  for (const p of [CFG.MC_PORT, CFG.RCON_PORT, CFG.CORTEX_PORT]) if (await portOpen(p)) throw new Error(`port ${p} is busy`);
  fs.mkdirSync(HOME, { recursive: true });
  // 1. The agent at the current mindbot-phase2 commit (carries SURVIVE_FLEE and this protocol): exact tracked files.
  const commit = execSync(`git -C "${M}" rev-parse mindbot-phase2`).toString().trim();
  if (!fs.existsSync(AGENT)) {
    fs.mkdirSync(CODE, { recursive: true });
    // (no shell pipe: under Task Scheduler "bash" resolved to WSL's bash.exe and failed on Windows paths, 2026-11-28 00:10Z)
    const tarFile = path.join(HOME, `agent-${commit.slice(0, 12)}.tar`);
    execFileSync('git', ['-C', M, 'archive', '-o', tarFile, commit, 'agent/src', 'agent/package.json']);
    execFileSync(path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe'), ['-xf', tarFile, '-C', CODE]);
    execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  }
  if (!/SURVIVE_FLEE_OFF/.test(fs.readFileSync(path.join(AGENT, 'src', 'brain', 'layers.js'), 'utf8'))) throw new Error('agent copy lacks SURVIVE_FLEE');
  fs.copyFileSync(path.join(M, 'agent', 'brain-map.json'), path.join(HOME, 'brain-map.live.json'));
  // 2. Its own patches dir: gathera / makea pointers + adapter files as served live now; survivala = the parent a0.
  const live = path.join(M, 'logs', 'layers', 'patches'); fs.mkdirSync(PATCHES, { recursive: true });
  const serving = {};
  for (const v of ['gathera', 'makea']) {
    const cur = readJson(path.join(live, `${v}-current.json`)); serving[v] = cur;
    for (const k of ['adapter', 'file', 'stack']) if (cur && cur[k] && fs.existsSync(path.join(live, cur[k]))) fs.copyFileSync(path.join(live, cur[k]), path.join(PATCHES, cur[k]));
    fs.writeFileSync(path.join(PATCHES, `${v}-current.json`), JSON.stringify(cur, null, 1));
  }
  fs.copyFileSync(path.join(live, CFG.PARENT_ADAPTER), path.join(PATCHES, CFG.PARENT_ADAPTER));
  pointSurvival('parent');
  // 3. Its own server dir (jar, libraries, properties) without any world; its own ports.
  if (!fs.existsSync(path.join(SERVER, 'server.jar'))) copyDir(path.join(M, 'sandbox', 'server'), SERVER, (n) => ['terrarium', 'logs', 'world'].includes(n) || /\.bak$/.test(n));
  setProp('server-port', CFG.MC_PORT); setProp('query.port', CFG.MC_PORT); setProp('rcon.port', CFG.RCON_PORT); setProp('difficulty', 'easy'); setProp('level-name', 'terrarium');
  // 4. The vault snapshot (live creature's vault now; copied fresh into VAULT before every episode).
  if (!fs.existsSync(VAULT_SNAP)) { const v = (fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').match(/^VAULT_PATH=(.*)$/m) || [])[1]; copyDir(v.trim(), VAULT_SNAP, (n) => n === '.obsidian' || n === '.trash'); }
  // 5. Worlds: 12 practice + 10 untouched evaluation seeds, generated once.
  for (const seed of [...CFG.PRACTICE_SEEDS, ...CFG.EVAL_SEEDS]) {
    if (fs.existsSync(path.join(snapOf(seed), 'center.json'))) continue;
    setProp('level-seed', seed); moveAside(WORLD, path.join(RUNS, `before-gen-${Date.now()}`), 'terrarium');
    const dir = path.join(RUNS, `gen-${seed}`); fs.mkdirSync(dir, { recursive: true });
    const { java, rcon } = await startServer(path.join(dir, 'server.log')); await sleep(20000); await stopServer(java, rcon);
    copyDir(WORLD, snapOf(seed), (n) => n === 'session.lock'); moveAside(WORLD, dir, 'world-generated');
    fs.writeFileSync(path.join(snapOf(seed), 'center.json'), JSON.stringify(await spawnOf(snapOf(seed))));
    say(`world ${seed} generated`);
  }
  setProp('level-seed', '');
  const envLive = fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').split(/\r?\n/).filter((l) => KEEP.test(l));
  const env = Object.fromEntries(envLive.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
  Object.assign(env, FORCED, { MC_PORT: String(CFG.MC_PORT), RCON_PORT: String(CFG.RCON_PORT), CORTEX_PORT: String(CFG.CORTEX_PORT), VAULT_PATH: VAULT, SERVER_DIR: SERVER });
  writeJson(MANIFEST, { frozen: iso(), protocol: 'analysis/plan-v1/sp1/PROTOCOL-SP1.md', commit, agentTreeSha: treeHash(path.join(AGENT, 'src'), (n) => n === '__pycache__'),
    vaultSnapSha: treeHash(VAULT_SNAP), worlds: Object.fromEntries([...CFG.PRACTICE_SEEDS, ...CFG.EVAL_SEEDS].map((s) => [s, { sha: treeHash(snapOf(s), (n) => n === 'session.lock'), center: readJson(path.join(snapOf(s), 'center.json')) }])),
    env, servingAtFreeze: serving, parent: CFG.PARENT_ADAPTER, cfg: CFG, jar: sha(fs.readFileSync(path.join(SERVER, 'server.jar'))).slice(0, 16) });
  say(`prepared: manifest frozen (commit ${commit.slice(0, 8)})`);
}

function pointSurvival(arm) {
  const file = arm === 'candidate' ? 'survival-sp1-a1.pt' : CFG.PARENT_ADAPTER;
  if (!fs.existsSync(path.join(PATCHES, file))) throw new Error(`no adapter ${file} in the SP1 patches dir`);
  fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), JSON.stringify({ adapter: file, version: arm === 'candidate' ? 'sp1-a1' : 'a0', ts: iso(), by: 'sp1', note: `SP1 ${arm} arm (sandbox service only)` }, null, 1));
  return file;
}
let service = null;
async function startService() {
  if (service && service.exitCode === null) return;
  if (await portOpen(CFG.CORTEX_PORT)) throw new Error(`port ${CFG.CORTEX_PORT} busy before the SP1 service started`);
  const out = fs.openSync(path.join(HOME, 'service.log'), 'a');
  service = spawn(PY, [path.join(AGENT, 'src', 'cortex', 'layer_service.py'), '--port', String(CFG.CORTEX_PORT), '--layers', 'gather'], { cwd: path.join(AGENT, 'src', 'cortex'), stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1', HF_HUB_DISABLE_PROGRESS_BARS: '1' } });
  if (!(await waitFor(async () => { try { const r = await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/health`); return r.ok; } catch (_) { return false; } }, 600000, 5000))) { killTree(service.pid); throw new Error('SP1 model service did not come up in 10 minutes'); }
}
async function stopService() { if (service) { killTree(service.pid); service = null; await sleep(3000); } }
async function reloadAndVerify(arm) {
  const file = pointSurvival(arm);
  const r = await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/reload`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/health`)).json();
  const patch = h.patches && h.patches.survivala;
  const want = arm === 'candidate' ? 'sp1-a1' : 'a0';
  return { file, reloadOk: r.ok, patch, ok: r.ok && String(patch) === want };
}

async function runEpisode(slot, n) {
  const man = readJson(MANIFEST);
  if (treeHash(path.join(AGENT, 'src'), (x) => x === '__pycache__') !== man.agentTreeSha) throw new Error('agent copy changed since the freeze');
  for (const p of [CFG.MC_PORT, CFG.RCON_PORT]) if (await portOpen(p)) throw new Error(`port ${p} busy`);
  const dir = path.join(RUNS, `${slot.kind}-${String(n).padStart(2, '0')}-${slot.seed}-${slot.arm}`); fs.mkdirSync(dir, { recursive: true });
  moveAside(WORLD, dir, 'world-left-before'); copyDir(snapOf(slot.seed), WORLD);
  moveAside(VAULT, dir, 'vault-left-before'); copyDir(VAULT_SNAP, VAULT);
  const center = man.worlds[slot.seed].center;
  const bm = readJson(path.join(HOME, 'brain-map.live.json')); bm.nature = { ...(bm.nature || {}), fixedCenter: center };
  fs.writeFileSync(path.join(AGENT, 'brain-map.json'), JSON.stringify(bm, null, 2));
  const rec = { kind: slot.kind, slot: slot.slot, n, seed: slot.seed, arm: slot.arm, explore: slot.explore, dir: path.relative(M, dir), start: iso(), restarts: 0, errors: [], interventions: 0 };
  let agent = null; let java = null; let rcon = null;
  try {
    await startService();
    const sv = await reloadAndVerify(slot.arm); rec.serving = sv;
    if (!sv.ok) throw new Error(`service did not confirm the ${slot.arm} adapter (patch ${sv.patch})`);
    ({ java, rcon } = await startServer(path.join(dir, 'server.log')));
    for (const c of ['gamerule doWeatherCycle false', 'weather clear', 'gamerule doMobSpawning true', 'gamerule doDaylightCycle true', 'difficulty easy', `time set ${CFG.START_TIME}`]) await rcon.command(c).catch((e) => rec.errors.push(`rcon ${c}: ${e.message}`));
    const env = {};
    for (const [k, v] of Object.entries(process.env)) if (!/^(SURVIVAL_|SURVIVE_|NIGHTLY_|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|OWN_LIFE|UPPER_LAYERS|LEARNED_LAYERS|CORTEX_PORT|OBS_|ACT_|DREAM_|MINDBOT_ROOT|WRITE_)/.test(k)) env[k] = v;
    Object.assign(env, man.env, { EXPLORE: slot.explore, RCON_PASSWORD: rconPassword() });
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { const out = fs.openSync(agentLog, 'a'); agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', out, out], windowsHide: true }); };
    startAgent();
    if (!(await waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start ticking in 3 minutes');
    const spread = String(await rcon.command(`spreadplayers ${center[0]} ${center[1]} 0 1 false ${CFG.BOT}`).catch((e) => `error ${e.message}`));
    if (!/^Spread/i.test(spread.trim())) rec.errors.push(`spreadplayers failed: ${spread.slice(0, 100)}`);
    await rcon.command(`time set ${CFG.START_TIME}`).catch((e) => rec.errors.push(`rcon time: ${e.message}`));
    const gt = async () => Number((String(await rcon.command('time query gametime').catch(() => '')).match(/(\d+)/) || [])[1]);
    const g0 = await gt(); rec.playStart = iso();
    say(`${slot.kind} ${n} (seed ${slot.seed}, ${slot.arm}, EXPLORE ${slot.explore}) playing ${CFG.GAME_TICKS} game ticks (cap ${CFG.WALL_CAP_MIN} min)`);
    const end = Date.now() + CFG.WALL_CAP_MIN * 60000; let g = g0;
    while (Date.now() < end) { await sleep(10000); if (agent.exitCode !== null) { rec.restarts += 1; await sleep(5000); startAgent(); } g = await gt(); if (Number.isFinite(g) && Number.isFinite(g0) && g - g0 >= CFG.GAME_TICKS) break; }
    rec.gameTicks = Number.isFinite(g) && Number.isFinite(g0) ? g - g0 : null; rec.playEnd = iso();
    killTree(agent.pid); agent = null;
  } catch (err) { rec.errors.push(err.message); say(`${slot.kind} ${n} error: ${err.message}`); } finally {
    if (agent) killTree(agent.pid);
    if (java) await stopServer(java, rcon);
    moveAside(WORLD, dir, 'world-after'); moveAside(VAULT, dir, 'vault-after');
  }
  rec.end = iso();
  rec.status = rec.playStart && rec.gameTicks != null && rec.gameTicks >= 0.8 * CFG.GAME_TICKS && !rec.errors.some((e) => /did not|changed|busy|confirm/.test(e)) ? 'ok' : 'failed';
  return rec;
}

// Labels for one episode window (frozen hostile_labels.py) -> its own dir; returns the report.
function labelEpisode(rec, outDir) {
  execFileSync(PY, [path.join(HERE, 'hostile_labels.py'), SB_LOGS, rec.playStart, rec.playEnd, outDir, '--mcday', String(rec.n), '--tag', `ep${String(rec.n).padStart(2, '0')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  return readJson(path.join(outDir, 'sp1-labels-report.json'));
}
// Merge practice rows with cross-episode near-duplicate family exclusion (first occurrence kept, in episode order).
function mergeRows(eps) {
  fs.rmSync(ROWS, { recursive: true, force: true }); fs.mkdirSync(ROWS, { recursive: true });
  const fams = new Set(); let n = 0; let dropped = 0; const h = crypto.createHash('sha256');
  for (const e of eps.filter((x) => x.kind === 'practice' && x.status === 'ok').sort((a, b) => a.n - b.n)) {
    const tag = `ep${String(e.n).padStart(2, '0')}`; const f = path.join(LABELS, tag, `survival-rows-sp1-${tag}.jsonl`);
    if (!fs.existsSync(f)) continue;
    const keep = [];
    for (const l of fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (fams.has(r.family)) { dropped += 1; continue; } fams.add(r.family); keep.push(l); h.update(l); }
    fs.writeFileSync(path.join(ROWS, `survival-rows-sp1-${tag}.jsonl`), keep.join('\n') + (keep.length ? '\n' : '')); n += keep.length;
  }
  return { rows: n, droppedAcrossEpisodes: dropped, sha: h.digest('hex') };
}

// Episode measures for scoring (frozen definitions in the protocol).
function measureEval(rec) {
  const rep = labelEpisode(rec, path.join(LABELS, `eval-${String(rec.n).padStart(2, '0')}`));
  const acted = fs.readFileSync(path.join(LABELS, `eval-${String(rec.n).padStart(2, '0')}`, 'sp1-acted.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((a) => !a.censored);
  const hostileQ = rep.counts.hostileQuestions || 0; const survivalQ = Object.entries(rep.counts).filter(([k]) => !k.startsWith('notSurvivalBody') && k !== 'hostileQuestions' && k !== 'questionMissing' && k !== 'nearDuplicateDropped').reduce((s, [, v]) => s + v, 0);
  const ticks = [];
  for (const f of fs.readdirSync(SB_LOGS).filter((x) => /^ticks-.*\.jsonl$/.test(x))) for (const l of fs.readFileSync(path.join(SB_LOGS, f), 'utf8').split('\n')) { if (!l) continue; try { const t = JSON.parse(l); if (t.ts >= rec.playStart && t.ts <= rec.playEnd && t.pos) ticks.push(t); } catch (_) { /* partial */ } }
  ticks.sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const sky = require(path.join(M, 'analysis', 'plan-v1', 'v117', 'skyCheck.js'));
  let deaths = null; try { deaths = (fs.readFileSync(path.join(M, rec.dir, 'agent.log'), 'utf8').match(/\[mind\] Died\./g) || []).length; } catch (_) { /* none */ }
  const mt = sky.measureTicks(ticks, deaths);
  // stuck: alive time inside stationary spells >= 3 min in a 3-block horizontal box (broken by gap > 30 s, death, jump > 20)
  let stuckMs = 0; let aliveMs = 0; let s = 0;
  const T = ticks.map((t) => Date.parse(t.ts));
  const brk = (k) => k > 0 && (T[k] - T[k - 1] > 30e3 || (ticks[k - 1].health <= 6 && ticks[k].health === 20) || Math.hypot(ticks[k].pos.x - ticks[k - 1].pos.x, ticks[k].pos.y - ticks[k - 1].pos.y, ticks[k].pos.z - ticks[k - 1].pos.z) > 20);
  for (let k = 1; k <= ticks.length; k++) {
    const end = k === ticks.length || brk(k) || Math.hypot(ticks[k].pos.x - ticks[s].pos.x, ticks[k].pos.z - ticks[s].pos.z) > 3;
    if (k < ticks.length && !brk(k)) aliveMs += T[k] - T[k - 1];
    if (end) { const len = T[k - 1] - T[s]; if (len >= 3 * 60e3) stuckMs += len; s = k; }
  }
  const byPick = {}; for (const a of acted) { byPick[a.pick] = byPick[a.pick] || { n: 0, harmed: 0 }; byPick[a.pick].n += 1; byPick[a.pick].harmed += a.harmed ? 1 : 0; }
  return { q: acted.length, harmed: acted.filter((a) => a.harmed).length, hostileQ, survivalQ, censored: rep.counts.censored || 0, deaths: mt.deaths, traps: mt.traps, stuckMs, aliveMs,
    patchOk: !!(rec.serving && rec.serving.ok), byPick, aliveH: mt.aliveH, modelActed: mt.modelActed };
}

async function train(st) {
  const merged = mergeRows(ledger()); st.rows = merged;
  const eps = ledger().filter((e) => e.kind === 'practice' && e.status === 'ok').map((e) => e.n).sort((a, b) => a - b);
  const N = eps.length; const hold = N >= 12 ? 4 : N >= 4 ? 2 : 1; if (N < 2) { st.train = { error: `only ${N} practice episode(s)` }; return 'train impossible'; }
  const heldFrom = eps[N - hold]; const trainTo = eps[N - hold - 1];
  // (adapter_learn writes its own survival-adapter-current.json inside ADAPTERS when its offline gates pass: that file
  // is never read by any service; SP1 has no promotion route. The SP1 service reads only PATCHES, set per arm.)
  const lock = path.join(M, 'logs', 'layers', 'write', 'write.lock');
  const cur = readJson(lock); if (cur && Date.now() - Date.parse(cur.ts) < CFG.WRITE_LOCK_LIVE && cur.by !== 'sp1') return `train waiting: write.lock held by ${cur.by || cur.pid}`;
  await stopService(); // free its GPU memory for training
  const mine = () => JSON.stringify({ pid: process.pid, ts: iso(), by: 'sp1' });
  fs.mkdirSync(path.dirname(lock), { recursive: true }); fs.writeFileSync(lock, mine());
  const beat = setInterval(() => { try { fs.writeFileSync(lock, mine()); } catch (_) { /* fine */ } }, 10 * 60e3);
  fs.mkdirSync(ADAPTERS, { recursive: true });
  const args = [path.join(AGENT, 'src', 'cortex', 'adapter_learn.py'), '--layer', 'survival', '--rows', ROWS, '--rows-prefix', 'survival-rows-sp1-', '--train-to', String(trainTo), '--held-from', String(heldFrom),
    '--version', '1', '--out', ADAPTERS, '--steps', String(CFG.TRAIN_STEPS), '--sample', 'proportional', '--gates', 'v1'];
  st.train = { started: iso(), args: args.slice(1), trainTo, heldFrom, rowsSha: merged.sha };
  say(`training ONE candidate: ${merged.rows} rows (sha ${merged.sha.slice(0, 12)}), train episodes <= ${trainTo}, held >= ${heldFrom}`);
  let out = ''; let code = null;
  try {
    code = await new Promise((res) => { const p = spawn(PY, args, { cwd: path.join(AGENT, 'src', 'cortex'), env: { ...process.env, TRANSFORMERS_VERBOSITY: 'error', HF_HUB_DISABLE_PROGRESS_BARS: '1', PYTHONUNBUFFERED: '1' }, windowsHide: true });
      const kill = setTimeout(() => { out += '\n[sp1] killed at the 45-minute GPU cap\n'; killTree(p.pid); }, CFG.TRAIN_MAX_MS);
      p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', (c) => { clearTimeout(kill); res(c); }); });
  } finally { clearInterval(beat); try { const h = readJson(lock); if (h && h.by === 'sp1' && h.pid === process.pid) fs.unlinkSync(lock); } catch (_) { /* gone */ } }
  fs.writeFileSync(path.join(ADAPTERS, 'train.log'), out);
  const line = out.split('\n').reverse().find((l) => l.includes('RESULT '));
  let result = null; try { result = JSON.parse(line.slice(line.indexOf('RESULT ') + 7)); } catch (_) { /* none */ }
  const pt = path.join(ADAPTERS, 'survival-a1.pt');
  if (!result || !fs.existsSync(pt)) { st.train.error = `adapter_learn exit ${code}, no RESULT/adapter`; return 'train failed'; }
  fs.copyFileSync(pt, path.join(PATCHES, 'survival-sp1-a1.pt'));
  const rep = readJson(path.join(ADAPTERS, 'survival-a1.json'), {});
  st.train = { ...st.train, finished: iso(), exit: code, result, adapterSha: sha(fs.readFileSync(pt)), weightsMoved: rep.gates ? rep.gates.A0_weightsMoved : null, rollback: CFG.PARENT_ADAPTER, promoted: false };
  return `candidate trained (offline gates ${JSON.stringify(result.gates)}; never promoted)`;
}

// ---------------------------------------------------------------- offline preservation (after the one gameplay score)
// (a) Gather/Make exact-zero: gathera and makea answers to frozen live questions with survivala -> candidate vs -> parent;
// (c) Survival non-hostile questions: candidate vs a0 top-pick agreement (OUTPUT AGREEMENT, not competence).
function frozenQuestions() {
  const f = path.join(HOME, 'preserve-questions.json');
  const have = readJson(f); if (have) return have;
  const logs = path.join(M, 'logs'); const q = { gathera: [], makea: [], survivala: [] };
  for (const d of ['2026-11-26', '2026-11-27']) {
    const file = path.join(logs, `questions-${d}.jsonl`); if (!fs.existsSync(file)) continue;
    for (const l of fs.readFileSync(file, 'utf8').split('\n')) { if (!l) continue; let x; try { x = JSON.parse(l); } catch (_) { continue; }
      if (!x.acts || !x.situation) continue;
      if (x.layer === 'gather') q.gathera.push(x); else if (x.layer === 'make') q.makea.push(x); else if (x.layer === 'survival' && !/Hostile:/.test(x.situation)) q.survivala.push(x); }
  }
  const every = (xs, n) => { xs.sort((a, b) => (a.ts < b.ts ? -1 : 1)); const k = Math.max(1, Math.floor(xs.length / n)); return xs.filter((_, i) => i % k === 0).slice(0, n).map((x) => ({ ts: x.ts, job: x.job, situation: x.situation, memories: x.memories || [], acts: x.acts, keys: x.keys })); };
  const out = { built: iso(), gathera: every(q.gathera, 200), makea: every(q.makea, 200), survivala: every(q.survivala, 500) };
  out.sha = sha(JSON.stringify([out.gathera, out.makea, out.survivala])); writeJson(f, out); return out;
}
async function askAll(view, qs) {
  const res = [];
  for (const x of qs) {
    const r = await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/choose`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ layer: 'gather', view, job: x.job, situation: x.situation, memories: x.memories, acts: x.acts }) });
    const j = await r.json(); if (!j.probs) throw new Error(`service error on ${view}: ${JSON.stringify(j).slice(0, 120)}`); res.push(j);
  }
  return res;
}
async function preserve() {
  const Q = frozenQuestions(); await startService(); const out = { questionsSha: Q.sha, n: { gathera: Q.gathera.length, makea: Q.makea.length, survivala: Q.survivala.length } };
  const ans = {};
  for (const arm of ['parent', 'candidate']) {
    const v = await reloadAndVerify(arm); if (!v.ok) throw new Error(`preserve: ${arm} adapter not confirmed`);
    ans[arm] = { gathera: await askAll('gathera', Q.gathera), makea: await askAll('makea', Q.makea), survivala: await askAll('survivala', Q.survivala) };
  }
  for (const view of ['gathera', 'makea']) {
    let maxD = 0; let picksDiffer = 0;
    ans.parent[view].forEach((a, i) => { const b = ans.candidate[view][i]; a.probs.forEach((p, j) => { maxD = Math.max(maxD, Math.abs(p - b.probs[j])); }); if (a.pick !== b.pick) picksDiffer += 1; });
    out[view] = { maxAbsDeltaP: maxD, picksDiffer, exactZero: maxD === 0 };
  }
  let agree = 0; ans.parent.survivala.forEach((a, i) => { if (a.pick === ans.candidate.survivala[i].pick) agree += 1; });
  out.survivalaNonHostileTopAgreement = Q.survivala.length ? agree / Q.survivala.length : null;
  out.note = 'gathera/makea: exact-zero view isolation (the v1.20 Gather restraint competence is then unchanged by construction); survivala: output agreement only, no validated Survival competence exists to preserve';
  await stopService(); writeJson(path.join(HOME, 'preservation.json'), { ...out, at: iso() }); return out;
}

// ---------------------------------------------------------------- the step machine
async function step(st) {
  if (st.phase === 'wait') { st.phase = 'prepare'; return 'starting'; }
  if (st.phase === 'prepare') {
    // retries are spaced (PREP_BACKOFF_MS) so a transient fault cannot use all PREP_TRIES within one second (fixed 00:10Z)
    if (st.prepRetryAt && Date.now() < Date.parse(st.prepRetryAt)) return `WAIT prepare retry at ${st.prepRetryAt}`;
    try { await prepare(st); st.phase = 'practice'; delete st.prepRetryAt; return 'prepared'; } catch (e) { st.prepTries = (st.prepTries || 0) + 1; st.lastError = e.message; if (st.prepTries >= CFG.PREP_TRIES) { st.phase = 'nogo'; st.why = `prepare failed ${st.prepTries} times: ${e.message}`; } else st.prepRetryAt = iso(Date.now() + CFG.PREP_BACKOFF_MS); return `prepare failed: ${e.message}`; }
  }
  if (st.phase === 'practice') {
    const eps = ledger();
    const d0 = practiceDecision(eps, st.rowsTotal || 0); if (d0.next !== 'practice') { st.phase = d0.next; st.why = d0.why; return d0.why; }
    const slot = nextSlot(eps, 'practice'); const rec = await runEpisode(slot, eps.length + 1);
    if (rec.status === 'ok') { try { rec.labels = labelEpisode(rec, path.join(LABELS, `ep${String(rec.n).padStart(2, '0')}`)); } catch (e) { rec.labels = null; rec.errors.push(`labels: ${e.message}`); } }
    fs.appendFileSync(LEDGER, JSON.stringify(rec) + '\n');
    st.rowsTotal = mergeRows(ledger()).rows;
    if (!st.pilot && rec.status === 'ok') st.pilot = { wallMin: (Date.parse(rec.end) - Date.parse(rec.start)) / 60e3, hostileQ: rec.labels && rec.labels.counts.hostileQuestions, rows: rec.labels && rec.labels.rows };
    const d = practiceDecision(ledger(), st.rowsTotal); if (d.next !== 'practice') { st.phase = d.next; st.why = d.why; }
    return `practice ${rec.n} ${rec.status}: ${d.why}`;
  }
  if (st.phase === 'train') {
    if (st.train && st.train.finished) { st.phase = 'eval'; return 'trained'; }
    if (st.train && st.train.error) { st.trainTries = (st.trainTries || 0) + 1; if (st.trainTries >= 2) { st.phase = 'failed'; st.why = `training failed twice: ${st.train.error}`; return st.why; } }
    const r = await train(st); if (st.train && st.train.finished) st.phase = 'eval'; return r;
  }
  if (st.phase === 'eval') {
    const eps = ledger();
    if (evalHoursUsed(eps) >= CFG.EVAL_CAP_H) { st.phase = 'score'; st.why = 'evaluation cap reached'; return st.why; }
    const slot = nextSlot(eps, 'eval'); if (!slot) { st.phase = 'score'; return 'all evaluation slots done'; }
    const rec = await runEpisode(slot, eps.length + 1);
    if (rec.status === 'ok') { try { rec.m = measureEval(rec); } catch (e) { rec.m = null; rec.errors.push(`measure: ${e.message}`); rec.status = 'failed'; } }
    fs.appendFileSync(LEDGER, JSON.stringify(rec) + '\n');
    return `eval ${rec.n} ${rec.seed} ${rec.arm} ${rec.status}`;
  }
  if (st.phase === 'score') {
    await stopService();
    if (fs.existsSync(path.join(HOME, 'verdict.json'))) { st.phase = 'preserve'; return 'already scored (scored once)'; }
    const v = verdictOf(ledger()); v.scoredAt = iso(); writeJson(path.join(HOME, 'verdict.json'), v);
    st.verdict = { verdict: v.verdict, mean: v.meanPairedDiff, p: v.signFlipP, gates: v.gates, validPairs: v.validPairs };
    st.phase = 'preserve'; st.why = `scored once: ${v.verdict}`;
    return `VERDICT ${v.verdict}`;
  }
  if (st.phase === 'preserve') {
    const final = (readJson(path.join(HOME, 'verdict.json')) || {}).verdict === 'PASS' ? 'done' : 'fail';
    if (!fs.existsSync(path.join(HOME, 'adapters', 'survival-a1.pt'))) { st.phase = final; return 'no candidate: nothing to preserve'; }
    try { const p = await preserve(); st.preservation = p; st.phase = final; return `preservation: gathera exact-zero ${p.gathera.exactZero}, makea ${p.makea.exactZero}, survivala agreement ${p.survivalaNonHostileTopAgreement}`; } catch (e) { st.presTries = (st.presTries || 0) + 1; if (st.presTries >= 2) { st.phase = final; st.preservation = { error: e.message }; } return `preservation error: ${e.message}`; }
  }
  return `nothing to do in ${st.phase}`;
}

// The sky suspension (v117 coordinator, deadline amendment item 2) is SP1's: released (kept as a record, never deleted)
// as soon as SP1 reaches a terminal phase, so the sky check resumes its frozen queue at the next coordinator tick.
const TERMINAL = ['done', 'nogo', 'fail', 'failed', 'expired'];
function releaseSky(home = path.join(M, 'logs', 'layers', 'coord-v117')) {
  const f = path.join(home, 'sky-suspend.json'); const s = readJson(f);
  if (!s || s.by !== 'sp1') return null;
  const to = path.join(home, `sky-suspend-released-${iso().replace(/[:.]/g, '')}.json`); fs.renameSync(f, to); return to;
}

async function tick({ now = Date.now(), maxMs = CFG.TICK_MAX_MS } = {}) {
  fs.mkdirSync(HOME, { recursive: true });
  const held = readJson(LOCK); if (held && alive(held.pid)) return say(`another SP1 tick runs (pid ${held.pid})`);
  writeJson(LOCK, { pid: process.pid, ts: iso() });
  const st = readJson(STATE, { created: iso(), phase: 'wait' });
  try {
    const coord = readJson(path.join(M, 'logs', 'layers', 'coord-v117', 'state.json'), {});
    const skyStatus = coord.stages && coord.stages.sky && coord.stages.sky.status;
    const t0 = Date.now();
    for (;;) {
      const g = gate({ now: Date.now(), skyStatus, writeLock: readJson(path.join(M, 'logs', 'layers', 'write', 'write.lock')), state: st });
      if (!g.act) { if (g.why === 'expired' && !['done', 'nogo', 'fail', 'failed'].includes(st.phase)) { st.phase = 'expired'; st.why = `expired in ${st.phase}`; } if (!(st.lastWait || '').endsWith(` ${g.why}`)) say(`waiting: ${g.why}`); st.lastWait = `${iso()} ${g.why}`; break; }
      const r = await step(st); if (String(r).startsWith('WAIT ')) { st.lastWait = `${iso()} ${r.slice(5)}`; break; }
      st.last = `${iso()} ${r}`; say(r); writeJson(STATE, st);
      if (Date.now() - t0 > maxMs || ['done', 'nogo', 'fail', 'failed', 'expired'].includes(st.phase)) break;
    }
  } finally {
    await stopService();
    if (TERMINAL.includes(st.phase)) { const r = releaseSky(); if (r) { st.skyReleased = r; say(`sky suspension released (${r})`); } }
    writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ }
  }
  return st;
}

if (require.main === module) {
  const cmd = process.argv[2];
  (async () => {
    if (cmd === 'tick') { await tick(); return; }
    if (cmd === 'status') { console.log(JSON.stringify(readJson(STATE, { phase: 'not started' }), null, 1)); return; }
    console.log('usage: node sp1.js tick|status');
  })().catch((e) => { say(`failed: ${e.stack || e.message}`); process.exitCode = 1; });
}
module.exports = { step, releaseSky, TERMINAL, inBlackout, CFG, practiceSlots, evalSlots, practiceDecision, nextSlot, signFlipP, verdictOf, gate, evalHoursUsed };
