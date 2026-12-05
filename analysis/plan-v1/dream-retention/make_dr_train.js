// DR: writes train_dr.py, DERIVED from the frozen grounded-dream/train_gd.py by asserted substitutions (each must match the stated number
// of times). Same objective, scorer, batch composition, anchors, lr, steps, integrity rule; own home sandbox/dr-arr, lineage-dr.json,
// served files survival-dr-<tag>.pt / gather-dr-<tag>.pt, write.lock by "dream-retention".   node make_dr_train.js
const fs = require('fs'); const path = require('path');
let s = fs.readFileSync(path.join(__dirname, '..', 'grounded-dream', 'train_gd.py'), 'utf8');
function rep(from, to, n = 1) { const k = s.split(from).length - 1; if (k !== n) throw new Error(`expected ${n} x ${from}, got ${k}`); s = s.split(from).join(to); }
rep('"""GD: ONE joint weight update', '"""DR (dream-retention; DERIVED by make_dr_train.js from grounded-dream/train_gd.py: home sandbox/dr-arr, lineage-dr.json,\nserved files *-dr-<tag>.pt, write.lock by "dream-retention"; nothing else changed). GD docstring follows.\nGD: ONE joint weight update');
rep('HOME = os.path.join(M, "sandbox", "gd-arr")', 'HOME = os.path.join(M, "sandbox", "dr-arr")');
rep('os.path.join(HERE, "lineage-gd.json")', 'os.path.join(HERE, "lineage-dr.json")', 2);
rep('"by": "grounded-dream"', '"by": "dream-retention"');
rep('.get("by") == "grounded-dream"', '.get("by") == "dream-retention"');
rep('files = {"survival": f"survival-gd-{tag}.pt", "gather": f"gather-gd-{tag}.pt"}', 'files = {"survival": f"survival-dr-{tag}.pt", "gather": f"gather-dr-{tag}.pt"}');
fs.writeFileSync(path.join(__dirname, 'train_dr.py'), s); console.log('train_dr.py written');
