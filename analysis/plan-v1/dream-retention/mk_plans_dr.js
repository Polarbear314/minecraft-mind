// DR: the frozen seed registry (splits.json) and every registered plan, written BEFORE any registered outcome.   node mk_plans_dr.js <zFamily>
// zFamily = Z or Z1, chosen from the engineering pilots BEFORE freezing (PROTOCOL.md section 3). All seeds are new (prefixes da*, dc3*,
// db*); pilot seeds drp*/drq* are never reused. Arm order is rotated per seed through all permutations.
const fs = require('fs'); const path = require('path');
const ZF = process.argv[2]; if (!['Z', 'Z1'].includes(ZF)) throw new Error('usage: node mk_plans_dr.js <Z|Z1>');
const pad = (n) => String(n).padStart(2, '0'); const seeds = (p, n) => Array.from({ length: n }, (_, i) => `${p}${pad(i + 1)}`);
function perms(a) { if (a.length <= 1) return [a]; return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])); }
const splits = {
  evalA: { T: seeds('dat', 30), V: seeds('dav', 10), [ZF]: seeds('daz', 12) },
  col3: { train: seeds('dc3', 18), dev: seeds('dc3', 24).slice(18) },
  evalB: { T: seeds('dbt', 20), V: seeds('dbv', 8), [ZF]: seeds('dbz', 12) },
  arena: { 'd2-vs-s1': 8484, 'd2-vs-mc3': 8585, 'd3-vs-s1': 8686, 'd3-vs-d2': 9494 },
  zFamily: ZF,
  consumedPilotSeeds: ['drp01', 'drp02', 'drp03', 'drp04', 'drp05', 'drp06', 'drq01', 'drq02', 'drq03', 'drq04', 'drs01', 'drs02'],
};
fs.writeFileSync(path.join(__dirname, 'splits.json'), JSON.stringify(splits, null, 1));
const P = path.join(__dirname, 'plans'); fs.mkdirSync(P, { recursive: true });
function ev(name, sp, woodArms, zArms, arms) {
  const eps = []; let k = 0; const pw = perms(woodArms); const pz = perms(zArms);
  for (const fam of ['T', 'V']) for (const s of sp[fam]) { const o = pw[k % pw.length]; k += 1; for (const a of o) eps.push({ id: `${name}-${fam}-${s}-${a}`, family: fam, seed: s, arm: a }); }
  k = 0; for (const s of sp[ZF]) { const o = pz[(k * 7) % pz.length]; k += 1; for (const a of o) eps.push({ id: `${name}-${ZF}-${s}-${a}`, family: ZF, seed: s, arm: a }); }
  return { name, split: 'evaluation', sample: false, arms, episodes: eps };
}
const write = (p) => { fs.writeFileSync(path.join(P, `${p.name}.json`), JSON.stringify(p, null, 1)); return `${p.name}:${p.episodes.length}`; };
const out = [];
// evalA: d2 vs d1 vs p0 (wood, T+V) and zombie retention of the same models plus reference creatures S (arena-skilled S1 Survival) and A (empty a0 Survival)
out.push(write(ev('evalA', splits.evalA, ['B', 'D1', 'D2'], ['B', 'D1', 'D2', 'S', 'A'], { B: 'p0', D1: 'd1', D2: 'd2', S: 's1g', A: 'a0g' })));
// col3: the creature d2's OWN new experience in the repaired body (samples its own distribution; field snapshots for dream fidelity)
out.push(write({ name: 'col3', split: 'collection', sample: true, snapshot: true, arms: { P: 'd2' }, episodes: [...splits.col3.train, ...splits.col3.dev].map((s) => ({ id: `col3-T-${s}-P`, family: 'T', seed: s, arm: 'P' })) }));
// evalB template: d3 (dream) vs r3 (equal-compute replay) vs d2 (parent); arms resolved by run_dr.js after the fits register
out.push(write({ ...ev('evalB', splits.evalB, ['D2', 'R3', 'D3'], ['D2', 'R3', 'D3'], { D2: 'd2', R3: 'r3', D3: 'd3' }), minWood: 24 }));
console.log('plans written', out.join(' '));
