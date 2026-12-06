// PR: freezes the protocol BEFORE any registered outcome: sha256 of every file that defines the runs, rows, fits, scoring and decisions.
// plans/evalP.json is not hashed (run_pr.js may drop an unregistered arm by the predeclared rule); its seeds/arms come from mk_plans_pr.js +
// splits.json, which are hashed. lineage-pr.json is not hashed (train_pr.py appends registered tags); its p0/d2/c0 entries are recorded here.
//   node freeze_pr.js <gpuMinutesBeforeFreeze>     (refuses to overwrite)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const out = path.join(__dirname, 'FROZEN.json'); if (fs.existsSync(out)) throw new Error('already frozen');
const files = ['PROTOCOL.md', 'make_pr.js', 'pr_arr.js', 'train_pr.py', 'states_pr.js', 'rows_pr.js', 'score_pr.js', 'run_pr.js', 'mk_plans_pr.js', 'splits.json', 'plans/col4.json'];
const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f)).toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
const L = JSON.parse(fs.readFileSync(path.join(__dirname, 'lineage-pr.json'), 'utf8')).tags;
fs.writeFileSync(out, JSON.stringify({ frozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, h(f)])), gpuMinutesBeforeFreeze: Number(process.argv[2] || 0),
  creatures: { p0: L.p0, d2: L.d2, c0: L.c0 }, agentTree: JSON.parse(fs.readFileSync('C:/Users/hrisch/Documents/minecraft-mind/sandbox/pr-arr/manifest.json', 'utf8')).agentTreeSha }, null, 1));
console.log('frozen', files.length, 'files');
