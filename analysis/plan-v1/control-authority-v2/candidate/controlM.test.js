// Control-authority v2 (2026-11-29): fixtures for the model-heavy controller candidate M (MINDBOT_CONTROL=model)
// against the border-fixed hybrid H (flag unset). Real layer stack + real model-layer readout, fake model service.
// Written RED first: they pin the routing/exploration/provenance defects before the correction.
//   NODE_PATH=<main>/agent/node_modules node agent/src/brain/controlM.test.js
const path = require('path');
let fail = 0;
const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fresh = (control) => {
  for (const k of Object.keys(require.cache)) if (['brain', 'decision', 'actions', 'perception'].some((d) => k.includes(`${path.sep}${d}${path.sep}`))) delete require.cache[k];
  if (control == null) delete process.env.MINDBOT_CONTROL; else process.env.MINDBOT_CONTROL = control;
  process.env.MINDBOT_BORDER = 'hard';
  return { layers: require('./layers'), ml: require('./modelLayers') };
};
const CATS = new Set(['model_argmax', 'model_valid_argmax', 'model_sample', 'explored', 'tie', 'hand_emergency', 'hand_survive', 'hand_wander_fallback', 'hand_other', 'unknown']);

// fake service: answers[view](acts) -> probabilities in the shown order; a view missing -> the call throws
function service(answers) {
  return async (_url, { body }) => {
    const b = JSON.parse(body);
    if (!answers[b.view]) throw new Error('down');
    return { ok: true, json: async () => ({ probs: answers[b.view](b.acts), ms: 1, model: 'fake', patch: 'test' }) };
  };
}
// mass by text prefix: spec = [[prefix, p], ...]; the rest share what is left equally
const mass = (spec) => (acts) => {
  const got = acts.map((t) => { const s = spec.find(([pre]) => t.startsWith(pre)); return s ? s[1] : null; });
  const left = 1 - got.filter((x) => x != null).reduce((a, b) => a + b, 0); const n = got.filter((x) => x == null).length;
  return got.map((x) => (x == null ? left / n : x));
};
const NOTHING = 'nothing:';
const quiet = mass([[NOTHING, 0.9]]);
const drives = { hunger: 10, fear: 0, curiosity: 50, dominant: () => 'curiosity' };
const day = (extra = {}) => ({
  ts: '2026-11-29T12:00:00.000Z', isDay: true, timeOfDay: 6000, health: 20, food: 20, position: { x: 0, y: 64, z: 0 }, borderDistance: 30,
  inventory: [], inventoryFood: [], craftable: [], placeableMade: [],
  nearbyEntities: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [],
  affordances: { roof: false, skyOverhead: true, walls: 0, enclosed: false, canDigBelow: true, canDig: ['below'], canPlace: [], placeable: [] },
  ...extra,
});
const cow = { name: 'cow', distance: 5, position: { x: 5, y: 64, z: 0 } };

async function run(control, answers, o, { explore = 0, random = () => 0.99, o2 = null, clock = null, extraDecides = 0 } = {}) {
  const { layers, ml } = fresh(control);
  const c = clock || { t: 100000 }; const now = () => c.t; // start > 30 s after 'down'=0, so the layers ask
  const modelLayers = ml.createModelLayers({ mode: 'on', explore, gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service(answers), random, now });
  const decide = layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
  decide(drives, o); await sleep(20);
  if (c.after) c.t += c.after;
  const acts = [decide(drives, o2 || o)];
  for (let i = 0; i < extraDecides; i++) acts.push(decide(drives, o2 || o));
  return extraDecides ? acts : acts[0];
}
const ans = (sv, ga = quiet, mk = quiet) => ({ survival: sv, gather: ga, make: mk });

(async () => {
  // 1. SURE gate: a model argmax below 0.35 is pre-empted by hand-written wander in H; M hands the tick to the model.
  const low = mass([['go looking for food', 0.34], ['dig down', 0.33], [NOTHING, 0.33]]); // argmax 'look for food' at 0.34 < SURE
  { const a = await run(null, ans(low), day()); ok('H: argmax p=0.34 (< SURE) -> hand wander acts (characterises the defect)', a.layer === 'wander', a);
    ok('H: that wander tick is logged hand_wander_fallback / reason lowp', a.prov && a.prov.cat === 'hand_wander_fallback' && a.prov.reason === 'lowp', a.prov); }
  { const a = await run('model', ans(low), day()); ok('M: argmax p=0.34 -> Survival executes its own argmax (seekFood), model_argmax', a.layer === 'survival' && a.type === 'seekFood' && a.prov && a.prov.cat === 'model_argmax', a); }

  // 2. programmed exploration: second choice 'nothing' hands the tick to wander in H; second real choice is 'explored'.
  const sure = mass([['go looking for food', 0.7], [NOTHING, 0.2]]);
  { const a = await run(null, ans(sure), day(), { explore: 0.2, random: () => 0.1 });
    ok('H: explored second choice = nothing -> wander, hand_wander_fallback / explored_nothing', a.layer === 'wander' && a.prov && a.prov.cat === 'hand_wander_fallback' && a.prov.reason === 'explored_nothing', a); }
  { const a = await run('model', ans(sure), day(), { explore: 0.2, random: () => 0.1 });
    ok('M: programmed exploration OFF -> argmax seekFood, model_argmax, never explored', a.type === 'seekFood' && a.prov && a.prov.cat === 'model_argmax' && !(a.shadow.survival.explored), a); }
  const sure2 = mass([['go looking for food', 0.6], ['dig down', 0.3]]);
  { const a = await run(null, ans(sure2), day(), { explore: 0.2, random: () => 0.1 });
    ok('H: explored to a real second choice (dig below) -> executed but category explored, not model', a.type === 'dig' && a.prov && a.prov.cat === 'explored', a); }

  // 3. stale menu ('gone'): the argmax was 'hunt the cow' but the cow left; H -> wander; M -> argmax over the current valid menu
  const hunt = mass([['hunt the cow', 0.6], ['go looking for food', 0.25]]);
  { const a = await run(null, ans(hunt), day({ nearbyEntities: [cow] }), { o2: day() });
    ok('H: gone argmax -> wander, hand_wander_fallback / gone', a.layer === 'wander' && a.prov && a.prov.reason === 'gone', a); }
  { const a = await run('model', ans(hunt), day({ nearbyEntities: [cow] }), { o2: day() });
    ok('M: gone argmax -> its highest-ranked option still on the current menu (seekFood), model_valid_argmax', a.type === 'seekFood' && a.layer === 'survival' && a.prov && a.prov.cat === 'model_valid_argmax' && a.prov.argmax === 'hunt', a); }

  // 4. exact tie at the top (menu order breaks it): executed, but never a model preference
  const tie = mass([['go looking for food', 0.4], ['dig down', 0.4]]);
  for (const c of [null, 'model']) { const a = await run(c, ans(tie), day()); ok(`${c || 'H'}: exact top tie -> category tie (not model)`, a.prov && a.prov.cat === 'tie', a.prov); }

  // 5. forced fallback: service down, no answer at all -> wander, reason none (both arms)
  for (const c of [null, 'model']) { const a = await run(c, {}, day()); ok(`${c || 'H'}: no model answer -> wander, hand_wander_fallback / none`, a.layer === 'wander' && a.prov && a.prov.cat === 'hand_wander_fallback' && a.prov.reason === 'none', a.prov); }

  // 6. stale answer (older than FRESH_MS 15 s) is not used -> wander, reason stale
  for (const c of [null, 'model']) { const a = await run(c, ans(sure), day(), { clock: { t: 100000, after: 16000 } }); ok(`${c || 'H'}: answer 16 s old -> not used, wander / stale`, a.layer === 'wander' && a.prov && a.prov.reason === 'stale', a.prov); }

  // 7. every role says nothing -> wander still acts in M too (it is the model yielding, logged as hand)
  for (const c of [null, 'model']) { const a = await run(c, ans(quiet), day()); ok(`${c || 'H'}: all roles nothing -> wander, hand_wander_fallback / all_nothing`, a.layer === 'wander' && a.prov && a.prov.reason === 'all_nothing', a.prov); }

  // 8. real emergencies unchanged: at the border edge (hard: <= 1 block) returnInside pre-empts the model in M
  { const a = await run('model', ans(sure), day({ borderDistance: 0.5 })); ok('M: border 0.5 -> returnInside pre-empts the model, hand_emergency', a.type === 'returnInside' && a.prov && a.prov.cat === 'hand_emergency', a); }
  { const a = await run('model', ans(sure), day({ borderDistance: 3 })); ok('M: border 3 (safe interior, hard) -> model acts', a.layer === 'survival' && a.prov && a.prov.cat === 'model_argmax', a); }

  // 9. fresh vs reused cached answer, and raw proposed/pre-empted acts
  { const [a1, a2] = await run('model', ans(sure), day(), { extraDecides: 1 });
    ok('M: first use of an answer is fresh, the next reuse is not (uses 2, same q)', a1.prov && a1.prov.fresh === true && a2.prov && a2.prov.fresh === false && a2.prov.uses === 2 && a1.prov.q === a2.prov.q, [a1.prov, a2.prov]);
    ok('M: raw proposals kept (wander proposal pre-empted, survival executed)', a1.prov && a1.prov.proposed && a1.prov.proposed.wander && a1.prov.preempted.includes('wander'), a1.prov); }

  // 10. every act carries a category from the closed set, consistent with the raw fields
  { const all = [];
    for (const c of [null, 'model']) for (const [an, o, opt] of [[ans(low), day(), {}], [ans(sure), day(), { explore: 0.2, random: () => 0.1 }], [ans(sure2), day(), { explore: 0.2, random: () => 0.1 }], [ans(hunt), day({ nearbyEntities: [cow] }), { o2: day() }], [{}, day(), {}]]) all.push(await run(c, an, o, opt));
    const bad = all.filter((a) => !a.prov || !CATS.has(a.prov.cat) || (a.prov.cat.startsWith('model') && !a.learned) || (a.learned && a.shadow && a.shadow[a.learned] && a.shadow[a.learned].explored && a.prov.cat !== 'explored'));
    ok('provenance: closed category set; model_* only on learned acts; explored never model', bad.length === 0, bad.map((a) => [a.type, a.layer, a.prov])); }

  // 11. M is behaviour-identical to H when the model is sure, fresh and on-menu (no hidden change)
  { const h = await run(null, ans(sure), day()); const m = await run('model', ans(sure), day());
    ok('H and M agree when the argmax is sure, fresh and valid', h.type === m.type && h.layer === m.layer && h.prov && m.prov && h.prov.cat === m.prov.cat, [h.type, m.type]); }

  // 12. provenance label: Make inhibited (urgent hunger) but answering "nothing" -> the reason is all_nothing, not inhibited
  { const { layers, ml } = fresh('model'); const c = { t: 100000 }; const now = () => c.t;
    const mlx = ml.createModelLayers({ mode: 'on', explore: 0, gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service(ans(quiet)), random: () => 0.99, now });
    const d = layers.createLayerStack({ modelLayers: mlx, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
    const hungry = { ...drives, hunger: 95 }; const o = day({ inventory: [{ name: 'oak_log', count: 2 }] });
    d(hungry, o); await sleep(20); const a = d(hungry, o);
    ok('M: make inhibited but its answer is nothing -> wander reason all_nothing (label fix)', a.layer === 'wander' && a.prov.reason === 'all_nothing', a.prov && [a.prov.reason, a.prov.roles.make]); }

  delete process.env.MINDBOT_CONTROL; delete process.env.MINDBOT_BORDER;
  console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
})();
