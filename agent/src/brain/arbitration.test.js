// Plan v1.16 audit (3): characterisation tests of how the three model roles share the body (STACK=three).
// They pin the CURRENT semantics with the real layer stack and the real model-layer readout (fake model service);
// they change nothing. node agent/src/brain/arbitration.test.js
const { createLayerStack } = require('./layers');
const { createModelLayers } = require('./modelLayers');

let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A fake service: answers(view, acts) -> probabilities in the order shown.
function service(answers) {
  return async (_url, { body }) => {
    const b = JSON.parse(body);
    const probs = answers[b.view](b.acts);
    return { ok: true, json: async () => ({ probs, ms: 1, model: 'fake', patch: 'test' }) };
  };
}
// Put probability mass on the shown act whose text starts with `want` (the rest share `rest`).
const prefer = (want, p = 0.9) => (acts) => { const i = acts.findIndex((t) => t.startsWith(want)); return acts.map((_, j) => (j === i ? p : (1 - p) / (acts.length - 1))); };
const flat = (acts) => acts.map(() => 1 / acts.length);

const drives = { hunger: 10, fear: 0, curiosity: 50, dominant: () => 'curiosity' };
const day = (extra = {}) => ({
  ts: '2026-11-26T12:00:00.000Z', isDay: true, timeOfDay: 6000, health: 20, food: 20, position: { x: 0, y: 40, z: 0 },
  inventory: [{ name: 'oak_log', count: 2 }], inventoryFood: [], craftable: [], placeableMade: [],
  nearbyEntities: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [],
  affordances: { roof: false, skyOverhead: false, walls: 2, enclosed: false, canDigBelow: true, canDig: ['below', 'ahead'], canPlace: [], placeable: [] },
  ...extra,
});

async function run(answers, o, { random = Math.random, o2 = null, every = { make: 1, gather: 1, survival: 1 }, modes = {} } = {}) {
  const modelLayers = createModelLayers({ mode: 'on', modes, explore: 0, gatherRule: false, every, fetchImpl: service(answers), random });
  const decide = createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99 });
  decide(drives, o); // asks every role (fire and forget)
  await sleep(20);
  return decide(drives, o2 || o); // acts on the standing answers
}

(async () => {
  // 1. Survival's "nothing" releases the body: Make's sure answer acts.
  let a = await run({ survival: prefer('nothing'), make: prefer('turn a'), gather: prefer('nothing') }, day());
  ok('Survival "nothing" -> Make acts (craft planks)', a.layer === 'make' && a.type === 'craft' && a.item === 'oak_planks', a);

  // 2. Survival acting inhibits Make, however sure Make is (Brooks wire), and outranks Gather.
  a = await run({ survival: prefer('go looking'), make: prefer('turn a'), gather: prefer('break the block') }, day());
  ok('Survival acts -> Make and Gather lose (layer survival, seekFood)', a.layer === 'survival' && a.type === 'seekFood' && a.voices[0] === 'survival' && a.voices.includes('gather') && !a.voices.includes('make'), a);

  // 3. "stay" is an act, not a release: it holds the body (idle) and inhibits Make.
  a = await run({ survival: prefer('stay where'), make: prefer('turn a'), gather: prefer('nothing') }, day({ isDay: false, timeOfDay: 14000 }));
  ok('Survival "stay" holds the body idle and Make does not act', a.layer === 'survival' && a.type === 'idle' && !a.voices.includes('make'), a);

  // 4. Unsure Survival (top < 0.35) releases like "nothing".
  a = await run({ survival: flat, make: prefer('turn a'), gather: prefer('nothing') }, day());
  ok('Survival unsure (flat over 4) -> Make acts', a.layer === 'make', a);

  // 5. Survival and Make quiet -> Gather acts.
  a = await run({ survival: prefer('nothing'), make: prefer('nothing'), gather: prefer('break the block') }, day());
  ok('Survival and Make "nothing" -> Gather digs ahead', a.layer === 'gather' && a.type === 'dig' && a.at === 'ahead', a);

  // 6. All quiet -> the hand-written Wander has the body (not a model).
  a = await run({ survival: prefer('nothing'), make: prefer('nothing'), gather: prefer('nothing') }, day());
  ok('All three "nothing" -> hand-written Wander acts', a.layer === 'wander' && !a.learned, a);

  // 7. Make's pick is re-read against the current menu: the log is gone -> Make is quiet.
  a = await run({ survival: prefer('nothing'), make: prefer('turn a'), gather: prefer('nothing') }, day(), { o2: day({ inventory: [] }), every: { make: 5, gather: 1, survival: 1 } });
  ok('Make pick no longer feasible -> Make quiet, not executed', a.layer !== 'make' && a.shadow.make.gone === true, a);

  // 8. Readout tie (CURRENT behaviour, recorded as an audit finding): a position-driven model picks whatever is shown
  //    first; two shuffled passes average to 0.5/0.5 and the tie goes to the act listed first on the menu, never "nothing".
  //    (Survival and Gather off here so the shuffle draws are Make's alone.)
  const seq = [0.9, 0.1]; let i = 0; // pass 1 keeps the menu order, pass 2 swaps the two options
  const firstShown = (acts) => acts.map((_, j) => (j === 0 ? 1 : 0));
  a = await run({ survival: prefer('nothing'), make: firstShown, gather: prefer('nothing') }, day(), { random: () => seq[i++ % 2], modes: { survival: 'off', gather: 'off' } });
  ok('position-driven Make: 0.5/0.5 tie resolves to the menu-first act (craft planks) and it acts', a.layer === 'make' && a.shadow.make.p === 0.5 && a.shadow.make.pick === 'craft planks', a.shadow);

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exit(fail ? 1 : 0);
})();
