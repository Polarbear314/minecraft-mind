// Write PROTOCOL-FROZEN.json once (code shas + identities). Refuses to overwrite.  node freeze_cd.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const F = path.join(__dirname, 'PROTOCOL-FROZEN.json'); if (fs.existsSync(F)) { console.log('already frozen'); process.exit(0); }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const code = Object.fromEntries(['PROTOCOL-FROZEN.md', 'make_cdenv.py', 'cdenv.js', 'jobs_cd.js', 'run_cd.js', 'score_cd.js', 'cd.test.js', 'fixture_c3.py', '../survival-cumulative/scenv.js', '../survival-cumulative/jobs_sc.js', '../sp4/score_sp4.js'].map((f) => [f, sha(path.join(__dirname, f))]));
const R = require('./run_cd');
const ids = Object.fromEntries(Object.entries(R.FROZEN).map(([k, [f, want]]) => [k, { file: f, sha: want, verified: sha(f) === want }]));
fs.writeFileSync(F, JSON.stringify({ frozenAt: new Date().toISOString(), by: 'MindBot — overnight Survival critic 2026-12-01', code, identities: ids }, null, 1));
console.log(fs.readFileSync(F, 'utf8'));
