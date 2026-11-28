"""Generate sp4env.js from the frozen sp2env.js by explicit, asserted substitutions (so the diff to SP2/SP3 is reviewable).
  python make_sp4env.py"""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
s = open(os.path.join(HERE, "..", "sp2", "sp2env.js"), encoding="utf8").read()


def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a))
    s = s.replace(a, b)


rep("// SP2 (overnight engineering experiment", """// SP4 (transfer/retention brief mindbot-transfer-retention-integration-execution-20261128.md): GENERATED from
// sp2env.js by make_sp4env.py. Same neutral motors, observation, facts-in-words, reset assistance and decide() seam
// as SP2/SP3. Additions: SP4_WORLD=flat|nat selects the server (flat = copy of the SP2 arena world + fresh layouts
// RA/RB; nat = ordinary default-generated terrain, layout N, per-episode surface heights from a pre-play scan).
//   node sp4env.js prepare | scan | run <job> <out>
// ---- original SP2 header follows ----
// SP2 (overnight engineering experiment""")
rep("const HOME = path.join(M, 'sandbox', 'sp2');\nconst SERVER = path.join(HOME, 'server');",
    "const HOME = path.join(M, 'sandbox', 'sp4');\nconst WORLD = process.env.SP4_WORLD || 'flat';\nconst SERVER = path.join(HOME, `server-${WORLD}`);")
rep("  MC_PORT: 25568, RCON_PORT: 25578, VERSION: '1.21.4', BOT: 'MindBot',",
    "  MC_PORT: WORLD === 'nat' ? 25571 : 25570, RCON_PORT: WORLD === 'nat' ? 25581 : 25580, VERSION: '1.21.4', BOT: 'MindBot',")
rep("  CENTER: { A: [0, 0], B: [300, 0] }, B_HALF: 30, B_DENSITY: 0.22, B_SEED: 20261128,",
    "  CENTER: { A: [0, 0], B: [300, 0], RA: [0, 600], RB: [600, 600], N: [0, 0] }, B_HALF: 30, B_DENSITY: 0.22, B_SEED: 20261128,\n"
    "  OBST: { B: 20261128, RB: 20261201 }, NAT_SEED: 4404, NAT_HALF: 96,")
rep("const say = (s) => { const l = `[sp2] ${iso()} ${s}`;", "const say = (s) => { const l = `[sp4:${WORLD}] ${iso()} ${s}`;")
rep("fs.appendFileSync(path.join(HOME, 'sp2.log'), l + '\\n'); };", "fs.appendFileSync(path.join(HOME, 'sp4env.log'), l + '\\n'); };")
rep("function obstacleCells() { const r = rng(CFG.B_SEED); const out = []; const [cx, cz] = CFG.CENTER.B;",
    "function obstacleCells(L = 'B') { const r = rng(CFG.OBST[L]); const out = []; const [cx, cz] = CFG.CENTER[L];")

a = s.index("async function prepare() {")
b = s.index("// ---------------------------------------------------------------- the small policy")
PREP = open(os.path.join(HERE, "sp4env_prepare.js.part"), encoding="utf8").read()
s = s[:a] + PREP + "\n" + s[b:]

rep("async function resetTo(bot, rcon, ep, Y) {",
    "async function resetTo(bot, rcon, ep, Y0) {\n  const Y = ep.y != null ? ep.y : Y0; const ZY = ep.zy != null ? ep.zy : Y;")
rep("  if (ep.layout === 'B') { // the start cell", "  if (CFG.OBST[ep.layout]) { // the start cell")
rep("  await rcon.command(`summon minecraft:zombie ${zx} ${Y} ${zz} {", "  await rcon.command(`summon minecraft:zombie ${zx} ${ZY} ${zz} {")
rep("  return { zSummon: [zx, Y, zz] };", "  return { zSummon: [zx, ZY, zz], y: Y };")
rep("async function restoreB(rcon, ep, Y, cellSet) {", "async function restoreB(rcon, ep, Y0, cellSet) {\n  const Y = ep.y != null ? ep.y : Y0;")
rep("  if (ep.layout !== 'B') return;", "  if (!CFG.OBST[ep.layout]) return;")
rep("  const cellSet = new Set(obstacleCells().map(([x, z]) => `${x},${z}`));",
    "  const cellSet = new Set(Object.keys(CFG.OBST).flatMap((L) => obstacleCells(L).map(([x, z]) => `${x},${z}`)));")
rep("  const arena = JSON.parse(fs.readFileSync(path.join(HOME, 'arena.json'), 'utf8'));",
    "  const arena = { Y: -60 }; // flat surface; nat episodes carry their own y / zy")
rep("    if (cmd === 'prepare') return prepare();", "    if (cmd === 'prepare') return prepare();\n    if (cmd === 'scan') return scan();")
rep("  const job = JSON.parse(fs.readFileSync(jobFile, 'utf8'));",
    "  const job = JSON.parse(fs.readFileSync(jobFile, 'utf8'));\n  if (job.world !== WORLD) throw new Error(`job world ${job.world} != server world ${WORLD} (refusing)`); // after the 19:57Z wrong-world probe")
rep("module.exports = { decide,", "module.exports = { WORLD, decide,")
open(os.path.join(HERE, "sp4env.js"), "w", encoding="utf8").write(s)
print("wrote sp4env.js")
