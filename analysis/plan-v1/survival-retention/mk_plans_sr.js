// SR: the seed registry (splits.json) and the registered plans, written BEFORE any SR outcome.   node mk_plans_sr.js
// All seeds are new (prefixes src5*, srt*, srv*, srz*, pilot srp*; none appears in any earlier ledger). Arm order rotated per seed.
const fs = require('fs'); const path = require('path');
const pad = (n) => String(n).padStart(2, '0'); const seeds = (p, n) => Array.from({ length: n }, (_, i) => `${p}${pad(i + 1)}`);
function perms(a) { if (a.length <= 1) return [a]; return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])); }
const splits = {
  col5: { train: seeds('src5', 18), dev: seeds('src5', 24).slice(18) },
  evalS: { T: seeds('srt', 30), V: seeds('srv', 10), Z: seeds('srz', 14) },
  zFamily: 'Z',
  pilotSeeds: ['srp01', 'srp02'],
};
fs.writeFileSync(path.join(__dirname, 'splits.json'), JSON.stringify(splits, null, 1));
const P = path.join(__dirname, 'plans'); fs.mkdirSync(P, { recursive: true });
const write = (p) => { fs.writeFileSync(path.join(P, `${p.name}.json`), JSON.stringify(p, null, 1)); return `${p.name}:${p.episodes.length}`; };
const out = [];
// pilot (engineering only, never scored): c0 on one T seed and one Z seed, to confirm serving / ports / scenario build in the new home
out.push(write({ name: 'pilot', split: 'engineering', sample: false, arms: { C0: 'c0' }, episodes: [{ id: 'pilot-T-srp01-C0', family: 'T', seed: 'srp01', arm: 'C0' }, { id: 'pilot-Z-srp02-C0', family: 'Z', seed: 'srp02', arm: 'C0' }] }));
// col5: the parent c0's OWN new experience (samples its own distribution; field snapshots for dream fidelity), as PR col4
out.push(write({ name: 'col5', split: 'collection', sample: true, snapshot: true, arms: { P: 'c0' }, episodes: [...splits.col5.train, ...splits.col5.dev].map((s) => ({ id: `col5-T-${s}-P`, family: 'T', seed: s, arm: 'P' })) }));
// evalS: C0 (parent), S5 (candidate: c0 + ONE Survival-only update), D2 (earlier reference: the creature that learned the wood hand-over),
// and on the zombie field also A0 (untrained adapters; discrimination check). Argmax, no sampling, no snapshots.
const eps = []; let k = 0;
for (const fam of ['T', 'V', 'Z']) {
  const arms = fam === 'Z' ? ['C0', 'S5', 'D2', 'A0'] : ['C0', 'S5', 'D2']; const pm = perms(arms);
  for (const s of splits.evalS[fam]) { const o = pm[(k * 7) % pm.length]; k += 1; for (const a of o) eps.push({ id: `evalS-${fam}-${s}-${a}`, family: fam, seed: s, arm: a }); }
}
out.push(write({ name: 'evalS', split: 'evaluation', sample: false, arms: { C0: 'c0', S5: 's5', D2: 'd2', A0: 'a0g' }, episodes: eps }));
console.log('plans written', out.join(' '));
