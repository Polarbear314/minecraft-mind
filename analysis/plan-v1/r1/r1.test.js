// R1: unit test of the gated walk-consistency repair on the BUILT agent copy (mock service; no server, no GPU).   node r1.test.js [agentDir]
const path = require('path');
const AG = path.resolve(process.argv[2] || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/r1-arr/code/agent');
process.env.MINDBOT_ACTS = 'atomic'; process.env.MINDBOT_CONTROL = 'model'; process.env.MINDBOT_DROP_SENSE = 'on';
const ML = require(path.join(AG, 'src', 'brain', 'modelLayers.js'));
let fails = 0; const ok = (name, cond, got) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${cond ? '' : ` -> ${JSON.stringify(got)}`}`); if (!cond) fails += 1; };
const flat = { fall: 0, fallAt: null, water: false, wall: null, bottomless: false, unknown: false, net: 0 };
const obs = (x, y, z) => ({ position: { x, y, z }, health: 20, food: 20, isDay: true, timeOfDay: 1000, nearbyEntities: [], hostiles: [], items: [], inventory: [],
  affordances: { sky: true, ground: { north: flat, south: flat, east: flat, west: flat }, canDig: [], canDigBelow: true }, border: { inside: true } });
const drives = { levels: () => ({ hunger: 0, fear: 0, curiosity: 50 }), hunger: 0, fear: 0, curiosity: 50 };
function mk(favour) {
  // the mock model puts all mass on the option whose text starts with `favour`
  const fetchImpl = async (url, init) => { const b = JSON.parse(init.body); const probs = b.acts.map((t) => (t.startsWith(favour) ? 1 : 0)); return { ok: true, json: async () => ({ probs, pick: probs.indexOf(1), ms: 1, model: 'mock', patch: 'mock' }) }; };
  let t = 1e6; return { L: ML.createModelLayers({ endpoint: 'http://mock', mode: 'on', modes: { survival: 'on' }, fetchImpl, now: () => (t += 10), random: () => 0.5 }) };
}
const flush = () => new Promise((r) => setTimeout(r, 20));
async function run(flag, favour, ask, act) {
  process.env.MINDBOT_WALK_FRESH = flag ? 'on' : '';
  const { L } = mk(favour);
  L.consider('survival', ask, drives); L.tick(); await flush(); // the question, about `ask`
  const ans = L.consider('survival', act, drives); L.tick(); // the tick the answer would act, body at `act`
  const out = L.actFor(ans, 'survival');
  return { ans, out };
}
(async () => {
  ok('movedSince: same spot = false', ML.movedSince({ x: 1, y: 2, z: 3 }, { x: 1.3, y: 2, z: 3.2 }) === false);
  ok('movedSince: 3 blocks = true', ML.movedSince({ x: 1, y: 2, z: 3 }, { x: 4, y: 2, z: 3 }) === true);
  ok('movedSince: fell 1 = true', ML.movedSince({ x: 1, y: 2, z: 3 }, { x: 1, y: 1, z: 3 }) === true);
  const pos = { x: 10.5, y: 64, z: 10.5 }; const live = obs(pos.x, pos.y, pos.z);
  ok('posOf copies (live vector later moves)', (() => { const c = ML.posOf(live); live.position.x += 5; const r = c.x === 10.5; live.position.x -= 5; return r; })());
  let r = await run(false, 'walk', obs(10.5, 64, 10.5), obs(13.5, 64, 10.5));
  ok('flag OFF, moved: walk acts (MC behaviour)', r.out && r.out.type === 'walk', r.out);
  r = await run(true, 'walk', obs(10.5, 64, 10.5), obs(10.6, 64, 10.4));
  ok('flag ON, not moved: walk acts', r.out && r.out.type === 'walk', r.out);
  r = await run(true, 'walk', obs(10.5, 64, 10.5), obs(13.5, 64, 10.5));
  ok("flag ON, moved 3: walk dropped (yieldWhy 'moved')", r.out === null && r.ans.yieldWhy === 'moved' && !r.ans.pickInfo && r.ans.r1 && /^walk /.test(r.ans.r1.dropped), { out: r.out, why: r.ans && r.ans.yieldWhy, r1: r.ans && r.ans.r1 });
  r = await run(true, 'walk', obs(10.5, 64, 10.5), obs(10.5, 60, 10.5));
  ok('flag ON, fell 4 in place: walk dropped', r.out === null && r.ans.yieldWhy === 'moved', { out: r.out, why: r.ans && r.ans.yieldWhy });
  r = await run(true, 'break', obs(10.5, 64, 10.5), obs(13.5, 64, 10.5));
  ok('flag ON, moved, non-walk pick: unchanged (acts)', r.out && r.out.type === 'dig', { out: r.out, key: r.ans && r.ans.key });
  ok('answer carries qpos copy', r.ans && r.ans.qpos && r.ans.qpos.x === 10.5, r.ans && r.ans.qpos);
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
