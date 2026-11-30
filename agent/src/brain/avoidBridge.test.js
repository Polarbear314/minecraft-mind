// Learned-avoidance bridge B1 fixtures (analysis/plan-v1/learned-avoidance-integration/COMPATIBILITY.md). Real layer stack and
// model-layer read-out, fake model service, mock bot. Written RED first (they fail on claude/control-v2 @ 7795492).
//   NODE_PATH=<main>/agent/node_modules node agent/src/brain/avoidBridge.test.js
const path = require('path');
const fs = require('fs');
let fail = 0;
const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function fresh({ bridge = 's1', view = 'survivala' } = {}) {
  for (const k of Object.keys(require.cache)) if (['brain', 'decision', 'actions', 'perception'].some((d) => k.includes(`${path.sep}${d}${path.sep}`))) delete require.cache[k];
  if (bridge == null) delete process.env.MINDBOT_AVOID_BRIDGE; else process.env.MINDBOT_AVOID_BRIDGE = bridge;
  process.env.MINDBOT_CONTROL = 'model'; process.env.MINDBOT_BORDER = 'hard'; process.env.SURVIVAL_SERVICE = 'gather'; process.env.SURVIVAL_VIEW = view;
  return { layers: require('./layers'), ml: require('./modelLayers'), perceive: require('../perception/perceive'), actions: require('../actions/actions') };
}
// fake service: records every request; avoid (rot) requests get `rot(acts)` back in the canonical order, others `normal(acts)`
function service(log, rot, normal) {
  return async (_url, { body }) => {
    const b = JSON.parse(body); log.push(b);
    if (b.scoring === 'rot') return { ok: true, json: async () => ({ probs: rot(b.acts), ms: 1, model: 'fake', patch: b.view === 'survivals1' ? 'S1' : 'a0', view: b.view, scoring: 'rot' }) };
    return { ok: true, json: async () => ({ probs: normal(b.acts), ms: 1, model: 'fake', patch: 'test' }) };
  };
}
const quiet = (acts) => acts.map((t) => (t.startsWith('nothing:') ? 0.9 : 0.1 / (acts.length - 1)));
const westish = () => [0.05, 0.1, 0.7, 0.1, 0.05]; // canonical order: stay, +x, -x, +z, -z
const drives = { hunger: 10, fear: 0, curiosity: 50, dominant: () => 'curiosity' };
const raw = (dist = 5, blocked = [0, 0, 0, 0]) => ({ pos: [0.5, 64, 0.5], zombie: [0.5 + dist, 64, 0.5], dist, health: 20, blocked });
const obs = (extra = {}) => ({
  ts: '2026-11-29T23:00:00.000Z', isDay: true, timeOfDay: 6000, health: 20, food: 20, position: { x: 0.5, y: 64, z: 0.5 }, borderDistance: 30,
  inventory: [], inventoryFood: [], craftable: [], placeableMade: [], nearbyEntities: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [],
  affordances: { roof: false, skyOverhead: true, walls: 0, enclosed: false, canDigBelow: true, canDig: ['below'], canPlace: [], placeable: [] }, ...extra,
});
async function stack(mods, log, rot, o, { clock = { t: 100000 }, o2 = null, after = 0 } = {}) {
  const now = () => clock.t;
  const modelLayers = mods.ml.createModelLayers({ mode: 'on', gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service(log, rot, quiet), random: () => 0.99, now });
  const decide = mods.layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
  decide(drives, o); await sleep(20); clock.t += after;
  return decide(drives, o2 || o);
}

(async () => {
  // 1. the situation text is S1's arena template, byte for byte, on a logged S1 training step
  {
    const { ml } = fresh();
    const rec = JSON.parse(fs.readFileSync('C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp4/frozen/S1-train-states-qcollect.jsonl', 'utf8').split('\n')[0]);
    const st = rec.steps.find((s) => s.situation && s.raw.zombie);
    ok('s1Situation reproduces a logged S1 training situation exactly', typeof ml.s1Situation === 'function' && ml.s1Situation(st.raw) === st.situation, st && st.situation);
    ok('the 5 canonical act texts and job are S1\'s', ml.QACTS && ml.QACTS[2] === 'walk west (-x) for half a second' && ml.QJOB === 'I am the part of MindBot that keeps its body safe from harm.', ml.QACTS);
  }
  // 2. menu: zombie within 16 -> the arena menu (5 acts, no 'nothing'); beyond 16 or flag unset -> the normal Survival menu
  {
    const { ml } = fresh();
    const m = ml.menuFor('survival', obs({ avoidRaw: raw(5) })).map((x) => x.key);
    ok('zombie at 5 blocks -> menu is exactly the 5 arena acts', JSON.stringify(m) === JSON.stringify(['avoid stay', 'avoid +x', 'avoid -x', 'avoid +z', 'avoid -z']), m);
    const far = ml.menuFor('survival', obs({ avoidRaw: raw(17) })).map((x) => x.key);
    ok('zombie at 17 blocks -> normal Survival menu (ends with nothing)', far[far.length - 1] === 'nothing' && !far.some((k) => k.startsWith('avoid')), far);
    const g = ml.menuFor('gather', obs({ avoidRaw: raw(5) })).map((x) => x.key);
    ok('Gather\'s menu is unchanged by the bridge', !g.some((k) => k.startsWith('avoid')), g);
    const { ml: off } = fresh({ bridge: null });
    const n = off.menuFor('survival', obs({ avoidRaw: raw(5) })).map((x) => x.key);
    ok('flag unset -> normal Survival menu even with avoidRaw present', n[n.length - 1] === 'nothing' && !n.some((k) => k.startsWith('avoid')), n);
  }
  // 3. the request is S1's own question on the arm's view, and the executed act is the model's argmax as the arena motor
  for (const view of ['survivala', 'survivals1']) {
    const mods = fresh({ view }); const log = [];
    const a = await stack(mods, log, westish, obs({ avoidRaw: raw(5) }));
    const req = log.find((b) => b.scoring === 'rot');
    ok(`${view}: avoid request = layer gather, scoring rot, S1 job, canonical acts, no memories`, req && req.layer === 'gather' && req.view === view && req.job === mods.ml.QJOB && JSON.stringify(req.acts) === JSON.stringify(mods.ml.QACTS) && Array.isArray(req.memories) && req.memories.length === 0, req);
    ok(`${view}: executed act = stepDir -x (the argmax) from Survival, model_argmax, kind avoid`, a.type === 'stepDir' && a.dir === '-x' && a.layer === 'survival' && a.prov && a.prov.cat === 'model_argmax' && a.prov.roles.survival.kind === 'avoid', { type: a.type, dir: a.dir, layer: a.layer, prov: a.prov });
  }
  // 4. M0 and M1 requests differ ONLY by view
  {
    const l0 = []; const l1 = [];
    await stack(fresh({ view: 'survivala' }), l0, westish, obs({ avoidRaw: raw(6, [1, 0, 0, 0]) }));
    await stack(fresh({ view: 'survivals1' }), l1, westish, obs({ avoidRaw: raw(6, [1, 0, 0, 0]) }));
    const strip = (b) => JSON.stringify({ ...b, view: null });
    const r0 = l0.filter((b) => b.scoring === 'rot').map(strip); const r1 = l1.filter((b) => b.scoring === 'rot').map(strip);
    ok('avoid requests of the two weight arms are identical except the view', r0.length > 0 && JSON.stringify(r0) === JSON.stringify(r1), [r0[0], r1[0]]);
  }
  // 5. freshness: an avoid answer older than 3 s does not act; one 2 s old does
  {
    const mods = fresh(); const log = [];
    const stale = await stack(mods, log, westish, obs({ avoidRaw: raw(5) }), { after: 3500 });
    ok('avoid answer 3.5 s old -> Survival yields (stale), no stepDir', stale.type !== 'stepDir' && stale.prov.roles.survival.status === 'stale', { type: stale.type, roles: stale.prov.roles.survival });
    const fresh2 = await stack(fresh(), [], westish, obs({ avoidRaw: raw(5) }), { after: 2000 });
    ok('avoid answer 2 s old -> acts', fresh2.type === 'stepDir', fresh2.type);
  }
  // 6. the zombie leaves: the standing avoid answer is gone from the current (normal) menu and does not act
  {
    const a = await stack(fresh(), [], westish, obs({ avoidRaw: raw(5) }), { o2: obs({ avoidRaw: raw(20) }) });
    ok('avoid answer after the zombie left -> not executed (gone)', a.type !== 'stepDir', { type: a.type, roles: a.prov.roles.survival });
  }
  // 7. the retained hand-written emergency still pre-empts (identical in both arms): fear high, hostile within 10
  {
    const mods = fresh();
    const z = { name: 'zombie', hostile: true, distance: 5, position: { x: 5.5, y: 64, z: 0.5 } };
    const o = obs({ avoidRaw: raw(5), nearbyEntities: [z], nearestHostile: z });
    const hot = { ...drives, fear: 90, dominant: () => 'fear' };
    const now = () => 100000;
    const modelLayers = mods.ml.createModelLayers({ mode: 'on', gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service([], westish, quiet), random: () => 0.99, now });
    const decide = mods.layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
    decide(hot, o); await sleep(20); const a = decide(hot, o);
    ok('fear high + zombie at 5 -> hand flee pre-empts the avoid answer (hand_emergency; preempted survival)', a.type === 'flee' && a.prov.cat === 'hand_emergency' && (a.prov.preempted || []).includes('survival'), { type: a.type, prov: a.prov });
  }
  // 8. perception: raw facts as the arena (nearest 'zombie', horizontal distance, collision flags); absent when the flag is unset
  {
    const { perceive } = fresh();
    const V = require('vec3');
    const solidAt = new Set(['1,64,0', '0,65,-1']); // +x at feet, -z at head height
    const me = { position: new V.Vec3(0.5, 64, 0.5) };
    const bot = { entity: me, entities: { a: me, z: { name: 'zombie', type: 'mob', position: new V.Vec3(3.5, 65, 4.5) }, s: { name: 'skeleton', type: 'mob', position: new V.Vec3(1.5, 64, 0.5) } },
      blockAt: (p) => (solidAt.has(`${p.x},${p.y},${p.z}`) ? { boundingBox: 'block', name: 'stone' } : { boundingBox: 'empty', name: 'air' }),
      health: 18, food: 20, time: { isDay: false, timeOfDay: 18000 }, inventory: { items: () => [] } };
    const o = perceive.perceive(bot);
    ok('avoidRaw: nearest zombie (not the closer skeleton), horizontal dist 5.0, blocked [+x,-x,+z,-z] = [1,0,0,1]', o.avoidRaw && Math.abs(o.avoidRaw.dist - 5) < 1e-9 && JSON.stringify(o.avoidRaw.blocked) === '[1,0,0,1]' && o.avoidRaw.zombie[0] === 3.5, o.avoidRaw);
    const { perceive: p0 } = fresh({ bridge: null });
    ok('flag unset -> no avoidRaw key in the observation', !('avoidRaw' in p0.perceive(bot)), Object.keys(p0.perceive(bot)));
  }
  // 9. motor: stepDir looks along the world axis and walks 0.5 s; 'stay' stands 0.5 s without looking
  {
    const { actions } = fresh();
    const ev = []; const t0 = Date.now();
    const bot = { entity: { position: { x: 0, y: 64, z: 0 } }, pathfinder: { setGoal: (g) => ev.push(['goal', g]) }, clearControlStates: () => ev.push(['clear']),
      look: async (yaw, pitch) => ev.push(['look', yaw, pitch]), setControlState: (k, v) => ev.push(['ctl', k, v, Date.now() - t0]) };
    const r = await actions.execute(bot, { type: 'stepDir', dir: '-x' });
    const look = ev.find((e) => e[0] === 'look'); const fwd = ev.find((e) => e[0] === 'ctl');
    // NATIVE N1 truthfulness fix: this mock body never moves, so the honest result is a measured failure (was asserted ok).
    ok('stepDir -x: pathfinder goal cleared, look yaw +pi/2 pitch 0, forward on, cleared after ~0.5 s; mock body did not move -> ok=false, moved 0', r && r.ok === false && r.moved === 0 && ev[0][0] === 'goal' && ev[0][1] === null && look && Math.abs(look[1] - Math.PI / 2) < 1e-12 && look[2] === 0 && fwd && fwd[1] === 'forward' && Date.now() - t0 >= 490 && ev[ev.length - 1][0] === 'clear', ev);
    const ev2 = []; const bot2 = { ...bot, look: async () => ev2.push('look'), setControlState: () => ev2.push('ctl') };
    const r2 = await actions.execute(bot2, { type: 'stepDir', dir: 'stay' });
    ok('stepDir stay: no look, no walking, ok', r2 && r2.ok && ev2.length === 0, ev2);
  }
  console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
})();
