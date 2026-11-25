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
const eps = episodes({ ticks: [cases[1][1], ...later], questions: [Q], layer: 'make', stats, makeSignal: 'survival' });
try { assert.strictEqual(eps.length, 1); assert.strictEqual(eps[0].chose, 'place oak_planks'); console.log(`PASS episode keyed by the executed pick (${JSON.stringify(stats)})`); } catch (_) { fail += 1; console.log(`FAIL episode: ${JSON.stringify(eps.map((e) => e.chose))} ${JSON.stringify(stats)}`); }


// ---- v1.7 Creation outcome (creationOutcome), hand-checkable traces ----
const { creationOutcome } = require('./experience');
const T = (n, over = {}) => ({ ts: new Date(Date.parse('2026-11-25T08:55:00Z') + n * 1500).toISOString(), health: 20, food: 20, inv: null, ...over });
const seq = (len, f) => Array.from({ length: len }, (_, n) => T(n, f(n)));
const C = [
  // real trace 2026-11-25 08:55:15: "made a stick", planks 12 -> 10, sticks 0 -> 4; then a stick is used (4 -> 3) at tick 50
  ['crafted, used (stick consumed later)', seq(460, (n) => (n === 0 ? { inv: 'oak_log x1, oak_planks x12', result: { ok: true, did: 'made a stick' } } : { inv: n < 50 ? 'oak_planks x10, stick x4' : 'oak_planks x10, stick x3' })), 'craft stick', 'crafted, used', 1],
  ['crafted, kept unused for 10 min -> 0', seq(460, (n) => (n === 0 ? { inv: 'dirt x2', result: { ok: true, did: 'made a yellow dye' } } : { inv: 'dirt x2, yellow_dye x2' })), 'craft yellow_dye', 'crafted, kept unused', 0],
  ['failed act -> -1 (real: "the dirt was already there")', seq(460, (n) => (n === 0 ? { inv: 'stick x4, oak_slab x3', result: { ok: false, reason: 'the dirt was already there' } } : { inv: 'stick x4, oak_slab x3' })), 'place oak_slab', 'failed', -1],
  ['placed -> 0 (real: "set crafting table down ahead")', seq(460, (n) => (n === 0 ? { inv: 'crafting_table x1, dirt x1', result: { ok: true, did: 'set crafting table down ahead' } } : { inv: 'dirt x1' })), 'place table', 'placed', 0],
  ['crafted, then died before any use -> censored', seq(460, (n) => (n === 0 ? { inv: 'oak_planks x4', result: { ok: true, did: 'made a crafting table' } } : n < 100 ? { inv: 'crafting_table x1', health: n > 95 ? 3 : 20 } : { inv: null, health: 20 })), 'craft table', null, null],
  ['inventory loss by death is not "use"', seq(460, (n) => (n === 0 ? { inv: 'stick x0', result: { ok: true, did: 'made a stick' } } : n < 300 ? { inv: 'stick x4', health: n > 295 ? 2 : 20 } : { inv: null, health: 20 })), 'craft stick', null, null],
  ['made but count never rose -> -1', seq(460, (n) => (n === 0 ? { inv: 'oak_planks x4', result: { ok: true, did: 'made a oak button' } } : { inv: 'oak_planks x4' })), 'craft oak_button', 'crafted, nothing gained', -1],
  ['the log ends before 10 min -> censored', seq(100, (n) => (n === 0 ? { inv: 'oak_planks x4', result: { ok: true, did: 'made a stick' } } : { inv: 'stick x4' })), 'craft stick', null, null],
  ['nothing, quiet -> 0', seq(460, () => ({})), 'nothing', 'nothing', 0],
  ['nothing, death within 2 min -> -1', seq(460, (n) => ({ health: n === 30 ? 2 : 20 })), 'nothing', 'nothing, died soon', -1],
];
for (const [name, ticks, chose, cls, v] of C) {
  const got = creationOutcome(ticks, 0, chose, new Map());
  const ok = cls === null ? got === null : !!got && got.cls === cls && got.v === v;
  if (ok) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: got ${JSON.stringify(got)}`); }
}
// duplicate crafts: the third of the same item within 10 min without a use counts 0
{
  const recent = new Map(); const tk = seq(900, (n) => (n % 10 === 0 && n < 30 ? { inv: `stick x${n / 10 * 4}`, result: { ok: true, did: 'made a stick' } } : { inv: `stick x${Math.min(12, (Math.floor(n / 10) + 1) * 4)}` }));
  const r = [0, 10, 20].map((i) => creationOutcome(tk, i, 'craft stick', recent));
  if (r[2] && r[2].cls === 'repeat craft' && r[2].v === 0) console.log('PASS third repeat craft counts 0'); else { fail += 1; console.log(`FAIL repeat: ${JSON.stringify(r)}`); }
}

console.log(fail ? `${fail} FAILED` : 'ALL PASS');
process.exit(fail ? 1 : 0);
