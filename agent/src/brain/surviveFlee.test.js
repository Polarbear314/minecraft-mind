// SP1: SURVIVE_FLEE=off removes ONLY the hostile-flee branches of Survive (sandbox experiment); unset = unchanged.
//   node agent/src/brain/surviveFlee.test.js
const path = require('path');
let fail = 0;
const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const load = (flag) => {
  for (const k of Object.keys(require.cache)) if (k.includes(`${path.sep}brain${path.sep}`) || k.includes(`${path.sep}decision${path.sep}`)) delete require.cache[k];
  if (flag == null) delete process.env.SURVIVE_FLEE; else process.env.SURVIVE_FLEE = flag;
  return require('./layers').createLayerStack({ stack: 'six', learnedMode: 'off', experimentChance: 0, random: () => 0.99 });
};
const drives = { hunger: 10, fear: 90, curiosity: 50, dominant: () => 'fear' };
const base = (extra = {}) => ({ isDay: false, timeOfDay: 14000, health: 20, food: 20, position: { x: 0, y: 64, z: 0 },
  inventory: [], inventoryFood: [], craftable: [], placeableMade: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [],
  affordances: { roof: false, walls: 0, enclosed: false, canDigBelow: true, canDig: ['below'], canPlace: [], placeable: [] }, ...extra });
const zombie = { name: 'zombie', distance: 2, position: { x: 2, y: 64, z: 0 } };
const creeper = { name: 'creeper', distance: 4, position: { x: 4, y: 64, z: 0 } };
for (const [name, ent] of [['zombie on top at night', zombie], ['creeper within 8', creeper]]) {
  const o = base({ nearbyEntities: [ent], nearestHostile: ent });
  const on = load(null)(drives, o);
  ok(`unset: ${name} -> survive flee`, on && on.type === 'flee', on);
  const off = load('off')(drives, o);
  ok(`off: ${name} -> not a flee`, !off || off.type !== 'flee', off);
}
// unrelated Survive branches unchanged under off: border return, eat to heal
const o2 = base({ borderDistance: 1 });
ok('off: border return unchanged', (load('off')(drives, o2) || {}).type === 'returnInside', load('off')(drives, o2));
const o3 = base({ health: 4, food: 5, inventoryFood: [{ name: 'bread' }], isDay: true, timeOfDay: 6000 });
const e = load('off')({ ...drives, fear: 0, hunger: 80 }, o3);
ok('off: eating unchanged', e && e.type === 'eat', e);
delete process.env.SURVIVE_FLEE;
console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
