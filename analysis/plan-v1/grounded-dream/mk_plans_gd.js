// GD: the frozen seed registry (splits.json) and every plan, written BEFORE any registered outcome.   node mk_plans_gd.js
// Arms are written into run-plans by run_gd.js (tags known only after the fits); these templates fix seeds, families, ids and arm order.
const fs = require('fs'); const path = require('path');
const pad = (n) => String(n).padStart(2, '0'); const seeds = (p, n) => Array.from({ length: n }, (_, i) => `${p}${pad(i + 1)}`);
const PERMS = [['B', 'R', 'D'], ['B', 'D', 'R'], ['R', 'B', 'D'], ['R', 'D', 'B'], ['D', 'B', 'R'], ['D', 'R', 'B']];
const splits = {
  col1: { train: seeds('g1c', 28), dev: seeds('g1c', 36).slice(28) },
  col2: { train: seeds('g2c', 18), dev: seeds('g2c', 24).slice(18) },
  eval1: { T: seeds('e1t', 10), V: seeds('e1v', 8), Z: seeds('e1z', 8) },
  eval2: { T: seeds('e2t', 8), V: seeds('e2v', 6), Z: seeds('e2z', 6) },
  smoke: ['gdsmoke1', 'gdsmoke2', 'gdsmoke3', 'gdsmoke4'],
};
fs.writeFileSync(path.join(__dirname, 'splits.json'), JSON.stringify(splits, null, 1));
const P = path.join(__dirname, 'plans'); fs.mkdirSync(P, { recursive: true });
const col = (name, sp) => ({ name, split: 'collection', sample: true, episodes: [...sp.train, ...sp.dev].map((s) => ({ id: `${name}-T-${s}-P`, family: 'T', seed: s, arm: 'P' })) });
const ev = (name, sp, armNames) => {
  const eps = []; let k = 0;
  for (const fam of ['T', 'V', 'Z']) for (const s of sp[fam]) { const perm = PERMS[k % 6]; k += 1; for (const a of perm) eps.push({ id: `${name}-${fam}-${s}-${armNames[a]}`, family: fam, seed: s, arm: armNames[a] }); }
  return { name, split: 'evaluation', sample: false, episodes: eps };
};
fs.writeFileSync(path.join(P, 'col1.json'), JSON.stringify(col('col1', splits.col1), null, 1));
fs.writeFileSync(path.join(P, 'col2.json'), JSON.stringify(col('col2', splits.col2), null, 1));
fs.writeFileSync(path.join(P, 'eval1.json'), JSON.stringify(ev('eval1', splits.eval1, { B: 'B', R: 'R', D: 'D' }), null, 1));
fs.writeFileSync(path.join(P, 'eval2.json'), JSON.stringify(ev('eval2', splits.eval2, { B: 'B', R: 'D1', D: 'D2' }), null, 1));
console.log('plans written', ['col1', 'col2', 'eval1', 'eval2'].map((n) => `${n}:${JSON.parse(fs.readFileSync(path.join(P, `${n}.json`))).episodes.length}`).join(' '));
