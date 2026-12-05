// GD: freeze the protocol, code, seeds and plans (hashes) before any registered outcome.   node freeze_gd.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { treeHash } = require('../multicycle/make_agent.js');
const FILES = ['PROTOCOL.md', 'make_gd.js', 'make_gd_runner.js', 'dream_mode.js.txt', 'agent_dreamCtl.js', 'agent_dreamFlag.js', 'gd_arr.js', 'scen_gd.js', 'states_gd.js', 'rows_gd.js', 'train_gd.py', 'score_gd.js', 'run_gd.js', 'mk_plans_gd.js', 'splits.json', 'plans/col1.json', 'plans/col2.json', 'plans/eval1.json', 'plans/eval2.json', 'gd.test.js', 'idle.test.js', 'freeze_gd.js'];
const out = path.join(__dirname, 'FROZEN.json'); if (fs.existsSync(out)) throw new Error('already frozen');
const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f))).digest('hex');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const lin = JSON.parse(fs.readFileSync(path.join(__dirname, 'lineage-gd.json'), 'utf8'));
const rec = { frozenAt: new Date().toISOString(), files: Object.fromEntries(FILES.map((f) => [f, h(f)])), agentTreeSha: treeHash(path.join(M, 'sandbox', 'gd-arr', 'code', 'agent', 'src')), root: lin.tags.p0,
  smoke: 'gdsmoke1-4 (collection), dreamsmoke/smoke2-6 (dreams), train_gd GD_SMOKE 10 steps: pipeline checks before the freeze, never data' };
fs.writeFileSync(out, JSON.stringify(rec, null, 1)); console.log(JSON.stringify(rec, null, 1));
