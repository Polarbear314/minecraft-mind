// R1: seed registry + plans (deterministic; run once before the freeze).   node mk_plans_r1.js
// New scen.js seed prefixes only: ra** / ru** / rk** (FALL used feas*, c, t, u, k; MC used m, e, z). Never reused.
// Arms (all MC_CONTROL=model, atomic acts, drop sensor on, walk drop limit 64, Gather/Make enabled, argmax; identical but for):
//   C = mc3, R1 off  (the creature as MC confirmed it)
//   R = mc3, R1 on   (same weights; the walk-consistency repair)
//   G = f1,  R1 on   (MC's starting parent, same repaired body)
// One triplet per seed; arm order rotates through all 6 permutations (balanced over position).
const fs = require('fs'); const path = require('path');
const pad = (n) => String(n).padStart(2, '0'); const seq = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${p}${pad(a + i)}`);
const splits = { note: 'R1 arranged scenario seeds (scen.js family-prefixed streams); used once', A: seq('ra', 1, 10), U: seq('ru', 1, 10), C: seq('rk', 1, 4), smoke: ['r1smoke1'] };
const q = { A: [...splits.A], U: [...splits.U], C: [...splits.C] }; const pat = ['A', 'U', 'U', 'C', 'A', 'U', 'A', 'U', 'A', 'U', 'A', 'C']; const order = [];
for (let k = 0; order.length < 24; k++) { const f = pat[k % pat.length]; if (q[f].length) order.push([f, q[f].shift()]); else { const g = ['A', 'U', 'C'].find((x) => q[x].length); if (!g) break; order.push([g, q[g].shift()]); } }
const PERMS = [['C', 'R', 'G'], ['R', 'G', 'C'], ['G', 'C', 'R'], ['C', 'G', 'R'], ['G', 'R', 'C'], ['R', 'C', 'G']];
const arms = { C: 'mc3', R: 'mc3', G: 'f1' }; const armEnv = { C: {}, R: { MINDBOT_WALK_FRESH: 'on' }, G: { MINDBOT_WALK_FRESH: 'on' } };
const r1 = { name: 'r1', split: 'r1', needFrozen: 'FROZEN.json', sample: false, arms, armEnv,
  note: 'R1 test: 24 seed triplets (A 10, U 10, C 4); C=mc3 R1 off, R=mc3 R1 on, G=f1 R1 on; argmax; order rotated',
  episodes: order.flatMap(([f, s], i) => PERMS[i % 6].map((a) => ({ id: `r1-${f}-${s}-${a}`, family: f, seed: s, arm: a }))) };
const smoke = { name: 'r1smoke', split: 'smoke', sample: false, arms: { R: 'mc3' }, armEnv: { R: { MINDBOT_WALK_FRESH: 'on' } },
  note: 'technical smoke before the freeze (R1 live path); seed outside every registered split; never data', episodes: [{ id: 'r1smoke-A-r1smoke1-R', family: 'A', seed: 'r1smoke1', arm: 'R' }] };
fs.writeFileSync(path.join(__dirname, 'splits.json'), JSON.stringify(splits, null, 1));
fs.mkdirSync(path.join(__dirname, 'plans'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'plans', 'r1.json'), JSON.stringify(r1, null, 1));
fs.writeFileSync(path.join(__dirname, 'plans', 'r1smoke.json'), JSON.stringify(smoke, null, 1));
console.log(`r1: ${r1.episodes.length} episodes, ${order.length} triplets; smoke 1`);
