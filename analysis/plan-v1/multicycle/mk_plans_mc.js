// MC: seed registry (splits.json) and plan TEMPLATES (arms are filled at run time by run_mc.js from lineage tags; nothing else changes).
// Deterministic; run once before the freeze.   node mk_plans_mc.js
// New scen.js seed prefixes only (FALL used feas*, c**, t**, u**, k**): m<k>a** collection, e<k>{a,u,k}** cycle eval, z{a,u,k}** confirmation.
const fs = require('fs'); const path = require('path');
const pad = (n) => String(n).padStart(2, '0');
const seq = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${p}${pad(a + i)}`);
const seqF = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(p + a + i));
const splits = {
  note: 'Independent scenario seeds/worlds; never reused across roles or cycles. Strings are scen.js seeds (family-prefixed streams).',
  fallBuffer: { note: "FALL's F1 collection (consumed by fa1); reused only as accumulated own experience of F1", train: seq('c', 1, 52), dev: seq('c', 53, 64) },
  cycles: {}, confirm: { A: seq('za', 1, 10), U: seq('zu', 1, 10), C: seq('zk', 1, 4) },
  arena: { c1: 6898, c2: 7919, c3: 9393, finalVsF1: 4297 },
  natural: seqF(1204900, 1, 10),
};
for (const k of [1, 2, 3]) splits.cycles[k] = { collect: { family: 'A', train: seq(`m${k}a`, 1, 52), dev: seq(`m${k}a`, 53, 64) }, eval: { A: seq(`e${k}a`, 1, 10), U: seq(`e${k}u`, 1, 10), C: seq(`e${k}k`, 1, 4) } };
fs.writeFileSync(path.join(__dirname, 'splits.json'), JSON.stringify(splits, null, 1));
fs.mkdirSync(path.join(__dirname, 'plans'), { recursive: true });
const pairs = (S, name, split, note) => {
  const q = { A: [...S.A], U: [...S.U], C: [...S.C] }; const order = []; const pat = ['A', 'U', 'U', 'C', 'A', 'U', 'A', 'U', 'A', 'U', 'A', 'C'];
  for (let k = 0; order.length < 24; k++) { const f = pat[k % pat.length]; if (q[f].length) order.push([f, q[f].shift()]); else { const g = ['A', 'U', 'C'].find((x) => q[x].length); if (!g) break; order.push([g, q[g].shift()]); } }
  return { name, split, needFrozen: 'FROZEN.json', sample: false, note, episodes: order.flatMap(([f, s], i) => (i % 2 === 0 ? ['P', 'D'] : ['D', 'P']).map((a) => ({ id: `${name}-${f}-${s}-${a}`, family: f, seed: s, arm: a }))) };
};
const out = {};
for (const k of [1, 2, 3]) {
  const C = splits.cycles[k];
  out[`col${k}`] = { name: `col${k}`, split: 'collect', needFrozen: 'FROZEN.json', sample: true, note: `cycle ${k} own-experience collection by parent P${k} (family A, own-distribution sampling); train 01-52, dev 53-64`, episodes: [...C.collect.train, ...C.collect.dev].map((s) => ({ id: `col${k}-A-${s}-P`, family: 'A', seed: s, arm: 'P' })) };
  out[`eval${k}`] = pairs(C.eval, `eval${k}`, 'eval', `cycle ${k}: descendant D=mc${k} vs its parent P; 24 matched pairs (A 10 in-family new seeds, U 10 unseen family, C 4 safe controls), argmax both arms`);
}
out.confirm = pairs(splits.confirm, 'confirm', 'confirm', 'final confirmation: final descendant (D) vs ORIGINAL F1 (P); 24 matched pairs, independent new seeds, argmax');
out.nat = { name: 'nat', split: 'natural', needFrozen: 'FROZEN.json', note: 'natural fresh worlds 1204901-910, F1 (F) vs final descendant (C = MC_FINAL), 15000 game ticks from dusk', episodes: splits.natural.flatMap((s, k) => (k % 2 === 0 ? ['F', 'C'] : ['C', 'F']).map((a) => ({ id: `nat-${s}-${a}`, seed: s, arm: a }))) };
for (const [n, p] of Object.entries(out)) fs.writeFileSync(path.join(__dirname, 'plans', `${n}.json`), JSON.stringify(p, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(out).map(([n, p]) => [n, p.episodes.length]))));
