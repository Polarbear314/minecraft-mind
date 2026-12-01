// Whole-creature survival increment (analysis/plan-v1/whole-survival-ten-skills/DESIGN.md): fixtures for SHELTER_OPTION=digin
// (a model-chosen, held shelter option) and SURVIVAL_SAMPLE=on (own-distribution sampling, collection only).
// Real layer stack + real model-layer readout, fake model service.   node agent/src/brain/digIn.test.js
const path = require('path');
let fail = 0;
const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fresh = (env) => {
  for (const k of Object.keys(require.cache)) if (['brain', 'decision', 'actions', 'perception'].some((d) => k.includes(`${path.sep}${d}${path.sep}`))) delete require.cache[k];
  for (const k of ['MINDBOT_CONTROL', 'SHELTER_OPTION', 'SURVIVAL_SAMPLE']) { if (env[k] == null) delete process.env[k]; else process.env[k] = env[k]; }
  return { layers: require('./layers'), ml: require('./modelLayers') };
};
function service(answers) {
  return async (_url, { body }) => { const b = JSON.parse(body); return { ok: true, json: async () => ({ probs: answers[b.view](b.acts), ms: 1, model: 'fake', patch: 'test' }) }; };
}
const mass = (spec) => (acts) => {
  const got = acts.map((t) => { const s = spec.find(([pre]) => t.startsWith(pre)); return s ? s[1] : null; });
  const left = 1 - got.filter((x) => x != null).reduce((a, b) => a + b, 0); const n = got.filter((x) => x == null).length;
  return got.map((x) => (x == null ? left / Math.max(1, n) : x));
};
const quiet = mass([['nothing:', 0.95]]);
const drives = { hunger: 10, fear: 0, curiosity: 50, dominant: () => 'curiosity' };
const dusk = (extra = {}, aff = {}) => ({
  ts: '2026-12-01T12:00:00.000Z', isDay: false, timeOfDay: 13500, health: 20, food: 20, position: { x: 0.5, y: 64, z: 0.5 }, borderDistance: 30,
  inventory: [], inventoryFood: [], craftable: [], placeableMade: [], nearbyEntities: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [],
  affordances: { roof: false, skyOverhead: true, walls: 0, enclosed: false, canDigBelow: true, canDig: ['below'], canPlace: [], placeable: [], ...aff },
  ...extra,
});
const DIGIN = 'dig in for the night';
const ans = (sv) => ({ survivala: sv, survival: sv, gathera: quiet, gather: quiet, makea: quiet, make: quiet });

async function stack(env, sv, { random = () => 0.99 } = {}) {
  const { layers, ml } = fresh(env);
  const c = { t: 100000 }; const now = () => c.t;
  const modelLayers = ml.createModelLayers({ mode: 'on', gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service(ans(sv)), random, now });
  const decide = layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
  return { decide, c, layers, ml };
}

(async () => {
  // 1. Flags off: the menu is unchanged (no "dig in"); flag on: offered only in the evening, not enclosed, can dig below.
  { const { ml } = fresh({}); const m = ml.menuFor('survival', dusk()).map((x) => x.key); ok('off: no dig in on the menu', !m.includes('dig in'), m); }
  { const { ml } = fresh({ SHELTER_OPTION: 'digin' });
    ok('on: dusk, open, can dig -> dig in offered', ml.menuFor('survival', dusk()).some((x) => x.key === 'dig in' && x.text.startsWith(DIGIN)), null);
    ok('on: by day -> not offered', !ml.menuFor('survival', dusk({ isDay: true, timeOfDay: 6000 })).some((x) => x.key === 'dig in'), null);
    ok('on: enclosed -> not offered', !ml.menuFor('survival', dusk({}, { enclosed: true, roof: true, walls: 4 })).some((x) => x.key === 'dig in'), null);
    ok('on: cannot dig below -> not offered', !ml.menuFor('survival', dusk({}, { canDigBelow: false })).some((x) => x.key === 'dig in'), null);
    ok('on: other layers never offer it', !ml.menuFor('gather', dusk()).some((x) => x.key === 'dig in') && !ml.menuFor('make', dusk()).some((x) => x.key === 'dig in'), null); }

  // 2. digInStep (pure): dig, dig, roof, side, release reasons.
  { const { layers } = fresh({ SHELTER_OPTION: 'digin' }); const S = layers.digInStep; const h = { startY: 64, since: 0, steps: 0 };
    ok('step: depth 0 -> dig below', S(dusk(), h, 1000).type === 'dig' && S(dusk(), h, 1000).at === 'below', S(dusk(), h, 1000));
    ok('step: depth 1 -> dig below', S(dusk({ position: { x: 0.5, y: 63, z: 0.5 } }), h, 1000).at === 'below', null);
    ok('step: depth 2, roof cell unsupported (no above in canPlace) -> dig below', S(dusk({ position: { x: 0.5, y: 62, z: 0.5 } }, { walls: 4, canPlace: ['ahead'], placeable: ['dirt'] }), h, 1000).at === 'below', null);
    ok('step: depth 2, 4 walls and the roof can be set -> seal now', S(dusk({ position: { x: 0.5, y: 62, z: 0.5 } }, { walls: 4, canPlace: ['above'], placeable: ['dirt'] }), h, 1000).at === 'above', null);
    ok('step: sugar cane is never used to seal (only solid blocks)', S(dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { walls: 4, canPlace: ['above'], placeable: ['sugar_cane'] }), h, 1000).release === 'no_roof_block', null);
    ok('step: closed shaft, nothing solid carried -> release at once, no deeper digging', S(dusk({ position: { x: 0.5, y: 64, z: 0.5 } }, { walls: 4, canPlace: [], placeable: [] }), h, 1000).release === 'no_roof_block', null);
    ok('step: sugar cane + dirt -> roof with dirt', S(dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { walls: 4, canPlace: ['above'], placeable: ['sugar_cane', 'dirt'] }), h, 1000).item === 'dirt', null);
    ok('step: depth 3, only sand -> release no_roof_block (never a falling block overhead)', S(dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { walls: 4, canPlace: ['above'], placeable: ['sand'] }), h, 1000).release === 'no_roof_block', null);
    ok('step: depth 3, sand + dirt -> roof with dirt', S(dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { walls: 4, canPlace: ['above'], placeable: ['sand', 'dirt'] }), h, 1000).item === 'dirt', null);
    const deep = dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { walls: 4, canPlace: ['above'], placeable: ['dirt'] });
    ok('step: depth 3, blocks -> place above', S(deep, h, 1000).type === 'place' && S(deep, h, 1000).at === 'above', S(deep, h, 1000));
    const roofed = dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { roof: true, walls: 3, canPlace: ['left'], placeable: ['dirt'] });
    ok('step: roofed, 3 walls -> place open side', S(roofed, h, 1000).at === 'left', S(roofed, h, 1000));
    ok('step: enclosed -> release sealed', S(dusk({}, { enclosed: true, roof: true, walls: 4 }), h, 1000).release === 'sealed', null);
    ok('step: day -> release day', S(dusk({ isDay: true, timeOfDay: 2000 }), h, 1000).release === 'day', null);
    ok('step: > 30 s -> release timeout', S(dusk(), h, 31001).release === 'timeout', null);
    ok('step: depth 3, no blocks -> release no_roof_block', S(dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { walls: 4, canPlace: ['above'] }), h, 1000).release === 'no_roof_block', null);
    ok('step: body went up -> release moved_up', S(dusk({ position: { x: 0.5, y: 65, z: 0.5 } }), h, 1000).release === 'moved_up', null); }

  // 3. Whole stack under M: model chooses dig in -> this tick is the MODEL's (dig below, model_argmax);
  //    later ticks are HELD (held_option, never model), whatever the model answers meanwhile; a reflex ends the hold.
  { let pick = mass([[DIGIN, 0.7]]);
    const { decide } = await stack({ MINDBOT_CONTROL: 'model', SHELTER_OPTION: 'digin' }, (acts) => pick(acts));
    decide(drives, dusk()); await sleep(20);
    const a1 = decide(drives, dusk());
    ok('M+digin: choosing tick = dig below, layer survival, model_argmax, digIn start', a1.type === 'dig' && a1.at === 'below' && a1.layer === 'survival' && a1.prov.cat === 'model_argmax' && a1.prov.key === 'dig in' && a1.digIn && a1.digIn.event === 'start', a1);
    pick = mass([['stay where I am', 0.8]]); await sleep(5);
    const a2 = decide(drives, dusk({ position: { x: 0.5, y: 63, z: 0.5 } })); await sleep(20);
    ok('M+digin: next tick held (dig below), prov held_option, not learned', a2.type === 'dig' && a2.at === 'below' && a2.prov.cat === 'held_option' && !a2.learned && a2.held && a2.held.replaced, a2);
    decide(drives, dusk({ position: { x: 0.5, y: 62, z: 0.5 } })); await sleep(5);
    const a3 = decide(drives, dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { walls: 4, canPlace: ['above'], placeable: ['dirt'] }));
    ok('M+digin: depth 3 -> held place above', a3.type === 'place' && a3.at === 'above' && a3.prov.cat === 'held_option', a3);
    const a4 = decide(drives, dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { enclosed: true, roof: true, walls: 4 }));
    ok('M+digin: enclosed -> hold released (sealed), the model acts again', a4.digIn && a4.digIn.event === 'release' && a4.digIn.reason === 'sealed' && a4.prov.cat !== 'held_option', a4); }
  { const { decide } = await stack({ MINDBOT_CONTROL: 'model', SHELTER_OPTION: 'digin' }, mass([[DIGIN, 0.7]]));
    decide(drives, dusk()); await sleep(20); decide(drives, dusk());
    const creeper = { name: 'creeper', hostile: true, distance: 2, position: { x: 2, y: 64, z: 0 } };
    const a = decide(drives, dusk({ nearbyEntities: [creeper], nearestHostile: creeper }));
    ok('M+digin: a reflex (creeper) wins and ends the hold', a.layer === 'survive' && a.digIn && a.digIn.reason === 'survive', a); }

  { const { decide } = await stack({ MINDBOT_CONTROL: 'model', SHELTER_OPTION: 'digin' }, mass([[DIGIN, 0.7]]));
    decide(drives, dusk()); await sleep(20);
    const a1 = decide(drives, dusk()); await sleep(20);
    const a2 = decide(drives, dusk({ position: { x: 0.5, y: 63, z: 0.5 } }));
    ok('re-chosen while held -> same option continues (same start depth), event continue', a1.digIn.event === 'start' && a2.digIn && a2.digIn.event === 'continue' && a2.digIn.startY === 64 && a2.prov.cat === 'model_argmax', [a1.digIn, a2.digIn]);
    const a3 = decide(drives, dusk({ position: { x: 0.5, y: 61, z: 0.5 } }, { walls: 4, canPlace: [], placeable: [] }));
    ok('re-chosen when its own next step is a release -> release logged, then a new start with after', a3.digIn && /release/.test(a3.digIn.event) || (a3.digIn && a3.digIn.after && a3.digIn.after.reason === 'no_roof_block'), a3.digIn); }

  // 4. SURVIVAL_SAMPLE=on: a draw from the model's own probabilities, logged model_sample; off -> argmax.
  { const probs = mass([['stay where I am', 0.6], [DIGIN, 0.3]]);
    const { decide } = await stack({ MINDBOT_CONTROL: 'model', SHELTER_OPTION: 'digin', SURVIVAL_SAMPLE: 'on' }, probs, { random: (() => { const xs = [0.99, 0.99, 0.99, 0.99, 0.65, 0.65]; let i = 0; return () => xs[Math.min(i++, xs.length - 1)]; })() });
    decide(drives, dusk()); await sleep(20);
    const a = decide(drives, dusk());
    ok('sample: u past "stay" mass -> a non-argmax draw executes, model_sample', a.prov.cat === 'model_sample' && a.prov.argmax === 'stay', a.prov); }
  { const { decide } = await stack({ MINDBOT_CONTROL: 'model', SHELTER_OPTION: 'digin' }, mass([['stay where I am', 0.6], [DIGIN, 0.3]]));
    decide(drives, dusk()); await sleep(20);
    const a = decide(drives, dusk());
    ok('no sample flag: argmax stay, model_argmax', a.type === 'idle' && a.prov.cat === 'model_argmax', a.prov); }

  // 4b. Fact fix (all arms): covered shaft with an air gap under its roof is not "Open sky above".
  { const { situationWords } = require('./narrator');
    ok('words: open sky only when the sky is open', /Open sky above/.test(situationWords(dusk({}, { skyOverhead: true }), null)) && !/Open sky above/.test(situationWords(dusk({}, { skyOverhead: false, roof: false, walls: 4 }), null)) && /something covers me higher up/.test(situationWords(dusk({}, { skyOverhead: false, roof: false, walls: 4 }), null)), null); }

  // 5. H (all flags off) unchanged by the new code: no digIn info, no held_option.
  { const { decide } = await stack({}, mass([['stay where I am', 0.8]]));
    decide(drives, dusk()); await sleep(20); const a = decide(drives, dusk());
    ok('H: stay argmax acts as before, no dig-in fields', a.type === 'idle' && !a.digIn && !a.held, a); }

  console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
  process.exit(fail ? 1 : 0);
})();
