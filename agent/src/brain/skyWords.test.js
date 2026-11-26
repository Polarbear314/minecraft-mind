// Plan v1.16 candidate (OBS_SKY=on; default off): the situation every model reads says "Open sky above" only when
// the body's own 24-block sky scan (affordances.skyOverhead) found the sky. Before: it said so whenever the block two
// above the head was not solid, so in a cave or tunnel 83 % of covered ticks were described as open sky.
// Mock worlds through the real senseAffordances; flag off must be byte-identical to the old words.
// node agent/src/brain/skyWords.test.js
const { Vec3 } = require('vec3');
let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };

// Body at (0, 40, 0). solid(y) decides the column; walls none.
function mockBot(solidAt) {
  return {
    entity: { position: new Vec3(0.5, 40, 0.5), yaw: 0 },
    blockAt: (p) => {
      const x = Math.floor(p.x); const y = Math.floor(p.y); const z = Math.floor(p.z);
      const s = y < 40 || solidAt(x, y, z);
      return s ? { name: 'stone', position: p, boundingBox: 'block', diggable: true } : { name: 'air', position: p, boundingBox: 'empty' };
    },
    inventory: { items: () => [] },
    registry: null,
  };
}
const { senseAffordances } = require('../perception/affordances');
const narrator = require('./narrator');
const words = (bot) => narrator.situationWords({ isDay: true, health: 20, food: 20, affordances: senseAffordances(bot) }, null);
const worlds = {
  surface: mockBot(() => false), // nothing above
  cave: mockBot((x, y) => y === 46), // ceiling 6 above the feet: no roof (y+2 open), no sky
  roofed: mockBot((x, y) => y === 42), // a block right over the head
};
const OLD = { surface: 'Open sky above', cave: 'Open sky above', roofed: 'Something is over my head' };

for (const flag of ['off', 'on']) {
  process.env.OBS_SKY = flag;
  for (const [name, bot] of Object.entries(worlds)) {
    const a = senseAffordances(bot); const w = words(bot);
    if (flag === 'off') ok(`flag off, ${name}: old words unchanged ("${OLD[name]}")`, w.includes(`${OLD[name]}, 0 of 4 sides closed.`), w);
    else {
      const want = name === 'surface' ? 'Open sky above' : name === 'roofed' ? 'Something is over my head' : 'No open sky above me';
      ok(`flag on, ${name} (skyOverhead ${a.skyOverhead}, roof ${a.roof}): says "${want}"`, w.includes(`${want}`) && (name === 'surface' || !w.includes('Open sky above')), w);
    }
  }
}
delete process.env.OBS_SKY;
ok('default (unset) = old words', words(worlds.cave).includes('Open sky above, 0 of 4 sides closed.'), words(worlds.cave));
console.log(fail ? `${fail} FAILED` : 'all passed');
process.exit(fail ? 1 : 0);
