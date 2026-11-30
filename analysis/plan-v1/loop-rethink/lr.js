// Learning-loop rethink (DESIGN.md / PROTOCOL.md): whole-creature SANDBOX runner + resumable pipeline. Derived from
// gather-own-consequence/goc.js (episode and job mechanics unchanged) with: the A1 agent tree (claude/loop-rethink, OPTION_HOLD=gather,
// DIG_NAMES=on in BOTH arms), its own sandbox dir sandbox/lr, its own model service :3018 OWNED by the runner (started and stopped here),
// and a stage pipeline that never reruns a consumed stage (signal once, fit once, score once).
// DECLARED ARRANGED INITIAL CONDITIONS per episode (as goc): day held, natural spawning off, hostiles removed, body spread to a seeded
// surface point, instant health + saturation, inventory cleared at job start. No mid-episode help, rescue or scripted act.
//   node lr.js --setup | --plans | --plan <name> | --pipeline | --status
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawn, execSync, execFileSync } = require('child_process');
const N = require('../native-3d-learning/n3d');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const B = path.join(M, 'sandbox', 'lr'); const AGENT = path.join(B, 'agent'); const VAULT = path.join(B, 'vault'); const LOGS = path.join(B, 'logs');
const CODE = path.join(M, '.claude', 'worktrees', 'loop-rethink', 'agent', 'src'); const SVC = path.join(B, 'code'); const SVC_PORT = 3018;
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const PD = path.join(SVC, 'logs', 'layers', 'patches');
const EPFILE = path.join(B, 'episode.txt'); const RES = path.join(__dirname, 'results');
const WRITE_LOCK = path.join(M, 'logs', 'layers', 'write', 'write.lock');
const CENTER = [-191.5, 608.5]; const SPREAD = 26;
const HOSTILES = ['zombie', 'skeleton', 'spider', 'creeper', 'enderman', 'witch', 'zombie_villager', 'drowned', 'husk', 'slime', 'cave_spider', 'phantom'];
const DROP = /^(MC_PORT|RCON_PORT|RCON_PASSWORD|VAULT_PATH|DECISION_MODE|VIEWER_PORT|NIGHTLY_[A-Z_]+|TEACHER[A-Z_]*|WRITE_[A-Z_]+|DREAM_[A-Z_]+|CONVERSE|SERVER_DIR|CORTEX_BAT|CORTEX_PORT|MINDBOT_[A-Z_]+|NATIVE_[A-Z_]+|GATHER_OUTCOME|GOC_[A-Z_]+|OPTION_HOLD|DIG_NAMES|EAT_FEASIBLE|EXPLORE_ROLES)=/;
const iso = N.iso; const sleep = N.sleep;
const say = (s) => { const l = `[lr] ${iso()} ${s}`; console.log(l); fs.mkdirSync(B, { recursive: true }); fs.appendFileSync(path.join(B, 'lr.log'), l + '\n'); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function treeSha(dir) { const h = crypto.createHash('sha256'); const walk = (d) => { for (const n of fs.readdirSync(d).sort()) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) { if (n !== '__pycache__' && n !== 'node_modules') walk(p); } else if (/\.(js|py)$/.test(n)) { h.update(path.relative(dir, p)); h.update(fs.readFileSync(p)); } } }; walk(dir); return h.digest('hex'); }
const alive = (pid) => { try { process.kill(Number(pid), 0); return true; } catch (_) { return false; } };

// half: 'west' = x in [C-26, C) (train/dev families); 'east' = x in [C, C+26] (fresh test starts); undefined = whole area (sanity)
function makeEpisodes(seed, n, prefix, half) { const r = N.prng(seed); const out = []; for (let i = 0; i < n; i++) { const u = r(); const dx = half === 'west' ? -u * SPREAD : half === 'east' ? u * SPREAD : (u * 2 - 1) * SPREAD; out.push({ id: `${prefix}-${String(i).padStart(3, '0')}`, x: Math.round((CENTER[0] + dx) * 10) / 10, z: Math.round((CENTER[1] + (r() * 2 - 1) * SPREAD) * 10) / 10 }); } return out; }

function makePlans() {
  const P = path.join(__dirname, 'plans'); fs.mkdirSync(P, { recursive: true });
  const job = (id, split, eps, extra = {}) => ({ id, split, episodeSec: 120, clearInventory: true, env: {}, ...extra, episodes: eps });
  const san = makeEpisodes(7001, 4, 's7001');
  N.writeJson(path.join(P, 'sanity.json'), { name: 'sanity', needFrozen: false, note: 'Development sanity probe (seed 7001, 4 episodes, parent): plumbing + support preflight only; never rows, never evidence.', jobs: [job('s7001-j1', 'sanity', san)] });
  const tr = makeEpisodes(7101, 88, 't7101', 'west'); const dv = makeEpisodes(7201, 32, 'v7201', 'west'); const jobs = [];
  for (let k = 0; k < 11; k++) jobs.push(job(`t7101-j${k + 1}`, 'train', tr.slice(k * 8, k * 8 + 8)));
  for (let k = 0; k < 4; k++) jobs.push(job(`v7201-j${k + 1}`, 'dev', dv.slice(k * 8, k * 8 + 8)));
  N.writeJson(path.join(P, 'collect.json'), { name: 'collect', needFrozen: 'PROTOCOL-FROZEN.json', note: 'Own-experience collection with the PARENT (gathera v5+a0) on the A1 body: train 88 west episodes (seed 7101), then dev 32 west episodes (seed 7201).', jobs });
  const fr = makeEpisodes(7301, 48, 'f7301', 'east'); const fjobs = []; const order = ['P', 'C', 'C', 'P', 'P', 'C', 'C', 'P', 'P', 'C', 'C', 'P'];
  const seen = { P: 0, C: 0 };
  for (const arm of order) { const b = seen[arm]; seen[arm] += 1; fjobs.push(job(`fresh-${arm}-b${b + 1}`, 'fresh', fr.slice(b * 8, b * 8 + 8), { arm, env: { GATHER_VIEW: arm === 'C' ? 'gatherl' : 'gathera' } })); }
  N.writeJson(path.join(P, 'fresh.json'), { name: 'fresh', needFrozen: 'FRESH-FROZEN.json', note: 'Fresh paired comparison: 48 east starts (seed 7301) each played by P (gathera v5+a0) and C (gatherl = v5 + gather-lr1.pt), ABBA job order; never in rows.', jobs: fjobs });
  say(`plans written: sanity 4, collect ${jobs.length} jobs, fresh ${fjobs.length} jobs`);
}

async function setup() {
  if (fs.existsSync(path.join(B, 'SETUP-DONE.json'))) { say('setup exists (kept)'); return; }
  fs.mkdirSync(AGENT, { recursive: true });
  N.copyDir(CODE, path.join(AGENT, 'src'), (n) => n === '__pycache__');
  for (const f of ['package.json', 'brain-map.json']) fs.copyFileSync(path.join(M, 'agent', f), path.join(AGENT, f));
  execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  const live = fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').split(/\r?\n/).filter((l) => !DROP.test(l));
  fs.writeFileSync(path.join(AGENT, '.env'), [...live, '', '# Learning-loop rethink sandbox (analysis/plan-v1/loop-rethink/)', `MC_PORT=${N.PORT}`, `RCON_PORT=${N.RCON_PORT}`, `RCON_PASSWORD=${N.rconPassword()}`,
    `VAULT_PATH=${VAULT}`, 'DECISION_MODE=rules', 'VIEWER_PORT=0', 'CONVERSE=off', `SERVER_DIR=${N.SERVER}`, `CORTEX_PORT=${SVC_PORT}`, 'GATHER_OUTCOME=on', `GOC_EPISODE_FILE=${EPFILE}`,
    '# A1 (both arms): owned, identified options', 'OPTION_HOLD=gather', 'DIG_NAMES=on'].join('\n') + '\n');
  fs.mkdirSync(path.join(LOGS, 'layers'), { recursive: true });
  for (const f of fs.readdirSync(path.join(M, 'sandbox', 'border', 'logs', 'layers'))) { const s = path.join(M, 'sandbox', 'border', 'logs', 'layers', f); if (fs.statSync(s).isFile()) fs.copyFileSync(s, path.join(LOGS, 'layers', f)); }
  const cache = path.join(M, 'sandbox', 'border', 'logs', 'memory-embeddings.json'); if (fs.existsSync(cache)) fs.copyFileSync(cache, path.join(LOGS, 'memory-embeddings.json'));
  N.copyDir(path.join(M, 'agent', 'src', 'cortex'), path.join(SVC, 'agent', 'src', 'cortex'), (n) => n === '__pycache__');
  fs.mkdirSync(PD, { recursive: true }); const LP = path.join(M, 'logs', 'layers', 'patches');
  for (const f of ['gathera-current.json', 'survivala-current.json', 'makea-current.json', 'gather-v5.pt', 'gather-a0-empty.pt', 'survival-a0-empty.pt', 'make-a0-empty.pt']) fs.copyFileSync(path.join(LP, f), path.join(PD, f));
  N.writeJson(path.join(B, 'SETUP-DONE.json'), { at: iso(), agentCodeSha: treeSha(path.join(AGENT, 'src')), codeCommit: execSync(`git -C "${path.dirname(path.dirname(CODE))}" rev-parse HEAD`).toString().trim(),
    cortexSha: treeSha(path.join(SVC, 'agent', 'src', 'cortex')), patches: Object.fromEntries(fs.readdirSync(PD).map((f) => [f, sha(path.join(PD, f))])), livePatches: Object.fromEntries(['gather-v5.pt', 'gather-a0-empty.pt', 'survival-a0-empty.pt', 'make-a0-empty.pt'].map((f) => [f, sha(path.join(LP, f))])),
    snapshotTakenAt: fs.readFileSync(path.join(M, 'sandbox', 'border', 'snapshot', 'TAKEN_AT'), 'utf8').trim() });
  say('setup done');
}

// ------------------------------------------------------------------ model service (owned child)
async function health() { try { return await (await fetch(`http://127.0.0.1:${SVC_PORT}/health`, { signal: AbortSignal.timeout(5000) })).json(); } catch (e) { return { error: e.message }; } }
async function startService() {
  if (await N.portOpen(SVC_PORT)) throw new Error(`port ${SVC_PORT} already busy (not ours)`);
  const log = path.join(B, 'service.log');
  const child = spawn(PY, [path.join(SVC, 'agent', 'src', 'cortex', 'layer_service.py'), '--layers', 'gather', '--port', String(SVC_PORT)], { cwd: SVC, stdio: ['ignore', fs.openSync(log, 'a'), fs.openSync(log, 'a')] });
  fs.writeFileSync(path.join(B, 'service.pid'), `${child.pid} ${iso()}`);
  if (!(await N.waitFor(async () => !(await health()).error, 600000, 5000))) { N.killTree(child.pid); throw new Error('service did not come up in 10 minutes'); }
  const h = await health(); say(`service :${SVC_PORT} pid ${child.pid} up: ${JSON.stringify(h.patches)}`); return child;
}
function stopService(child) { if (child) N.killTree(child.pid); try { fs.unlinkSync(path.join(B, 'service.pid')); } catch (_) { /* gone */ } }

// ------------------------------------------------------------------ episodes and jobs (goc.js mechanics, unchanged)
async function episode(rcon, e, job, rec) {
  const cmd = async (c, want) => { const out = String(await rcon.command(c).catch((x) => `err ${x.message}`)); if (want && !want.test(out)) rec.errors.push(`${e.id}: ${c.split(' ')[0]} not confirmed: ${out.slice(0, 120)}`); return out; };
  fs.writeFileSync(EPFILE, '');
  for (const h of HOSTILES) await cmd(`kill @e[type=minecraft:${h}]`);
  await cmd(`spreadplayers ${e.x} ${e.z} 0 1 false ${N.BOT}`, /Spread/i); await sleep(1500);
  await cmd(`effect give ${N.BOT} minecraft:instant_health 1 5 true`); await cmd(`effect give ${N.BOT} minecraft:saturation 1 10 true`);
  const start = await N.entPos(rcon, N.BOT); const r = { id: e.id, t0: iso(), start, health0: await N.entHealth(rcon, N.BOT), track: [] };
  fs.writeFileSync(EPFILE, e.id);
  const end = Date.now() + job.episodeSec * 1000;
  while (Date.now() < end) { await sleep(10000); r.track.push({ ts: iso(), bot: await N.entPos(rcon, N.BOT), hp: await N.entHealth(rcon, N.BOT) }); }
  fs.writeFileSync(EPFILE, ''); r.t1 = iso(); return r;
}

async function runJob(job, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const world = path.join(N.SERVER, 'terrarium'); if (fs.existsSync(world)) fs.renameSync(world, path.join(dir, `world-left-before-${Date.now()}`));
  N.copyDir(N.SNAP, world, (n) => n === 'session.lock');
  if (fs.existsSync(VAULT)) fs.renameSync(VAULT, path.join(dir, `vault-left-before-${Date.now()}`)); N.copyDir(path.join(M, 'sandbox', 'border', 'vault-snapshot'), VAULT);
  for (const f of fs.readdirSync(LOGS)) if (/^(ticks|decisions|deaths|nights|dreams|questions|gather-attempts)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, `prev-${f}`));
  const rec = { ...job, episodes: undefined, start0: iso(), errors: [], restarts: 0, serviceStart: await health(), results: [] };
  const srvLog = path.join(dir, 'server.log'); const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: N.SERVER, stdio: ['pipe', fs.openSync(srvLog, 'a'), fs.openSync(srvLog, 'a')] });
  fs.writeFileSync(path.join(B, 'children.json'), JSON.stringify({ java: java.pid, at: iso(), job: job.id }));
  let agent = null; let rcon = null;
  try {
    if (!(await N.waitFor(async () => /Done \(/.test(fs.readFileSync(srvLog, 'utf8')) && N.portOpen(N.RCON_PORT), 240000))) throw new Error('server did not start in 4 minutes');
    rcon = N.createRcon({ port: N.RCON_PORT, password: N.rconPassword() });
    for (const c of ['gamerule doDaylightCycle false', 'time set 1000', 'gamerule doMobSpawning false', 'gamerule doImmediateRespawn true', 'gamerule keepInventory false', 'weather clear', 'gamerule doWeatherCycle false']) await rcon.command(c);
    const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(SURVIVAL_|NIGHTLY_|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|MINDBOT_|NATIVE_|WRITE_|DREAM_|CORTEX_|GOC_|OPTION_|DIG_|EAT_)/.test(k)) delete env[k];
    Object.assign(env, job.env || {}); rec.envOverride = job.env || {};
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', fs.openSync(agentLog, 'a'), fs.openSync(agentLog, 'a')] }); fs.writeFileSync(path.join(B, 'children.json'), JSON.stringify({ java: java.pid, agent: agent.pid, at: iso(), job: job.id })); };
    startAgent();
    if (!(await N.waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start ticking in 3 minutes');
    if (job.clearInventory) await rcon.command(`clear ${N.BOT}`);
    for (const e of job.episodes) {
      if (agent.exitCode !== null) { rec.restarts += 1; startAgent(); await sleep(20000); }
      const r = await episode(rcon, e, job, rec); rec.results.push(r); say(`${job.id} ${e.id} done (hp ${r.health0} -> ${r.track.length ? r.track[r.track.length - 1].hp : '?'})`);
    }
    N.killTree(agent.pid); agent = null;
    await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {});
  } catch (err) { rec.errors.push(err.message); say(`${job.id} failed: ${err.message}`); }
  finally {
    if (agent) N.killTree(agent.pid);
    try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
    if (!(await N.waitFor(async () => java.exitCode !== null, 90000, 1000))) { N.killTree(java.pid); rec.errors.push('server killed after 90 s'); }
    await sleep(2000);
    try { fs.renameSync(world, path.join(dir, 'world-after')); } catch (x) { rec.errors.push(`world not moved: ${x.message}`); }
    for (const f of fs.readdirSync(LOGS)) if (/^(ticks|deaths|questions|gather-attempts)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, f));
    try { fs.unlinkSync(path.join(B, 'children.json')); } catch (_) { /* gone */ }
  }
  rec.serviceEnd = await health(); rec.end = iso();
  N.writeJson(path.join(dir, 'job.json'), rec); return rec;
}

function checkFrozen(name) {
  const fz = N.readJson(path.join(__dirname, name)); if (!fz) throw new Error(`WAIT: ${name} not written`);
  for (const [f, h] of Object.entries(fz.shas || {})) { const p = path.isAbsolute(f) ? f : path.join(__dirname, f); if (sha(p) !== h) throw new Error(`${f} changed since ${name}`); }
  return fz;
}

/** Run one plan's jobs (resumable: done jobs are skipped). The model service is started for the plan and stopped after it. */
async function runPlan(name) {
  const planFile = path.join(__dirname, 'plans', `${name}.json`); const plan = N.readJson(planFile); if (!plan) throw new Error(`no plan ${planFile}`);
  if (plan.needFrozen) checkFrozen(plan.needFrozen);
  if (await N.portOpen(N.PORT)) throw new Error(`port ${N.PORT} busy`);
  const EP = path.join(B, name); const STATE = path.join(B, `state-${name}.json`);
  const st = N.readJson(STATE, { created: iso(), planSha: sha(planFile), done: {} });
  if (st.planSha !== sha(planFile)) throw new Error(`plan ${name} changed after it started`);
  if (st.finished) { say(`plan ${name} already finished`); return st; }
  const svc = await startService();
  try {
    for (const job of plan.jobs) {
      if (st.done[job.id]) continue; if (st.stopped) break;
      if (fs.existsSync(path.join(EP, job.id))) fs.renameSync(path.join(EP, job.id), path.join(EP, `${job.id}-interrupted-${Date.now()}`)); // a crashed attempt is kept, the job reruns whole
      const rec = await runJob(job, path.join(EP, job.id)); st.done[job.id] = { at: iso(), errors: rec.errors, restarts: rec.restarts, n: rec.results.length, service: rec.serviceEnd && rec.serviceEnd.patches }; N.writeJson(STATE, st);
      say(`${job.id} done ${JSON.stringify(st.done[job.id])}`);
      if (rec.errors.length && st.failedOnce && st.failedOnce[job.id]) { st.stopped = `operational: ${job.id} failed twice`; N.writeJson(STATE, st); break; }
      if (rec.errors.length) { st.failedOnce = { ...(st.failedOnce || {}), [job.id]: true }; delete st.done[job.id]; N.writeJson(STATE, st); fs.renameSync(path.join(EP, job.id), path.join(EP, `${job.id}-failed-${Date.now()}`)); const again = await runJob(job, path.join(EP, job.id)); st.done[job.id] = { at: iso(), errors: again.errors, restarts: again.restarts, n: again.results.length, rerun: true }; if (again.errors.length) { st.stopped = `operational: ${job.id} failed twice`; } N.writeJson(STATE, st); if (st.stopped) break; }
    }
    st.finished = plan.jobs.every((j) => st.done[j.id]) || !!st.stopped; N.writeJson(STATE, st);
  } finally { stopService(svc); }
  return st;
}

// ------------------------------------------------------------------ pipeline (one owner; resumable; never reruns a consumed stage)
const PIPE = path.join(B, 'pipeline.json'); const PLOCK = path.join(B, 'pipeline.lock');
function takePipelineLock() {
  if (fs.existsSync(PLOCK)) {
    const [pid] = fs.readFileSync(PLOCK, 'utf8').split(' ');
    if (alive(pid)) throw new Error(`pipeline already running: ${fs.readFileSync(PLOCK, 'utf8')}`);
    fs.renameSync(PLOCK, path.join(B, `pipeline.lock.dead-${Date.now()}`)); say(`stale pipeline lock (pid ${pid} dead) kept aside`);
  }
  fs.writeFileSync(PLOCK, `${process.pid} ${iso()}`, { flag: 'wx' });
}
function takeWriteLock() {
  if (fs.existsSync(WRITE_LOCK)) { const w = N.readJson(WRITE_LOCK, {}); if (w.by !== 'loop-rethink') throw new Error(`write.lock held by ${w.by}`); return; }
  N.writeJson(WRITE_LOCK, { by: 'loop-rethink', ts: iso(), session: 'MindBot — learning-loop rethink 2026-11-30', worktree: 'recursing-colden-0f7e92' }); say('write.lock taken');
}
function releaseWriteLock() { const w = N.readJson(WRITE_LOCK, null); if (w && w.by === 'loop-rethink') { fs.renameSync(WRITE_LOCK, `${WRITE_LOCK}.loop-rethink-released-${iso().replace(/[:.]/g, '')}`); say('write.lock released'); } }
const node = (args) => execFileSync(process.execPath, args, { cwd: __dirname, encoding: 'utf8', maxBuffer: 1 << 26 });
const py = (args, log) => { const out = execFileSync(PY, args, { cwd: __dirname, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }); if (log) fs.writeFileSync(log, out); return out; };

async function pipeline() {
  takePipelineLock();
  const ps = N.readJson(PIPE, { created: iso(), stages: {} }); const save = () => N.writeJson(PIPE, ps);
  const stage = async (name, fn) => { if (ps.stages[name] && ps.stages[name].done) return ps.stages[name]; say(`stage ${name} start`); ps.stages[name] = { start: iso() }; save(); const r = await fn(); ps.stages[name] = { ...ps.stages[name], ...r, done: true, end: iso() }; save(); say(`stage ${name} done ${JSON.stringify(r).slice(0, 300)}`); return ps.stages[name]; };
  try {
    if (ps.terminal) { say(`pipeline terminal: ${ps.terminal}`); return; }
    takeWriteLock();
    checkFrozen('PROTOCOL-FROZEN.json');
    const col = await stage('collect', async () => { const st = await runPlan('collect'); return { stopped: st.stopped || null }; });
    if (col.stopped) { ps.terminal = `STOPPED (operational): ${col.stopped}`; save(); return; }
    await stage('rows', async () => { node(['../gather-own-consequence/rows.js', path.join(B, 'collect'), 'plans/collect.json', 'results/rows']); return { meta: N.readJson(path.join(RES, 'rows', 'rows-meta.json')).counts }; });
    const sig = await stage('signal', async () => { node(['signal_lr.js', 'results/rows']); const s = N.readJson(path.join(RES, 'rows', 'signal.json')); return { valid: s.valid, gates: s.gates }; });
    if (!sig.valid) { ps.terminal = 'STOPPED at the signal gate (no fit)'; save(); return; }
    const fit = await stage('fit', async () => {
      const out = path.join(RES, 'fit'); if (fs.existsSync(path.join(out, 'gather-lr1.pt'))) throw new Error('candidate already exists: a fit is never rerun');
      py(['train_lr.py', '--rows', path.join(RES, 'rows'), '--manifest', path.join(M, 'analysis', 'plan-v1', 'v120', 'manifest-gather.json'), '--parent', path.join(M, 'logs', 'layers', 'patches', 'gather-a0-empty.pt'), '--stack', path.join(M, 'logs', 'layers', 'patches', 'gather-v5.pt'), '--out', out], path.join(B, 'fit.out'));
      const rep = N.readJson(path.join(out, 'train-report.json')); return { candidateSha: rep.candidateSha, minutes: rep.minutes, paramsL1Moved: rep.paramsL1Moved };
    });
    await stage('freezeFresh', async () => {
      fs.copyFileSync(path.join(RES, 'fit', 'gather-lr1.pt'), path.join(PD, 'gather-lr1.pt'));
      N.writeJson(path.join(PD, 'gatherl-current.json'), { file: 'gather-v5.pt', adapter: 'gather-lr1.pt', version: 'lr1', note: 'loop rethink candidate (sandbox only)' });
      const files = ['score_lr.js', 'plans/fresh.json', 'preserve_lr.js', '../gather-own-consequence/water_goc.py', '../gather-own-consequence/preserve/confirm-manifest.json', '../gather-own-consequence/rows.js', '../gather-own-consequence/funnel.js'];
      const shas = Object.fromEntries(files.map((f) => [f, sha(path.join(__dirname, f))])); shas[path.join(PD, 'gather-lr1.pt')] = fit.candidateSha;
      if (sha(path.join(PD, 'gather-lr1.pt')) !== fit.candidateSha) throw new Error('candidate copy sha mismatch');
      N.writeJson(path.join(__dirname, 'FRESH-FROZEN.json'), { frozenAt: iso(), candidate: 'gather-lr1.pt', candidateSha: fit.candidateSha, parent: { 'gather-v5.pt': sha(path.join(PD, 'gather-v5.pt')), 'gather-a0-empty.pt': sha(path.join(PD, 'gather-a0-empty.pt')) }, shas });
      return { frozen: true };
    });
    const fr = await stage('fresh', async () => { const st = await runPlan('fresh'); return { stopped: st.stopped || null }; });
    if (fr.stopped) { ps.terminal = `STOPPED (operational, fresh): ${fr.stopped}`; save(); return; }
    await stage('score', async () => { node(['score_lr.js']); const v = N.readJson(path.join(RES, 'fresh-verdict.json')); return { improved: v.improved, support: v.support, harmStop: v.harmStop }; });
    await stage('preserve', async () => { node(['preserve_lr.js']); return { preserve: N.readJson(path.join(RES, 'preserve', 'preserve-verdict.json')) }; });
    ps.terminal = 'COMPLETE'; save();
  } catch (e) { ps.error = { at: iso(), message: e.message }; save(); say(`pipeline error: ${e.stack}`); process.exitCode = 1; }
  finally { if (ps.terminal) releaseWriteLock(); try { fs.unlinkSync(PLOCK); } catch (_) { /* gone */ } }
}

if (require.main === module) {
  const c = process.argv[2];
  const go = c === '--setup' ? setup() : c === '--plans' ? Promise.resolve(makePlans()) : c === '--plan' ? runPlan(process.argv[3]) : c === '--pipeline' ? pipeline()
    : c === '--status' ? Promise.resolve(console.log(JSON.stringify({ pipeline: N.readJson(PIPE), lock: fs.existsSync(PLOCK) ? fs.readFileSync(PLOCK, 'utf8') : null, children: N.readJson(path.join(B, 'children.json')), service: fs.existsSync(path.join(B, 'service.pid')) ? fs.readFileSync(path.join(B, 'service.pid'), 'utf8') : null }, null, 1)))
      : Promise.resolve(console.log('usage: --setup | --plans | --plan <name> | --pipeline | --status'));
  go.catch((e) => { say(`error ${e.stack}`); process.exitCode = 1; });
}
module.exports = { makeEpisodes, B, SVC_PORT, health, takePipelineLock, PLOCK };
