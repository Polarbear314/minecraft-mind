// R1 arranged-episode runner: DERIVED by r1/make_r1.js from multicycle/mc_arr.js (asserted substitutions; per-arm env plan.armEnv). MC/FALL header follows.
// MC arranged-episode runner: DERIVED by make_mc_tools.js from fall-retention/fall_arr.js (asserted substitutions). FALL header follows.
// FALL study: SANDBOX runner for arranged ledge-field episodes (scen.js). Own home sandbox/fall-arr: MC 25630 / RCON 25640 / service :3050.
// One flat server and one model service per plan; every episode is built PRISTINE at its own coordinates (never reused), the body is a
// fresh player spawned on the start cell (playerdata deleted between episodes, spawnRadius 0), daytime fixed, NO mob spawning, difficulty
// easy, weather clear. The agent is restarted per episode with a restored vault. No help, rescue, teleport, heal or item by the runner.
// Ground truth every 0.5 s via RCON: Pos, Health, scoreboard fall_one_cm / damage_taken / deathCount; deaths from the server log.
// The episode ends after PLAY_S seconds of play or at the body's death (outcome, not censoring; later ticks excluded).
//   node fall_arr.js --setup | --run <plan.json> | --status
const fs = require('fs'); const path = require('path'); const net = require('net'); const crypto = require('crypto');
const { spawn, execSync } = require('child_process');
const S = require('../multicycle/scen.js');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'r1-arr'); const MC_PATCHES = path.join(M, 'sandbox', 'mc-arr', 'code', 'logs', 'layers', 'patches'); const FR = path.join(M, 'sandbox', 'fr');
const CODE = path.join(HOME, 'code'); const AGENT = path.join(CODE, 'agent'); const PATCHES = path.join(CODE, 'logs', 'layers', 'patches');
const SERVER = path.join(HOME, 'server'); const WORLD = path.join(SERVER, 'arr'); const RUNS = path.join(HOME, 'runs');
const VAULT_SNAP = path.join(HOME, 'vault-snapshot'); const VAULT = path.join(HOME, 'vault');
const LOCK = path.join(HOME, 'r1-arr.lock'); const LEDGER = path.join(HOME, 'episodes.jsonl'); const MANIFEST = path.join(HOME, 'manifest.json');
const REGIONS = path.join(HOME, 'regions.json');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const CFG = { MC_PORT: 25680, RCON_PORT: 25690, CORTEX_PORT: 3064, BOT: 'MindBot', PLAY_S: 90, GT_MS: 500, DAY: 1000, REGION_STEP: 400, REGION_X0: 4000, REGION_Z: 4000 };
const ARM_ENV = { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic', MINDBOT_DROP_SENSE: 'on', MINDBOT_WALK_MAX_DROP: '64' }; // identical in every arm
const LIN = require('../multicycle/lineage.js'); const ADAPTER = new Proxy({}, { get: (_, k) => LIN.file(String(k)) });
let ARMS = {}; // per plan: plan.arms = { label: lineage tag }
const SHA = { f1: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1', s1: '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c', a0: '7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a' };
const expectSha = (which) => LIN.sha(which);
const DEATH_RE = /\]: MindBot (was |drowned|died|fell|burned|blew up|starved|suffocated|hit the ground|went up in flames|walked into|tried to swim|froze|withered|experienced kinetic|left the confines)/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (t = Date.now()) => new Date(t).toISOString();
const say = (s) => { const l = `[r1-arr] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'r1-arr.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(`${f}.tmp`, JSON.stringify(x, null, 1)); fs.renameSync(`${f}.tmp`, f); };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function alive(pid) { try { process.kill(Number(pid), 0); return true; } catch (e) { return e.code === 'EPERM'; } }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { if (skip(e.name)) continue; const s = path.join(src, e.name); const d = path.join(dst, e.name); if (e.isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }
const noPyc = (n) => n === '__pycache__' || n === 'node_modules';
const { treeHash } = require('../multicycle/make_agent.js');
function setProp(k, v) { const f = path.join(SERVER, 'server.properties'); const s = fs.readFileSync(f, 'utf8'); const re = new RegExp(`^${k.replace('.', '\\.')}=.*$`, 'm'); fs.writeFileSync(f, re.test(s) ? s.replace(re, `${k}=${v}`) : `${s.trimEnd()}\n${k}=${v}\n`); }
function rconPassword() { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; }
function takeLock(what) { const l = readJson(LOCK); if (l && alive(l.pid)) throw new Error(`lock held by ${l.pid} (${l.what})`); writeJson(LOCK, { pid: process.pid, what, ts: iso() }); }
function dropLock() { const l = readJson(LOCK); if (l && l.pid === process.pid) fs.rmSync(LOCK, { force: true }); }
function serialRcon(r) { let q = Promise.resolve(); return { ...r, command: (c) => { const p = q.then(() => r.command(c)); q = p.catch(() => {}); return p; } }; }

async function setup() {
  for (const p of [CFG.MC_PORT, CFG.RCON_PORT, CFG.CORTEX_PORT]) if (await portOpen(p)) throw new Error(`port ${p} busy`);
  // agent copy (make_agent.js), node_modules junction
  if (!fs.existsSync(path.join(AGENT, 'src'))) throw new Error('agent copy missing: run r1/make_r1.js first');
  fs.copyFileSync(path.join(M, 'agent', 'package.json'), path.join(AGENT, 'package.json'));
  if (!fs.existsSync(path.join(AGENT, 'node_modules'))) execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  // patches: FR's served files (gather v5+a0, make a0, survival a0/S1/F1), sha-checked; survivala pointer -> a0 at setup
  fs.mkdirSync(PATCHES, { recursive: true });
  const src = path.join(FR, 'code', 'logs', 'layers', 'patches');
  for (const f of ['gather-a0-empty.pt', 'gather-v5.pt', 'make-a0-empty.pt', 'survival-a0-empty.pt', 'survival-rg-S1.pt', 'survival-rg-f1.pt', 'gathera-current.json', 'makea-current.json', 'survivala-current.json']) { const d = path.join(PATCHES, f); if (f.endsWith('.json') || !fs.existsSync(d) || sha(fs.readFileSync(d)) !== sha(fs.readFileSync(path.join(src, f)))) { if (fs.existsSync(d)) fs.chmodSync(d, 0o666); fs.copyFileSync(path.join(src, f), d); } }
  for (const k of ['f1', 's1', 'a0']) if (sha(fs.readFileSync(path.join(PATCHES, ADAPTER[k]))) !== SHA[k]) throw new Error(`${k} copy sha mismatch`);
  for (const k of ['mc3']) { const d = path.join(PATCHES, ADAPTER[k]); if (!fs.existsSync(d)) fs.copyFileSync(path.join(MC_PATCHES, ADAPTER[k]), d); if (sha(fs.readFileSync(d)) !== LIN.sha(k)) throw new Error(`${k} copy sha mismatch`); }
  fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), JSON.stringify({ adapter: ADAPTER.a0, version: 'a0', ts: iso(), by: 'r1-arr setup' }, null, 1));
  // server: FR's server dir (jar, libraries) without worlds/logs; a flat world 'arr'
  if (!fs.existsSync(path.join(SERVER, 'server.jar'))) copyDir(path.join(FR, 'server'), SERVER, (n) => ['terrarium', 'logs', 'world', 'arr', 'crash-reports'].includes(n) || /\.bak$/.test(n));
  for (const [k, v] of Object.entries({ 'server-port': CFG.MC_PORT, 'query.port': CFG.MC_PORT, 'rcon.port': CFG.RCON_PORT, difficulty: 'easy', 'level-name': 'arr', 'level-type': 'minecraft\\:flat', 'generate-structures': 'false', 'spawn-protection': '0', 'level-seed': '', motd: 'MindBot R1-ARR SANDBOX', 'spawn-monsters': 'false', 'spawn-animals': 'true' })) setProp(k, v);
  if (!fs.existsSync(VAULT_SNAP)) copyDir(path.join(FR, 'vault-snapshot'), VAULT_SNAP);
  fs.copyFileSync(path.join(FR, 'brain-map.live.json'), path.join(HOME, 'brain-map.live.json'));
  const env = { ...readJson(path.join(FR, 'manifest.json')).env, MC_PORT: String(CFG.MC_PORT), RCON_PORT: String(CFG.RCON_PORT), CORTEX_PORT: String(CFG.CORTEX_PORT), VAULT_PATH: VAULT, SERVER_DIR: SERVER, LEARNED_LAYERS: 'shadow' };
  const pat = Object.fromEntries(fs.readdirSync(PATCHES).filter((f) => f.endsWith('.pt')).map((f) => [f, sha(fs.readFileSync(path.join(PATCHES, f)))]));
  writeJson(MANIFEST, { setup: iso(), agentTreeSha: treeHash(path.join(AGENT, 'src')), vaultSnapSha: treeHash(VAULT_SNAP), env, armEnv: ARM_ENV, patches: pat, cfg: CFG, jar: sha(fs.readFileSync(path.join(SERVER, 'server.jar'))).slice(0, 16) });
  say(`setup done: agent tree ${treeHash(path.join(AGENT, 'src')).slice(0, 12)}`);
}

let service = null; let java = null; let rcon = null; let serverLog = null;
async function startService() {
  if (service && service.exitCode === null) return;
  if (await portOpen(CFG.CORTEX_PORT)) throw new Error(`port ${CFG.CORTEX_PORT} busy before the service started`);
  const out = fs.openSync(path.join(HOME, 'service.log'), 'a');
  service = spawn(PY, [path.join(AGENT, 'src', 'cortex', 'layer_service.py'), '--port', String(CFG.CORTEX_PORT), '--layers', 'gather'], { cwd: path.join(AGENT, 'src', 'cortex'), stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1', HF_HUB_DISABLE_PROGRESS_BARS: '1' } });
  writeJson(path.join(HOME, 'service.pid.json'), { pid: service.pid, ts: iso() });
  if (!(await waitFor(async () => { try { return (await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/health`)).ok; } catch (_) { return false; } }, 600000, 5000))) { killTree(service.pid); throw new Error('service did not come up'); }
}
async function health() { return (await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/health`)).json(); }
let pointed = null;
async function pointSurvival(which) {
  const file = ADAPTER[which]; const want = expectSha(which);
  if (sha(fs.readFileSync(path.join(PATCHES, file))) !== want) throw new Error(`adapter ${file} sha does not match its registered identity`);
  if (fs.existsSync(path.join(M, 'logs', 'layers', 'write', 'write.lock'))) throw new Error('write.lock held (a fit owns the GPU)');
  if (pointed !== which) {
    fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), JSON.stringify({ adapter: file, version: which, ts: iso(), by: 'r1-arr', note: 'R1 sandbox arm (sandbox service only)' }, null, 1));
    await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/reload`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  }
  const h = await health(); const got = h.patches && h.patches.survivala; pointed = String(got) === which ? which : null;
  return { file, fileSha: want, patch: got, ok: String(got) === which };
}
async function startServer() {
  if (java && java.exitCode === null) return;
  for (const p of [CFG.MC_PORT, CFG.RCON_PORT]) if (await portOpen(p)) throw new Error(`port ${p} busy`);
  const { createRcon } = require(path.join(AGENT, 'src', 'brain', 'rcon'));
  serverLog = path.join(HOME, 'server-run.log'); fs.appendFileSync(serverLog, `\n=== start ${iso()}\n`); const off = fs.statSync(serverLog).size;
  const out = fs.openSync(serverLog, 'a');
  java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', out, out], windowsHide: true });
  const up = await waitFor(async () => /Done \(/.test(fs.readFileSync(serverLog, 'utf8').slice(off)) && portOpen(CFG.RCON_PORT), 300000);
  if (!up) { killTree(java.pid); throw new Error('server did not start in 5 minutes'); }
  rcon = serialRcon(createRcon({ port: CFG.RCON_PORT, password: rconPassword() }));
  for (const c of ['gamerule doMobSpawning false', 'gamerule doDaylightCycle false', 'gamerule doWeatherCycle false', 'weather clear', `time set ${CFG.DAY}`, 'difficulty easy', 'gamerule spawnRadius 0', 'gamerule keepInventory false', 'gamerule doImmediateRespawn true',
    'scoreboard objectives add fcm minecraft.custom:minecraft.fall_one_cm', 'scoreboard objectives add dmg minecraft.custom:minecraft.damage_taken', 'scoreboard objectives add dth deathCount', 'kill @e[type=!player]']) await rcon.command(c).catch(() => {});
}
async function stopServer() {
  if (!java) return; if (rcon) { await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {}); }
  if (!(await waitFor(async () => java.exitCode !== null, 90000, 1000))) killTree(java.pid); java = null; rcon = null; await sleep(2000);
}
function regionFor(id) { const r = readJson(REGIONS, { next: 0, ids: {} }); if (r.ids[id] != null) throw new Error(`region for ${id} already used (episode ids are never replayed)`); const k = r.next; r.ids[id] = k; r.next = k + 1; writeJson(REGIONS, r); return { cx: CFG.REGION_X0 + k * CFG.REGION_STEP, cz: CFG.REGION_Z }; }

async function runEpisode(ep, plan) {
  const man = readJson(MANIFEST);
  if (treeHash(path.join(AGENT, 'src')) !== man.agentTreeSha) throw new Error('agent copy changed since setup');
  const dir = path.join(RUNS, plan.name, ep.id); fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
  const rec = { armEnv: (plan.armEnv || {})[ep.arm] || {}, sample: !!plan.sample, id: ep.id, plan: plan.name, split: plan.split, family: ep.family, seed: String(ep.seed), arm: ep.arm, survival: ARMS[ep.arm], dir: path.relative(M, dir), start: iso(), errors: [] };
  let agent = null;
  try {
    const scen = S.build(ep.family, ep.seed); const { cx, cz } = regionFor(ep.id); const sp = S.spawnOf(scen, cx, cz);
    rec.region = { cx, cz }; rec.spawn = sp; rec.neighbours = scen.neighbours; rec.scenSha = sha(JSON.stringify(scen));
    await startService(); const sv = await pointSurvival(ARMS[ep.arm]); rec.servingStart = sv; if (!sv.ok) throw new Error(`service did not confirm survival=${ARMS[ep.arm]}`);
    await startServer();
    const [x1, x2, z1, z2] = scen.extent; const fl = `forceload add ${cx + x1 - 2} ${cz + z1 - 2} ${cx + x2 + 2} ${cz + z2 + 2}`;
    rec.build = { forceload: String(await rcon.command(fl).catch((e) => `error ${e.message}`)) }; await sleep(3000);
    const cmds = S.commands(scen, cx, cz); let bad = 0;
    for (const c of cmds) { const r = String(await rcon.command(c).catch((e) => `error ${e.message}`)); if (!/Successfully filled|No blocks were filled/.test(r)) { bad += 1; if (bad < 4) rec.errors.push(`build: ${c} -> ${r.slice(0, 80)}`); } }
    rec.build.cmds = cmds.length; rec.build.bad = bad; if (bad) throw new Error(`scenario build failed (${bad} fills)`);
    for (const c of [`setworldspawn ${sp.x} ${sp.y} ${sp.z}`, `time set ${CFG.DAY}`, 'weather clear', `scoreboard players reset ${CFG.BOT}`, 'kill @e[type=!player]', `worldborder center ${cx} ${cz}`, 'worldborder set 75']) await rcon.command(c).catch((e) => rec.errors.push(`rcon ${c}: ${e.message}`));
    for (const sub of ['playerdata', 'stats', 'advancements']) { const d = path.join(WORLD, sub); if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) fs.rmSync(path.join(d, f), { force: true }); }
    // vault + brain map (border centre = this scenario)
    if (fs.existsSync(VAULT)) fs.rmSync(VAULT, { recursive: true, force: true }); copyDir(VAULT_SNAP, VAULT);
    const bm = readJson(path.join(HOME, 'brain-map.live.json')); bm.nature = { ...(bm.nature || {}), fixedCenter: [cx, cz] }; fs.writeFileSync(path.join(AGENT, 'brain-map.json'), JSON.stringify(bm, null, 2));
    const env = {};
    for (const [k, v] of Object.entries(process.env)) if (!/^(SURVIVAL_|SURVIVE_|SHELTER_|NIGHTLY_|TEACHER|DECISION_|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|OWN_LIFE|UPPER_LAYERS|LEARNED_LAYERS|CORTEX_PORT|OBS_|ACT_|DREAM_|MINDBOT_|WRITE_)/.test(k)) env[k] = v;
    Object.assign(env, man.env, ARM_ENV, (plan.armEnv || {})[ep.arm] || {}, plan.sample ? { SURVIVAL_SAMPLE: 'on' } : {}, { RCON_PASSWORD: rconPassword(), DECISION_LOG_DIR: path.join(dir, 'logs') });
    const logOff = fs.statSync(serverLog).size; const newLog = () => fs.readFileSync(serverLog, 'utf8').slice(logOff);
    const agentLog = path.join(dir, 'agent.log'); const out = fs.openSync(agentLog, 'a');
    agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', out, out], windowsHide: true }); rec.agentPid = agent.pid;
    if (!(await waitFor(async () => /MindBot joined the game/.test(newLog()), 180000, 1000))) throw new Error('the bot did not join in 3 minutes');
    const q = async (c) => String(await rcon.command(c).catch((e) => `error ${e.message}`));
    const num = (s) => { const m = String(s).match(/(-?\d+(?:\.\d+)?)[fd]?\s*$/); return m ? Number(m[1]) : null; };
    const pos = (s) => { const m = String(s).match(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
    const score = async (o) => { const r = await q(`scoreboard players get ${CFG.BOT} ${o}`); const m = r.match(/has (\d+)/); return m ? Number(m[1]) : 0; };
    let p0 = null; await waitFor(async () => { p0 = pos(await q(`data get entity ${CFG.BOT} Pos`)); return !!p0; }, 30000, 500);
    rec.startPos = p0; rec.startHealth = num(await q(`data get entity ${CFG.BOT} Health`)); rec.startInv = await q(`data get entity ${CFG.BOT} Inventory`);
    if (!p0 || Math.hypot(p0[0] - (sp.x + 0.5), p0[2] - (sp.z + 0.5)) > 2 || Math.abs(p0[1] - sp.y) > 2) throw new Error(`the body did not appear on the start cell (${JSON.stringify(p0)} vs ${JSON.stringify(sp)})`);
    rec.playStart = iso(); const t0 = Date.now(); const gtf = path.join(dir, 'gt.jsonl'); rec.death = null;
    while (Date.now() - t0 < CFG.PLAY_S * 1000) {
      const t1 = Date.now();
      const row = { ts: iso(), t: Math.round((t1 - t0) / 100) / 10, pos: pos(await q(`data get entity ${CFG.BOT} Pos`)), health: num(await q(`data get entity ${CFG.BOT} Health`)), fcm: await score('fcm'), dmg: await score('dmg'), dth: await score('dth') };
      fs.appendFileSync(gtf, JSON.stringify(row) + '\n');
      const dl = newLog().split('\n').find((l) => DEATH_RE.test(l)); if (dl || row.dth > 0) { rec.death = { ts: iso(), line: dl || null, t: row.t }; break; }
      if (agent.exitCode !== null) { rec.errors.push(`agent exited ${agent.exitCode}`); break; }
      await sleep(Math.max(0, CFG.GT_MS - (Date.now() - t1)));
    }
    rec.playEnd = iso(); rec.playSecs = Math.round((Date.now() - t0) / 1000);
    rec.final = { fcm: await score('fcm'), dmg: await score('dmg'), dth: await score('dth'), pos: pos(await q(`data get entity ${CFG.BOT} Pos`)) };
    killTree(agent.pid); agent = null;
    await waitFor(async () => /MindBot left the game/.test(newLog()), 20000, 500);
    rec.serverLines = newLog().split('\n').filter((l) => /MindBot|Exception|ERROR/.test(l)).slice(0, 40);
    await rcon.command(fl.replace('forceload add', 'forceload remove')).catch(() => {});
    rec.servingEnd = { patches: (await health()).patches };
  } catch (err) { rec.errors.push(err.message); say(`${ep.id} error: ${err.message}`); } finally { if (agent) killTree(agent.pid); }
  rec.end = iso();
  rec.status = rec.playStart && (rec.death || rec.playSecs >= 0.9 * CFG.PLAY_S) && !rec.errors.some((e) => /did not|changed|busy|confirm|failed|exited/.test(e)) ? 'ok' : 'failed';
  writeJson(path.join(dir, 'episode.json'), rec);
  return rec;
}

async function runPlan(planFile) {
  const plan = readJson(path.resolve(planFile)); if (!plan) throw new Error(`no plan ${planFile}`);
  if (!plan.arms) throw new Error('plan has no arms'); ARMS = plan.arms; for (const e of Object.values(plan.armEnv || {})) for (const k of Object.keys(e)) if (k !== 'MINDBOT_WALK_FRESH') throw new Error(`armEnv may only set MINDBOT_WALK_FRESH (got ${k})`); for (const t of Object.values(ARMS)) LIN.sha(t);
  if (plan.needFrozen && !fs.existsSync(path.join(__dirname, plan.needFrozen))) throw new Error(`plan ${plan.name} needs ${plan.needFrozen}`);
  takeLock(`run ${plan.name}`);
  try {
    const done = new Set(fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.plan === plan.name).map((r) => r.id) : []);
    for (const ep of plan.episodes) {
      if (done.has(ep.id)) continue; // never replays an attempted episode (failures stay in the ledger)
      if (fs.existsSync(path.join(HOME, 'STOP'))) { say('STOP present: stopping before the next episode'); break; }
      const rec = await runEpisode(ep, plan);
      fs.appendFileSync(LEDGER, JSON.stringify({ plan: plan.name, id: rec.id, family: rec.family, seed: rec.seed, arm: rec.arm, status: rec.status, death: !!rec.death, start: rec.start, end: rec.end, errors: rec.errors }) + '\n');
      say(`${plan.name} ${rec.id}: ${rec.status} (${rec.playSecs}s${rec.death ? ', DIED' : ''}, dmg ${rec.final ? rec.final.dmg / 10 : '?'} HP${rec.errors.length ? `, errors: ${rec.errors.join(' | ').slice(0, 200)}` : ''})`);
    }
  } finally { await stopServer(); if (service) { killTree(service.pid); service = null; } dropLock(); }
  say(`plan ${plan.name} finished`);
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === '--setup') { takeLock('setup'); try { await setup(); } finally { dropLock(); } }
  else if (cmd === '--run') await runPlan(arg);
  else if (cmd === '--status') console.log(JSON.stringify({ lock: readJson(LOCK), ledger: fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').slice(-6) : [] }, null, 1));
  else console.log('usage: node fall_arr.js --setup | --run <plan.json> | --status');
}
if (require.main === module) main().catch((e) => { say(`FATAL ${e.stack || e.message}`); dropLock(); process.exit(1); });
module.exports = { CFG, ARMS, ADAPTER, HOME, RUNS, ARM_ENV };
