"""SP5 environment = the frozen SP4 environment (sp4/sp4env.js, sha c739c988...) with asserted, purely additive edits:
  - HOME sandbox/sp5 (its own COPY of the sp4 flat world; sandbox/sp4 stays immutable), log prefix sp5;
  - fresh held-out layouts (never used by SP2/SP3/SP4/SP4E or the SP5 diagnosis):
      new-skill test:  UF pillars (density .30, seed 51, centre 1800,600)   UG walls (110 segments, seed 52, 1800,-600)
      retention test:  QC open (0,1200)                                      QD pillars (.22, seed 53, 600,1200)
    training/collection layouts remain TB/TC (already in the copied world).
  - prepare3 builds UF/UG/QC/QD once (cobblestone, 2 high), exactly like prepare2.
Body, motors, observation, situation text, Qwen call, decision chain and episode logic are byte-identical.
  python sp5/make_sp5env.py   -> sp5/sp5env.js
"""
import hashlib, os
HERE = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(HERE, "..", "sp4", "sp4env.js")
s = open(src, encoding="utf8").read()
assert hashlib.sha256(open(src, "rb").read()).hexdigest() == "c739c988afbf1e857179f0e900029cde6afcbc857e01d7e3ec1525d75a175278"


def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:90], s.count(a))
    s = s.replace(a, b)


rep("const HOME = path.join(M, 'sandbox', 'sp4');", "const HOME = path.join(M, 'sandbox', 'sp5');")
rep("const say = (s) => { const l = `[sp4:${WORLD}] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'sp4env.log'), l + '\\n'",
    "const say = (s) => { const l = `[sp5:${WORLD}] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'sp5env.log'), l + '\\n'")
rep("TD: [1200, 600], TE: [1200, -600], QA: [0, -600], QB: [600, -600] },",
    "TD: [1200, 600], TE: [1200, -600], QA: [0, -600], QB: [600, -600], UF: [1800, 600], UG: [1800, -600], QC: [0, 1200], QD: [600, 1200] },")
rep("OBST: { B: 20261128, RB: 20261201, TB: 31, TD: 33, QB: 35 },", "OBST: { B: 20261128, RB: 20261201, TB: 31, TD: 33, QB: 35, UF: 51, QD: 53 },")
rep("DENS: { B: 0.22, RB: 0.22, TB: 0.30, TD: 0.30, QB: 0.22 }, WALLS: { TC: 32, TE: 34 },",
    "DENS: { B: 0.22, RB: 0.22, TB: 0.30, TD: 0.30, QB: 0.22, UF: 0.30, QD: 0.22 }, WALLS: { TC: 32, TE: 34, UG: 52 },")
rep("// Natural-terrain heightmap (pre-play", """async function prepare3() {
  if (WORLD !== 'flat') throw new Error('prepare3 is for SP4_WORLD=flat');
  const out = path.join(HOME, 'arena-flat-s5.json'); if (fs.existsSync(out)) { say('SP5 layouts exist (kept)'); return; }
  const { java, rcon } = await startServer();
  try {
    const Y = -60; const made = {};
    for (const L of ['UF', 'UG', 'QC', 'QD']) {
      const [cx, cz] = CFG.CENTER[L]; await rcon.command(`forceload add ${cx - 40} ${cz - 40} ${cx + 40} ${cz + 40}`);
      const cells = OB(L) ? obstacleCells(L) : []; for (const [x, z] of cells) await rcon.command(`fill ${x} ${Y} ${z} ${x} ${Y + 1} ${z} minecraft:cobblestone`);
      made[L] = cells.length;
    }
    await rcon.command('kill @e[type=!minecraft:player]');
    fs.writeFileSync(out, JSON.stringify({ prepared: iso(), Y, centers: CFG.CENTER, cells: made, dens: CFG.DENS, walls: CFG.WALLS }, null, 1)); say(`SP5 layouts ${JSON.stringify(made)}`);
  } finally { await stopServer(java, rcon); }
}

// Natural-terrain heightmap (pre-play""")
rep("    if (cmd === 'prepare2') return prepare2();", "    if (cmd === 'prepare2') return prepare2();\n    if (cmd === 'prepare3') return prepare3();")
open(os.path.join(HERE, "sp5env.js"), "w", encoding="utf8").write(s)
print("sp5env.js written", hashlib.sha256(s.encode("utf8")).hexdigest()[:12])
