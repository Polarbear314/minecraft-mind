// v1.21 conditional live intervention (authorized only after the copied-world test PASSED: repro/repro-*.json).
//   node live_relocate.js snapshot   at T, BEFORE any live state change: backup copy of the live world (no flush; the
//                                    last autosave), spawn settings, serving pointers/views, holds, coordinator state,
//                                    last tick (body state). Writes T-snapshot.json.
//   node live_relocate.js relocate   setworldspawn to the ONE proven position (spawnRadius unchanged), then -- only if
//                                    the body is still trapped -- ONE logged teleport to that position. Read-only
//                                    checks before/after. Never: block edits, items, health/food, difficulty, kill.
// Never prints the RCON password.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const MAIN = 'C:/Users/hrisch/Documents/minecraft-mind';
const WT = path.resolve(__dirname, '..', '..', '..');
const { createRcon } = require(path.join(WT, 'agent/src/brain/rcon'));
const T = '2026-11-27T16:30:00Z';
const SPAWN = [-172, 67, 618]; // block coordinates; the respawn lands at (-171.5, 67, 618.5) (copy test 3/3)
const TRAPPED_BELOW_Y = 60; // the spawn surface is 67; the body is "trapped" if it is well below any surface here
const logf = path.join(__dirname, 'live.log');
const say = (s) => { const l = `${new Date().toISOString()} ${s}`; console.log(l); fs.appendFileSync(logf, l + '\n'); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function copyDir(a, b) { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { if (e.name === 'session.lock') continue; const s = path.join(a, e.name), d = path.join(b, e.name); if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d); } }
const lastTick = () => { const f = fs.readdirSync(`${MAIN}/logs`).filter((x) => /^ticks-.*\.jsonl$/.test(x)).sort().pop(); const ls = fs.readFileSync(`${MAIN}/logs/${f}`, 'utf8').trimEnd().split('\n'); return JSON.parse(ls[ls.length - 1]); };
const rcon = () => createRcon({ port: 25575, password: (fs.readFileSync(`${MAIN}/agent/.env`, 'utf8').match(/^RCON_PASSWORD=(.*)$/m) || [])[1].trim(), timeoutMs: 30000 });

async function snapshot() {
  if (Date.now() < Date.parse(T)) throw new Error('before T');
  const stamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15) + 'Z';
  const dst = `${MAIN}/sandbox/backups/terrarium-v121-T-${stamp}`;
  copyDir(`${MAIN}/server/terrarium`, `${dst}/terrarium`);
  for (const f of ['server.properties']) fs.copyFileSync(`${MAIN}/server/${f}`, `${dst}/${f}`); // stays local (gitignored)
  const patches = `${MAIN}/logs/layers/patches`;
  const pointers = Object.fromEntries(fs.readdirSync(patches).filter((f) => /-current\.json$/.test(f)).map((f) => [f, JSON.parse(fs.readFileSync(path.join(patches, f), 'utf8'))]));
  const env = fs.readFileSync(`${MAIN}/agent/.env`, 'utf8').split('\n').filter((l) => /^(\w*_VIEW|OBS_SCHEMA|ACT_SCORING|NIGHTLY_DREAM|DECISION_MODE|LOCAL_MODEL)=/.test(l));
  const hold = ['logs/layers/dream/hold.json', 'logs/layers/hold.json'].map((f) => `${MAIN}/${f}`).filter((f) => fs.existsSync(f)).map((f) => ({ f, sha: sha(f) }));
  const t = lastTick();
  const snap = { T, takenAt: new Date().toISOString(), backup: dst, levelDatMtime: fs.statSync(`${MAIN}/server/terrarium/level.dat`).mtime.toISOString(), levelDatSha: sha(`${dst}/terrarium/level.dat`),
    spawnBefore: { x: -192, y: 72, z: 608, spawnRadius: 0 }, pointers, envViews: env, holds: hold,
    coordinatorState: JSON.parse(fs.readFileSync(`${MAIN}/logs/layers/coord-v117/state.json`, 'utf8')),
    body: { ts: t.ts, pos: t.pos, health: t.health, food: t.food, items: t.items, sky: t.aff && t.aff.sky } };
  fs.writeFileSync(path.join(__dirname, 'T-snapshot.json'), JSON.stringify(snap, null, 1));
  say(`T snapshot written; backup ${dst}; body at ${JSON.stringify(t.pos)} health ${t.health} food ${t.food}`);
}

async function relocate() {
  if (Date.now() < Date.parse(T)) throw new Error('before T');
  if (!fs.existsSync(path.join(__dirname, 'T-snapshot.json'))) throw new Error('no T snapshot');
  const r = rcon();
  const cmd = async (c, mut) => { const out = String(await r.command(c)); say(`${mut ? 'LIVE STATE CHANGE' : 'read-only'} [rcon 25575] > ${c}\n    ${out.slice(0, 240)}`); return out; };
  const list = await cmd('list');
  if (!list.includes('MindBot')) throw new Error('live server does not hold MindBot: refusing');
  const radius = await cmd('gamerule spawnRadius');
  if (!/is currently set to: 0/.test(radius)) throw new Error(`spawnRadius not 0 (${radius}): refusing`);
  const f1 = await cmd(`execute if block ${SPAWN[0]} ${SPAWN[1] - 1} ${SPAWN[2]} minecraft:grass_block`);
  const f2 = await cmd(`execute if block ${SPAWN[0]} ${SPAWN[1]} ${SPAWN[2]} minecraft:air`);
  const f3 = await cmd(`execute if block ${SPAWN[0]} ${SPAWN[1] + 1} ${SPAWN[2]} minecraft:air`);
  if (![f1, f2, f3].every((x) => /passed/i.test(x))) throw new Error('live footing/headroom differs from the tested copy: refusing (no change made)');
  await cmd(`setworldspawn ${SPAWN[0]} ${SPAWN[1]} ${SPAWN[2]}`, true);
  await cmd('gamerule spawnRadius');
  const pos = await cmd('data get entity MindBot Pos');
  const y = Number((pos.match(/\[[^,]+,\s*([-\d.]+)d?,/) || [])[1]);
  if (Number.isFinite(y) && y < TRAPPED_BELOW_Y) {
    const tp = `tp MindBot ${SPAWN[0] + 0.5} ${SPAWN[1]} ${SPAWN[2] + 0.5}`;
    const at = new Date().toISOString();
    fs.appendFileSync(`${MAIN}/logs/rescue-2026-11-27d.log`, `# v1.21 operator intervention at T (spawn repair): the ONE authorized teleport to the tested spawn; body trapped at y ${y}. Not an unaided exit.\n${at} > ${tp}\n`);
    await cmd(tp, true);
  } else say(`body not trapped (y ${y}): no teleport`);
  await cmd('data get entity MindBot Pos');
  await cmd('data get entity MindBot Health');
  await cmd('data get entity MindBot foodLevel');
  say('relocate done');
  process.exit(0);
}

const m = process.argv[2];
(m === 'snapshot' ? snapshot() : m === 'relocate' ? relocate() : Promise.reject(new Error('usage: snapshot|relocate')))
  .then(() => process.exit(0)).catch((e) => { say('ERROR ' + e.message); process.exit(1); });
