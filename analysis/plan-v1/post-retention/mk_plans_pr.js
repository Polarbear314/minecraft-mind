// PR: the seed registry (splits.json) and the registered plans, written BEFORE any registered outcome.   node mk_plans_pr.js
// All seeds are new (prefixes pc4*, pt*, pv*, pz*); the pilot seed prp01 is consumed and never reused. Arm order rotated per seed.
const fs = require('fs'); const path = require('path');
const pad = (n) => String(n).padStart(2, '0'); const seeds = (p, n) => Array.from({ length: n }, (_, i) => `${p}${pad(i + 1)}`);
function perms(a) { if (a.length <= 1) return [a]; return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])); }
const splits = {
  col4: { train: seeds('pc4', 18), dev: seeds('pc4', 24).slice(18) },
  evalP: { T: seeds('pt', 30), V: seeds('pv', 10), Z: seeds('pz', 12) },
  zFamily: 'Z',
  consumedPilotSeeds: ['prp01'],
};
fs.writeFileSync(path.join(__dirname, 'splits.json'), JSON.stringify(splits, null, 1));
const P = path.join(__dirname, 'plans'); fs.mkdirSync(P, { recursive: true });
const write = (p) => { fs.writeFileSync(path.join(P, `${p.name}.json`), JSON.stringify(p, null, 1)); return `${p.name}:${p.episodes.length}`; };
const out = [];
// col4: the composite c0's OWN new experience (samples its own distribution; field snapshots for dream fidelity), as DR col3
out.push(write({ name: 'col4', split: 'collection', sample: true, snapshot: true, arms: { P: 'c0' }, episodes: [...splits.col4.train, ...splits.col4.dev].map((s) => ({ id: `col4-T-${s}-P`, family: 'T', seed: s, arm: 'P' })) }));
// evalP: P0 (p0), D2 (d2), C0 (composite), C1 (c0 + Gather dream update), CR (c0 + Gather replay update); all five on T, V and Z
const arms = ['P0', 'D2', 'C0', 'C1', 'CR']; const pm = perms(arms); const eps = []; let k = 0;
for (const fam of ['T', 'V', 'Z']) for (const s of splits.evalP[fam]) { const o = pm[(k * 37) % pm.length]; k += 1; for (const a of o) eps.push({ id: `evalP-${fam}-${s}-${a}`, family: fam, seed: s, arm: a }); }
out.push(write({ name: 'evalP', split: 'evaluation', sample: false, arms: { P0: 'p0', D2: 'd2', C0: 'c0', C1: 'c1', CR: 'cr' }, episodes: eps }));
console.log('plans written', out.join(' '));
