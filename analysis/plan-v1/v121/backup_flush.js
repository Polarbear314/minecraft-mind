// v1.21 step 1: ONE documented `save-all flush` on the LIVE server (the only live command in this step), then copy the
// saved world twice: a durable backup and the isolated reproduction copy. Never prints the RCON password.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const MAIN = 'C:/Users/hrisch/Documents/minecraft-mind';
const WT = path.resolve(__dirname, '..', '..', '..');
const { createRcon } = require(path.join(WT, 'agent/src/brain/rcon'));
const stamp = process.argv[2];
const BACKUP = `${MAIN}/sandbox/backups/terrarium-v121-${stamp}`;
const REPRO = `${MAIN}/sandbox/spawnrepro-${stamp}`;
const log = path.join(__dirname, 'backup.log');
const say = (s) => { const l = `${new Date().toISOString()} ${s}`; console.log(l); fs.appendFileSync(log, l + '\n'); };
function copyDir(a, b) { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { if (e.name === 'session.lock') continue; const s = path.join(a, e.name), d = path.join(b, e.name); if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d); } }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
(async () => {
  if (fs.existsSync(BACKUP) || fs.existsSync(REPRO)) throw new Error('target exists');
  const pw = (fs.readFileSync(`${MAIN}/agent/.env`, 'utf8').match(/^RCON_PASSWORD=(.*)$/m) || [])[1].trim();
  const rcon = createRcon({ port: 25575, password: pw, timeoutMs: 30000 });
  say('LIVE command: save-all flush (port 25575)');
  const r = await rcon.command('save-all flush'); say(`  reply: ${String(r).slice(0, 120)}`);
  await new Promise((res) => setTimeout(res, 3000));
  const src = `${MAIN}/server/terrarium`;
  copyDir(src, `${BACKUP}/terrarium`); say(`backup copied -> ${BACKUP}`);
  copyDir(src, `${REPRO}/terrarium`); say(`repro copy -> ${REPRO}`);
  const files = ['level.dat', 'region/r.-1.1.mca', 'playerdata/ed65e216-1dac-359f-8d9b-53f613ba4de2.dat'];
  const h = {}; for (const f of files) h[f] = { live: sha(`${src}/${f}`), backup: sha(`${BACKUP}/terrarium/${f}`), repro: sha(`${REPRO}/terrarium/${f}`), liveMtime: fs.statSync(`${src}/${f}`).mtime.toISOString() };
  fs.writeFileSync(path.join(__dirname, 'backup-hashes.json'), JSON.stringify({ stamp, flushAt: new Date().toISOString(), BACKUP, REPRO, files: h }, null, 1));
  say(`hashes: ${JSON.stringify(Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v.live === v.backup && v.backup === v.repro ? 'match' : 'DIFF'])))}`);
  process.exit(0);
})().catch((e) => { say('ERROR ' + e.message); process.exit(1); });
