// v1.21: isolated copied-world respawn reproduction and spawn-candidate test (CPU only, never the live world).
// Server: a copy of the live jar, libraries and saved world in sandbox/spawnrepro-<stamp>/, game port 25567, RCON 25577.
// Probe: throwaway offline identity "SpawnProbe" (no playerdata in the copy, so no personal respawn point).
// Trials are fixture actions on the COPY (/kill), not learning experience. No terrain, item, health or rule edits.
// Usage: node spawnRepro.js <stamp> [candidates as x,y,z;x,y,z]
const fs = require('fs'); const path = require('path'); const net = require('net'); const crypto = require('crypto');
const { spawn } = require('child_process');
const MAIN = 'C:/Users/hrisch/Documents/minecraft-mind';
const WT = path.resolve(__dirname, '..', '..', '..');
const mineflayer = require(`${MAIN}/agent/node_modules/mineflayer`);
const { createRcon } = require(path.join(WT, 'agent/src/brain/rcon'));
const stamp = process.argv[2];
const CANDS = (process.argv[3] || '').split(';').filter(Boolean).map((s) => s.split(',').map(Number));
const REPRO = `${MAIN}/sandbox/spawnrepro-${stamp}`;
const GAME = 25567, RCONP = 25577, LIVE_GAME = 25565, LIVE_RCON = 25575, PROBE = 'SpawnProbe';
const OUT = path.join(__dirname, 'repro'); fs.mkdirSync(OUT, { recursive: true });
const logf = path.join(OUT, `repro-${stamp}.log`);
const say = (s) => { const l = `${new Date().toISOString()} ${s}`; console.log(l); fs.appendFileSync(logf, l + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portOpen = (p) => new Promise((r) => { const s = net.connect(p, '127.0.0.1'); s.on('connect', () => { s.destroy(); r(true); }); s.on('error', () => r(false)); });
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function copyDir(a, b) { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { const s = path.join(a, e.name), d = path.join(b, e.name); if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d); } }

function assertIsolation() {
  if (GAME === LIVE_GAME || RCONP === LIVE_RCON) throw new Error('ports collide with live');
  const p = fs.readFileSync(`${REPRO}/server.properties`, 'utf8');
  const get = (k) => (p.match(new RegExp(`^${k.replace('.', '\\.')}=(.*)$`, 'm')) || [])[1];
  if (get('server-port') !== String(GAME) || get('rcon.port') !== String(RCONP) || get('level-name') !== 'terrarium') throw new Error('copy properties not isolated');
  if (!fs.existsSync(`${REPRO}/terrarium/level.dat`)) throw new Error('copy world missing');
}

(async () => {
  // ---- set up the isolated server folder (jar, libraries, versions, eula, properties with isolated ports)
  if (!fs.existsSync(`${REPRO}/server.jar`)) {
    for (const f of ['server.jar', 'eula.txt']) fs.copyFileSync(`${MAIN}/server/${f}`, `${REPRO}/${f}`);
    for (const d of ['libraries', 'versions']) copyDir(`${MAIN}/server/${d}`, `${REPRO}/${d}`);
    let p = fs.readFileSync(`${MAIN}/server/server.properties`, 'utf8');
    p = p.replace(/^server-port=.*$/m, `server-port=${GAME}`).replace(/^rcon\.port=.*$/m, `rcon.port=${RCONP}`).replace(/^query\.port=.*$/m, 'query.port=25568').replace(/^enable-query=.*$/m, 'enable-query=false');
    fs.writeFileSync(`${REPRO}/server.properties`, p);
  }
  assertIsolation();
  const ident = { jarSha: sha(`${REPRO}/server.jar`), liveJarSha: sha(`${MAIN}/server/server.jar`), levelDatSha: sha(`${REPRO}/terrarium/level.dat`) };
  if (ident.jarSha !== ident.liveJarSha) throw new Error('jar differs from live');
  say(`isolation OK: game ${GAME}, rcon ${RCONP}; jar sha ${ident.jarSha.slice(0, 16)} (= live); copy level.dat ${ident.levelDatSha.slice(0, 16)}`);
  if (await portOpen(GAME) || await portOpen(RCONP)) throw new Error('isolated ports already in use');
  const srvLog = fs.openSync(`${REPRO}/server.log`, 'a');
  const java = spawn('java', ['-Xms512M', '-Xmx1200M', '-jar', 'server.jar', 'nogui'], { cwd: REPRO, stdio: ['pipe', srvLog, srvLog] });
  const results = { stamp, ident, trials: [], login: null, border: null };
  let bot = null;
  const t0 = Date.now();
  try {
    for (let k = 0; k < 120 && !(await portOpen(RCONP)); k++) await sleep(2000);
    await sleep(3000);
    const pw = (fs.readFileSync(`${REPRO}/server.properties`, 'utf8').match(/^rcon\.password=(.*)$/m) || [])[1].trim();
    const rcon = createRcon({ port: RCONP, password: pw, timeoutMs: 30000 });
    const cmd = async (c, mutating = false) => {
      if (mutating) { // before any kill / spawn command: the copy must hold only the probe (the live server holds MindBot)
        const l = String(await rcon.command('list'));
        if (!/ 1 of a max/.test(l) || !l.includes(PROBE) || l.includes('MindBot')) throw new Error(`isolation check failed before "${c}": ${l}`);
      }
      const r = String(await rcon.command(c)); fs.appendFileSync(logf, `  [rcon ${RCONP}] > ${c}\n    ${r.slice(0, 200)}\n`); return r;
    };
    const l0 = await cmd('list');
    if (!/ 0 of a max/.test(l0)) throw new Error(`copy server not empty at start: ${l0}`);
    results.border = await cmd('worldborder get');
    // ---- probe with raw packet capture
    bot = mineflayer.createBot({ host: '127.0.0.1', port: GAME, username: PROBE, auth: 'offline', respawn: true });
    const packets = [];
    let phase = 'login';
    bot._client.on('respawn', () => { packets.push({ t: Date.now(), kind: 'respawn', phase }); });
    bot._client.on('position', (pk) => { packets.push({ t: Date.now(), kind: 'position', phase, x: pk.x, y: pk.y, z: pk.z, flags: pk.flags }); });
    bot._client.on('update_health', (pk) => { packets.push({ t: Date.now(), kind: 'health', phase, health: pk.health, food: pk.food }); });
    await new Promise((r, j) => { bot.once('spawn', r); bot.once('error', j); setTimeout(() => j(new Error('no spawn')), 90000); });
    const observe = async (tag) => {
      await sleep(3000);
      const p = bot.entity.position; const fx = Math.floor(p.x), fy = Math.floor(p.y), fz = Math.floor(p.z);
      const foot = bot.blockAt(bot.entity.position.offset(0, -0.5, 0));
      const head = bot.blockAt(p.offset(0, 1, 0));
      let over = null; for (let y = fy + 2; y <= 319; y++) { const b = bot.blockAt(p.offset(0, y - p.y, 0)); if (b && b.name !== 'air' && b.name !== 'cave_air' && b.name !== 'void_air') { over = `${b.name}@${y}`; break; } }
      const full = !!(foot && foot.shapes && foot.shapes.length === 1 && foot.shapes[0].join(',') === '0,0,0,1,1,1');
      return { tag, grounded: { x: p.x, y: p.y, z: p.z }, onGround: bot.entity.onGround, health: bot.health, food: bot.food, footing: foot ? foot.name : null, footingFullCube: full, firstBlockOverhead: over, headSkyLight: head ? head.skyLight : null };
    };
    results.login = { packets: packets.filter((p) => p.kind === 'position').slice(0, 2), ...(await observe('login (new identity, no playerdata)')) };
    say(`login: ${JSON.stringify(results.login)}`);
    const trial = async (label, cand) => {
      phase = label; const from = packets.length;
      await cmd(`kill ${PROBE}`, true);
      for (let k = 0; k < 60 && !packets.slice(from).some((p) => p.kind === 'position' && packets.slice(from).some((q) => q.kind === 'respawn' && q.t <= p.t)); k++) await sleep(500);
      const rp = packets.slice(from).find((p) => p.kind === 'position' && packets.slice(from).some((q) => q.kind === 'respawn' && q.t <= p.t));
      const o = await observe(label);
      const rec = { label, respawnPacket: rp || null, ...o };
      if (cand) {
        const [cx, cy, cz] = cand;
        rec.pass = !!rp && Math.abs(rp.x - (cx + 0.5)) < 0.01 && Math.abs(rp.z - (cz + 0.5)) < 0.01 && Math.abs(rp.y - cy) < 0.01
          && Math.abs(o.grounded.y - cy) < 0.01 && o.footingFullCube && o.firstBlockOverhead === null && o.headSkyLight === 15 && o.health === 20;
      }
      results.trials.push(rec); say(`${label}: ${JSON.stringify(rec)}`);
      return rec;
    };
    // ---- reproduction pass: the unchanged copied spawn (-192 72 608, spawnRadius 0)
    for (let i = 1; i <= 2; i++) await trial(`repro-${i}`, null);
    // ---- candidates (copy only), at most two, three consecutive verified respawns each
    for (const c of CANDS.slice(0, 2)) {
      await cmd(`setworldspawn ${c[0]} ${c[1]} ${c[2]}`, true);
      let ok = true;
      for (let i = 1; i <= 3 && ok; i++) ok = (await trial(`cand ${c.join(',')} #${i}`, c)).pass;
      results[`cand ${c.join(',')}`] = ok ? 'PASS' : 'FAIL';
      say(`candidate ${c.join(',')}: ${ok ? 'PASS' : 'FAIL'}`);
      if (ok) { results.chosen = c; break; }
    }
    await cmd('stop');
  } catch (e) { results.error = e.message; say('ERROR ' + e.message); }
  finally {
    try { if (bot) bot.quit(); } catch (_) {}
    await sleep(8000); try { java.kill(); } catch (_) {}
    results.activeSeconds = Math.round((Date.now() - t0) / 1000);
    fs.writeFileSync(path.join(OUT, `repro-${stamp}.json`), JSON.stringify(results, null, 1));
    say(`done in ${results.activeSeconds} s`);
    process.exit(0);
  }
})();
