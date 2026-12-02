// RG freeze: sha256 of the protocol, runners, plan and inputs, written BEFORE any retention or gameplay outcome.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const out = path.join(__dirname, 'PROTOCOL-FROZEN.json'); if (fs.existsSync(out)) { console.log('already frozen'); process.exit(2); }
const files = ['PROTOCOL.md', 'make_rg.py', 'rg.js', 'rg_ret.js', 'rg_sp4env.js', 'rg_score.js', 'smoke_serving.js', 'SMOKE-SERVING.json', 'plans/d1.json', 'freeze.js'];
const inputs = { S1: 'sandbox/rg/code/logs/layers/patches/survival-rg-S1.pt', D: 'sandbox/rg/code/logs/layers/patches/survival-rg-d1.pt', a0: 'sandbox/rg/code/logs/layers/patches/survival-a0-empty.pt',
  gatherV5: 'sandbox/rg/code/logs/layers/patches/gather-v5.pt', retS1: 'sandbox/rg-ret/code/logs/layers/patches/survival-rg-S1.pt', retD: 'sandbox/rg-ret/code/logs/layers/patches/survival-rg-d1.pt', rgManifest: 'sandbox/rg/manifest.json', retSetup: 'sandbox/rg-ret/setup.json' };
const v = { frozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, sha(path.join(__dirname, f))])), inputs: Object.fromEntries(Object.entries(inputs).map(([k, f]) => [k, { path: f, sha: sha(path.join(M, f)) }])),
  seeds: { gameplay: '1201341-1201350 (consumed by Stage A)', retention: '6363 (consumed by Stage B)', reservedFollowUp: { gameplay: '1202401-1202410', arena: 8383 } }, exuVerdict: 'REJECTED (unchanged)' };
fs.writeFileSync(out, JSON.stringify(v, null, 1)); console.log(JSON.stringify(v, null, 1));
