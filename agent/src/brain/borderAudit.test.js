// Control-authority audit 2026-11-29: reproduce the live returnInside loop (11-28 22:27Z ->, 17k+ ticks, 0 displacement)
// and test the sandbox-only candidate MINDBOT_BORDER=hard. Isolated fixtures: no live log is read or written.
//   NODE_PATH=<main>/agent/node_modules node agent/src/brain/borderAudit.test.js
const path = require('path');
let fail = 0;
const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const fresh = (flag) => {
  for (const k of Object.keys(require.cache)) if (['brain', 'decision', 'actions', 'perception'].some((d) => k.includes(`${path.sep}${d}${path.sep}`))) delete require.cache[k];
  if (flag == null) delete process.env.MINDBOT_BORDER; else process.env.MINDBOT_BORDER = flag;
  return { layers: require('./layers'), actions: require('../actions/actions') };
};
const drives = { hunger: 45, fear: 28, curiosity: 100, dominant: () => 'curiosity' };
// the live tick at 06:07:23Z (logs/ticks-2026-11-29.jsonl), as an observation: night, pit at y=2, roof, 2 walls, border 2.5
const obs = (border) => ({ isDay: false, timeOfDay: 16298, health: 20, food: 11, position: { x: -173.7, y: 2, z: 643.5 }, borderDistance: border,
  inventory: [], inventoryFood: [], craftable: [], placeableMade: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [], nearbyEntities: [],
  affordances: { roof: true, walls: 2, enclosed: false, canStepUp: true, canDigBelow: true, canDig: ['below', 'above', 'ahead'], canPlace: [], placeable: [] } });
const stack = (L) => L.createLayerStack({ stack: 'six', learnedMode: 'off', experimentChance: 0, random: () => 0.99 });

// 1. trigger: who gets the tick at the live position
{
  const { layers } = fresh(null); const a = stack(layers)(drives, obs(2.5));
  ok('unset: border 2.5 -> returnInside (reproduces the live override)', a && a.type === 'returnInside', a);
}
for (const b of [2.5, 3.9]) {
  const { layers } = fresh('hard'); const a = stack(layers)(drives, obs(b));
  ok(`hard: border ${b} (safe interior) -> NOT returnInside; another layer gets the tick`, !a || a.type !== 'returnInside', a);
}
for (const b of [1.0, 0.3, -0.5]) {
  const { layers } = fresh('hard'); const a = stack(layers)(drives, obs(b));
  ok(`hard: border ${b} (at/over the edge) -> returnInside still fires`, a && a.type === 'returnInside', a);
}
// 2. motor: a pathfinder that aborts the dig in progress on every setGoal (mineflayer resetPath behaviour);
//    hand-digging the deepslate in the way takes ~15 s, a tick is 1.5 s.
async function motor(flag, ticks = 20) {
  const { actions } = fresh(flag); const V = require('vec3');
  let progress = 0; let sets = 0; let goal = null; let out = false; let setsBeforeOut = null;
  const bot = { entity: { position: new V(-173.7, 2, 643.5) }, mindWorldBorder: { x: 0, z: 0, diameter: 2 * (643.5 + 2.5) },
    pathfinder: { setGoal: (g) => { sets += 1; goal = g; progress = 0; }, get goal() { return goal; }, isMoving: () => !!goal && !out, isMining: () => !!goal && !out && progress < 15 } };
  const results = [];
  for (let t = 0; t < ticks; t++) { results.push(await actions.execute(bot, { type: 'returnInside' })); if (goal) progress += 1.5; if (progress >= 15 && !out) { out = true; setsBeforeOut = sets; } }
  return { sets, setsBeforeOut, out, results: results.slice(0, 12) };
}
(async () => {
  const u = await motor(null); ok(`unset: goal re-set every tick (${u.sets}/20), dig never completes -> stuck (reproduces 0 displacement)`, u.sets === 20 && !u.out, u);
  ok('unset: no result reported (live result:null)', u.results.every((r) => r == null), u.results.slice(0, 2));
  const h = await motor('hard'); ok(`hard: goal set once before escape (${h.setsBeforeOut}), dig completes, body gets out`, h.setsBeforeOut === 1 && h.out, h);
  ok('hard: every returnInside tick reports a result', h.results.every((r) => r && r.ok), h.results.slice(0, 2));
  // 3. destinations stay clamped inside the border in both modes (no out-of-bounds goal)
  const { actions } = fresh('hard'); const V = require('vec3'); let g = null;
  const bot = { entity: { position: new V(-173.7, 2, 643.5) }, mindWorldBorder: { x: 0, z: 0, diameter: 2 * (643.5 + 2.5) }, pathfinder: { setGoal: (x) => { g = x; }, goal: null, isMoving: () => false } };
  await actions.execute(bot, { type: 'returnInside' });
  ok(`hard: returnInside goal is >= 6 inside the border (z ${g && g.z} <= ${646 - 6})`, g && Math.abs(g.z) <= 646 - 6, g);
  delete process.env.MINDBOT_BORDER;
  console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
})();
