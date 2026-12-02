// FR freeze (PROTOCOL.md §10): sha256 of protocol, tools, plan and smoke + input identities, written once before world generation / counted runs.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const out = path.join(__dirname, 'FR-FROZEN.json');
if (fs.existsSync(out)) { console.log('FR-FROZEN.json exists (kept)'); process.exit(0); }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const files = ['PROTOCOL.md', 'make_fr.py', 'fr.js', 'fr_genw.js', 'fr_score.js', 'fr_ret.js', 'fr_sp4env.js', 'fr_plan.js', 'plans/fr1.json', 'plans/smoke.json', 'fr_smoke.js', 'fr_smoke_world.js', 'SMOKE-SERVING.json', 'SEED-CHECK.json', 'fr_freeze.js'];
const P = path.join(M, 'sandbox', 'fr', 'code', 'logs', 'layers', 'patches'); const R = path.join(M, 'sandbox', 'fr-ret', 'code', 'logs', 'layers', 'patches');
const inputs = { F1: path.join(P, 'survival-rg-f1.pt'), D: path.join(P, 'survival-rg-d1.pt'), S1: path.join(P, 'survival-rg-S1.pt'), a0: path.join(P, 'survival-a0-empty.pt'), gatherV5: path.join(P, 'gather-v5.pt'),
  retF1: path.join(R, 'survival-rg-f1.pt'), retS1: path.join(R, 'survival-rg-S1.pt'), frManifest: path.join(M, 'sandbox', 'fr', 'manifest.json'), retSetup: path.join(M, 'sandbox', 'fr-ret', 'setup.json') };
const v = { frozenAt: new Date().toISOString(), files: Object.fromEntries(files.map((f) => [f, sha(path.join(__dirname, f))])),
  inputs: Object.fromEntries(Object.entries(inputs).map(([k, f]) => [k, { path: path.relative(M, f).split(path.sep).join('/'), sha: sha(f) }])),
  seeds: { gameplay: '1203611-1203620 (fresh, generated after this freeze)', arena: 4747, smokeUsed: '1201341 (consumed by RG; uncounted smoke only)' },
  primary: 'F-P (F1 vs S1), primary = harm + 20*deaths', secondaries: ['F-D', 'D-P', 'F-U', 'P-U'], handoff: 'fcb1633', priorVerdictsUnchanged: true };
fs.writeFileSync(out, JSON.stringify(v, null, 1)); console.log(JSON.stringify(v.inputs, null, 1));
