// Gather own-consequence: whole-creature SANDBOX episode runner (PREFLIGHT.md / PROTOCOL.md). Derived from native-3d-learning/n3d.js.
// The full creature (Survival a0, Gather v5+a0 or a declared candidate view, Make a0; live-equivalent env from agent/.env minus live-only keys)
// plays in a fresh copy of the sandbox world. DECLARED ARRANGED INITIAL CONDITIONS per episode: day held, natural mob spawning off, no
// hostiles, the body spread to a seeded surface point, health/saturation topped up, inventory as the job declares. No mid-episode help,
// no rescue, no scripted acts. GATHER_OUTCOME=on (observes only) writes gather-attempts-*.jsonl with the episode id from GOC_EPISODE_FILE.
//   node goc.js --setup | --plan <name>
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawn, execSync } = require('child_process');
const N = require('../native-3d-learning/n3d');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const B = path.join(M, 'sandbox', 'goc'); const AGENT = path.join(B, 'agent'); const VAULT = path.join(B, 'vault'); const LOGS = path.join(B, 'logs');
const CODE = path.join(M, '.claude', 'worktrees', 'gather-oc', 'agent', 'src'); const SVC = path.join(B, 'code'); const SVC_PORT = 3016;
const EPFILE = path.join(B, 'episode.txt');
const CENTER = [-191.5, 608.5]; const SPREAD = 26;
const HOSTILES = ['zombie', 'skeleton', 'spider', 'creeper', 'enderman', 'witch', 'zombie_villager', 'drowned', 'husk', 'slime', 'cave_spider', 'phantom'];
const DROP = /^(MC_PORT|RCON_PORT|RCON_PASSWORD|VAULT_PATH|DECISION_MODE|VIEWER_PORT|NIGHTLY_[A-Z_]+|TEACHER[A-Z_]*|WRITE_[A-Z_]+|DREAM_[A-Z_]+|CONVERSE|SERVER_DIR|CORTEX_BAT|CORTEX_PORT|MINDBOT_[A-Z_]+|NATIVE_[A-Z_]+|GATHER_OUTCOME|GOC_[A-Z_]+)=/;
const iso = N.iso; const sleep = N.sleep;
const say = (s) => { const l = `[goc] ${iso()} ${s}`; console.log(l); fs.mkdirSync(B, { recursive: true }); fs.appendFileSync(path.join(B, 'goc.log'), l + '\n'); };
function treeSha(dir) { const h = crypto.createHash('sha256'); const walk = (d) => { for (const n of fs.readdirSync(d).sort()) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) { if (n !== '__pycache__') walk(p); } else if (/\.(js|py)$/.test(n)) { h.update(path.relative(dir, p)); h.update(fs.readFileSync(p)); } } }; walk(dir); return h.digest('hex'); }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// half: undefined = whole area; 'west' = x in [C-26, C) (train/dev families); 'east' = x in [C, C+26] (fresh untaught test starts)
function makeEpisodes(seed, n, prefix, half) { const r = N.prng(seed); const out = []; for (let i = 0; i < n; i++) { const u = r(); const dx = half === 'west' ? -u * SPREAD : half === 'east' ? u * SPREAD : (u * 2 - 1) * SPREAD; out.push({ id: `${prefix}-${String(i).padStart(3, '0')}`, x: Math.round((CENTER[0] + dx) * 10) / 10, z: Math.round((CENTER[1] + (r() * 2 - 1) * SPREAD) * 10) / 10 }); } return out; }

async function setup() {
  if (fs.existsSync(path.join(B, 'SETUP-DONE.json'))) { say('setup exists (kept)'); return; }
  fs.mkdirSync(path.join(AGENT), { recursive: true });
  N.copyDir(CODE, path.join(AGENT, 'src'), (n) => n === '__pycache__');
  for (const f of ['package.json', 'brain-map.json']) fs.copyFileSync(path.join(M, 'agent', f), path.join(AGENT, f));
  execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  const live = fs.readFileSync(path.join(M, 'agent', '.env'), 'utf8').split(/\r?\n/).filter((l) => !DROP.test(l));
  fs.writeFileSync(path.join(AGENT, '.env'), [...live, '', '# Gather own-consequence sandbox (analysis/plan-v1/gather-own-consequence/)', `MC_PORT=${N.PORT}`, `RCON_PORT=${N.RCON_PORT}`, `RCON_PASSWORD=${N.rconPassword()}`,
    `VAULT_PATH=${VAULT}`, 'DECISION_MODE=rules', 'VIEWER_PORT=0', 'CONVERSE=off', `SERVER_DIR=${N.SERVER}`, `CORTEX_PORT=${SVC_PORT}`, 'GATHER_OUTCOME=on', `GOC_EPISODE_FILE=${EPFILE}`].join('\n') + '\n');
  fs.mkdirSync(path.join(LOGS, 'layers'), { recursive: true });
  for (const f of fs.readdirSync(path.join(M, 'sandbox', 'border', 'logs', 'layers'))) { const s = path.join(M, 'sandbox', 'border', 'logs', 'layers', f); if (fs.statSync(s).isFile()) fs.copyFileSync(s, path.join(LOGS, 'layers', f)); }
  const cache = path.join(M, 'sandbox', 'border', 'logs', 'memory-embeddings.json'); if (fs.existsSync(cache)) fs.copyFileSync(cache, path.join(LOGS, 'memory-embeddings.json'));
  // the isolated model service: a copy of the cortex code and the LIVE patch set (pointer files + weights), port 3016
  N.copyDir(path.join(M, 'agent', 'src', 'cortex'), path.join(SVC, 'agent', 'src', 'cortex'), (n) => n === '__pycache__');
  const PD = path.join(SVC, 'logs', 'layers', 'patches'); fs.mkdirSync(PD, { recursive: true }); const LP = path.join(M, 'logs', 'layers', 'patches');
  for (const f of ['gathera-current.json', 'survivala-current.json', 'makea-current.json', 'gather-v5.pt', 'gather-a0-empty.pt', 'survival-a0-empty.pt', 'make-a0-empty.pt']) fs.copyFileSync(path.join(LP, f), path.join(PD, f));
  N.writeJson(path.join(B, 'SETUP-DONE.json'), { at: iso(), agentCodeSha: treeSha(path.join(AGENT, 'src')), gocCommit: execSync(`git -C "${path.dirname(path.dirname(CODE))}" rev-parse HEAD`).toString().trim(),
    cortexSha: treeSha(path.join(SVC, 'agent', 'src', 'cortex')), patches: Object.fromEntries(fs.readdirSync(PD).map((f) => [f, sha(path.join(PD, f))])), snapshotTakenAt: fs.readFileSync(path.join(M, 'sandbox', 'border', 'snapshot', 'TAKEN_AT'), 'utf8').trim() });
  say('setup done');
}

async function service() { try { return await (await fetch(`http://127.0.0.1:${SVC_PORT}/health`)).json(); } catch (e) { return { error: e.message }; } }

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
  const rec = { ...job, episodes: undefined, start0: iso(), errors: [], restarts: 0, serviceStart: await service(), results: [] };
  const srvLog = path.join(dir, 'server.log'); const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: N.SERVER, stdio: ['pipe', fs.openSync(srvLog, 'a'), fs.openSync(srvLog, 'a')] });
  let agent = null; let rcon = null;
  try {
    if (!(await N.waitFor(async () => /Done \(/.test(fs.readFileSync(srvLog, 'utf8')) && N.portOpen(N.RCON_PORT), 240000))) throw new Error('server did not start in 4 minutes');
    rcon = N.createRcon({ port: N.RCON_PORT, password: N.rconPassword() });
    for (const c of ['gamerule doDaylightCycle false', 'time set 1000', 'gamerule doMobSpawning false', 'gamerule doImmediateRespawn true', 'gamerule keepInventory false', 'weather clear', 'gamerule doWeatherCycle false']) await rcon.command(c);
    const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(SURVIVAL_|NIGHTLY_|TEACHER|DECISION_MODE|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|MINDBOT_|NATIVE_|WRITE_|DREAM_|CORTEX_|GOC_)/.test(k)) delete env[k];
    Object.assign(env, job.env || {}); rec.envOverride = job.env || {};
    const agentLog = path.join(dir, 'agent.log');
    const startAgent = () => { agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', fs.openSync(agentLog, 'a'), fs.openSync(agentLog, 'a')] }); };
    startAgent();
    if (!(await N.waitFor(async () => fs.existsSync(agentLog) && /\[tick\]/.test(fs.readFileSync(agentLog, 'utf8')), 180000))) throw new Error('the bot did not start ticking in 3 minutes');
    if (job.clearInventory) await rcon.command(`clear ${N.BOT}`);
    for (const e of job.episodes) {
      if (agent.exitCode !== null) { rec.restarts += 1; startAgent(); await sleep(20000); }
      const r = await episode(rcon, e, job, rec); rec.results.push(r); say(`${job.id} ${e.id} done (hp ${r.health0} -> ${r.track.length ? r.track[r.track.length - 1].hp : '?'})`);
    }
    killTree(agent.pid); agent = null;
    await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {});
  } catch (err) { rec.errors.push(err.message); say(`${job.id} failed: ${err.message}`); }
  finally {
    if (agent) killTree(agent.pid);
    try { java.stdin.write('stop\n'); } catch (_) { /* closed */ }
    if (!(await N.waitFor(async () => java.exitCode !== null, 90000, 1000))) { killTree(java.pid); rec.errors.push('server killed after 90 s'); }
    await sleep(2000);
    try { fs.renameSync(world, path.join(dir, 'world-after')); } catch (x) { rec.errors.push(`world not moved: ${x.message}`); }
    for (const f of fs.readdirSync(LOGS)) if (/^(ticks|deaths|questions|gather-attempts)-.*\.jsonl$/.test(f)) fs.renameSync(path.join(LOGS, f), path.join(dir, f));
  }
  rec.serviceEnd = await service(); rec.end = iso();
  N.writeJson(path.join(dir, 'job.json'), rec); return rec;
}
const killTree = N.killTree;

async function runPlan(name) {
  const planFile = path.join(__dirname, 'plans', `${name}.json`); const plan = N.readJson(planFile); if (!plan) throw new Error(`no plan ${planFile}`);
  if (plan.needFrozen) { const fz = N.readJson(path.join(__dirname, typeof plan.needFrozen === 'string' ? plan.needFrozen : 'PROTOCOL-FROZEN.json')); if (!fz) { say('WAIT protocol not frozen'); return; } for (const [f, h] of Object.entries(fz.shas || {})) if (sha(path.join(__dirname, f)) !== h) throw new Error(`${f} changed since freeze`); }
  if (await N.portOpen(N.PORT)) throw new Error(`port ${N.PORT} busy`);
  const EP = path.join(B, name); const STATE = path.join(B, `state-${name}.json`);
  const lock = path.join(B, 'run.lock'); if (fs.existsSync(lock)) throw new Error(`lock held: ${fs.readFileSync(lock, 'utf8')}`);
  fs.writeFileSync(lock, `${process.pid} ${name} ${iso()}`);
  try {
    const st = N.readJson(STATE, { created: iso(), planSha: sha(planFile), done: {} });
    for (const job of plan.jobs) {
      if (st.done[job.id]) continue; if (st.stopped) break;
      const rec = await runJob(job, path.join(EP, job.id)); st.done[job.id] = { at: iso(), errors: rec.errors, restarts: rec.restarts, n: rec.results.length }; N.writeJson(STATE, st);
      say(`${job.id} done ${JSON.stringify(st.done[job.id])}`);
      if (rec.errors.length && st.failedOnce && st.failedOnce[job.id]) { st.stopped = `operational: ${job.id} failed twice`; N.writeJson(STATE, st); break; }
      if (rec.errors.length) st.failedOnce = { ...(st.failedOnce || {}), [job.id]: true };
    }
    st.finished = plan.jobs.every((j) => st.done[j.id]) || !!st.stopped; N.writeJson(STATE, st);
  } finally { try { fs.unlinkSync(lock); } catch (_) { /* gone */ } }
}

if (require.main === module) {
  const c = process.argv[2];
  const go = c === '--setup' ? setup() : c === '--plan' ? runPlan(process.argv[3]) : Promise.resolve(console.log('usage: --setup | --plan <name>'));
  go.catch((e) => { say(`error ${e.stack}`); process.exitCode = 1; });
}
module.exports = { makeEpisodes, B, SVC_PORT, CENTER };
