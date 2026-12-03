// FALL study: seed registry (splits.json) and plans (col / test / nat1). Deterministic; run once before the freeze.   node mk_plans.js
const fs = require('fs'); const path = require('path');
const pad = (n) => String(n).padStart(2, '0');
const seq = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${p}${pad(a + i)}`);
const splits = {
  note: 'Independent scenario families/seeds; never reused across roles. Strings are scen.js seeds (family-prefixed generator streams).',
  feasibilityConsumed: { A: ['feas1', 'feas2', 'feas3', 'feas4', 'feas5', 'feas6', 'feas7', 'feas8'], C: ['feasc1'] },
  collect: { family: 'A', train: seq('c', 1, 52), dev: seq('c', 53, 64) },
  test: { A: seq('t', 1, 14), U: seq('u', 1, 18), C: seq('k', 1, 8) },
  natural: Array.from({ length: 10 }, (_, i) => String(1203701 + i)),
  arena: { s1: 5252, f1: 9292 },
  anchors: { source: 'sandbox/fr/runs/fr1/*-F (F1 own Survival questions; consumed FR seeds; anchor use only)', train: Array.from({ length: 8 }, (_, i) => String(1203611 + i)), dev: ['1203619', '1203620'] },
};
fs.writeFileSync(path.join(__dirname, 'splits.json'), JSON.stringify(splits, null, 1));
fs.mkdirSync(path.join(__dirname, 'plans'), { recursive: true });
const col = { name: 'col', split: 'collect', needFrozen: 'FROZEN.json', note: 'F1 own-experience collection (family A); train c01-c52, dev c53-c64', episodes: [...splits.collect.train, ...splits.collect.dev].map((s) => ({ id: `col-A-${s}-F`, family: 'A', seed: s, arm: 'F' })) };
fs.writeFileSync(path.join(__dirname, 'plans', 'col.json'), JSON.stringify(col, null, 1));
// test: families interleaved A,U,U,C,... ; pair k: even -> F then C, odd -> C then F
const q = { A: [...splits.test.A], U: [...splits.test.U], C: [...splits.test.C] }; const order = []; const pat = ['A', 'U', 'U', 'C', 'A', 'U', 'A', 'U', 'U'];
for (let k = 0; order.length < 40; k++) { const f = pat[k % pat.length]; if (q[f].length) order.push([f, q[f].shift()]); else { const g = ['A', 'U', 'C'].find((x) => q[x].length); if (!g) break; order.push([g, q[g].shift()]); } }
const test = { name: 'test', split: 'test', needFrozen: 'CANDIDATE.json', note: '40 matched pairs: A 14 (in-family new seeds), U 18 (unseen family), C 8 (safe-terrain control)', episodes: order.flatMap(([f, s], k) => (k % 2 === 0 ? ['F', 'C'] : ['C', 'F']).map((a) => ({ id: `test-${f}-${s}-${a}`, family: f, seed: s, arm: a }))) };
fs.writeFileSync(path.join(__dirname, 'plans', 'test.json'), JSON.stringify(test, null, 1));
const nat = { name: 'nat1', split: 'natural', needFrozen: 'CANDIDATE.json', note: 'natural fresh worlds 1203701-710, F1 vs fa1, 15000 game ticks from dusk', episodes: splits.natural.flatMap((s, k) => (k % 2 === 0 ? ['F', 'C'] : ['C', 'F']).map((a) => ({ id: `nat1-${s}-${a}`, seed: s, arm: a }))) };
fs.writeFileSync(path.join(__dirname, 'plans', 'nat1.json'), JSON.stringify(nat, null, 1));
console.log(JSON.stringify({ col: col.episodes.length, test: test.episodes.length, testFamilies: order.reduce((a, [f]) => ({ ...a, [f]: (a[f] || 0) + 1 }), {}), nat: nat.episodes.length }));
