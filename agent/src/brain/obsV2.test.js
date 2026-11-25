// Plan v1.8: observation schema v2 for Gather (OBS_SCHEMA=v2). Offline tests: the words state what the body
// perceives of water and lava, faithfully, in dry and hazardous places; no advice; v1 (default) is unchanged.
// node agent/src/brain/obsV2.test.js
const { Vec3 } = require('vec3');
let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };

// A mock world: solid stone floor at y 63, air above, plus named blocks; the body at (0, 64, 0) facing +z.
function mockBot(extra = {}, inWater = false) {
  const blocks = { ...extra };
  const key = (x, y, z) => `${x},${y},${z}`;
  return {
    entity: { position: new Vec3(0.5, 64, 0.5), yaw: Math.PI, isInWater: inWater },
    blockAt: (p) => {
      const k = key(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
      if (blocks[k]) return { name: blocks[k], position: p, boundingBox: blocks[k] === 'water' || blocks[k] === 'lava' ? 'empty' : 'block', diggable: blocks[k] !== 'bedrock' };
      if (Math.floor(p.y) <= 63) return { name: 'stone', position: p, boundingBox: 'block', diggable: true };
      return { name: 'air', position: p, boundingBox: 'empty' };
    },
    inventory: { items: () => [] },
    registry: null,
  };
}

process.env.OBS_SCHEMA = 'v1';
delete require.cache[require.resolve('../perception/affordances')];
let { senseAffordances } = require('../perception/affordances');
const { liquidWords, itemsWords } = require('./modelLayers');
const a1 = senseAffordances(mockBot({ '0,63,2': 'water' }));
ok('v1 (default): no liquid facts in affordances', a1 && a1.liquid === undefined, a1 && Object.keys(a1));

process.env.OBS_SCHEMA = 'v2';
delete require.cache[require.resolve('../perception/affordances')];
({ senseAffordances } = require('../perception/affordances'));

// dry place
const dry = senseAffordances(mockBot({ '0,64,1': 'dirt' }));
const dryO = { position: new Vec3(0.5, 64, 0.5), nearbyBlocks: [{ name: 'stone', distance: 1, position: new Vec3(0, 63, 0) }], affordances: dry };
const dryW = liquidWords(dryO, 'ahead');
ok('dry: says there is no water or lava within 8 blocks', /No water or lava within 8 blocks/.test(dryW), dryW);
ok('dry: the dig side does not touch liquid', !dry.liquid.digTouches.ahead, dry.liquid);

// the dig side touches water: dirt ahead at y 64, water just beyond it
const wet = senseAffordances(mockBot({ '0,64,1': 'dirt', '0,64,2': 'water' }));
const wetO = { position: new Vec3(0.5, 64, 0.5), nearbyBlocks: [{ name: 'water', distance: 2, position: new Vec3(0, 64, 2) }], affordances: wet };
const wetW = liquidWords(wetO, 'ahead');
ok('water: distance and height stated', /Water 2 blocks away, level with my feet\./.test(wetW), wetW);
ok('water: the dig side "ahead" touches water', /The block ahead touches water\./.test(wetW) && wet.liquid.digTouches.ahead === 'water', { wetW, l: wet.liquid });

// water below the feet (the ground ahead-down holds water under it)
const below = { position: new Vec3(0.5, 64, 0.5), nearbyBlocks: [{ name: 'water', distance: 3, position: new Vec3(0, 62, 2) }], affordances: senseAffordances(mockBot({ '0,62,2': 'water' })) };
const belowW = liquidWords(below, null);
ok('water below: "2 below my feet"', /Water 3 blocks away, 2 below my feet\./.test(belowW), belowW);

// lava
const lava = { position: new Vec3(0.5, 64, 0.5), nearbyBlocks: [{ name: 'lava', distance: 5, position: new Vec3(3, 65, 3) }], affordances: senseAffordances(mockBot({ '3,65,3': 'lava' })) };
ok('lava: stated with height above', /Lava 5 blocks away, 1 above my feet\./.test(liquidWords(lava, null)), liquidWords(lava, null));

// in water
const swim = senseAffordances(mockBot({ '0,64,0': 'water' }, true));
ok('in water: "I am in water."', /I am in water\./.test(liquidWords({ position: new Vec3(0.5, 64, 0.5), nearbyBlocks: [], affordances: swim }, null)), swim.liquid);

// facts only: no advice words in any of the texts
const all = [dryW, wetW, belowW, liquidWords(lava, null)].join(' ');
ok('no advice (should, avoid, don\'t, careful, safe, danger)', !/\b(should|avoid|don't|do not|careful|safe|danger|must)\b/i.test(all), all);

// items words unchanged
ok('itemsWords unchanged', itemsWords({ nearbyItems: [] }) === '', itemsWords({ nearbyItems: [] }));

console.log(fail ? `${fail} FAILED` : 'ALL PASS');
process.exit(fail ? 1 : 0);
