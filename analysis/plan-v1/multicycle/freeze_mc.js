// MC: freeze the protocol and tools before any registered outcome; write the initial STATE.json.   node freeze_mc.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
if (fs.existsSync(path.join(__dirname, 'FROZEN.json'))) { console.log('already frozen'); process.exit(0); }
const files = ['PROTOCOL.md', 'make_mc_tools.js', 'lineage.js', 'mk_plans_mc.js', 'splits.json', 'rows_mc.js', 'train_mc.py', 'score_cycle.js', 'run_mc.js', 'freeze_mc.js',
  'mc_arr.js', 'mc_arr_score.js', 'mc_sp4env.js', 'mc_ret.js', 'mc_nat.js', 'mc_genw.js', 'mc_score.js', 'scen.js', 'make_agent.js', 'sensor.test.js',
  ...fs.readdirSync(path.join(__dirname, 'plans')).filter((f) => !/^run-|^smoke/.test(f)).map((f) => `plans/${f}`)];
const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n')).digest('hex');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const frozen = { frozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, h(f)])),
  agentTreeSha: JSON.parse(fs.readFileSync(path.join(M, 'sandbox', 'mc-arr', 'manifest.json'), 'utf8')).agentTreeSha,
  initialParent: { tag: 'f1', file: 'sandbox/rg/f1/fit/survival-rg-f1.pt', sha: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1' } };
fs.writeFileSync(path.join(__dirname, 'FROZEN.json'), JSON.stringify(frozen, null, 1));
fs.writeFileSync(path.join(__dirname, 'STATE.json'), JSON.stringify({ status: 'FROZEN', frozenAt: frozen.frozenAt, cycles: { 1: { parent: 'f1' } } }, null, 1));
console.log(`PROTOCOL FROZEN ${frozen.frozenAt} (${files.length} files)`);
