// Writes sandbox/sc/PROTOCOL-SC-FROZEN.json once (code + protocol shas, git commit, dev records). Refuses to overwrite.
//   node freeze_sc.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { execSync } = require('child_process');
const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sc'; const out = path.join(HOME, 'PROTOCOL-SC-FROZEN.json');
if (fs.existsSync(out)) { console.log('already frozen'); process.exit(0); }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const code = Object.fromEntries(['scenv.js', 'jobs_sc.js', 'run_sc.js', 'train_c3sc.py', 'train_s4.py', 'sclib.py', 'signal_sc.js', 'score_sc.js', 'PROTOCOL.md', 'DESIGN.md', 'make_scenv.py'].map((f) => [f, sha(path.join(__dirname, f))]));
const rec = { frozenAt: new Date().toISOString(), commit: execSync('git rev-parse HEAD', { cwd: __dirname }).toString().trim(), code,
  dev: { needCheck: JSON.parse(fs.readFileSync(path.join(HOME, 'dev', 'need-check.json'), 'utf8')), probeSoulFire: JSON.parse(fs.readFileSync(path.join(HOME, 'probe', 'report-soulfire.json'), 'utf8')) } };
fs.writeFileSync(out, JSON.stringify(rec, null, 1)); console.log(`FROZEN ${rec.frozenAt} commit ${rec.commit}`);
