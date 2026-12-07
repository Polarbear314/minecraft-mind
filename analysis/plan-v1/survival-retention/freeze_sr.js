// SR: freezes the protocol BEFORE any SR outcome: sha256 of every file that defines the runs, rows, fit, scoring and decisions.
// lineage-sr.json is not hashed (train_sr.py appends the registered tag); its p0/d2/c0/a0g/s1g entries are recorded here.
//   node freeze_sr.js <gpuMinutesBeforeFreeze>     (refuses to overwrite)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const out = path.join(__dirname, 'FROZEN.json'); if (fs.existsSync(out)) throw new Error('already frozen');
const files = ['PROTOCOL.md', 'make_sr.js', 'make_sr_train.py', 'sr_arr.js', 'sr_ret.js', 'sr_sp4env.js', 'train_sr.py', 'states_sr.js', 'rows_sr.js', 'score_sr.js', 'run_sr.js', 'mk_plans_sr.js', 'splits.json', 'plans/col5.json', 'plans/evalS.json'];
const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f)).toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
const L = JSON.parse(fs.readFileSync(path.join(__dirname, 'lineage-sr.json'), 'utf8')).tags;
fs.writeFileSync(out, JSON.stringify({ frozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, h(f)])), gpuMinutesBeforeFreeze: Number(process.argv[2] || 0), retentionSeeds: [7373],
  creatures: L, agentTree: JSON.parse(fs.readFileSync('C:/Users/hrisch/Documents/minecraft-mind/sandbox/sr-arr/manifest.json', 'utf8')).agentTreeSha }, null, 1));
console.log('frozen', files.length, 'files');
