// DR: freezes the protocol BEFORE any registered outcome: sha256 of every file that defines the runs, scoring and decisions.
// (col3.json / evalB.json are not hashed: run_dr.js may set their parent arm by the predeclared rule; their seeds are fixed in splits.json.)
//   node freeze_dr.js     (refuses to overwrite)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const out = path.join(__dirname, 'FROZEN.json'); if (fs.existsSync(out)) throw new Error('already frozen');
const files = ['PROTOCOL.md', 'make_dr.js', 'make_dr_runner.js', 'snap_mode.js.txt', 'dr_arr.js', 'scen_dr.js', 'make_dr_ret.js', 'dr_ret.js', 'dr_sp4env.js',
  'score_dr.js', 'states_dr.js', 'rows_dr.js', 'make_dr_train.js', 'train_dr.py', 'run_dr.js', 'mk_plans_dr.js', 'splits.json', 'plans/evalA.json', 'dr.test.js'];
const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f)).toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
const SP = require('./splits.json');
fs.writeFileSync(out, JSON.stringify({ frozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, h(f)])), retentionSeeds: Object.values(SP.arena), zFamily: SP.zFamily,
  agentTree: JSON.parse(fs.readFileSync('C:/Users/hrisch/Documents/minecraft-mind/sandbox/dr-arr/manifest.json', 'utf8')).agentTreeSha }, null, 1));
console.log('frozen', files.length, 'files');
