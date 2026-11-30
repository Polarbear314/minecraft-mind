// Native 3-D interface N1 fixtures (analysis/plan-v1/native-3d-learning/PREFLIGHT.md). Mock bot + real layer stack + fake service.
// Written RED first against claude/la-bridge @ 36f46b9 (the integration STOP's code: false motor success, flat-ground interface).
//   NODE_PATH=<main>/agent/node_modules node agent/src/brain/native.test.js
const path = require('path');
let fail = 0;
const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function fresh(env = {}) {
  for (const k of Object.keys(require.cache)) if (['brain', 'decision', 'actions', 'perception'].some((d) => k.includes(`${path.sep}${d}${path.sep}`))) delete require.cache[k];
  for (const k of ['MINDBOT_NATIVE', 'NATIVE_SAMPLE', 'MINDBOT_ZOMBIE_FLEE', 'MINDBOT_AVOID_BRIDGE']) delete process.env[k];
  Object.assign(process.env, { MINDBOT_CONTROL: 'model', MINDBOT_BORDER: 'hard', SURVIVAL_SERVICE: 'gather', SURVIVAL_VIEW: 'survivals1', MINDBOT_NATIVE: 'n1' }, env);
  for (const [k, v] of Object.entries(env)) if (v == null) delete process.env[k];
  return { layers: require('./layers'), ml: require('./modelLayers'), perceive: require('../perception/perceive'), actions: require('../actions/actions') };
}
const V = () => require('vec3').Vec3;
// a mock bot whose body moves only where the world lets it (blocked = no displacement)
function body({ solid = new Set(), start = [0.5, 64, 0.5], moves = true, yaw = 0 } = {}) {
  const Vec3 = V(); const pos = new Vec3(...start); const ctl = {}; const ev = [];
  const bot = { entity: { position: pos, yaw, onGround: true }, entities: {}, health: 18, food: 15, time: { isDay: false, timeOfDay: 18000 }, inventory: { items: () => [] },
    blockAt: (p) => (solid.has(`${p.x},${p.y},${p.z}`) ? { boundingBox: 'block', name: 'stone' } : { boundingBox: 'empty', name: 'air' }),
    pathfinder: { setGoal: (g) => ev.push(['goal', g]) }, clearControlStates: () => { for (const k of Object.keys(ctl)) ctl[k] = false; ev.push(['clear']); },
    look: async (y) => { bot.entity.yaw = y; ev.push(['look', y]); }, setControlState: (k, v) => { ctl[k] = v; ev.push(['ctl', k, v]); } };
  // physics: while forward is held, move 4 blocks/s along the facing unless the next cell at feet or head is solid
  const iv = setInterval(() => {
    if (!ctl.forward || !moves) return;
    const dir = { [String(-Math.PI / 2)]: [1, 0], [String(Math.PI / 2)]: [-1, 0], [String(Math.PI)]: [0, 1], '0': [0, -1] }[String(bot.entity.yaw)] || [0, 0];
    const nx = pos.x + dir[0] * 0.2; const nz = pos.z + dir[1] * 0.2; const fy = Math.floor(pos.y);
    const ex = Math.floor(nx + dir[0] * 0.3); const ez = Math.floor(nz + dir[1] * 0.3); // body half-width 0.3
    if (solid.has(`${ex},${fy},${ez}`) || solid.has(`${ex},${fy + 1},${ez}`)) return;
    pos.x = nx; pos.z = nz;
  }, 50);
  return { bot, ev, stop: () => clearInterval(iv) };
}
const drives = { hunger: 10, fear: 0, curiosity: 50, dominant: () => 'curiosity' };
const zombie = (dx, dy, dz) => { const Vec3 = V(); return { name: 'zombie', type: 'mob', position: new Vec3(0.5 + dx, 64 + dy, 0.5 + dz) }; };

(async () => {
  // 1. RED reproduction of the integration STOP's false success: a blocked half-second walk must NOT report success
  {
    const { actions } = fresh({ MINDBOT_AVOID_BRIDGE: 's1' });
    const b = body({ solid: new Set(['1,64,0', '1,65,0']) }); // wall at +x
    const r = await actions.execute(b.bot, { type: 'stepDir', dir: '+x' }); b.stop();
    ok('B1 stepDir into a wall: ok=false with measured displacement < 0.3 (was ok:true "walked")', r && r.ok === false && r.moved != null && r.moved < 0.3, r);
  }
  // 2. native walk: truthful results, open vs blocked, displacement and height recorded
  {
    const { actions } = fresh();
    const b1 = body(); const r1 = await actions.execute(b1.bot, { type: 'nativeStep', dir: '+x' }); b1.stop();
    ok('nativeStep +x on open ground: ok, moved >= 1, dy reported', r1 && r1.ok === true && r1.moved >= 1 && r1.dy != null && b1.ev.some((e) => e[0] === 'ctl' && e[1] === 'jump' && e[2] === true), r1);
    const b2 = body({ solid: new Set(['0,64,-1', '0,65,-1']) }); const r2 = await actions.execute(b2.bot, { type: 'nativeStep', dir: '-z' }); b2.stop();
    ok('nativeStep -z into a wall: ok=false, blocked, moved < 0.3', r2 && r2.ok === false && r2.blocked === true && r2.moved < 0.3, r2);
    const b3 = body(); const r3 = await actions.execute(b3.bot, { type: 'nativeStep', dir: 'stay' }); b3.stop();
    ok('nativeStep stay: ok, no look', r3 && r3.ok === true && !b3.ev.some((e) => e[0] === 'look'), r3);
  }
  // 3. native facts: zombie height offset, per-direction terrain kinds, headroom, facing; absent with the flag off
  {
    const { perceive } = fresh();
    // +x: one-block step (feet solid, head free); -x: wall (feet+head); +z: drop of 2; -z: open; zombie 3 east, 4 above, 0 south
    const solid = new Set(['1,64,0', '-1,64,0', '-1,65,0', '0,63,0', '0,62,1', '0,63,-1', '1,63,0', '-1,63,0']);
    // ground under +z is 2 below feet: cells (0,63,1) and (0,62,1)? make (0,63,1) air and (0,62,1) air, (0,61,1) solid
    solid.delete('0,62,1'); solid.add('0,61,1');
    const b = body({ solid, yaw: Math.PI }); b.stop();
    b.bot.entities = { me: b.bot.entity, z: zombie(3, 4, 0) };
    const o = perceive.perceive(b.bot); const n = o.nativeRaw;
    ok('nativeRaw: zombie dy = +4 (above), dx = +3', n && n.zombie && Math.abs(n.zombie.dy - 4) < 1e-9 && Math.abs(n.zombie.dx - 3) < 1e-9, n && n.zombie);
    ok('nativeRaw dirs: +x step, -x wall, +z drop2, -z open; headroom open; facing +z', n && n.dirs['+x'] === 'step' && n.dirs['-x'] === 'wall' && n.dirs['+z'] === 'drop2' && n.dirs['-z'] === 'open' && n.headroom === 'open' && n.facing === '+z', n && n.dirs);
    const { ml } = fresh();
    const s = ml.nativeSituation(n);
    ok('native situation states the height ("4.0 blocks above me"), not "flat ground"', /4\.0 blocks above me/.test(s) && !/flat ground/.test(s) && /east \(\+x\) a one-block step up/.test(s) && /a drop of 2 blocks/.test(s), s);
    const { perceive: p0 } = fresh({ MINDBOT_NATIVE: null });
    ok('flag off -> no nativeRaw', !('nativeRaw' in p0.perceive(b.bot)), Object.keys(p0.perceive(b.bot)));
  }
  // 4. the native question: zombie within 16 -> 6 canonical acts (no 'nothing'), scoring rot, arm's view; argmax in evaluation
  const nraw = (dist = 5) => ({ v: 'n1', pos: [0.5, 64, 0.5], zombie: { name: 'zombie', dx: dist, dy: 0, dz: 0, dist }, others: [], dirs: { '+x': 'open', '-x': 'open', '+z': 'wall', '-z': 'open' }, headroom: 'open', facing: '-z', health: 20, food: 20, isDay: false });
  const obs = (extra = {}) => ({ ts: '2026-11-30T00:00:00.000Z', isDay: false, timeOfDay: 18000, health: 20, food: 20, position: { x: 0.5, y: 64, z: 0.5 }, borderDistance: 30,
    inventory: [], inventoryFood: [], craftable: [], placeableMade: [], nearbyEntities: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [],
    affordances: { roof: false, skyOverhead: true, walls: 0, enclosed: false, canDigBelow: true, canDig: ['below'], canPlace: [], placeable: [] }, ...extra });
  const svc = (log, probs) => async (_u, { body: bd }) => { const b = JSON.parse(bd); log.push(b); return { ok: true, json: async () => (b.scoring === 'rot' ? { probs: probs(b.acts), scoring: 'rot', patch: 'S1', view: b.view, ms: 1 } : { probs: b.acts.map((t) => (t.startsWith('nothing:') ? 0.9 : 0.1 / (b.acts.length - 1))), ms: 1, patch: 'x' }) }; };
  const west = (acts) => acts.map((_, i) => (i === 2 ? 0.6 : 0.08)); // canonical index 2 = walk west
  async function decideOnce(mods, o, { random = () => 0.5, log = [], after = 0, drv = drives } = {}) {
    const c = { t: 100000 }; const now = () => c.t;
    const modelLayers = mods.ml.createModelLayers({ mode: 'on', gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: svc(log, west), random, now });
    const decide = mods.layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
    decide(drv, o); await sleep(20); c.t += after; return decide(drv, o);
  }
  {
    const mods = fresh(); const m = mods.ml.menuFor('survival', obs({ nativeRaw: nraw(5) })).map((x) => x.key);
    ok('native menu = 6 canonical acts, no nothing', JSON.stringify(m) === JSON.stringify(['n stay', 'n +x', 'n -x', 'n +z', 'n -z', 'n climb']), m);
    const far = mods.ml.menuFor('survival', obs({ nativeRaw: nraw(17) })).map((x) => x.key);
    ok('zombie beyond 16 -> normal Survival menu', far[far.length - 1] === 'nothing', far);
    const log = []; const a = await decideOnce(mods, obs({ nativeRaw: nraw(5) }), { log });
    const req = log.find((b) => b.scoring === 'rot');
    ok('native request: layer gather, view survivals1, rot, S1 job sentence, 6 acts, no memories, native situation', req && req.view === 'survivals1' && req.acts.length === 6 && req.memories.length === 0 && /It is night\. A zombie is 5\.0 blocks away/.test(req.situation) && req.job === 'I am the part of MindBot that keeps its body safe from harm.', req);
    ok('evaluation (no sampling): executes argmax walk west as nativeStep, model_argmax, kind native', a.type === 'nativeStep' && a.dir === '-x' && a.prov.cat === 'model_argmax' && a.prov.roles.survival.kind === 'native', { type: a.type, dir: a.dir, prov: a.prov && a.prov.cat });
  }
  // 5. collection sampling: own-distribution sample (model_sample) or 10% uniform exploration (explored), behaviour prob recorded
  {
    const mods = fresh({ NATIVE_SAMPLE: 'on' }); const q = [];
    // random sequence: first draw decides exploration (0.5 >= 0.1 -> not explored), second picks by probability mass (0.05 -> index 0 'stay')
    const seq = [0.5, 0.05]; let i = 0; const rnd = () => seq[i++ % seq.length];
    const c = { t: 100000 }; const now = () => c.t;
    const modelLayers = mods.ml.createModelLayers({ mode: 'on', gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: svc([], west), random: rnd, now, logQuestion: (x) => q.push(x) });
    const decide = mods.layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
    decide(drives, obs({ nativeRaw: nraw(5) })); await sleep(20); const a = decide(drives, obs({ nativeRaw: nraw(5) }));
    const nq = q.find((x) => x.kind === 'native');
    ok('sampled pick (stay, p .08) executes as model_sample', a.type === 'nativeStep' && a.dir === 'stay' && a.prov.cat === 'model_sample', { dir: a.dir, cat: a.prov.cat });
    ok('question log keeps probs, picked act, behaviour prob = .1/6 + .9*.08, explored false', nq && nq.picked === 'n stay' && Math.abs(nq.behaviorProb - (0.1 / 6 + 0.9 * 0.08)) < 1e-9 && nq.explored === false && nq.probs.length === 6, nq);
    const mods2 = fresh({ NATIVE_SAMPLE: 'on' }); const seq2 = [0.05, 0.9]; let j = 0;
    const a2 = await decideOnce(mods2, obs({ nativeRaw: nraw(5) }), { random: () => seq2[j++ % 2] });
    ok('exploration draw (.05 < .1) -> uniform pick, logged explored (not model preference)', a2.prov.cat === 'explored', a2.prov.cat);
  }
  // 6. sandbox flee release: zombie flee off (MINDBOT_ZOMBIE_FLEE=off) but a skeleton still triggers flee; creeper reflex unchanged
  {
    const hot = { ...drives, fear: 90, dominant: () => 'fear' };
    const z = { name: 'zombie', hostile: true, distance: 5, position: { x: 5.5, y: 64, z: 0.5 } };
    const sk = { name: 'skeleton', hostile: true, distance: 5, position: { x: 5.5, y: 64, z: 0.5 } };
    const mods = fresh({ MINDBOT_ZOMBIE_FLEE: 'off' });
    const a = await decideOnce(mods, obs({ nativeRaw: nraw(5), nearbyEntities: [z], nearestHostile: z }), { drv: hot });
    ok('zombie flee released: native model act, not hand flee', a.type !== 'flee' && a.prov.cat !== 'hand_emergency', { type: a.type, cat: a.prov.cat });
    const decideH = async () => { const c = { t: 100000 }; const now = () => c.t; const modelLayers = mods.ml.createModelLayers({ mode: 'on', gatherRule: false, fetchImpl: svc([], west), random: () => 0.5, now }); const d = mods.layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now }); d(hot, obs({ nearbyEntities: [sk], nearestHostile: sk })); await sleep(20); return d(hot, obs({ nearbyEntities: [sk], nearestHostile: sk })); };
    const b = await decideH();
    ok('skeleton (not zombie) with fear high still gets the hand flee', b.type === 'flee', b.type);
    const mods0 = fresh({});
    const c0 = await decideOnce(mods0, obs({ nativeRaw: nraw(5), nearbyEntities: [z], nearestHostile: z }), { drv: hot });
    ok('release flag unset: zombie at 5 with fear high -> hand flee (the retained rule the release removes)', c0.type === 'flee', c0.type);
  }
  // 7. truthful failures must not trigger the set-aside hand rule for native threat acts (diag 00:41Z): 6 blocked native walks in a row,
  //    the model's 7th native choice still executes; an ordinary act (dig) is still set aside after 5 refusals.
  {
    const mods = fresh();
    const c = { t: 100000 }; const now = () => c.t;
    const modelLayers = mods.ml.createModelLayers({ mode: 'on', gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: svc([], west), random: () => 0.5, now });
    const decide = mods.layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
    const o = obs({ nativeRaw: nraw(5) });
    decide(drives, o); await sleep(20);
    let a = null;
    for (let i = 0; i < 7; i++) { a = decide(drives, o); a.result = { ok: false, reason: 'blocked: tried to walk -x but moved only 0 blocks', blocked: true }; await sleep(20); c.t += 1000; }
    ok('after 6 blocked native walks the native choice still executes (no set-aside)', a.type === 'nativeStep' && a.layer === 'survival', { type: a.type, layer: a.layer });
  }
  // 8. probe menu N2 primitive (action-consequence probe): sustained sprint along a FIXED world axis (the caller names the axis; no
  //    direction is chosen here), 1 s with sprint+forward+jump, measured and truthful like nativeStep.
  {
    const { actions } = fresh();
    const b1 = body(); const r1 = await actions.execute(b1.bot, { type: 'nativeSprint', dir: '+z' }); b1.stop();
    ok('nativeSprint +z on open ground: ok, sprint held, moved >= 2', r1 && r1.ok === true && r1.moved >= 2 && b1.ev.some((e) => e[0] === 'ctl' && e[1] === 'sprint' && e[2] === true), r1);
    const b2 = body({ solid: new Set(['1,64,0', '1,65,0']) }); const r2 = await actions.execute(b2.bot, { type: 'nativeSprint', dir: '+x' }); b2.stop();
    ok('nativeSprint +x into a wall: ok=false, blocked, moved < 0.3', r2 && r2.ok === false && r2.blocked === true && r2.moved < 0.3, r2);
    const r3 = await actions.execute(body().bot, { type: 'nativeSprint', dir: 'away' });
    ok('nativeSprint refuses a non-axis direction', r3 && r3.ok === false, r3);
  }
  console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
})();
