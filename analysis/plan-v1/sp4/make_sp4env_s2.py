"""SP4 Stage 2 layout additions, applied ON TOP of the generated sp4env.js (run make_sp4env.py first), only after
Stage 1 finished (Stage-1 jobs reload sp4env.js per job). Purely additive: RB/B cells must stay byte-identical
(checked by sp4.test.js). New flat-world layouts:
  training:  TB pillars (density .30, seed 31, -600,600)   TC walls (110 segments len 3-6, seed 32, -600,-600)
  new-skill test (fresh): TD pillars (.30, seed 33, 1200,600)  TE walls (seed 34, 1200,-600)
  original-skill retention test (fresh): QA open (0,-600)   QB pillars (.22, seed 35, 600,-600)
  python make_sp4env.py && python make_sp4env_s2.py"""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
f = os.path.join(HERE, "sp4env.js")
s = open(f, encoding="utf8").read()
assert "WALLS" not in s, "already applied"


def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:90], s.count(a))
    s = s.replace(a, b)


rep("  OBST: { B: 20261128, RB: 20261201 }, NAT_SEED: 4404, NAT_HALF: 96,",
    "  OBST: { B: 20261128, RB: 20261201, TB: 31, TD: 33, QB: 35 }, NAT_SEED: 4404, NAT_HALF: 96,\n"
    "  DENS: { B: 0.22, RB: 0.22, TB: 0.30, TD: 0.30, QB: 0.22 }, WALLS: { TC: 32, TE: 34 }, WALL_SEGMENTS: 110,")
rep("  CENTER: { A: [0, 0], B: [300, 0], RA: [0, 600], RB: [600, 600], N: [0, 0] },",
    "  CENTER: { A: [0, 0], B: [300, 0], RA: [0, 600], RB: [600, 600], N: [0, 0], TB: [-600, 600], TC: [-600, -600], TD: [1200, 600], TE: [1200, -600], QA: [0, -600], QB: [600, -600] },")
rep("function obstacleCells(L = 'B') { const r = rng(CFG.OBST[L]); const out = []; const [cx, cz] = CFG.CENTER[L];",
    "const OB = (L) => !!(CFG.OBST[L] || CFG.WALLS[L]);\n"
    "function wallCells(L) { const r = rng(CFG.WALLS[L]); const [cx, cz] = CFG.CENTER[L]; const set = new Set(); for (let k = 0; k < CFG.WALL_SEGMENTS; k++) { const x0 = Math.floor((r() * 2 - 1) * 28); const z0 = Math.floor((r() * 2 - 1) * 28); const alongX = r() < 0.5; const len = 3 + Math.floor(r() * 4); for (let i = 0; i < len; i++) set.add(`${cx + x0 + (alongX ? i : 0)},${cz + z0 + (alongX ? 0 : i)}`); } return [...set].map((c) => c.split(',').map(Number)); }\n"
    "function obstacleCells(L = 'B') { if (CFG.WALLS[L]) return wallCells(L); const dens = CFG.DENS[L] != null ? CFG.DENS[L] : CFG.B_DENSITY; const r = rng(CFG.OBST[L]); const out = []; const [cx, cz] = CFG.CENTER[L];")
rep("if (r() < CFG.B_DENSITY) out.push([cx + x, cz + z]); return out; }", "if (r() < dens) out.push([cx + x, cz + z]); return out; }")
rep("  if (CFG.OBST[ep.layout]) { // the start cell", "  if (OB(ep.layout)) { // the start cell")
rep("  if (!CFG.OBST[ep.layout]) return;", "  if (!OB(ep.layout)) return;")
rep("  const cellSet = new Set(Object.keys(CFG.OBST).flatMap((L) => obstacleCells(L).map(([x, z]) => `${x},${z}`)));",
    "  const cellSet = new Set([...Object.keys(CFG.OBST), ...Object.keys(CFG.WALLS)].flatMap((L) => obstacleCells(L).map(([x, z]) => `${x},${z}`)));")
# prepare2: build the Stage-2 layouts in the flat world copy (once)
rep("// Natural-terrain heightmap", """async function prepare2() {
  if (WORLD !== 'flat') throw new Error('prepare2 is for SP4_WORLD=flat');
  const out = path.join(HOME, 'arena-flat-s2.json'); if (fs.existsSync(out)) { say('stage-2 layouts exist (kept)'); return; }
  const { java, rcon } = await startServer();
  try {
    const Y = -60; const made = {};
    for (const L of ['TB', 'TC', 'TD', 'TE', 'QA', 'QB']) {
      const [cx, cz] = CFG.CENTER[L]; await rcon.command(`forceload add ${cx - 40} ${cz - 40} ${cx + 40} ${cz + 40}`);
      const cells = OB(L) ? obstacleCells(L) : []; for (const [x, z] of cells) await rcon.command(`fill ${x} ${Y} ${z} ${x} ${Y + 1} ${z} minecraft:cobblestone`);
      made[L] = cells.length;
    }
    await rcon.command('kill @e[type=!minecraft:player]');
    fs.writeFileSync(out, JSON.stringify({ prepared: iso(), Y, centers: CFG.CENTER, cells: made, dens: CFG.DENS, walls: CFG.WALLS }, null, 1)); say(`stage-2 layouts ${JSON.stringify(made)}`);
  } finally { await stopServer(java, rcon); }
}

// Natural-terrain heightmap""")
rep("    if (cmd === 'scan') return scan();", "    if (cmd === 'scan') return scan();\n    if (cmd === 'prepare2') return prepare2();")
rep("module.exports = { WORLD, decide,", "module.exports = { OB, wallCells, WORLD, decide,")
open(f, "w", encoding="utf8").write(s)
print("stage-2 layouts applied to sp4env.js")
