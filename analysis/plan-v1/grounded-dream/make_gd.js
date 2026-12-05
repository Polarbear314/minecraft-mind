// GD study (grounded dreaming + full learning loop; SANDBOX ONLY; user brief mindbot-grounded-dream-mission-20261204.md).
// Builds, by ASSERTED substitution (each must match exactly once), the agent copy sandbox/gd-arr/code/agent/src from the FROZEN R1
// agent copy (sandbox/r1-arr/code/agent/src, tree sha c4f5d517... checked). Every change is env-gated; with every flag off the tree
// behaves as R1's. Changes (identical in EVERY GD arm; body/interface engineering, not learning):
//   5. MINDBOT_ASK_FRESH=on : before a tick decides, a Survival/Gather answer to a position the body has left is replaced by awaiting a fresh
//      answer about the current position (smoke 12-05: with R1 on both roles every other tick idled; model share .63).
//   6. MINDBOT_SCAN_ALL=on : the block scan (8 blocks, nearest of each kind, 5 kinds) no longer stops at the 32 nearest positions of any kind.
//   7. MINDBOT_IDLE_FIX=on : an idle tick with nothing moving clears the pathfinder goal directly (stop() left a flag that cancelled the next walk).
//   1. MINDBOT_GATHER_GROUND=on : Gather's question gets the same fact-only "Ground around me" words Survival already has (R1 found
//      Gather walking blind into drops in the ticks Survival waits).
//   2. MINDBOT_WALK_FRESH_GATHER=on : R1's observation-action consistency rule also for Gather walks (a walk answer to an observation
//      the body has moved > 0.5 block away from does not act; yieldWhy 'moved'; no act replaces it).
//   3. GATHER_SAMPLE=on (collection only) : Gather's acting pick drawn once per answer from the model's own averaged probabilities
//      over the acts still on the current menu (logged model_sample), exactly as SURVIVAL_SAMPLE does for Survival.
//   4. MINDBOT_DREAM_CTL=<file> (grounded-dream probes ONLY; never set in collection or evaluation): brain/dreamCtl.js + dreamFlag.js
//      (agent_dreamCtl.js / agent_dreamFlag.js here) read a small control file each tick: 'run' = own policy; 'pause' = idle; 'force' = one
//      named act of a layer's CURRENT menu executes and runs to its end (hold), or, for 'nothing', that layer keeps yielding and the rest of
//      the creature acts. Forced ticks ack what the body sensed (fidelity).
//   5. MINDBOT_ASK_FRESH=on : before a tick decides, a Survival/Gather answer to a position the body has left is replaced by awaiting a fresh
//      answer about the current position (smoke 12-05: with R1 on both roles every other tick idled; model share .63).
//   6. MINDBOT_SCAN_ALL=on : the block scan (8 blocks, nearest of each kind, 5 kinds) no longer stops at the 32 nearest positions of any kind.
//   7. MINDBOT_IDLE_FIX=on : an idle tick with nothing moving clears the pathfinder goal directly (stop() left a flag that cancelled the next walk).
//   1. MINDBOT_GATHER_GROUND=on : Gather's question gets the same fact-only "Ground around me" words Survival already has (R1 found
//      Gather walking blind into drops in the ticks Survival waits).
//   2. MINDBOT_WALK_FRESH_GATHER=on : R1's observation-action consistency rule also for Gather walks (a walk answer to an observation
//      the body has moved > 0.5 block away from does not act; yieldWhy 'moved'; no act replaces it).
//   3. GATHER_SAMPLE=on (collection only) : Gather's acting pick drawn once per answer from the model's own averaged probabilities
//      over the acts still on the current menu (logged model_sample), exactly as SURVIVAL_SAMPLE does for Survival.
//   4. MINDBOT_DREAM_CTL=<file> (grounded-dream probes ONLY; never set in collection or evaluation) : brain/dreamCtl.js reads a small
//      control file each tick: 'run' = the creature's own policy unchanged; 'pause' = idle (prov dream_pause); 'force' = execute ONE
//      named Gather menu act from the CURRENT menu once (prov dream_forced, never a model decision), then the creature's own policy.
//      Every forced tick appends what the body sensed (ground words, menu keys, position) to <file>.ack.jsonl for fidelity checks.
//   node make_gd.js     (refuses to rebuild an existing agent copy)
const fs = require('fs'); const path = require('path');
const { treeHash } = require('../multicycle/make_agent.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const R1_AGENT = path.join(M, 'sandbox', 'r1-arr', 'code', 'agent', 'src'); const R1_SHA = 'c4f5d51780e8268085d07d78f50568f6eaa493a13179ec6abaa6c209ef6ebfe7';
const DEST = path.join(M, 'sandbox', 'gd-arr', 'code', 'agent', 'src');
const noPyc = (n) => n === '__pycache__' || n === 'node_modules';
function copyDir(s, d) { fs.mkdirSync(d, { recursive: true }); for (const e of fs.readdirSync(s, { withFileTypes: true })) { if (noPyc(e.name)) continue; const a = path.join(s, e.name); const b = path.join(d, e.name); if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b); } }
function subIn(text, name, from, to) { let f = from; let t = to; if (text.includes('\r\n')) { f = f.replace(/\r?\n/g, '\r\n'); t = t.replace(/\r?\n/g, '\r\n'); } const n = text.split(f).length - 1; if (n !== 1) throw new Error(`${name}: expected exactly 1 match, got ${n}: ${from.slice(0, 90)}`); return text.replace(f, () => t); }

const DREAM_CTL = fs.readFileSync(path.join(__dirname, 'agent_dreamCtl.js'), 'utf8'); const DREAM_FLAG = fs.readFileSync(path.join(__dirname, 'agent_dreamFlag.js'), 'utf8');

function buildAgent() {
  const got = treeHash(R1_AGENT); if (got !== R1_SHA) throw new Error(`R1 agent tree changed: ${got}`);
  if (fs.existsSync(DEST)) { console.log(`agent copy exists: ${treeHash(DEST)}`); return treeHash(DEST); }
  copyDir(R1_AGENT, DEST);
  const F = path.join(DEST, 'brain', 'modelLayers.js'); let s = fs.readFileSync(F, 'utf8');
  s = subIn(s, 'decl', 'const STEP_UP = (process.env.ACT_STEP_UP',
    "// GD study (SANDBOX ONLY; default off = R1's tree): Gather ground words, R1 for Gather walks, Gather own-distribution sampling.\n" +
    "const GATHER_GROUND = () => (process.env.MINDBOT_GATHER_GROUND || '').trim().toLowerCase() === 'on';\n" +
    "const WALK_FRESH_GATHER = () => (process.env.MINDBOT_WALK_FRESH_GATHER || '').trim().toLowerCase() === 'on';\n" +
    "const GATHER_SAMPLE = () => (process.env.GATHER_SAMPLE || '').trim().toLowerCase() === 'on';\n" +
    "const ASK_FRESH = () => (process.env.MINDBOT_ASK_FRESH || '').trim().toLowerCase() === 'on';\n" +
    'const STEP_UP = (process.env.ACT_STEP_UP');
  s = subIn(s, 'situation', "(ATOMIC() && layer === 'survival' && DROP_WORDS() ? groundWords(o) : '')",
    "(ATOMIC() && ((layer === 'survival' && DROP_WORDS()) || (layer === 'gather' && GATHER_GROUND())) ? groundWords(o) : '')");
  s = subIn(s, 'logQuestion qpos', '...(WALK_FRESH() ? { qpos } : {})', '...(WALK_FRESH() || WALK_FRESH_GATHER() ? { qpos } : {})');
  s = subIn(s, 'actForModel r1', "if (act && WALK_FRESH() && answer.layer === 'survival' && act.type === 'walk' && movedSince(answer.qpos, answer.curpos)) {",
    "if (act && act.type === 'walk' && ((WALK_FRESH() && answer.layer === 'survival') || (WALK_FRESH_GATHER() && answer.layer === 'gather')) && movedSince(answer.qpos, answer.curpos)) {");
  // 5. MINDBOT_ASK_FRESH=on: settle() before a decision awaits a fresh Survival/Gather answer when the standing one is to a position the body has left
  s = subIn(s, 'consider ask', "if (due && !st.busy && now() - down > 30000) ask(layer, o, drives, extra); // fire and forget: the body doesn't wait",
    "if (due && !st.busy && st.askedTick !== ticks && now() - down > 30000) st.inflight = ask(layer, o, drives, extra); // fire and forget: the body doesn't wait");
  s = subIn(s, 'settle', '    tick() { ticks += 1; },',
    '    tick() { ticks += 1; },\n' +
    '    /** GD (MINDBOT_ASK_FRESH=on; SANDBOX ONLY): before this tick decides, a Survival or Gather standing answer to an observation the body has\n' +
    '     *  moved away from (> R1_MOVE), or none, is replaced by AWAITING a fresh answer to the CURRENT observation (asked once; the regular\n' +
    '     *  question of this tick is not asked again). No tick is skipped; nothing about the choice changes. Never delays a tick with a hostile within 6. */\n' +
    '    async settle(o, drives) {\n' +
    '      if (!ASK_FRESH()) return null;\n' +
    "      if ((o.nearbyEntities || []).some((e) => e.hostile && e.distance != null && e.distance <= 6)) return 'hostile';\n" +
    '      const here = posOf(o); const did = [];\n' +
    "      for (const layer of ['survival', 'gather']) {\n" +
    "        if (modeOf(layer) === 'off' || !state[layer]) continue;\n" +
    '        const st = state[layer];\n' +
    '        if (st.busy && st.inflight) { try { await st.inflight; } catch (_) { /* none */ } }\n' +
    '        if (!st.answer || movedSince(st.answer.qpos, here) || now() - st.answer.at >= FRESH_MS) { st.askedTick = ticks; st.inflight = ask(layer, o, drives, {}); await st.inflight; did.push(layer); }\n' +
    '      }\n' +
    '      return did;\n' +
    '    },');
  s = subIn(s, 'dream yield', '  function actForModel(answer) {\n    const act = actForModel0(answer);',
    "  function actForModel(answer) {\n    if (require('./dreamFlag').yieldNow(answer.layer)) { answer.pickInfo = null; answer.yieldWhy = 'dream_yield'; return null; } // GD dream probes only (env-gated)\n    const act = actForModel0(answer);");
  s = subIn(s, 'sample',"if (answer.layer === 'survival' && SURVIVAL_SAMPLE()) {", "if ((answer.layer === 'survival' && SURVIVAL_SAMPLE()) || (answer.layer === 'gather' && GATHER_SAMPLE())) {");
  fs.writeFileSync(F, s);
  fs.writeFileSync(path.join(DEST, 'brain', 'dreamCtl.js'), DREAM_CTL);
  fs.writeFileSync(path.join(DEST, 'brain', 'dreamFlag.js'), DREAM_FLAG);
  const L = path.join(DEST, 'loop.js'); let l = fs.readFileSync(L, 'utf8');
  l = subIn(l, 'loop decide', '  const action = await (opts.decide || decide)(drives, observation);\n',
    "  const action = require('./brain/dreamCtl').filter(await (opts.decide || decide)(drives, observation), observation); // GD: identity unless MINDBOT_DREAM_CTL (dream probes only)\n");
  l = subIn(l, 'loop hold', '    result = await execute(bot, action);\n', "    result = action && action.dreamHold ? { ok: true, did: 'dream hold (the forced act runs on)' } : await execute(bot, action); // GD: dreamHold only in dream probes\n");
  l = subIn(l, 'loop scan', '    positions = bot.findBlocks({ matching, maxDistance: 8, count: 32 }) || [];',
    "    // GD (MINDBOT_SCAN_ALL=on; SANDBOX ONLY): the scan no longer stops at the 32 nearest positions of ANY interesting block (smoke 12-05: grass,\n" +
    "    // dirt and stone filled the 32 and a log 3 blocks away was never seen). Still 8 blocks, still the nearest of each kind, still 5 kinds.\n" +
    "    positions = bot.findBlocks({ matching, maxDistance: 8, count: (process.env.MINDBOT_SCAN_ALL || '').trim().toLowerCase() === 'on' ? 4096 : 32 }) || [];");
  fs.writeFileSync(L, l);
  const AC = path.join(DEST, 'actions', 'actions.js'); let ac = fs.readFileSync(AC, 'utf8');
  ac = subIn(ac, 'idle fix', "      if (bot.pathfinder && typeof bot.pathfinder.stop === 'function') bot.pathfinder.stop();",
    "      // GD (MINDBOT_IDLE_FIX=on; SANDBOX ONLY): mineflayer-pathfinder's stop() only sets a flag that is cleared when a path node is reached; with\n" +
    "      // no path running the flag lingers and cancels the NEXT goal the moment it is set (smoke 12-05: 19 of 19 walks right after an idle tick\n" +
    "      // failed, in GD and in R1's own episodes). When nothing is moving, the goal is cleared directly instead. Off = unchanged.\n" +
    "      if (bot.pathfinder && typeof bot.pathfinder.stop === 'function') { if ((process.env.MINDBOT_IDLE_FIX || '').trim().toLowerCase() === 'on' && typeof bot.pathfinder.isMoving === 'function' && !bot.pathfinder.isMoving() && typeof bot.pathfinder.setGoal === 'function') bot.pathfinder.setGoal(null); else bot.pathfinder.stop(); }");
  fs.writeFileSync(AC, ac);
  const I = path.join(DEST, 'index.js'); let ix = fs.readFileSync(I, 'utf8');
  ix = subIn(ix, 'index decideFn', 'const decideFn = layersMode\n  ? (conversation ? async (drives, o) => { const a = await stackDecide(drives, o);',
    "// GD (MINDBOT_ASK_FRESH=on): settle the model layers' answers to the current observation before the stack decides (modelLayers.settle).\n" +
    'const stackDecideGD = modelLayers && modelLayers.settle ? async (drives, o) => { try { o.settled = await modelLayers.settle(o, drives); } catch (_) { /* never */ } return stackDecide(drives, o); } : stackDecide;\n' +
    'const decideFn = layersMode\n  ? (conversation ? async (drives, o) => { const a = await stackDecideGD(drives, o);');
  ix = subIn(ix, 'index decideFn tail', 'conversation.observe(o, a, drives); } catch (_) { /* talk must never stop the body */ } return a; } : stackDecide)',
    'conversation.observe(o, a, drives); } catch (_) { /* talk must never stop the body */ } return a; } : stackDecideGD)');
  fs.writeFileSync(I, ix);
  const t = treeHash(DEST); console.log(`GD agent tree ${t}`); return t;
}
if (require.main === module) buildAgent();
module.exports = { DEST, buildAgent };
