// Freeze the SDC protocol (once): code shas the runner re-verifies before every stage + immutable input shas.
//   node freeze_sdc.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const R = require('./run_sdc');
const out = path.join(R.HOME, 'PROTOCOL-SDC-FROZEN.json');
if (fs.existsSync(out)) { console.log(`already frozen: ${out}`); process.exit(0); }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const code = ['sdcenv.js', 'jobs_sdc.js', 'run_sdc.js', 'gate_sdc.py', 'train_sdc.py', 'sdclib.py', 'score_sdc.js', '../survival-awr/awrlib.py', '../sp3/sp3lib.py', '../sp4/score_sp4.js', 'PROTOCOL.md'];
const rec = { frozenAt: new Date().toISOString(), code: Object.fromEntries(code.map((f) => [f, sha(path.join(__dirname, f))])),
  inputs: Object.fromEntries(Object.entries(R.FROZEN).map(([k, [f]]) => [k, sha(f)])), need: JSON.parse(fs.readFileSync(path.join(R.HOME, 'need.json'), 'utf8')) };
R.verifyFrozen(R.FROZEN, sha, rec);
fs.writeFileSync(out, JSON.stringify(rec, null, 1)); console.log(`frozen ${JSON.stringify(rec.code)}`);
