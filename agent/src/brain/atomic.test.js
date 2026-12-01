// Model-directed loop (MINDBOT_ACTS=atomic, 2026-12-01): fixtures. Real layer stack + real model-layer read-out, fake model service.
//   node agent/src/brain/atomic.test.js
const path = require('path');
let fail = 0;
const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fresh = (atomic) => {
  for (const k of Object.keys(require.cache)) if (['brain', 'decision', 'actions', 'perception'].some((d) => k.includes(`${path.sep}${d}${path.sep}`))) delete require.cache[k];
  process.env.MINDBOT_CONTROL = 'model'; process.env.MINDBOT_BORDER = 'hard';
  if (atomic) process.env.MINDBOT_ACTS = 'atomic'; else delete process.env.MINDBOT_ACTS;
  delete process.env.SHELTER_OPTION; delete process.env.SURVIVAL_SAMPLE;
  return { layers: require('./layers'), ml: require('./modelLayers') };
};
let seen = [];
function service(answers) {
  return async (_url, { body }) => {
    const b = JSON.parse(body); seen.push(b);
    return { ok: true, json: async () => ({ probs: answers[b.view](b.acts), ms: 1, model: 'fake', patch: 'test' }) };
  };
}
const mass = (spec) => (acts) => {
  const got = acts.map((t) => { const s = spec.find(([pre]) => t.startsWith(pre)); return s ? s[1] : null; });
  const left = 1 - got.filter((x) => x != null).reduce((a, b) => a + b, 0); const n = got.filter((x) => x == null).length;
  return got.map((x) => (x == null ? left / n : x));
};
const NOTHING = 'nothing:';
const quiet = mass([[NOTHING, 0.9]]);
const drives = { hunger: 10, fear: 90, curiosity: 50, dominant: () => 'fear' };
const zombie = (d, x = d) => ({ name: 'zombie', hostile: true, distance: d, position: { x, y: 64, z: 0 } });
const base = (extra = {}) => ({
  ts: '2026-12-01T12:00:00.000Z', isDay: false, timeOfDay: 14000, health: 20, food: 20, position: { x: 0.5, y: 64, z: 0.5 }, borderDistance: 30,
  inventory: [{ name: 'dirt', count: 5 }], inventoryFood: [], craftable: [], placeableMade: [],
  nearbyEntities: [], nearbyItems: [], nearbyBlocks: [{ name: 'oak_log', distance: 6, position: { x: 0, y: 64, z: -6 } }], nearbyCrops: [],
  affordances: { roof: false, skyOverhead: true, walls: 0, enclosed: false, canDigBelow: true, canDig: ['below', 'ahead', 'left'], canPlace: ['above', 'ahead', 'left'], placeable: ['dirt'] },
  ...extra,
});
async function run(atomic, answers, o, o2 = null) {
  const { layers, ml } = fresh(atomic);
  const c = { t: 100000 }; const now = () => c.t;
  const modelLayers = ml.createModelLayers({ mode: 'on', gatherRule: true, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service(answers), random: () => 0.5, now });
  const decide = layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
  decide(drives, o); await sleep(20);
  return decide(drives, o2 || o);
}

(async () => {
  const { ml } = fresh(true);
  // 1. Menus: atomic acts only; no macro (dig in / look for food); walks in 4 compass directions; stay + nothing.
  const sv = ml.menuFor('survival', base({ nearbyEntities: [zombie(5)] })).map((m) => m.key);
  ok('survival menu has 4 compass walks', ['walk north', 'walk south', 'walk east', 'walk west'].every((k) => sv.includes(k)), sv);
  ok('survival menu has no macro (dig in / look for food)', !sv.includes('dig in') && !sv.includes('look for food'), sv);
  ok('survival menu offers attack on a hostile <= 6 and place above, climb, stay, nothing', ['attack', 'place above', 'climb', 'stay', 'nothing'].every((k) => sv.includes(k)), sv);
  const ga = ml.menuFor('gather', base()).map((m) => m.key);
  ok('gather menu: dig log + walks + nothing', ga.includes('dig log') && ga.includes('walk east') && ga[ga.length - 1] === 'nothing', ga);
  // 2. Compass facts: the zombie at +x is "to the east"; the log at -z is "to the north".
  const w = ml.compassWords(base({ nearbyEntities: [zombie(5)] }));
  ok('compass words: zombie to the east, wood to the north', /zombie 5 blocks to the east/.test(w) && /oak log 6 blocks to the north/.test(w), w);
  ok('bearingOf: south-west', ml.bearingOf({ position: { x: 0, z: 0 } }, { x: -3, z: 3 }) === 'south-west', null);

  // 3. Fear flee from 10 blocks is NOT a reflex in atomic: Survival's model choice acts (walk west, away from the zombie).
  const away = mass([['walk 4 blocks west', 0.7]]);
  seen = [];
  { const a = await run(true, { survivala: away, survival: away, gather: quiet, make: quiet }, base({ nearbyEntities: [zombie(7)], nearestHostile: zombie(7) }));
    ok('atomic: fear + zombie 7 -> Survival model walk west (model_argmax), no hand flee', a.layer === 'survival' && a.type === 'walk' && a.dir === 'west' && a.prov.cat === 'model_argmax', a);
    ok('atomic: question carries compass facts', seen.some((b) => /Hostile where: zombie 7 blocks to the east/.test(b.situation)), seen.map((b) => b.situation)); }
  { const a = await run(false, { survivala: away, survival: away, gather: quiet, make: quiet }, base({ nearbyEntities: [zombie(7)], nearestHostile: zombie(7) }));
    ok('non-atomic (unchanged): same state -> hand flee (hand_emergency)', a.layer === 'survive' && a.type === 'flee' && a.prov.cat === 'hand_emergency', a); }
  // 4. The emergency floor stays: hostile ON TOP (<= 3) at night while out -> hand flee, counted hand_emergency.
  { const a = await run(true, { survival: away, gather: quiet, make: quiet }, base({ nearbyEntities: [zombie(2)], nearestHostile: zombie(2) }));
    ok('atomic: zombie at 2 at night -> emergency flee kept (hand_emergency)', a.layer === 'survive' && a.type === 'flee' && a.prov.cat === 'hand_emergency', a); }
  // 5. Everyone says nothing -> idle, logged idle_no_model_act / all_nothing (never a hand wander policy).
  { const a = await run(true, { survival: quiet, gather: quiet, make: quiet }, base({ isDay: true, timeOfDay: 6000 }));
    ok('atomic: all roles nothing -> idle, idle_no_model_act / all_nothing', a.type === 'idle' && a.prov.cat === 'idle_no_model_act' && a.prov.reason === 'all_nothing', a.prov); }
  // 6. Gather acts by its own model when Survival yields; no day/no-hostile hand gate in atomic.
  const lg = mass([['break the oak log', 0.8]]);
  { const a = await run(true, { survival: quiet, gather: lg, make: quiet }, base({ nearbyEntities: [zombie(7)] }));
    ok('atomic: Survival nothing, Gather model breaks the log at night near a zombie (no hand gate)', a.layer === 'gather' && a.type === 'dig' && a.prov.cat === 'model_argmax', a); }
  // 7. No answer yet (service not asked) -> idle with reason none, never a hand proposal.
  { const { layers } = fresh(true); const decide = layers.createLayerStack({ modelLayers: null, stack: 'three', learnedMode: 'off', experimentChance: 0 });
    const a = decide(drives, base({ isDay: true, timeOfDay: 6000 }));
    ok('atomic without model layers: no hand policy acts (idle)', a.type === 'idle', a); }
  // 8. keyOf for the new acts (refusal set-aside keys).
  { const { layers } = fresh(true);
    ok('keyOf walk / attack', layers.keyOf({ type: 'walk', dir: 'north' }) === 'walk north' && layers.keyOf({ type: 'swingAt', hostile: true }) === 'attack', null); }
  console.log(fail ? `${fail} FAILED` : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
