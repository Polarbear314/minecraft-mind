// Plan v1.5: which of Make's menu keys did the body actually do? (learn/experience.js executedKey)
// node agent/src/learn/experience.test.js  -> prints PASS/FAIL per case, exit 1 on any failure.
const assert = require('assert');
const { executedKey, episodes } = require('./experience');
const { keyOf } = require('../brain/layers');

const ACT = ['make'];
const q = (ts, keys, probs) => ({ ts, layer: 'make', keys, probs, acts: keys });
const tick = (ts, action, extra = {}) => ({ ts, action, pos: { x: 0, y: 64, z: 0 }, health: 20, food: 20, isDay: true, tod: 1000, ...extra });
const Q = q('2026-11-25T10:00:00.000Z', ['place table', 'craft oak_button', 'place oak_planks', 'nothing'], { 'place table': 0.5, 'craft oak_button': 0.3, 'place oak_planks': 0.15, nothing: 0.05 });
const sh = (pick, more = {}) => ({ make: { pick, p: 0.5, q: Q.ts, ...more } });

const cases = [
  ['recipe target: craft oak_button', tick('2026-11-25T10:00:01.000Z', { type: 'craft', layer: 'make', learned: 'make', shadow: sh('craft oak_button') }), Q, 'craft oak_button'],
  ['placement target: place oak_planks (keyOf would say "place ahead")', tick('2026-11-25T10:00:01.000Z', { type: 'place', at: 'ahead', layer: 'make', learned: 'make', shadow: sh('place oak_planks') }), Q, 'place oak_planks'],
  ['place table', tick('2026-11-25T10:00:01.000Z', { type: 'place', at: 'ahead', layer: 'make', learned: 'make', shadow: sh('place table') }), Q, 'place table'],
  ['overridden proposal: Make picked, Survival acted -> nothing', tick('2026-11-25T10:00:01.000Z', { type: 'seekFood', layer: 'survival', shadow: sh('craft oak_button') }), Q, 'nothing'],
  ['Make acted but its pick was nothing -> not a try', tick('2026-11-25T10:00:01.000Z', { type: 'craft', layer: 'make', learned: 'make', shadow: sh('nothing') }), Q, null],
  ['stale question (> 60 s old) -> not a try', tick('2026-11-25T10:02:00.000Z', { type: 'craft', layer: 'make', learned: 'make', shadow: sh('craft oak_button') }), Q, null],
  ['missing question -> not a try', tick('2026-11-25T10:00:01.000Z', { type: 'craft', layer: 'make', learned: 'make', shadow: sh('craft oak_button') }), null, null],
  ['executed type differs from the pick (place vs craft) -> not a try', tick('2026-11-25T10:00:01.000Z', { type: 'place', at: 'ahead', layer: 'make', learned: 'make', shadow: sh('craft oak_button') }), Q, null],
  ['explored: the second choice was executed', tick('2026-11-25T10:00:01.000Z', { type: 'craft', layer: 'make', learned: 'make', shadow: sh('place table', { explored: true }) }), Q, 'craft oak_button'],
  ['failed motor act stays a try (outcome judged later)', tick('2026-11-25T10:00:01.000Z', { type: 'place', at: 'ahead', layer: 'make', learned: 'make', shadow: sh('place oak_planks') }, { result: { ok: false, reason: 'the dirt was already there' } }), Q, 'place oak_planks'],
  ['hand-written Make act keeps keyOf (unchanged)', tick('2026-11-25T10:00:01.000Z', { type: 'place', at: 'ahead', item: 'crafting_table', layer: 'make', shadow: sh('craft oak_button') }), Q, 'place table'],
];

let fail = 0;
for (const [name, t, qq, want] of cases) {
  const got = executedKey(t, 'make', qq, keyOf, ACT);
  try { assert.strictEqual(got.key, want); console.log(`PASS ${name} (${got.why})`); } catch (_) { fail += 1; console.log(`FAIL ${name}: got ${got.key} (${got.why}), want ${want}`); }
}
const failed = executedKey(cases[9][1], 'make', Q, keyOf, ACT);
try { assert.ok(/failed/.test(failed.why)); console.log('PASS failed act is reported as failed'); } catch (_) { fail += 1; console.log('FAIL failed act not reported'); }

// Survival is unchanged: keyOf as before.
const s = executedKey(tick('2026-11-25T10:00:01.000Z', { type: 'place', at: 'ahead', layer: 'survival', shadow: {} }), 'survival', null, keyOf, ['shelter', 'forage', 'survival']);
try { assert.strictEqual(s.key, 'place ahead'); console.log('PASS survival keeps keyOf'); } catch (_) { fail += 1; console.log(`FAIL survival changed: ${s.key}`); }

// End to end: a Make try becomes an episode with its own key (enough later ticks for the value function).
const later = Array.from({ length: 400 }, (_, i) => tick(new Date(Date.parse('2026-11-25T10:00:02.000Z') + i * 1500).toISOString(), { type: 'idle', layer: 'wander' }));
const stats = {};
const eps = episodes({ ticks: [cases[1][1], ...later], questions: [Q], layer: 'make', stats });
try { assert.strictEqual(eps.length, 1); assert.strictEqual(eps[0].chose, 'place oak_planks'); console.log(`PASS episode keyed by the executed pick (${JSON.stringify(stats)})`); } catch (_) { fail += 1; console.log(`FAIL episode: ${JSON.stringify(eps.map((e) => e.chose))} ${JSON.stringify(stats)}`); }

console.log(fail ? `${fail} FAILED` : 'ALL PASS');
process.exit(fail ? 1 : 0);
