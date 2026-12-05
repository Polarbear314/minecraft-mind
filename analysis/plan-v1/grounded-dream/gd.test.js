// GD: unit test of the gated changes on the BUILT agent copy (mock service; no server, no GPU).   node gd.test.js [agentDir]
const fs = require('fs'); const os = require('os'); const path = require('path');
const AG = path.resolve(process.argv[2] || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/gd-arr/code/agent');
process.env.MINDBOT_ACTS = 'atomic'; process.env.MINDBOT_CONTROL = 'model'; process.env.MINDBOT_DROP_SENSE = 'on';
const ML = require(path.join(AG, 'src', 'brain', 'modelLayers.js'));
const DC = require(path.join(AG, 'src', 'brain', 'dreamCtl.js'));
let fails = 0; const ok = (name, cond, got) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${cond ? '' : ` -> ${JSON.stringify(got)}`}`); if (!cond) fails += 1; };
const flat = { fall: 0, fallAt: null, water: false, wall: null, bottomless: false, unknown: false, net: 0 };
const drop = { ...flat, fall: 9, fallAt: 1, net: -9 };
const obs = (x, y, z) => ({ position: { x, y, z }, health: 20, food: 20, isDay: true, timeOfDay: 1000, nearbyEntities: [], hostiles: [], items: [], inventory: [],
  nearbyBlocks: [{ name: 'oak_log', position: { x: x + 5, y, z }, distance: 5 }],
  affordances: { sky: true, ground: { north: drop, south: flat, east: flat, west: flat }, canDig: [], canDigBelow: true }, border: { inside: true } });
const drives = { levels: () => ({ hunger: 0, fear: 0, curiosity: 50 }), hunger: 0, fear: 0, curiosity: 50 };
const flush = () => new Promise((r) => setTimeout(r, 20));
function mk(favour, seen, rnd = 0.5) {
  const fetchImpl = async (url, init) => { const b = JSON.parse(init.body); if (seen) seen.push(b); const probs = b.acts.map((t) => (t.startsWith(favour) ? 1 : 0)); const z = probs.reduce((a, c) => a + c, 0) || 1; return { ok: true, json: async () => ({ probs: probs.map((p) => p / z), pick: probs.indexOf(1), ms: 1, model: 'mock', patch: 'mock' }) }; };
  let t = 1e6; return ML.createModelLayers({ endpoint: 'http://mock', mode: 'on', modes: { gather: 'on', survival: 'on' }, fetchImpl, now: () => (t += 10), random: () => rnd });
}
function env(e) { for (const k of ['MINDBOT_GATHER_GROUND', 'MINDBOT_WALK_FRESH_GATHER', 'GATHER_SAMPLE', 'MINDBOT_WALK_FRESH', 'SURVIVAL_SAMPLE']) process.env[k] = e[k] || ''; }
async function gatherRun(e, favour, ask, act, seen) {
  env(e); const L = mk(favour, seen);
  L.consider('gather', ask, drives); L.tick(); await flush();
  const ans = L.consider('gather', act, drives); L.tick();
  return { ans, out: L.actFor(ans, 'gather') };
}
(async () => {
  // 1. ground words in Gather's question
  let seen = []; await gatherRun({}, 'walk', obs(10.5, 64, 10.5), obs(10.5, 64, 10.5), seen);
  ok('flags off: Gather question has NO ground words (R1 tree)', seen.length && !/Ground around me/.test(seen[0].situation), seen[0] && seen[0].situation);
  seen = []; await gatherRun({ MINDBOT_GATHER_GROUND: 'on' }, 'walk', obs(10.5, 64, 10.5), obs(10.5, 64, 10.5), seen);
  ok('GATHER_GROUND on: Gather question states the ground (north drop 9)', seen.length && /Ground around me: north a drop of 9 blocks 1 block away/.test(seen[0].situation), seen[0] && seen[0].situation);
  // 2. R1 for Gather walks
  let r = await gatherRun({}, 'walk', obs(10.5, 64, 10.5), obs(13.5, 64, 10.5));
  ok('flags off, moved: Gather walk acts (R1 tree)', r.out && r.out.type === 'walk', r.out);
  r = await gatherRun({ MINDBOT_WALK_FRESH_GATHER: 'on' }, 'walk', obs(10.5, 64, 10.5), obs(10.6, 64, 10.4));
  ok('WALK_FRESH_GATHER on, not moved: Gather walk acts', r.out && r.out.type === 'walk', r.out);
  r = await gatherRun({ MINDBOT_WALK_FRESH_GATHER: 'on' }, 'walk', obs(10.5, 64, 10.5), obs(13.5, 64, 10.5));
  ok("WALK_FRESH_GATHER on, moved 3: Gather walk dropped ('moved')", r.out === null && r.ans.yieldWhy === 'moved', { out: r.out, why: r.ans && r.ans.yieldWhy });
  r = await gatherRun({ MINDBOT_WALK_FRESH_GATHER: 'on' }, 'break the oak', obs(10.5, 64, 10.5), obs(13.5, 64, 10.5));
  ok('WALK_FRESH_GATHER on, moved, dig log: unchanged (acts)', r.out && r.out.type === 'dig', r.out);
  r = await gatherRun({ MINDBOT_WALK_FRESH: 'on' }, 'walk', obs(10.5, 64, 10.5), obs(13.5, 64, 10.5));
  ok('R1 survival flag alone does not touch Gather walks', r.out && r.out.type === 'walk', r.out);
  // 3. Gather sampling
  env({ GATHER_SAMPLE: 'on' }); let L = mk('walk', null, 0.01); L.consider('gather', obs(10.5, 64, 10.5), drives); L.tick(); await flush();
  let ans = L.consider('gather', obs(10.5, 64, 10.5), drives); let out = L.actFor(ans, 'gather');
  ok('GATHER_SAMPLE on: pick logged as sample', ans.pickInfo && ans.pickInfo.how === 'sample' && out && out.type === 'walk', ans.pickInfo);
  env({}); L = mk('walk', null, 0.01); L.consider('gather', obs(10.5, 64, 10.5), drives); L.tick(); await flush();
  ans = L.consider('gather', obs(10.5, 64, 10.5), drives); out = L.actFor(ans, 'gather');
  ok('GATHER_SAMPLE off: argmax', ans.pickInfo && ans.pickInfo.how !== 'sample', ans.pickInfo);
  // 5. ask-fresh settle
  process.env.MINDBOT_ASK_FRESH = ''; env({ MINDBOT_WALK_FRESH_GATHER: 'on', MINDBOT_WALK_FRESH: 'on' }); let seenQ = []; L = mk('walk', seenQ);
  ok('ASK_FRESH off: settle is a no-op', (await L.settle(obs(1.5, 64, 1.5), drives)) === null && seenQ.length === 0);
  process.env.MINDBOT_ASK_FRESH = 'on'; seenQ = []; L = mk('walk', seenQ);
  L.consider('gather', obs(10.5, 64, 10.5), drives); L.consider('survival', obs(10.5, 64, 10.5), drives); L.tick(); await flush();
  let did = await L.settle(obs(14.5, 64, 10.5), drives);
  ok('ASK_FRESH on, moved: both layers re-asked about the current position', Array.isArray(did) && did.includes('gather') && did.includes('survival'), did);
  ans = L.consider('gather', obs(14.5, 64, 10.5), drives); out = L.actFor(ans, 'gather');
  ok('... and the fresh Gather walk acts this tick (not dropped)', out && out.type === 'walk' && ans.qpos.x === 14.5, { out, why: ans && ans.yieldWhy });
  const n0 = seenQ.length; L.consider('survival', obs(14.5, 64, 10.5), drives); await flush();
  ok('... the regular question of the settled tick is not asked again', seenQ.length === n0, { n0, n: seenQ.length });
  L.tick(); seenQ.length = 0; did = await L.settle(obs(14.6, 64, 10.5), drives);
  ok('ASK_FRESH on, not moved: no extra question', Array.isArray(did) && did.length === 0 && seenQ.length === 0, did);
  const hostileObs = { ...obs(20.5, 64, 10.5), nearbyEntities: [{ name: 'zombie', hostile: true, distance: 4, position: { x: 24, y: 64, z: 10 } }] };
  ok('ASK_FRESH on, hostile within 6: never waits', (await L.settle(hostileObs, drives)) === 'hostile');
  process.env.MINDBOT_ASK_FRESH = '';
  // 4. dream control (hold / yield semantics)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gdtest-')); const f = path.join(dir, 'ctl.json');
  const a0 = { type: 'walk', dir: 'south', layer: 'gather', prov: { cat: 'model_argmax' } };
  const tick = () => new Promise((res) => setTimeout(res, 30));
  delete process.env.MINDBOT_DREAM_CTL; ok('DREAM_CTL unset: identity', DC.filter(a0, obs(1, 2, 3)) === a0);
  process.env.MINDBOT_DREAM_CTL = f;
  fs.writeFileSync(f, JSON.stringify({ id: 'p1', mode: 'pause' })); let d = DC.filter(a0, obs(1, 2, 3));
  ok('pause: idle, dream_pause (executes = stops the pathfinder)', d.type === 'idle' && d.prov.cat === 'dream_pause' && !d.dreamHold, d);
  await tick(); fs.writeFileSync(f, JSON.stringify({ id: 'p2', mode: 'force', layer: 'gather', key: 'walk north' })); d = DC.filter(a0, obs(1, 2, 3));
  ok('force gather walk north: the CURRENT-menu act, dream_forced', d.type === 'walk' && d.dir === 'north' && d.prov.cat === 'dream_forced', d);
  d = DC.filter(a0, obs(1, 2, 3)); ok('next tick of the probe: HOLD (not executed, the act runs on)', d.dreamHold === true && d.prov.cat === 'dream_hold', d);
  await tick(); fs.writeFileSync(f, JSON.stringify({ id: 'p3', mode: 'force', layer: 'gather', key: 'dig log' })); d = DC.filter(a0, obs(1, 2, 3));
  ok('force dig log: targets the current log', d.type === 'dig' && d.target && d.target.name === 'oak_log', d);
  d = DC.filter(a0, obs(1, 2, 3)); ok('dig log next tick: PURSUED (re-issued from the current menu)', d.type === 'dig' && d.target && d.prov.cat === 'dream_pursue', d);
  await tick(); fs.writeFileSync(f, JSON.stringify({ id: 'p4', mode: 'force', layer: 'gather', key: 'pickup' })); d = DC.filter(a0, obs(1, 2, 3));
  ok('force key not on menu: idle dream_missing', d.type === 'idle' && d.prov.cat === 'dream_missing', d);
  await tick(); fs.writeFileSync(f, JSON.stringify({ id: 'p5', mode: 'force', layer: 'survival', key: 'nothing' }));
  process.env.MINDBOT_ASK_FRESH = ''; env({}); L = mk('walk', null); L.consider('survival', obs(10.5, 64, 10.5), drives); L.tick(); await flush();
  ans = L.consider('survival', obs(10.5, 64, 10.5), drives); out = L.actFor(ans, 'survival');
  ok("force survival nothing: Survival's own walk is withheld (yieldWhy dream_yield)", out === null && ans.yieldWhy === 'dream_yield', { out, why: ans.yieldWhy });
  const g0 = L.consider('gather', obs(10.5, 64, 10.5), drives); await flush(); const ga = L.consider('gather', obs(10.5, 64, 10.5), drives); const gout = L.actFor(ga, 'gather');
  ok('... while Gather still acts by its own choice', gout && gout.type === 'walk', gout);
  d = DC.filter(a0, obs(1, 2, 3)); ok('... the forced tick passes the stack act through', d === a0, d);
  d = DC.filter(a0, obs(1, 2, 3)); ok('... and so do the next ticks (yield goes on)', d === a0, d);
  await tick(); fs.writeFileSync(f, JSON.stringify({ id: 'p6', mode: 'pause' }));
  ans = L.consider('survival', obs(10.5, 64, 10.5), drives); out = L.actFor(ans, 'survival');
  ok('after the probe: Survival acts again', out && out.type === 'walk', { out, why: ans.yieldWhy });
  const acks = fs.readFileSync(f + '.ack.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  ok('acks record what the body sensed', acks.length === 4 && /north a drop of 9/.test(acks[0].ground) && acks[2].found === false && acks[0].keys.includes('dig log') && acks[3].found === true && acks[3].layer === 'survival', acks);
  await tick(); fs.writeFileSync(f, JSON.stringify({ id: 'p7', mode: 'run' }));
  ok('run: identity', DC.filter(a0, obs(1, 2, 3)) === a0);
  delete process.env.MINDBOT_DREAM_CTL;
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
