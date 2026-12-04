// MC natural world generator: DERIVED by make_mc_tools.js from fall-retention/fall_genw.js (home, ports, seeds). FALL header follows.
// FALL natural worlds (make_tools.js from fr_genw.js: home sandbox/fall-nat, seeds 1203701-710, ports 25631/25641). FR header follows.
// FR world generation (make_fr.py from retention-gameplay/rg_genf.js; home sandbox/fr, own seeds, ports 25610/25620). RG header follows.
// RG Stage C world generation (PROTOCOL.md §4, §8): generate the reserved, never-used follow-up seeds 1202401-1202410 in the rg sandbox
// server exactly as MDL's mdl.js gen() did (level-seed, start server, 15 s, stop, snapshot, spawn centre), hash them, and ADD them to
// sandbox/rg/manifest.json worlds (existing entries untouched). No player ever joins. Run only after Stage A, with no rg service/server up.
//   node rg_genf.js
const fs = require('fs'); const path = require('path'); const net = require('net'); const crypto = require('crypto'); const { spawn, execSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HOME = path.join(M, 'sandbox', 'mc-nat'); const SERVER = path.join(HOME, 'server'); const WORLD = path.join(SERVER, 'terrarium');
const WORLDS = path.join(HOME, 'worlds'); const RUNS = path.join(HOME, 'runs'); const MANIFEST = path.join(HOME, 'manifest.json'); const LOCK = path.join(HOME, 'mc-nat.lock');
const AGENT = path.join(HOME, 'code', 'agent'); const CFG = { MC_PORT: 25661, RCON_PORT: 25671 };
const SEEDS = Array.from({ length: 10 }, (_, i) => String(1204901 + i));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const iso = () => new Date().toISOString();
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.writeFileSync(`${f}.tmp`, JSON.stringify(x, null, 1)); fs.renameSync(`${f}.tmp`, f); };
const say = (s) => { const l = `[mc-genw] ${iso()} ${s}`; console.log(l); fs.appendFileSync(path.join(HOME, 'mc-nat.log'), l + '\n'); };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
async function waitFor(fn, ms, every = 2000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(every); } return false; }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { if (skip(e.name)) continue; const s = path.join(src, e.name); const d = path.join(dst, e.name); if (e.isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }
function treeHash(dir, skip = () => false) { const h = crypto.createHash('sha256'); const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (skip(e.name)) continue; const p = path.join(d, e.name); const r = `${rel}/${e.name}`; if (e.isDirectory()) walk(p, r); else { h.update(r); h.update(fs.readFileSync(p)); } } }; walk(dir, ''); return h.digest('hex'); }
function setProp(k, v) { const f = path.join(SERVER, 'server.properties'); const s = fs.readFileSync(f, 'utf8'); const re = new RegExp(`^${k}=.*$`, 'm'); fs.writeFileSync(f, re.test(s) ? s.replace(re, `${k}=${v}`) : `${s.trimEnd()}\n${k}=${v}\n`); }
function rconPassword() { const p = fs.readFileSync(path.join(SERVER, 'server.properties'), 'utf8').match(/^rcon\.password=(.*)$/m); return p ? p[1].trim() : null; }
async function spawnOf(dir) { const nbt = require(path.join(M, 'agent', 'node_modules', 'prismarine-nbt')); const { parsed } = await nbt.parse(fs.readFileSync(path.join(dir, 'level.dat'))); const d = parsed.value.Data.value; return [d.SpawnX.value, d.SpawnZ.value]; }
(async () => {
  const l = readJson(LOCK); if (l) throw new Error(`mc-nat.lock present (${JSON.stringify(l)})`);
  for (const p of [CFG.MC_PORT, CFG.RCON_PORT]) if (await portOpen(p)) throw new Error(`port ${p} busy`);
  writeJson(LOCK, { pid: process.pid, what: 'genf', ts: iso() });
  try {
    const { createRcon } = require(path.join(AGENT, 'src', 'brain', 'rcon'));
    for (const seed of SEEDS) {
      const snap = path.join(WORLDS, `mcn-${seed}`); if (fs.existsSync(path.join(snap, 'center.json'))) continue;
      if (fs.existsSync(WORLD)) fs.renameSync(WORLD, path.join(RUNS, `world-before-genf-${Date.now()}`));
      setProp('level-seed', seed); const dir = path.join(RUNS, `genf-${seed}`); fs.mkdirSync(dir, { recursive: true }); const logFile = path.join(dir, 'server.log');
      const out = fs.openSync(logFile, 'a'); const java = spawn('java', ['-Xms1G', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: SERVER, stdio: ['pipe', out, out], windowsHide: true });
      if (!(await waitFor(async () => /Done \(/.test(fs.readFileSync(logFile, 'utf8')) && portOpen(CFG.RCON_PORT), 300000))) { execSync(`taskkill /PID ${java.pid} /T /F`); throw new Error('server did not start'); }
      const rcon = createRcon({ port: CFG.RCON_PORT, password: rconPassword() }); await sleep(15000);
      await rcon.command('save-all flush').catch(() => {}); await rcon.command('stop').catch(() => {});
      if (!(await waitFor(async () => java.exitCode !== null, 90000, 1000))) execSync(`taskkill /PID ${java.pid} /T /F`); await sleep(2000);
      if (/joined the game/.test(fs.readFileSync(logFile, 'utf8'))) throw new Error(`a player joined during generation of ${seed}`);
      copyDir(WORLD, snap, (n) => n === 'session.lock'); fs.rmSync(WORLD, { recursive: true, force: true });
      writeJson(path.join(snap, 'center.json'), await spawnOf(snap)); say(`world ${seed} generated, spawn ${JSON.stringify(readJson(path.join(snap, 'center.json')))}`);
    }
    setProp('level-seed', '');
    const man = readJson(MANIFEST); man.worlds = man.worlds || {}; for (const seed of SEEDS) { const snap = path.join(WORLDS, `mcn-${seed}`); man.worlds[seed] = { sha: treeHash(snap, (n) => n === 'session.lock'), center: readJson(path.join(snap, 'center.json')), generated: 'fall_genw.js' }; }
    writeJson(MANIFEST, man); say(`fresh worlds ${SEEDS[0]}-${SEEDS[9]} hashed into manifest`);
  } finally { fs.rmSync(LOCK, { force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
