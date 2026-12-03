// FALL study: fixture for the ground sensor + Survival words on known geometry (mock body; no server). node sensor.test.js <agentDir>
const path = require('path');
const AG = path.resolve(process.argv[2] || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/fall-arr/code/agent');
process.env.MINDBOT_DROP_SENSE = 'on'; process.env.MINDBOT_ACTS = 'atomic';
const { senseAffordances } = require(path.join(AG, 'src', 'perception', 'affordances.js'));
const { groundWords } = require(path.join(AG, 'src', 'brain', 'modelLayers.js'));
class V { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } floored() { return new V(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z)); } offset(a, b, c) { return new V(this.x + a, this.y + b, this.z + c); } }
// World: column heights (top solid y) per (x,z); default ground top y=0. Feet at y=1 on a plateau at top 10 (feet y=11).
function world(spec) { // spec(x,z) -> {top, water?}
  return { blockAt: (p) => { const c = spec(p.x, p.z); if (c == null) return null; if (p.y <= c.top) return { name: 'stone', boundingBox: 'block', diggable: true }; if (c.water && p.y <= c.top + c.water) return { name: 'water', boundingBox: 'empty' }; return { name: 'air', boundingBox: 'empty' }; } };
}
let fails = 0; const ok = (name, cond, got) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${cond ? '' : ` -> ${JSON.stringify(got)}`}`); if (!cond) fails += 1; };
const bodyAt = (w, x, y, z) => ({ ...w, entity: { position: new V(x + 0.5, y, z + 0.5), yaw: 0 }, inventory: { items: () => [] } });
// Plateau top 10 for |x|<=1 and |z|<=1 (and the north arm z in [-6,-2] stays 10: level); east: x>=2 ground top 1 (drop 9);
// south: z>=3 water pool over ground top 3 (z=2 top 10) -> drop 7-ish into water at 2 blocks; west: x<=-2 top 13 (a wall 3 high).
const w = world((x, z) => {
  if (Math.abs(x) <= 1 && z <= 1 && z >= -6) return { top: 10 };
  if (x >= 2 && Math.abs(z) <= 6) return { top: 1 };
  if (z === 2 && Math.abs(x) <= 1) return { top: 10 };
  if (z >= 3 && Math.abs(x) <= 1) return { top: 3, water: 3 };
  if (x <= -2) return { top: 13 };
  return { top: 0 };
});
const a = senseAffordances(bodyAt(w, 0, 11, 0)); const g = a.ground;
ok('north level', g.north.fall === 0 && !g.north.wall && g.north.net === 0, g.north);
ok('east drop 9 at 2', g.east.fall === 9 && g.east.fallAt === 2 && !g.east.water, g.east);
ok('south drop into water at 3', g.south.fall > 0 && g.south.water && g.south.fallAt === 3, g.south);
ok('west wall 3 high at 2', g.west.wall && g.west.wall.h === 3 && g.west.wall.at === 2 && g.west.fall === 0, g.west);
const words = groundWords({ affordances: a }); console.log(words);
ok('words', /north level/.test(words) && /east a drop of 9 blocks 2 blocks away/.test(words) && /into water 3 blocks away/.test(words) && /west a wall 3 blocks high 2 blocks away/.test(words), words);
// Step up 1 then level; small drop 2; bottomless.
const w2 = world((x, z) => { if (z < 0 && x === 0) return { top: z <= -2 ? 11 : 10 }; if (x === 0 && z === 0) return { top: 10 }; if (x > 0 && z === 0) return { top: x >= 3 ? 8 : 10 }; if (x < 0 && z === 0) return { top: -100 }; return { top: 10 }; });
const g2 = senseAffordances(bodyAt(w2, 0, 11, 0)).ground;
ok('north step up then rises 1', g2.north.fall === 0 && !g2.north.wall && g2.north.net === 1, g2.north);
ok('east drop 2 at 3', g2.east.fall === 2 && g2.east.fallAt === 3, g2.east);
ok('west bottomless', g2.west.bottomless && g2.west.fall === 24, g2.west);
console.log(groundWords({ affordances: { ground: g2 } }));
// Off: no ground field, no words.
process.env.MINDBOT_DROP_SENSE = '';
ok('off: no ground', senseAffordances(bodyAt(w, 0, 11, 0)).ground === undefined, null);
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
