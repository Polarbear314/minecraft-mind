// Plan v1.14 (3): Make offers a placement only where the body could set a block ahead (MAKE_FEASIBLE=on).
// Offline tests on a mock world: feasible, occupied, unsupported and replaceable targets; non-placement choices
// unchanged; flag off = the old menu; the offered act executes, and its executed key is the menu key.
// node agent/src/brain/makeFeasible.test.js
const { Vec3 } = require('vec3');
let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };

// Stone floor at y <= 63, air above, plus named blocks; the body at (0, 64, 0) facing +z, so "ahead" is (0, 64, 1).
function mockBot(extra = {}) {
  const key = (x, y, z) => `${x},${y},${z}`;
  const placed = [];
  return {
    placed,
    entity: { position: new Vec3(0.5, 64, 0.5), yaw: Math.PI },
    blockAt: (p) => {
      const k = key(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
      if (extra[k]) return { name: extra[k], position: p, boundingBox: extra[k] === 'air' || extra[k] === 'short_grass' ? 'empty' : 'block', diggable: true };
      if (Math.floor(p.y) <= 63) return { name: 'stone', position: p, boundingBox: 'block', diggable: true };
      return { name: 'air', position: p, boundingBox: 'empty' };
    },
    inventory: { items: () => [{ name: 'crafting_table', count: 1 }, { name: 'oak_fence', count: 2 }, { name: 'oak_log', count: 3 }, { name: 'oak_planks', count: 4 }] },
    registry: null,
    equip: async () => {},
    placeBlock: (ref, face) => { placed.push({ ref: ref.position, face }); return Promise.resolve(); },
  };
}

const { senseAffordances } = require('../perception/affordances');
const { menuFor } = require('./modelLayers');
const { placeAt } = require('../actions/actions');
const { executedKey } = require('../learn/experience');
const { keyOf } = require('./layers');

const obs = (bot) => ({
  ts: '2026-11-26T18:00:00.000Z', position: bot.entity.position, inventory: bot.inventory.items(),
  craftable: ['oak_button', 'stick', 'oak_pressure_plate'], placeableMade: ['oak_fence'], affordances: senseAffordances(bot),
});
const keys = (o) => menuFor('make', o).map((m) => m.key);
const places = (ks) => ks.filter((k) => k.startsWith('place '));
const others = (ks) => ks.filter((k) => !k.startsWith('place '));

const worlds = {
  feasible: {},
  occupied: { '0,64,1': 'oak_log' },
  unsupported: { '0,63,1': 'air' }, // the cell ahead hangs over air with air all round
  replaceable: { '0,64,1': 'short_grass' },
};
const expectOffered = { feasible: true, occupied: false, unsupported: false, replaceable: true };

for (const flag of ['off', 'on']) {
  process.env.MAKE_FEASIBLE = flag;
  for (const [name, extra] of Object.entries(worlds)) {
    const bot = mockBot(extra);
    const o = obs(bot);
    const ks = keys(o);
    const want = flag === 'off' ? true : expectOffered[name];
    ok(`flag ${flag}, ${name}: placements ${want ? 'offered' : 'not offered'} (canPlace ahead = ${(o.affordances.canPlace || []).includes('ahead')})`,
      (places(ks).length === 2) === want && (want || places(ks).length === 0), ks);
    process.env.MAKE_FEASIBLE = 'off';
    const before = others(keys(o));
    process.env.MAKE_FEASIBLE = flag;
    ok(`flag ${flag}, ${name}: every non-placement choice preserved`, JSON.stringify(others(ks)) === JSON.stringify(before), { ks, before });
  }
}

// Every placement still offered executes (the hand's own check agrees), and the executed key is the menu key.
process.env.MAKE_FEASIBLE = 'on';
(async () => {
  for (const name of ['feasible', 'replaceable']) {
    const bot = mockBot(worlds[name]);
    const menu = menuFor('make', obs(bot));
    for (const m of menu.filter((x) => x.key.startsWith('place '))) {
      const r = await placeAt(bot, m.act.at, m.act.item);
      ok(`${name}: "${m.key}" executes`, r && r.ok !== false && bot.placed.length > 0, r);
      const t = { ts: '2026-11-26T18:00:01.000Z', action: { layer: 'make', learned: 'make', type: 'place', at: 'ahead', item: m.act.item, shadow: { make: { pick: m.key, q: '2026-11-26T18:00:00.000Z' } } }, result: r };
      const q = { ts: '2026-11-26T18:00:00.000Z', probs: { [m.key]: 0.6, nothing: 0.4 } };
      const ek = executedKey(t, 'make', q, keyOf, ['make']);
      ok(`${name}: executed key of "${m.key}" is the menu key`, ek.key === m.key, ek);
    }
  }
  // The withheld cases are the ones the hand refuses (so nothing feasible was removed).
  for (const name of ['occupied', 'unsupported']) {
    const r = await placeAt(mockBot(worlds[name]), 'ahead', 'crafting_table');
    ok(`${name}: the hand refuses it too ("${r && r.reason}")`, r && r.ok === false, r);
  }
  console.log(fail ? `${fail} FAILED` : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
