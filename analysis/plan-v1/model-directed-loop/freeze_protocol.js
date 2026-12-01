// Writes PROTOCOL-FROZEN.json: sha256 of the protocol and every script/plan it names, plus the agent, patches and collect/eval worlds from the sandbox manifest.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const out = path.join(__dirname, 'PROTOCOL-FROZEN.json');
if (fs.existsSync(out)) throw new Error('already frozen');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, f))).digest('hex');
const FILES = ['PROTOCOL.md', 'DESIGN.md', 'gate_mdl.js', 'gate_mdl.test.js', 'train_mdl.py', 'mdl_score.js', 'mdl.js', 'plans/collect.json', 'plans/eval.json', 'PILOT-FROZEN.json', 'pilot-score.json'];
const m = JSON.parse(fs.readFileSync('C:/Users/hrisch/Documents/minecraft-mind/sandbox/mdl/manifest.json', 'utf8'));
const want = [...m.seeds.collect, ...m.seeds.eval];
const worlds = {}; for (const s of want) { if (!m.worlds[s]) throw new Error('world missing ' + s); worlds[s] = m.worlds[s]; }
const rec = { frozenAt: new Date().toISOString(), files: Object.fromEntries(FILES.map((f) => [f, sha(f)])), agentCommit: m.agentCommit, agentTreeSha: m.agentTreeSha, patches: m.patches, arms: m.arms, worlds,
  note: 'Frozen after the pilot (PILOT FAIL on authority/safe/useful, recorded in STATUS) and before the first collection episode.' };
fs.writeFileSync(out, JSON.stringify(rec, null, 1)); console.log(JSON.stringify(rec.files, null, 1), Object.keys(worlds).length, 'worlds');
