// R1 study (observation-action consistency repair; user-authorized 2026-12-04 "Build and test R1"; SANDBOX ONLY).
// Builds, by ASSERTED substitution (each must match exactly once):
//   1. the agent copy sandbox/r1-arr/code/agent/src from the FROZEN MC tree (sandbox/mc-arr/code/agent/src, sha checked against the MC
//      manifest) + ONE env-gated repair in brain/modelLayers.js. MINDBOT_WALK_FRESH=on: a Survival answer is to an earlier
//      observation (questions are fire-and-forget); if the body has moved > 0.5 block (horizontal or vertical) since the question's
//      own observation, a Survival WALK answer does not act this tick (yieldWhy 'moved'); the next answer, asked where the body now
//      is, can. Nothing about drops, ground or any target skill; no hand-written act replaces the dropped walk (the rest of the stack
//      runs exactly as it does whenever Survival yields). Default off = the MC tree's behaviour, byte-for-byte in every code path
//      (the gate is read per call; with it off the wrapper returns the old function's result unchanged).
//   2. the runner r1_arr.js from multicycle/mc_arr.js (own home sandbox/r1-arr, ports MC 25680 / RCON 25690 / service 3064, per-arm env
//      plan.armEnv[arm] on top of the identical MC ARM_ENV, mc3 copied in sha-checked).
//   node make_r1.js            (idempotent for the runner; refuses to rebuild an existing agent copy)
const fs = require('fs'); const path = require('path');
const { treeHash } = require('../multicycle/make_agent.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const MC_AGENT = path.join(M, 'sandbox', 'mc-arr', 'code', 'agent', 'src');
const DEST = path.join(M, 'sandbox', 'r1-arr', 'code', 'agent', 'src');
const noPyc = (n) => n === '__pycache__' || n === 'node_modules';
function copyDir(s, d) { fs.mkdirSync(d, { recursive: true }); for (const e of fs.readdirSync(s, { withFileTypes: true })) { if (noPyc(e.name)) continue; const a = path.join(s, e.name); const b = path.join(d, e.name); if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b); } }
function subIn(text, name, from, to) { let f = from; let t = to; if (text.includes('\r\n')) { f = f.replace(/\r?\n/g, '\r\n'); t = t.replace(/\r?\n/g, '\r\n'); } const n = text.split(f).length - 1; if (n !== 1) throw new Error(`${name}: expected exactly 1 match, got ${n}: ${from.slice(0, 90)}`); return text.replace(f, () => t); }

const R1_DECL = `const FRESH_MS = 15000; // an answer older than this no longer stands
// R1 study (analysis/plan-v1/r1; SANDBOX ONLY): MINDBOT_WALK_FRESH=on. Observation-action consistency for Survival walks. An answer is
// to an EARLIER observation (asked fire-and-forget); if the body has moved more than R1_MOVE blocks (horizontally or vertically) since
// that question's own observation, a Survival WALK answer does not act (yieldWhy 'moved'); the layer's next answer is asked where the
// body now is. Decides nothing about ground or drops. Default off = unchanged.
const WALK_FRESH = () => (process.env.MINDBOT_WALK_FRESH || '').trim().toLowerCase() === 'on'; const R1_MOVE = 0.5;
const posOf = (o) => (o && o.position && Number.isFinite(o.position.x) ? { x: o.position.x, y: o.position.y, z: o.position.z } : null); // a COPY (o.position is the live entity vector)
const movedSince = (a, b) => !a || !b || Math.hypot(a.x - b.x, a.z - b.z) > R1_MOVE || Math.abs(a.y - b.y) > R1_MOVE;`;

function buildAgent() {
  const man = JSON.parse(fs.readFileSync(path.join(M, 'sandbox', 'mc-arr', 'manifest.json'), 'utf8'));
  const got = treeHash(MC_AGENT); if (got !== man.agentTreeSha) throw new Error(`MC agent tree changed: ${got} vs manifest ${man.agentTreeSha}`);
  if (fs.existsSync(DEST)) { console.log(`agent copy exists: ${treeHash(DEST)}`); return treeHash(DEST); }
  copyDir(MC_AGENT, DEST);
  const F = path.join(DEST, 'brain', 'modelLayers.js'); let s = fs.readFileSync(F, 'utf8');
  s = subIn(s, 'modelLayers decl', 'const FRESH_MS = 15000; // an answer older than this no longer stands', R1_DECL);
  // the question's own observation position, copied before any await (situation words are computed from the same o synchronously)
  s = subIn(s, 'modelLayers ask', '    const st = state[layer];\n    st.busy = true;\n', '    const st = state[layer];\n    st.busy = true;\n    const qpos = posOf(o); // R1\n');
  s = subIn(s, 'modelLayers answer', 'patch, ranked, tie, uses: 0 };', 'patch, ranked, tie, uses: 0, qpos };');
  s = subIn(s, 'modelLayers logQuestion', "logQuestion({ ...(v2 ? { obs: 'v2' } : {}), ts: st.answer.q,", "logQuestion({ ...(v2 ? { obs: 'v2' } : {}), ...(WALK_FRESH() ? { qpos } : {}), ts: st.answer.q,");
  // where the body is at the tick the answer would act
  s = subIn(s, 'modelLayers consider', "    st.status = 'answered';\n", "    st.status = 'answered';\n    a.curpos = posOf(o); // R1 (read only by the gated wrapper)\n");
  s = subIn(s, 'modelLayers actForModel', '  function actForModel(answer) {\n    if (answer.unsafe)',
    "  function actForModel(answer) {\n    const act = actForModel0(answer);\n" +
    "    if (act && WALK_FRESH() && answer.layer === 'survival' && act.type === 'walk' && movedSince(answer.qpos, answer.curpos)) {\n" +
    "      answer.r1 = { dropped: answer.pickInfo ? answer.pickInfo.key : null }; answer.pickInfo = null; answer.yieldWhy = 'moved'; return null;\n" +
    "    }\n    return act;\n  }\n  function actForModel0(answer) {\n    if (answer.unsafe)");
  s = subIn(s, 'modelLayers exports', 'module.exports = { groundWords, ATOMIC,', 'module.exports = { movedSince, posOf, groundWords, ATOMIC,');
  fs.writeFileSync(F, s);
  const t = treeHash(DEST); console.log(`R1 agent tree ${t}`); return t;
}

function buildRunner() {
  const SRC = path.join(__dirname, '..', 'multicycle', 'mc_arr.js'); let s = fs.readFileSync(SRC, 'utf8'); const N = 'r1_arr';
  const sub = (a, b) => { s = subIn(s, N, a, b); };
  sub('// MC arranged-episode runner: DERIVED by make_mc_tools.js from fall-retention/fall_arr.js (asserted substitutions). FALL header follows.',
    '// R1 arranged-episode runner: DERIVED by r1/make_r1.js from multicycle/mc_arr.js (asserted substitutions; per-arm env plan.armEnv). MC/FALL header follows.\n// MC arranged-episode runner: DERIVED by make_mc_tools.js from fall-retention/fall_arr.js (asserted substitutions). FALL header follows.');
  sub("const S = require('./scen.js');", "const S = require('../multicycle/scen.js');");
  sub("const HOME = path.join(M, 'sandbox', 'mc-arr');", "const HOME = path.join(M, 'sandbox', 'r1-arr'); const MC_PATCHES = path.join(M, 'sandbox', 'mc-arr', 'code', 'logs', 'layers', 'patches');");
  sub("const LOCK = path.join(HOME, 'mc-arr.lock');", "const LOCK = path.join(HOME, 'r1-arr.lock');");
  sub('MC_PORT: 25660, RCON_PORT: 25670, CORTEX_PORT: 3060,', 'MC_PORT: 25680, RCON_PORT: 25690, CORTEX_PORT: 3064,');
  sub("const LIN = require('./lineage.js');", "const LIN = require('../multicycle/lineage.js');");
  sub("const { treeHash } = require('./make_agent.js');", "const { treeHash } = require('../multicycle/make_agent.js');");
  sub('const l = `[mc-arr] ${iso()} ${s}`;', 'const l = `[r1-arr] ${iso()} ${s}`;');
  sub("fs.appendFileSync(path.join(HOME, 'mc-arr.log'), l + '\\n');", "fs.appendFileSync(path.join(HOME, 'r1-arr.log'), l + '\\n');");
  sub('  execSync(`"${process.execPath}" "${path.join(__dirname, \'make_agent.js\')}" "${AGENT}"`, { stdio: \'inherit\' });',
    "  if (!fs.existsSync(path.join(AGENT, 'src'))) throw new Error('agent copy missing: run r1/make_r1.js first');");
  sub("  for (const k of ['f1', 's1', 'a0']) if (sha(fs.readFileSync(path.join(PATCHES, ADAPTER[k]))) !== SHA[k]) throw new Error(`${k} copy sha mismatch`);",
    "  for (const k of ['f1', 's1', 'a0']) if (sha(fs.readFileSync(path.join(PATCHES, ADAPTER[k]))) !== SHA[k]) throw new Error(`${k} copy sha mismatch`);\n" +
    "  for (const k of ['mc3']) { const d = path.join(PATCHES, ADAPTER[k]); if (!fs.existsSync(d)) fs.copyFileSync(path.join(MC_PATCHES, ADAPTER[k]), d); if (sha(fs.readFileSync(d)) !== LIN.sha(k)) throw new Error(`${k} copy sha mismatch`); }");
  sub("motd: 'MindBot MC-ARR SANDBOX'", "motd: 'MindBot R1-ARR SANDBOX'");
  sub("by: 'mc-arr setup'", "by: 'r1-arr setup'");
  sub("by: 'mc-arr', note: 'MC sandbox arm (sandbox service only)'", "by: 'r1-arr', note: 'R1 sandbox arm (sandbox service only)'");
  sub('const rec = { sample: !!plan.sample, id: ep.id,', 'const rec = { armEnv: (plan.armEnv || {})[ep.arm] || {}, sample: !!plan.sample, id: ep.id,');
  sub("Object.assign(env, man.env, ARM_ENV, plan.sample ? { SURVIVAL_SAMPLE: 'on' } : {},", "Object.assign(env, man.env, ARM_ENV, (plan.armEnv || {})[ep.arm] || {}, plan.sample ? { SURVIVAL_SAMPLE: 'on' } : {},");
  sub("  if (!plan.arms) throw new Error('plan has no arms'); ARMS = plan.arms;", "  if (!plan.arms) throw new Error('plan has no arms'); ARMS = plan.arms; for (const e of Object.values(plan.armEnv || {})) for (const k of Object.keys(e)) if (k !== 'MINDBOT_WALK_FRESH') throw new Error(`armEnv may only set MINDBOT_WALK_FRESH (got ${k})`);");
  // residual check: the only remaining mc-arr reference is the read-only source of the mc3 adapter
  const left = s.split('\n').filter((l) => /mc-arr/.test(l.replace(/\/\/.*$/, '')) && !/MC_PATCHES = path\.join\(M, 'sandbox', 'mc-arr'/.test(l));
  if (left.length) throw new Error(`residual mc-arr references:\n${left.join('\n')}`);
  fs.writeFileSync(path.join(__dirname, 'r1_arr.js'), s); console.log('r1_arr.js written');
}
if (require.main === module) { buildAgent(); buildRunner(); }
module.exports = { DEST };
