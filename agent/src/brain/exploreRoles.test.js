// Control-27 diagnosis §5 C2 (2026-11-30): EXPLORE_ROLES=<list> limits programmed second-choice exploration to the listed
// roles (default unset = every acting role, as before). Real layer stack (STACK=three) + real model-layer readout, fake service.
// node agent/src/brain/exploreRoles.test.js
const { createLayerStack } = require('./layers');
const { createModelLayers } = require('./modelLayers');

let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function service(answers) {
  return async (_url, { body }) => { const b = JSON.parse(body); return { ok: true, json: async () => ({ probs: answers[b.view](b.acts), ms: 1, model: 'fake', patch: 'test' }) }; };
}
// Ranked: `first` at 0.6, `second` at 0.3, the rest share 0.1.
const rank = (first, second) => (acts) => { const i = acts.findIndex((t) => t.startsWith(first)); const j = acts.findIndex((t) => t.startsWith(second)); const rest = acts.length - 2; return acts.map((_, k) => (k === i ? 0.6 : k === j ? 0.3 : 0.1 / Math.max(1, rest))); };
const drives = { hunger: 10, fear: 0, curiosity: 50, dominant: () => 'curiosity' };
const day = (extra = {}) => ({
  ts: '2026-11-30T12:00:00.000Z', isDay: true, timeOfDay: 6000, health: 20, food: 15, position: { x: 0, y: 64, z: 0 },
  inventory: [{ name: 'oak_log', count: 2 }], inventoryFood: [], craftable: [], placeableMade: [],
  nearbyEntities: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [],
  affordances: { roof: false, skyOverhead: true, walls: 0, enclosed: false, canDigBelow: true, canDig: ['below', 'ahead'], canPlace: [], placeable: [] },
  ...extra,
});
async function run(flag, answers) {
  if (flag == null) delete process.env.EXPLORE_ROLES; else process.env.EXPLORE_ROLES = flag;
  // random() = 0: exploration always fires where it is allowed (explore 0.2 > 0)
  const ml = createModelLayers({ mode: 'on', explore: 0.2, gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service(answers), random: () => 0 });
  const decide = createLayerStack({ modelLayers: ml, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99 });
  decide(drives, day()); await sleep(20);
  const a = decide(drives, day());
  delete process.env.EXPLORE_ROLES;
  return a;
}

(async () => {
  // Survival top = "go looking for food" (seekFood), second = "dig down".
  const S = { survival: rank('go looking', 'dig down'), make: rank('nothing', 'turn a'), gather: rank('nothing', 'break the block') };
  let a = await run(undefined, S);
  ok('unset: Survival explores (second choice dig below), as before', a.layer === 'survival' && a.type === 'dig' && a.shadow.survival.explored === true, a);
  a = await run('gather', S);
  ok('EXPLORE_ROLES=gather: Survival acts on its own top (seekFood), not explored', a.layer === 'survival' && a.type === 'seekFood' && !a.shadow.survival.explored, a);
  a = await run('survival,gather,make', S);
  ok('EXPLORE_ROLES=all three: same as unset', a.layer === 'survival' && a.type === 'dig' && a.shadow.survival.explored === true, a);
  // Gather still explores under EXPLORE_ROLES=gather (Survival and Make choose "nothing" as their top and second... Survival top nothing).
  const G = { survival: rank('nothing', 'nothing'), make: rank('nothing', 'nothing'), gather: rank('break the block', 'nothing') };
  a = await run('gather', G);
  ok('EXPLORE_ROLES=gather: Gather still explores (its second choice "nothing" -> it yields)', a.shadow.gather && a.shadow.gather.explored === true && a.layer !== 'gather', a);
  a = await run(undefined, G);
  ok('unset: Gather explores the same way', a.shadow.gather && a.shadow.gather.explored === true && a.layer !== 'gather', a);
  // Make under EXPLORE_ROLES=gather: own top acts.
  const Mk = { survival: rank('nothing', 'nothing'), make: rank('turn a', 'nothing'), gather: rank('nothing', 'nothing') };
  a = await run('gather', Mk);
  ok('EXPLORE_ROLES=gather: Make acts on its own top (craft planks)', a.layer === 'make' && a.type === 'craft' && !a.shadow.make.explored, a);
  console.log(fail ? `${fail} FAILED` : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
