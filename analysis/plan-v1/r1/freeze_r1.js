// R1: freeze protocol + tools + plan + agent tree before any registered outcome.   node freeze_r1.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
if (fs.existsSync(path.join(__dirname, 'FROZEN.json'))) { console.log('already frozen'); process.exit(0); }
const files = ['PROTOCOL.md', 'make_r1.js', 'r1_arr.js', 'r1.test.js', 'mk_plans_r1.js', 'splits.json', 'plans/r1.json', 'score_r1.js', 'freeze_r1.js'];
const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n')).digest('hex');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const man = JSON.parse(fs.readFileSync(path.join(M, 'sandbox', 'r1-arr', 'manifest.json'), 'utf8'));
const LIN = require('../multicycle/lineage.js');
const frozen = { frozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, h(f)])), agentTreeSha: man.agentTreeSha, adapters: { mc3: LIN.sha('mc3'), f1: LIN.sha('f1') }, smoke: 'r1smoke-A-r1smoke1-R ok; integrity valid (0/15 mismatch, 21 moved yields); not data' };
fs.writeFileSync(path.join(__dirname, 'FROZEN.json'), JSON.stringify(frozen, null, 1)); console.log(`R1 FROZEN ${frozen.frozenAt}`);
