// DR: unit test of change 8 (MINDBOT_ASK_FRESH_THREAT) on the BUILT agent copy (mock service; no server, no GPU).  node dr.test.js [agentDir]
const path = require('path');
const AG = path.resolve(process.argv[2] || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/dr-arr/code/agent');
process.env.MINDBOT_ACTS = 'atomic'; process.env.MINDBOT_CONTROL = 'model'; process.env.MINDBOT_DROP_SENSE = 'on';
process.env.MINDBOT_WALK_FRESH = 'on'; process.env.MINDBOT_WALK_FRESH_GATHER = 'on'; process.env.MINDBOT_ASK_FRESH = 'on';
const ML = require(path.join(AG, 'src', 'brain', 'modelLayers.js'));
let fails = 0; const ok = (name, cond, got) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${cond ? '' : ` -> ${JSON.stringify(got)}`}`); if (!cond) fails += 1; };
const flat = { fall: 0, fallAt: null, water: false, wall: null, bottomless: false, unknown: false, net: 0 };
const obs = (x, y, z, zd = null) => ({ position: { x, y, z }, health: 20, food: 20, isDay: true, timeOfDay: 1000, nearbyEntities: zd == null ? [] : [{ name: 'zombie', type: 'mob', hostile: true, distance: zd, position: { x: x + zd, y, z } }], hostiles: [], items: [], inventory: [],
  nearbyBlocks: [], affordances: { sky: true, ground: { north: flat, south: flat, east: flat, west: flat }, canDig: [], canDigBelow: true }, border: { inside: true } });
const drives = { levels: () => ({ hunger: 0, fear: 50, curiosity: 50 }), hunger: 0, fear: 50, curiosity: 50 };
const flush = () => new Promise((r) => setTimeout(r, 20));
function mk(favour, seen) {
  const fetchImpl = async (url, init) => { const b = JSON.parse(init.body); if (seen) seen.push(b); const probs = b.acts.map((t) => (t.startsWith(favour) ? 1 : 0)); const z = probs.reduce((a, c) => a + c, 0) || 1; return { ok: true, json: async () => ({ probs: probs.map((p) => p / z), pick: probs.indexOf(1), ms: 1, model: 'mock', patch: 'mock' }) }; };
  let t = 1e6; return ML.createModelLayers({ endpoint: 'http://mock', mode: 'on', modes: { gather: 'on', survival: 'on' }, fetchImpl, now: () => (t += 10), random: () => 0.5 });
}
// one threat tick after the body moved 3 blocks (own walk or knockback) since the standing answers were asked
async function threatTick(flag) {
  process.env.MINDBOT_ASK_FRESH_THREAT = flag; const seen = []; const L = mk('walk', seen);
  L.consider('survival', obs(10.5, 64, 10.5, 9), drives); L.consider('gather', obs(10.5, 64, 10.5, 9), drives); L.tick(); await flush();
  const o = obs(13.5, 64, 10.5, 3); const n0 = seen.length; const did = await L.settle(o, drives); const asked = seen.length - n0;
  const ans = L.consider('survival', o, drives); const out = L.actFor(ans, 'survival');
  return { did, ans, out, asked };
}
(async () => {
  let r = await threatTick('');
  ok("flag off (GD body): hostile within 6 -> settle does not wait ('hostile')", r.did === 'hostile' && r.asked === 0, r.did);
  ok("flag off: the stale Survival walk is dropped ('moved') -> the defect", r.out === null && r.ans.yieldWhy === 'moved', { out: r.out, why: r.ans && r.ans.yieldWhy });
  r = await threatTick('on');
  ok('flag on: hostile within 6 -> both layers re-asked about the current position', Array.isArray(r.did) && r.did.includes('survival') && r.did.includes('gather') && r.asked >= 2, r.did);
  ok('flag on: the fresh Survival answer acts (the MODEL\'s walk, qpos = current)', r.out && r.out.type === 'walk' && r.ans.qpos.x === 13.5 && r.ans.pickInfo && r.ans.pickInfo.how === 'argmax', { out: r.out, why: r.ans && r.ans.yieldWhy });
  // the model may still choose to stay: the repair never chooses for it
  process.env.MINDBOT_ASK_FRESH_THREAT = 'on'; const L = mk('stay', null);
  L.consider('survival', obs(10.5, 64, 10.5, 9), drives); L.tick(); await flush();
  const o = obs(13.5, 64, 10.5, 3); await L.settle(o, drives); const a = L.consider('survival', o, drives); const out = L.actFor(a, 'survival');
  ok('flag on, model prefers "stay": its own stay act, nothing substituted', out && out.type === 'idle' && a.pickInfo && /^stay/.test(a.pickInfo.key), { out, pick: a.pickInfo });
  // far from hostiles the flag changes nothing
  for (const flag of ['', 'on']) { process.env.MINDBOT_ASK_FRESH_THREAT = flag; const L2 = mk('walk', null); L2.consider('survival', obs(10.5, 64, 10.5), drives); L2.tick(); await flush(); const d = await L2.settle(obs(13.5, 64, 10.5), drives); ok(`no hostile, flag '${flag}': settle re-asks as in GD`, Array.isArray(d) && d.includes('survival'), d); }
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
