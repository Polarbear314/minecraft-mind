// SO: freeze the protocol (before any registered outcome). node freeze_so.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const files = ['PROTOCOL.md', 'make_so.js', 'so_arr.js', 'scen_so.js', 'rows_so.js', 'train_so.py', 'score_so.js', 'run_so.js', 'mk_plans_so.js', 'splits.json', 'plans/s1.json', 'plans/col.json', 'plans/e2.json', 'plans/s3.json'];
const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n')).digest('hex');
const lin = JSON.parse(fs.readFileSync(path.join(__dirname, 'lineage-so.json'), 'utf8'));
const man = JSON.parse(fs.readFileSync('C:/Users/hrisch/Documents/minecraft-mind/sandbox/so-arr/manifest.json', 'utf8'));
const out = { frozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, h(f)])), creatures: { p0: lin.tags.p0, a0g: lin.tags.a0g }, agentTreeSha: man.agentTreeSha, armEnv: man.armEnv, gpuMinutesBeforeFreeze: 0 };
if (fs.existsSync(path.join(__dirname, 'FROZEN.json'))) throw new Error('already frozen');
fs.writeFileSync(path.join(__dirname, 'FROZEN.json'), JSON.stringify(out, null, 1)); console.log(Object.keys(out.files).length, 'files frozen', out.frozenAt);
