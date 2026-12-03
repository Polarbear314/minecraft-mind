// FALL study: freeze the protocol, tools, plans and seed registry before any registered outcome.   node freeze.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const out = path.join(__dirname, 'FROZEN.json'); if (fs.existsSync(out)) throw new Error('FROZEN.json exists (frozen once)');
const files = ['PROTOCOL.md', 'make_agent.js', 'sensor.test.js', 'scen.js', 'fall_arr.js', 'arr_score.js', 'rows_fall.js', 'train_fall.py', 'score_test.js', 'mk_plans.js', 'splits.json',
  'plans/col.json', 'plans/test.json', 'plans/nat1.json', 'make_tools.js', 'fall_nat.js', 'fall_genw.js', 'fall_score.js', 'fall_ret.js', 'fall_sp4env.js'];
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f))).digest('hex');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const man = JSON.parse(fs.readFileSync(path.join(M, 'sandbox', 'fall-arr', 'manifest.json'), 'utf8'));
fs.writeFileSync(out, JSON.stringify({ frozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, sha(f)])), agentTreeSha: man.agentTreeSha,
  parent: { file: 'sandbox/rg/f1/fit/survival-rg-f1.pt', sha: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1' } }, null, 1));
console.log('frozen', files.length, 'files; agent tree', man.agentTreeSha.slice(0, 12));
