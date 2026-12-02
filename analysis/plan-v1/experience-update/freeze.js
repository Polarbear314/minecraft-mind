// Writes PROTOCOL-FROZEN.json (PROTOCOL.md §9) once, before rows/fit/eval.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const out = path.join(__dirname, 'PROTOCOL-FROZEN.json'); if (fs.existsSync(out)) { console.log('frozen already'); process.exit(0); }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const files = ['PROTOCOL.md', 'rows_exu.js', 'train_exu.py', 'exu.js', 'make_exu.py', 'exu_score.js', 'exu_ret.js', 'exu_sp4env.js', 'make_ret_env.py', 'makeplans.js', 'plans/eval.json', 'explore_collect.py', 'explore_horizon.py', '../model-directed-loop/gate_mdl.js', '../model-directed-loop/mdl_score.js', '../sp4/score_sp4.js', '../sp4/score_s2.js'];
const inputs = { S1: `${M}/sandbox/sp4/frozen/S1-survival-sp3-a1.pt`, S1states: `${M}/sandbox/sp4/frozen/S1-train-states-qcollect.jsonl`, a0: `${M}/sandbox/exu/code/logs/layers/patches/survival-a0-empty.pt`, gatherV5: `${M}/sandbox/exu/code/logs/layers/patches/gather-v5.pt`, mdlRowsReport: `${M}/sandbox/mdl/rows/rows-report.json`, mdlManifest: `${M}/sandbox/mdl/manifest.json`, exuManifest: `${M}/sandbox/exu/manifest.json` };
const man = JSON.parse(fs.readFileSync(inputs.exuManifest, 'utf8'));
fs.writeFileSync(out, JSON.stringify({ frozenAt: new Date().toISOString(), note: 'before rows, fit and any EXU gameplay/retention episode', files: Object.fromEntries(files.map((f) => [f, sha(path.join(__dirname, f))])), inputs: Object.fromEntries(Object.entries(inputs).map(([k, f]) => [k, sha(f)])), agentCommit: man.agentCommit, agentTreeSha: man.agentTreeSha, evalWorlds: man.worlds }, null, 1));
console.log('PROTOCOL FROZEN');
