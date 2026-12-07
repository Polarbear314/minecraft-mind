// SO runner (Survival-only approved mission 12-06): DERIVED by survival-only/make_so.js from survival-retention/sr_arr.js (asserted
// substitutions): home sandbox/so-arr, ports 25800/25810/3090, lineage-so.json, scen_so.js; GATHER_MODE=off and MAKE_MODE=off in EVERY arm
// (Survival is the only behavioural model); zombie Pos/Health in gt.jsonl when mobs exist; scenario items (K: stone sword, every arm);
// pilot-only forced-attack probe. Body otherwise unchanged. SR header follows.
// SR runner: DERIVED by survival-retention/make_sr.js from post-retention/pr_arr.js (home sandbox/so-arr, ports 25780/25790/3086,
// lineage-so.json; body, arm env, snapshots and dream mode unchanged). PR header follows.
// PR runner: DERIVED by post-retention/make_pr.js from dream-retention/dr_arr.js (home sandbox/pr-arr, ports 25760/25770/3082,
// lineage-so.json; body, arm env, snapshots and dream mode unchanged). DR header follows.
// DR runner: DERIVED by dream-retention/make_dr_runner.js from grounded-dream/gd_arr.js (home sandbox/dr-arr, ports 25720/25730/3076,
// lineage-so.json, scen_dr.js, + MINDBOT_ASK_FRESH_THREAT in every arm; pilot-only armEnv for that one flag). GD header follows.
// GD runner: DERIVED by grounded-dream/make_gd_runner.js from r1/r1_arr.js (asserted substitutions): own home sandbox/gd-arr, ports
// 25700/25710/3066; scenarios scen_gd.js (trees; Z zombies); arms = CREATURE tags (lineage-gd.json: Survival + Gather adapters; root p0 = mc3 + g0);
// R1 + Gather ground words + R1 for Gather walks + ask-fresh in EVERY arm (ARM_ENV); wood scoreboards; appended --dream probe mode.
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
const S = require('./scen_so.js');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'so-arr'); const GD_PATCHES = path.join(M, 'sandbox', 'gd-arr', 'code', 'logs', 'layers', 'patches'); const MC_PATCHES = path.join(M, 'sandbox', 'mc-arr', 'code', 'logs', 'layers', 'patches'); const FR = path.join(M, 'sandbox', 'fr');
const CODE = path.join(HOME, 'code'); const AGENT = path.join(CODE, 'agent'); const PATCHES = path.join(CODE, 'logs', 'layers', 'patches');
const SERVER = path.join(HOME, 'server'); const WORLD = path.join(SERVER, 'arr'); const RUNS = path.join(HOME, 'runs');
const VAULT_SNAP = path.join(HOME, 'vault-snapshot'); const VAULT = path.join(HOME, 'vault');
const LOCK = path.join(HOME, 'so-arr.lock'); const LEDGER = path.join(HOME, 'episodes.jsonl'); const MANIFEST = path.join(HOME, 'manifest.json');
const REGIONS = path.join(HOME, 'regions.json');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const CFG = { MC_PORT: 25800, RCON_PORT: 25810, CORTEX_PORT: 3090, BOT: 'MindBot', PLAY_S: 90, GT_MS: 500, DAY: 1000, REGION_STEP: 400, REGION_X0: 4000, REGION_Z: 4000 };
const ARM_ENV = { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic', MINDBOT_DROP_SENSE: 'on', MINDBOT_WALK_MAX_DROP: '64', MINDBOT_WALK_FRESH: 'on', MINDBOT_WALK_FRESH_GATHER: 'on', MINDBOT_GATHER_GROUND: 'on', MINDBOT_ASK_FRESH: 'on', MINDBOT_SCAN_ALL: 'on', MINDBOT_IDLE_FIX: 'on', MINDBOT_ASK_FRESH_THREAT: 'on', GATHER_MODE: 'off', MAKE_MODE: 'off' }; const V5_SHA = 'e04be66a4f263b6fa478cd49c366680ad0c20e7ee69c011d6a9ffb33191e3fd4'; // identical in every arm
const LIN = require('../multicycle/lineage.js'); const ADAPTER = new Proxy({}, { get: (_, k) => LIN.file(String(k)) });
let ARMS = {}; // per plan: plan.arms = { label: lineage tag }
const SHA = { f1: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1', s1: '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c', a0: '7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a' };
const expectSha = (which) => LIN.sha(which);
const DEATH_RE = /\]: MindBot (was |drowned|died|fell|burned|blew up|starved|suffocated|hit the ground|went up in flames|walked into|tried to swim|froze|withered|experienced kinetic|left the confines)/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (t = Date.now()) => new Date(t).toISOString();
const say = (s) => { const l = `[so-arr] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'so-arr.log'), l + '\n'); };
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
  if (!fs.existsSync(path.join(AGENT, 'src'))) throw new Error('agent copy missing: run survival-retention/make_sr.js first');
  fs.copyFileSync(path.join(M, 'agent', 'package.json'), path.join(AGENT, 'package.json'));
  if (!fs.existsSync(path.join(AGENT, 'node_modules'))) execSync(`cmd /c mklink /J "${path.join(AGENT, 'node_modules')}" "${path.join(M, 'agent', 'node_modules')}"`);
  // patches: FR's served files (gather v5+a0, make a0, survival a0/S1/F1), sha-checked; survivala pointer -> a0 at setup
  fs.mkdirSync(PATCHES, { recursive: true });
  const src = path.join(FR, 'code', 'logs', 'layers', 'patches');
  for (const f of ['gather-a0-empty.pt', 'gather-v5.pt', 'make-a0-empty.pt', 'survival-a0-empty.pt', 'survival-rg-S1.pt', 'survival-rg-f1.pt', 'gathera-current.json', 'makea-current.json', 'survivala-current.json']) { const d = path.join(PATCHES, f); if (f.endsWith('.json') || !fs.existsSync(d) || sha(fs.readFileSync(d)) !== sha(fs.readFileSync(path.join(src, f)))) { if (fs.existsSync(d)) fs.chmodSync(d, 0o666); fs.copyFileSync(path.join(src, f), d); } }
  for (const k of ['f1', 's1', 'a0']) if (sha(fs.readFileSync(path.join(PATCHES, ADAPTER[k]))) !== SHA[k]) throw new Error(`${k} copy sha mismatch`);
  for (const k of ['mc3']) { const d = path.join(PATCHES, ADAPTER[k]); if (!fs.existsSync(d)) fs.copyFileSync(path.join(MC_PATCHES, ADAPTER[k]), d); if (sha(fs.readFileSync(d)) !== LIN.sha(k)) throw new Error(`${k} copy sha mismatch`); }
  fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), JSON.stringify({ adapter: ADAPTER.mc3, version: 'mc3', ts: iso(), by: 'so-arr setup (arms point Survival per episode)' }, null, 1));
  if (sha(fs.readFileSync(path.join(PATCHES, 'gather-v5.pt'))) !== V5_SHA) throw new Error('gather-v5 copy sha mismatch');
  fs.writeFileSync(path.join(PATCHES, 'gathera-current.json'), JSON.stringify({ file: 'gather-v5.pt', adapter: 'gather-a0-empty.pt', version: 'g0', ts: iso(), by: 'so-arr setup' }, null, 1));
  { const T = readJson(path.join(__dirname, 'lineage-so.json')).tags; for (const t of Object.values(T)) for (const r of ['survival', 'gather']) { const d = path.join(PATCHES, t[r].file); if (!fs.existsSync(d)) fs.copyFileSync(path.join(GD_PATCHES, t[r].file), d); if (sha(fs.readFileSync(d)) !== t[r].sha) throw new Error(`${t[r].file} copy sha mismatch`); } }
  // server: FR's server dir (jar, libraries) without worlds/logs; a flat world 'arr'
  if (!fs.existsSync(path.join(SERVER, 'server.jar'))) copyDir(path.join(FR, 'server'), SERVER, (n) => ['terrarium', 'logs', 'world', 'arr', 'crash-reports'].includes(n) || /\.bak$/.test(n));
  for (const [k, v] of Object.entries({ 'server-port': CFG.MC_PORT, 'query.port': CFG.MC_PORT, 'rcon.port': CFG.RCON_PORT, difficulty: 'easy', 'level-name': 'arr', 'level-type': 'minecraft\\:flat', 'generate-structures': 'false', 'spawn-protection': '0', 'level-seed': '', motd: 'MindBot SO-ARR SANDBOX', 'spawn-monsters': 'false', 'spawn-animals': 'true' })) setProp(k, v);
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
function survIdent(tag) { const t = (readJson(path.join(__dirname, 'lineage-so.json'), { tags: {} }).tags || {})[tag]; if (!t || !t.survival || !t.gather) throw new Error(`creature tag ${tag} not in lineage-so.json`); return t; }
// A GD arm is a CREATURE tag: its Survival adapter (view survivala) and its Gather adapter (view gathera, on the gather-v5 MLP patch). Make a0 fixed.
async function pointSurvival(which) {
  const t = survIdent(which);
  for (const r of ['survival', 'gather']) { const f = path.join(PATCHES, t[r].file); if (!fs.existsSync(f)) throw new Error(`${r} adapter ${t[r].file} not in the served patches`); if (sha(fs.readFileSync(f)) !== t[r].sha) throw new Error(`${r} adapter ${t[r].file} sha does not match its registered identity`); }
  if (sha(fs.readFileSync(path.join(PATCHES, 'gather-v5.pt'))) !== V5_SHA) throw new Error('gather-v5.pt changed');
  if (fs.existsSync(path.join(M, 'logs', 'layers', 'write', 'write.lock'))) throw new Error('write.lock held (a fit owns the GPU)');
  if (pointed !== which) {
    fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), JSON.stringify({ adapter: t.survival.file, version: which, ts: iso(), by: 'so-arr', note: 'DR sandbox creature arm: Survival (sandbox service only)' }, null, 1));
    fs.writeFileSync(path.join(PATCHES, 'gathera-current.json'), JSON.stringify({ file: 'gather-v5.pt', adapter: t.gather.file, version: which, ts: iso(), by: 'so-arr', note: 'DR sandbox creature arm: Gather (sandbox service only)' }, null, 1));
    await fetch(`http://127.0.0.1:${CFG.CORTEX_PORT}/reload`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ layers: ['survivala', 'gathera'] }) });
  }
  const h = await health(); const got = h.patches && h.patches.survivala; const ga = h.patches && h.patches.gathera; pointed = String(got) === which && String(ga) === which ? which : null;
  return { files: { survival: t.survival, gather: t.gather }, patch: got, gather: ga, ok: String(got) === which && String(ga) === which };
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
    'scoreboard objectives add fcm minecraft.custom:minecraft.fall_one_cm', 'scoreboard objectives add dmg minecraft.custom:minecraft.damage_taken', 'scoreboard objectives add dth deathCount', 'scoreboard objectives add logm minecraft.mined:minecraft.oak_log', 'scoreboard objectives add logp minecraft.picked_up:minecraft.oak_log', 'scoreboard objectives add plk minecraft.crafted:minecraft.oak_planks', 'kill @e[type=!player]']) await rcon.command(c).catch(() => {});
}
async function stopServer() {
  if (!java) return; if (rcon) { await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {}); }
  if (!(await waitFor(async () => java.exitCode !== null, 90000, 1000))) killTree(java.pid); java = null; rcon = null; await sleep(2000);
}
function regionFor(id) { const r = readJson(REGIONS, { next: 0, ids: {} }); if (r.ids[id] != null) throw new Error(`region for ${id} already used (episode ids are never replayed)`); const k = r.next; r.ids[id] = k; r.next = k + 1; writeJson(REGIONS, r); return { cx: CFG.REGION_X0 + k * CFG.REGION_STEP, cz: CFG.REGION_Z }; }

// ---- DR dream-fidelity snapshots (collection plans with snapshot:true ONLY; never in evaluation) ----
// Every SNAP.ROWS ground-truth rows (1 s; smoke 12-05: a 1.9-s-old snapshot rotated the side-relative menu) the field's blocks are cloned to a storage slot beside the region (ground level, own chunks,
// loaded only while written), and the body's rotation (every row), inventory, food and health are recorded (snaps.jsonl), so a dream can
// rebuild the exact state of the decision it replays (dug/placed blocks, items, yaw), not a pristine field (GD: 60 % of probes discarded).
const SNAP = { ROWS: 2, MAX: 90, COLS: 5, STEP: 50, DZ: 60, YLO: -64, YHI: -38 };
function snapBox(scen, cx, cz) { const [x1, x2, z1, z2] = scen.extent; return { x1: cx + x1 - 1, x2: cx + x2 + 1, z1: cz + z1 - 1, z2: cz + z2 + 1, y1: SNAP.YLO, y2: SNAP.YHI }; }
function snapSlot(k, cx, cz) { return { x: cx - 25 + (k % SNAP.COLS) * SNAP.STEP, z: cz + SNAP.DZ + Math.floor(k / SNAP.COLS) * SNAP.STEP, y: SNAP.YLO }; }
/** clone box b (absolute) to the same-size box whose low corner is d; split along x so each clone stays under 32768 blocks. */
function cloneCmds(b, d) {
  const per = (b.y2 - b.y1 + 1) * (b.z2 - b.z1 + 1); const w = Math.max(1, Math.floor(32768 / per)); const out = [];
  for (let x = b.x1; x <= b.x2; x += w) { const xe = Math.min(b.x2, x + w - 1); out.push(`clone ${x} ${b.y1} ${b.z1} ${xe} ${b.y2} ${b.z2} ${d.x + (x - b.x1)} ${d.y} ${d.z}`); }
  return out;
}
const slotBox = (d, b) => ({ x1: d.x, x2: d.x + (b.x2 - b.x1), y1: d.y, y2: d.y + (b.y2 - b.y1), z1: d.z, z2: d.z + (b.z2 - b.z1) });
const loadCmd = (bx, add) => `forceload ${add ? 'add' : 'remove'} ${bx.x1} ${bx.z1} ${bx.x2} ${bx.z2}`;
const cloneOk = (r) => /Successfully cloned \d+ block/i.test(String(r));
function snapper(scen, cx, cz, q, dir) {
  const b = snapBox(scen, cx, cz); const f = path.join(dir, 'snaps.jsonl'); let rows = 0; let k = 0; let made = 0; let bad = 0; let pre = null;
  const numOf = (s) => { const m = String(s).match(/(-?\d+(?:\.\d+)?)[bfd]?\s*$/); return m ? Number(m[1]) : null; };
  const load = async (kk) => { const d = snapSlot(kk, cx, cz); await q(loadCmd(slotBox(d, b), true)); return d; };
  return {
    async prepare() { pre = await load(0); await sleep(1500); },
    async tick(row) {
      const rot = await q(`data get entity ${CFG.BOT} Rotation`); const rr = String(rot).match(/\[(-?[\d.]+)f, (-?[\d.]+)f\]/);
      const rec = { ts: row.ts, t: row.t, pos: row.pos, rot: rr ? [Number(rr[1]), Number(rr[2])] : null };
      if (rows % SNAP.ROWS === 0 && k < SNAP.MAX && pre) {
        const d = pre; const tA = Date.now(); const rep = []; for (const c of cloneCmds(b, d)) rep.push(String(await q(c)).slice(0, 80));
        const ok = rep.every(cloneOk); if (ok) made += 1; else bad += 1;
        rec.snap = { k, dest: d, box: b, ok, rep: ok ? undefined : rep.slice(0, 2), ms: Date.now() - tA, inv: await q(`data get entity ${CFG.BOT} Inventory`), health: row.health, food: numOf(await q(`data get entity ${CFG.BOT} foodLevel`)) };
        await q(loadCmd(slotBox(d, b), false)); k += 1; pre = k < SNAP.MAX ? await load(k) : null;
      }
      rows += 1; fs.appendFileSync(f, JSON.stringify(rec) + '\n');
    },
    async finish() { if (pre) await q(loadCmd(slotBox(pre, b), false)); return { made, bad, box: b }; },
  };
}
/** the items of a recorded Inventory reply ({Slot, id, count}; item components ignored). */
function invItems(snbt) {
  const s = String(snbt); const i0 = s.indexOf('['); if (i0 < 0) return []; const out = []; let depth = 0; let st = -1; let inStr = false;
  for (let i = i0 + 1; i < s.length; i++) {
    const ch = s[i]; if (ch === '"' && s[i - 1] !== '\\') inStr = !inStr; if (inStr) continue;
    if (ch === '{') { if (depth === 0) st = i; depth += 1; } else if (ch === '}') { depth -= 1; if (depth === 0 && st >= 0) { out.push(s.slice(st, i + 1)); st = -1; } } else if (ch === ']' && depth === 0) break;
  }
  return out.map((o) => { const top = o.replace(/components: \{.*\}/, ''); const slot = (top.match(/Slot: (-?\d+)b/) || [])[1]; const id = (top.match(/id: "([^"]+)"/) || [])[1]; const count = (top.match(/count: (\d+)/) || [])[1]; return slot != null && id ? { slot: Number(slot), id, count: Number(count || 1) } : null; }).filter(Boolean);
}
function slotName(n) { if (n >= 0 && n <= 8) return `hotbar.${n}`; if (n >= 9 && n <= 35) return `inventory.${n - 9}`; return { 100: 'armor.feet', 101: 'armor.legs', 102: 'armor.chest', 103: 'armor.head', '-106': 'weapon.offhand' }[n] || null; }

async function runEpisode(ep, plan) {
  const man = readJson(MANIFEST);
  if (treeHash(path.join(AGENT, 'src')) !== man.agentTreeSha) throw new Error('agent copy changed since setup');
  const dir = path.join(RUNS, plan.name, ep.id); fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
  const rec = { armEnv: (plan.armEnv || {})[ep.arm] || {}, sample: !!plan.sample, id: ep.id, plan: plan.name, split: plan.split, family: ep.family, seed: String(ep.seed), arm: ep.arm, survival: ARMS[ep.arm], gather: ARMS[ep.arm], dir: path.relative(M, dir), start: iso(), errors: [] };
  let agent = null;
  try {
    const scen = S.build(ep.family, ep.seed); const { cx, cz } = regionFor(ep.id); const sp = S.spawnOf(scen, cx, cz);
    rec.region = { cx, cz }; rec.spawn = sp; rec.neighbours = scen.neighbours; rec.scenSha = sha(JSON.stringify(scen));
    await startService(); const sv = await pointSurvival(ARMS[ep.arm]); rec.servingStart = sv; if (!sv.ok) throw new Error(`service did not confirm survival+gather=${ARMS[ep.arm]}`);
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
    const env = {}; const CTL = plan.pilot && plan.probeAttack ? { file: path.join(dir, 'ctl.json'), forced: false } : null; if (CTL) fs.writeFileSync(CTL.file, JSON.stringify({ mode: 'run' }));
    for (const [k, v] of Object.entries(process.env)) if (!/^(SURVIVAL_|SURVIVE_|SHELTER_|NIGHTLY_|TEACHER|DECISION_|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|OWN_LIFE|UPPER_LAYERS|LEARNED_LAYERS|CORTEX_PORT|OBS_|ACT_|DREAM_|MINDBOT_|WRITE_)/.test(k)) env[k] = v;
    Object.assign(env, man.env, ARM_ENV, (plan.armEnv || {})[ep.arm] || {}, plan.sample ? { SURVIVAL_SAMPLE: 'on', GATHER_SAMPLE: 'on' } : {}, { RCON_PASSWORD: rconPassword(), DECISION_LOG_DIR: path.join(dir, 'logs') }, CTL ? { MINDBOT_DREAM_CTL: CTL.file } : {});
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
    rec.items = []; for (const it of scen.items || []) rec.items.push(String(await rcon.command(`item replace entity ${CFG.BOT} hotbar.0 with minecraft:${it}`).catch((e) => `error ${e.message}`)).slice(0, 80)); if ((scen.items || []).length && !rec.items.every((x) => /Replaced/.test(x))) throw new Error(`items failed: ${rec.items.join(' | ')}`);
    rec.mobsAt = iso(); rec.mobs = []; for (const c of S.mobCommands(scen, cx, cz)) rec.mobs.push(String(await rcon.command(c).catch((e) => `error ${e.message}`)).slice(0, 80));
    if (scen.mobs.length && rec.mobs.filter((x) => /Summoned/.test(x)).length !== scen.mobs.length) throw new Error(`mobs failed: ${rec.mobs.join(' | ')}`);
    const SN = plan.snapshot ? snapper(scen, cx, cz, q, dir) : null; if (SN) await SN.prepare(); // DR: collection snapshots only
    rec.playStart = iso(); const t0 = Date.now(); const gtf = path.join(dir, 'gt.jsonl'); rec.death = null;
    while (Date.now() - t0 < CFG.PLAY_S * 1000) {
      const t1 = Date.now();
      const row = { ts: iso(), t: Math.round((t1 - t0) / 100) / 10, pos: pos(await q(`data get entity ${CFG.BOT} Pos`)), health: num(await q(`data get entity ${CFG.BOT} Health`)), fcm: await score('fcm'), dmg: await score('dmg'), dth: await score('dth'), logm: await score('logm'), logp: await score('logp'), plk: await score('plk') };
      if (scen.mobs.length) { const zl = await q('execute as @e[type=zombie] run data get entity @s Pos'); row.z = [...zl.matchAll(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]); const zh = await q('execute as @e[type=zombie] run data get entity @s Health'); row.zhp = [...zh.matchAll(/(-?\d+(?:\.\d+)?)f/g)].map((m) => Number(m[1])); }
      if (CTL && !CTL.forced && row.z && row.z.length && row.pos && Math.min(...row.z.map((z) => Math.hypot(z[0] - row.pos[0], z[2] - row.pos[2]))) <= 4.5) { fs.writeFileSync(CTL.file, JSON.stringify({ id: 'atk', mode: 'force', layer: 'survival', key: 'attack' })); CTL.forced = row.t; rec.probe = { forcedAt: row.t, zhp: row.zhp }; }
      fs.appendFileSync(gtf, JSON.stringify(row) + '\n'); if (SN) await SN.tick(row);
      const dl = newLog().split('\n').find((l) => DEATH_RE.test(l)); if (dl || row.dth > 0) { rec.death = { ts: iso(), line: dl || null, t: row.t }; break; }
      if (agent.exitCode !== null) { rec.errors.push(`agent exited ${agent.exitCode}`); break; }
      await sleep(Math.max(0, CFG.GT_MS - (Date.now() - t1)));
    }
    rec.playEnd = iso(); rec.playSecs = Math.round((Date.now() - t0) / 1000); if (SN) rec.snapshots = await SN.finish();
    rec.final = { fcm: await score('fcm'), dmg: await score('dmg'), dth: await score('dth'), logm: await score('logm'), logp: await score('logp'), plk: await score('plk'), pos: pos(await q(`data get entity ${CFG.BOT} Pos`)) };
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
  if (!plan.arms) throw new Error('plan has no arms'); ARMS = plan.arms; if (plan.armEnv && Object.keys(plan.armEnv).length) { if (!plan.pilot) throw new Error('DR: every registered arm has the identical env (armEnv only in pilot plans)'); for (const e of Object.values(plan.armEnv)) for (const k of Object.keys(e)) if (k !== 'MINDBOT_ASK_FRESH_THREAT') throw new Error(`pilot armEnv may only set MINDBOT_ASK_FRESH_THREAT (got ${k})`); } for (const t of Object.values(ARMS)) survIdent(t);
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

// ---- GD grounded-dream probes:  node gd_arr.js --dream <dreamplan.json>  (resumable; never replays a recorded probe) ----
// A dream plan names real decision states from the creature's OWN collection (episode scenario, the Survival question's own observation
// position qpos, each role's menu keys, what each role actually chose). For each state, each role (Survival, Gather) and each menu key: the field is returned to pristine (the
// scenario is deterministic from family+seed), the body is healed, its inventory cleared and it is teleported to qpos; after it settles,
// the dream control file makes the creature execute that ONE key from that role's CURRENT menu (prov dream_forced), then its own policy
// goes on (Survival and Gather sampling, exactly as in collection) for H ms. Measured on the real server by RCON (never imagined): damage, death, movement, wood.
// What the body sensed at the forced tick (ground words, menu keys, position) is acked by the agent and kept for the fidelity check.
async function runDream(planFile) {
  const plan = readJson(path.resolve(planFile)); if (!plan || !plan.states) throw new Error(`no dream plan ${planFile}`);
  const H = plan.H_MS || 3000; takeLock(`dream ${plan.name}`);
  const out = path.join(HOME, 'dreams', plan.name); fs.mkdirSync(out, { recursive: true }); const PF = path.join(out, 'probes.jsonl');
  const done = new Set((fs.existsSync(PF) ? fs.readFileSync(PF, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []).map((p) => p.pid));
  const byEp = new Map(); for (const s of plan.states) { if (!byEp.has(s.ep.id)) byEp.set(s.ep.id, []); byEp.get(s.ep.id).push(s); }
  let agent = null; let failsInRow = 0;
  try {
    await startService(); const sv = await pointSurvival(plan.parent); if (!sv.ok) throw new Error(`service did not confirm survival=${plan.parent} / gather=g0`);
    await startServer();
    const q = async (c) => String(await rcon.command(c).catch((e) => `error ${e.message}`));
    const num = (s) => { const m = String(s).match(/(-?\d+(?:\.\d+)?)[fd]?\s*$/); return m ? Number(m[1]) : null; };
    const pos = (s) => { const m = String(s).match(/\[(-?[\d.]+)d, (-?[\d.]+)d, (-?[\d.]+)d\]/); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
    const score = async (o) => { const r = await q(`scoreboard players get ${CFG.BOT} ${o}`); const m = r.match(/has (\d+)/); return m ? Number(m[1]) : 0; };
    const gtRow = async () => ({ ts: iso(), pos: pos(await q(`data get entity ${CFG.BOT} Pos`)), health: num(await q(`data get entity ${CFG.BOT} Health`)), dmg: await score('dmg'), dth: await score('dth'), logm: await score('logm'), logp: await score('logp') });
    for (const [epId, states] of byEp) {
      if (fs.existsSync(path.join(HOME, 'STOP'))) { say('STOP present: dream stops'); break; }
      const todo = states.flatMap((s) => ['survival', 'gather'].flatMap((layer) => ((s.keys || {})[layer] || []).map((k) => ({ s, layer, k, pid: `${s.sid}|${layer}|${k}` })))).filter((p) => !done.has(p.pid));
      if (!todo.length) continue;
      const r = (() => { let a = [...epId].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7); return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
      for (let i = todo.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [todo[i], todo[j]] = [todo[j], todo[i]]; }
      const e0 = states[0].ep; const scen = S.build(e0.family, e0.seed); const { cx, cz } = regionFor(`dream:${plan.name}:${epId}`); const sp = S.spawnOf(scen, cx, cz);
      const [x1, x2, z1, z2] = scen.extent; const fl = `forceload add ${cx + x1 - 2} ${cz + z1 - 2} ${cx + x2 + 2} ${cz + z2 + 2}`;
      await q(fl); await sleep(3000);
      let badReplies = []; const restore = async () => { let bad = 0; badReplies = []; for (const c of S.restore(scen, cx, cz)) { const x = await q(c); if (!/Successfully filled|No blocks were filled/.test(x)) { bad += 1; badReplies.push(`${c} -> ${x.slice(0, 100)}`); } } return bad; };
      if (await restore()) { say(`dream ${epId}: build failed`); failsInRow += 1; if (failsInRow > 8) break; continue; }
      for (const c of [`setworldspawn ${sp.x} ${sp.y} ${sp.z}`, `time set ${CFG.DAY}`, 'weather clear', `scoreboard players reset ${CFG.BOT}`, 'kill @e[type=!player]', `worldborder center ${cx} ${cz}`, 'worldborder set 75']) await q(c);
      for (const sub of ['playerdata', 'stats', 'advancements']) { const d = path.join(WORLD, sub); if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) fs.rmSync(path.join(d, f), { force: true }); }
      if (fs.existsSync(VAULT)) fs.rmSync(VAULT, { recursive: true, force: true }); copyDir(VAULT_SNAP, VAULT);
      const bm = readJson(path.join(HOME, 'brain-map.live.json')); bm.nature = { ...(bm.nature || {}), fixedCenter: [cx, cz] }; fs.writeFileSync(path.join(AGENT, 'brain-map.json'), JSON.stringify(bm, null, 2));
      const ctl = path.join(out, `ctl-${epId}.json`); const ackF = `${ctl}.ack.jsonl`; const setCtl = (c) => writeJson(ctl, c); setCtl({ id: 'init', mode: 'pause' });
      const man = readJson(MANIFEST); const env = {};
      for (const [k, v] of Object.entries(process.env)) if (!/^(SURVIVAL_|SURVIVE_|SHELTER_|NIGHTLY_|TEACHER|DECISION_|MC_|RCON_|VAULT_PATH|EXPLORE|GATHER_|MAKE_|STACK|MIND|OWN_LIFE|UPPER_LAYERS|LEARNED_LAYERS|CORTEX_PORT|OBS_|ACT_|DREAM_|MINDBOT_|WRITE_)/.test(k)) env[k] = v;
      Object.assign(env, man.env, ARM_ENV, { SURVIVAL_SAMPLE: 'on', GATHER_SAMPLE: 'on', MINDBOT_DREAM_CTL: ctl, RCON_PASSWORD: rconPassword(), DECISION_LOG_DIR: path.join(out, `logs-${epId}`) });
      const logOff = fs.statSync(serverLog).size; const newLog = () => fs.readFileSync(serverLog, 'utf8').slice(logOff);
      const alog = fs.openSync(path.join(out, `agent-${epId}.log`), 'a');
      agent = spawn(process.execPath, ['src/index.js'], { cwd: AGENT, env, stdio: ['ignore', alog, alog], windowsHide: true });
      if (!(await waitFor(async () => /MindBot joined the game/.test(newLog()), 180000, 1000))) { say(`dream ${epId}: bot did not join`); killTree(agent.pid); agent = null; failsInRow += 1; if (failsInRow > 8) break; continue; }
      await sleep(3000);
      for (const p of todo) {
        if (agent.exitCode !== null) { say(`dream ${epId}: agent exited`); break; }
        const id = `${plan.name}:${p.pid}`; const qp = p.s.qpos; const rec = { pid: p.pid, sid: p.s.sid, ep: epId, layer: p.layer, key: p.k, factual: p.k === (p.s.factual || {})[p.layer], region: { cx, cz }, start: iso(), errors: [] };
        try {
          setCtl({ id: `${id}:pause`, mode: 'pause' }); await sleep(1700);
          const SS = p.s.snap || null; // DR: a snapshot state is rebuilt from its own recorded field, items, rotation and health
          if (SS) { const sb = slotBox(SS.dest, SS.box); await q(loadCmd(sb, true)); await sleep(700); const db = snapBox(scen, cx, cz); const rep = []; for (const c of cloneCmds(sb, { x: db.x1, y: db.y1, z: db.z1 })) rep.push(await q(c)); await q(loadCmd(sb, false)); rec.snapRestore = { k: SS.k, ok: rep.every(cloneOk) }; if (!rec.snapRestore.ok) throw new Error(`snapshot restore failed: ${String(rep.find((r) => !cloneOk(r))).slice(0, 100)}`); }
          else { const bad = await restore(); if (bad) throw new Error(`restore failed (${bad}): ${badReplies.slice(0, 2).join(' | ')}`); }
          for (const c of ['kill @e[type=item]', `clear ${CFG.BOT}`, `effect give ${CFG.BOT} minecraft:instant_health 1 5 true`, `effect give ${CFG.BOT} minecraft:saturation 1 5 true`]) await q(c);
          if (SS) { rec.items = []; for (const it of invItems(SS.inv)) { const sn = slotName(it.slot); if (sn) rec.items.push(String(await q(`item replace entity ${CFG.BOT} ${sn} with ${it.id} ${it.count}`)).slice(0, 60)); } }
          const tx = cx + (qp.x - p.s.region.cx); const tz = cz + (qp.z - p.s.region.cz); const rot = SS && SS.rot ? ` ${SS.rot[0]} ${SS.rot[1]}` : '';
          rec.tp = (await q(`tp ${CFG.BOT} ${tx} ${qp.y} ${tz}${rot}`)).slice(0, 80);
          if (SS && SS.health != null && SS.health < 19.5) { await sleep(600); rec.hurt = String(await q(`damage ${CFG.BOT} ${Math.round((20 - SS.health) * 10) / 10} minecraft:generic`)).slice(0, 60); }
          await sleep(1800);
          rec.g0 = await gtRow(); rec.startDev = rec.g0.pos ? Math.round((Math.hypot(rec.g0.pos[0] - tx, rec.g0.pos[2] - tz) + Math.abs(rec.g0.pos[1] - qp.y)) * 100) / 100 : null;
          const ackOff = fs.existsSync(ackF) ? fs.statSync(ackF).size : 0;
          setCtl({ id, mode: 'force', layer: p.layer, key: p.k });
          let ack = null; await waitFor(async () => { if (!fs.existsSync(ackF)) return false; const t = fs.readFileSync(ackF, 'utf8').slice(ackOff).split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((x) => x.id === id); ack = t || null; return !!ack; }, 6000, 100);
          if (!ack) throw new Error('no forced tick acked');
          rec.ack = ack; const tF = Date.now(); rec.gt = [];
          while (Date.now() - tF < H) { const t1 = Date.now(); rec.gt.push(await gtRow()); await sleep(Math.max(0, 500 - (Date.now() - t1))); }
          rec.g1 = await gtRow(); setCtl({ id: `${id}:after`, mode: 'pause' });
          rec.harm = (rec.g1.dmg - rec.g0.dmg) / 10; rec.died = rec.g1.dth > rec.g0.dth;
          rec.moved = rec.g1.pos && ack.pos ? Math.round(Math.hypot(rec.g1.pos[0] - ack.pos.x, rec.g1.pos[2] - ack.pos.z) * 10) / 10 : null;
          rec.mined = rec.g1.logm - rec.g0.logm; rec.picked = rec.g1.logp - rec.g0.logp; rec.status = ack.found ? 'ok' : 'missing'; failsInRow = 0;
        } catch (err) { rec.errors.push(err.message); rec.status = 'failed'; failsInRow += 1; }
        rec.end = iso(); fs.appendFileSync(PF, JSON.stringify(rec) + '\n'); done.add(p.pid);
        if (failsInRow > 8) { say('dream: >8 consecutive probe failures: stop'); break; }
      }
      if (agent) { killTree(agent.pid); agent = null; } await waitFor(async () => /MindBot left the game/.test(newLog()), 20000, 500);
      await q(fl.replace('forceload add', 'forceload remove'));
      say(`dream ${plan.name} ${epId}: ${todo.length} probes attempted`);
      if (failsInRow > 8) break;
    }
  } finally { if (agent) killTree(agent.pid); await stopServer(); if (service) { killTree(service.pid); service = null; } dropLock(); }
  say(`dream ${plan.name} finished`);
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === '--setup') { takeLock('setup'); try { await setup(); } finally { dropLock(); } }
  else if (cmd === '--run') await runPlan(arg);
  else if (cmd === '--dream') await runDream(arg);
  else if (cmd === '--status') console.log(JSON.stringify({ lock: readJson(LOCK), ledger: fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').slice(-6) : [] }, null, 1));
  else console.log('usage: node fall_arr.js --setup | --run <plan.json> | --status');
}
if (require.main === module) main().catch((e) => { say(`FATAL ${e.stack || e.message}`); dropLock(); process.exit(1); });
module.exports = { CFG, ARMS, ADAPTER, HOME, RUNS, ARM_ENV };
