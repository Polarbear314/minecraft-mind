"""Survival-cumulative (SC) environment = the frozen SP5 environment (sp5/sp5env.js, sha 5505840b...) with asserted,
purely ADDITIVE edits (RETROSPECTIVE.md section 4):
  - HOME sandbox/sc (its own byte COPY of sp5/server-flat; SP5 stays immutable), own ports 25572/25582, log prefix sc;
  - fire-field layouts (SOUL FIRE on soul soil, 2 damage per contact; doFireTick false so it never spreads or burns out;
    dev probe 01:35Z with ordinary fire showed only ~0.6 HP per flagged move, recorded in sandbox/sc/probe-fire-v0):
      collection/training FA (seed 61), FB (62); development FC (63); held-out new-skill test FT (71), FU (72);
    fresh hazard-free retention-test layouts QE (open) and QF (pillars .22, seed 75);
  - observation superset: fire-in-path flags per walk direction (cells the body's 0.6-wide box would overlap over the
    next 2.25 blocks of an axis walk; median walk 1.9-2.2 blocks), plus burning from the SERVER (data get entity Fire > 0).  The situation text gets
    ' Fire is in my path within 2 blocks to the <dirs>.' only when a flag is set and ' I am on fire.' only while
    burning, so hazard-free situations are byte-identical to S1's interface.  obs (8 dims, the C1 input) is unchanged;
    obs2 = obs + 4 fire flags + burning (C3 input) is logged alongside.
  - reset: the body is teleported to its (fire-free) start and the episode waits until the server reports it is not
    burning (max 15 s) before healing and summoning, so burns never carry across episodes; the zombie's cell is cleared
    of fire and restored afterwards (as pillars are).
  - per step: server Fire ticks after the step (fireEnd) and whether the feet cell is fire (inFireEnd) are logged.
Body, motors, menu, Qwen call, read-out, decision chain, 20 x 0.5 s exposure and damage accounting are unchanged.
  python survival-cumulative/make_scenv.py   -> survival-cumulative/scenv.js
"""
import hashlib, os
HERE = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(HERE, "..", "sp5", "sp5env.js")
s = open(src, encoding="utf8").read()
assert hashlib.sha256(open(src, "rb").read()).hexdigest() == "5505840b4fa0b26526ec10fde2553773ee8bb4b854f460f4b64323487cf8512b"


def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:90], s.count(a))
    s = s.replace(a, b)


rep("const HOME = path.join(M, 'sandbox', 'sp5');", "const HOME = path.join(M, 'sandbox', 'sc');")
rep("MC_PORT: WORLD === 'nat' ? 25571 : 25570, RCON_PORT: WORLD === 'nat' ? 25581 : 25580,",
    "MC_PORT: WORLD === 'nat' ? 25571 : 25572, RCON_PORT: WORLD === 'nat' ? 25581 : 25582,")
rep("const say = (s) => { const l = `[sp5:${WORLD}] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'sp5env.log'), l + '\\n'",
    "const say = (s) => { const l = `[sc:${WORLD}] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'scenv.log'), l + '\\n'")
rep("UF: [1800, 600], UG: [1800, -600], QC: [0, 1200], QD: [600, 1200] },",
    "UF: [1800, 600], UG: [1800, -600], QC: [0, 1200], QD: [600, 1200], FA: [-1200, 600], FB: [-1200, -600], FC: [-1200, 1200], FT: [2400, 600], FU: [2400, -600], QE: [1200, 1200], QF: [1800, 1200] },")
rep("OBST: { B: 20261128, RB: 20261201, TB: 31, TD: 33, QB: 35, UF: 51, QD: 53 },", "OBST: { B: 20261128, RB: 20261201, TB: 31, TD: 33, QB: 35, UF: 51, QD: 53, QF: 75 },")
rep("DENS: { B: 0.22, RB: 0.22, TB: 0.30, TD: 0.30, QB: 0.22, UF: 0.30, QD: 0.22 },", "DENS: { B: 0.22, RB: 0.22, TB: 0.30, TD: 0.30, QB: 0.22, UF: 0.30, QD: 0.22, QF: 0.22 },")
rep("WALL_SEGMENTS: 110,\n};", "WALL_SEGMENTS: 110,\n  FIRE: { FA: 61, FB: 62, FC: 63, FT: 71, FU: 72 }, FIRE_DENS: 0.12, FIRE_REACH: 2.25, FIRE_BLOCK: 'soul_fire',\n};")
# fire cells (deterministic, same generator shape as pillar fields)
rep("async function startServer() {", """const FL = (L) => !!CFG.FIRE[L];
function fireCells(L) { const r = rng(CFG.FIRE[L]); const out = []; const [cx, cz] = CFG.CENTER[L]; for (let x = -CFG.B_HALF; x <= CFG.B_HALF; x++) for (let z = -CFG.B_HALF; z <= CFG.B_HALF; z++) if (r() < CFG.FIRE_DENS) out.push([cx + x, cz + z]); return out; }

async function startServer() {""")
# prepare4: build the SC layouts once in the copied world
rep("// Natural-terrain heightmap (pre-play", """async function prepare4() {
  if (WORLD !== 'flat') throw new Error('prepare4 is for SP4_WORLD=flat');
  const out = path.join(HOME, 'arena-flat-sc.json'); if (fs.existsSync(out)) { say('SC layouts exist (kept)'); return; }
  setProp('server-port', CFG.MC_PORT); setProp('query.port', CFG.MC_PORT); setProp('rcon.port', CFG.RCON_PORT);
  const { java, rcon } = await startServer();
  try {
    const Y = -60; const made = {};
    await rcon.command('gamerule doFireTick false');
    for (const L of ['FA', 'FB', 'FC', 'FT', 'FU', 'QE', 'QF']) {
      const [cx, cz] = CFG.CENTER[L]; await rcon.command(`forceload add ${cx - 40} ${cz - 40} ${cx + 40} ${cz + 40}`);
      if (FL(L)) { const cells = fireCells(L); for (const [x, z] of cells) { await rcon.command(`setblock ${x} ${Y - 1} ${z} minecraft:soul_soil`); await rcon.command(`setblock ${x} ${Y} ${z} minecraft:${CFG.FIRE_BLOCK}`); } made[L] = { fire: cells.length, block: CFG.FIRE_BLOCK }; }
      else { const cells = OB(L) ? obstacleCells(L) : []; for (const [x, z] of cells) await rcon.command(`fill ${x} ${Y} ${z} ${x} ${Y + 1} ${z} minecraft:cobblestone`); made[L] = { pillars: cells.length }; }
    }
    const chk = {}; for (const L of ['FA', 'FT']) { const c = fireCells(L)[0]; chk[L] = String(await rcon.command(`execute if block ${c[0]} ${Y} ${c[1]} minecraft:${CFG.FIRE_BLOCK}`)).trim(); }
    chk.fireTick = String(await rcon.command('gamerule doFireTick')).trim();
    await rcon.command('kill @e[type=!minecraft:player]');
    fs.writeFileSync(out, JSON.stringify({ prepared: iso(), Y, centers: CFG.CENTER, made, fire: CFG.FIRE, fireDens: CFG.FIRE_DENS, check: chk }, null, 1)); say(`SC layouts ${JSON.stringify(made)} check ${JSON.stringify(chk)}`);
  } finally { await stopServer(java, rcon); }
}

// Natural-terrain heightmap (pre-play""")
rep("    if (cmd === 'prepare3') return prepare3();", "    if (cmd === 'prepare3') return prepare3();\n    if (cmd === 'prepare4') return prepare4();")
# situation text: strict superset
rep("  return `It is night on flat ground. ${z} My health is ${Math.round(raw.health)}/20. ${bl.length ? `A block is in the way next to me to the ${bl.join(', ')}.` : 'Nothing blocks me in any direction.'}`;\n}",
    """  const fl = (raw.fire || []).map((b, i) => (b ? names[i] : null)).filter(Boolean);
  const hz = `${fl.length ? ` Fire is in my path within 2 blocks to the ${fl.join(', ')}.` : ''}${raw.burning ? ' I am on fire.' : ''}`;
  return `It is night on flat ground. ${z} My health is ${Math.round(raw.health)}/20. ${bl.length ? `A block is in the way next to me to the ${bl.join(', ')}.` : 'Nothing blocks me in any direction.'}${hz}`;
}""")
# observation: fire-in-path flags + server burning
rep("function solidAt(bot, x, y, z) {", """function fireAt(bot, x, y, z) { const b = bot.blockAt(new (require(path.join(AGENT_NM, 'vec3')))(x, y, z)); return !!(b && (b.name === 'fire' || b.name === 'soul_fire')); }
function fireCellsTouched(px, pz, fy, bot) { const out = []; for (let cx = Math.floor(px - 0.3); cx <= Math.floor(px + 0.3); cx++) for (let cz = Math.floor(pz - 0.3); cz <= Math.floor(pz + 0.3); cz++) if (fireAt(bot, cx, fy, cz)) out.push([cx, cz]); return out; }
function firePath(bot, p, d) { const [vx, vz] = DIRV[d]; const fy = Math.floor(p.y + 0.01); for (let s = 0.25; s <= CFG.FIRE_REACH + 1e-9; s += 0.25) if (fireCellsTouched(p.x + vx * s, p.z + vz * s, fy, bot).length) return 1; return 0; }
async function serverFire(rcon) { const out = String(await rcon.command(`data get entity ${CFG.BOT} Fire`)); const m = out.match(/(-?\\d+)s\\s*$/); return m ? Number(m[1]) : null; }
function solidAt(bot, x, y, z) {""")
rep("  return { obs, raw: { pos: [p.x, p.y, p.z], zombie: z ? [z.position.x, z.position.y, z.position.z] : null, dist, health: bot.health, blocked } };\n}",
    """  const fire = ['+x', '-x', '+z', '-z'].map((d) => firePath(bot, p, d));
  return { obs, raw: { pos: [p.x, p.y, p.z], zombie: z ? [z.position.x, z.position.y, z.position.z] : null, dist, health: bot.health, blocked, fire, burning: false } };
}
async function observeSC(bot, rcon) { const o = observe(bot); const f = await serverFire(rcon); o.raw.fireTicks = f; o.raw.burning = f != null && f > 0; o.obs2 = [...o.obs, ...o.raw.fire, o.raw.burning ? 1 : 0]; return o; }""")
# reset: tp to the fire-free start, wait until not burning, then heal/summon; clear the zombie cell of fire
rep("""  if (OB(ep.layout)) { // the start cell and the zombie cell are kept free (same in every arm)""",
    """  if (FL(ep.layout)) { await rcon.command(`setblock ${sx} ${Y} ${sz} minecraft:air`); await rcon.command(`setblock ${Math.floor(zx)} ${Y} ${Math.floor(zz)} minecraft:air`); }
  await rcon.command(`tp ${CFG.BOT} ${sx + 0.5} ${Y} ${sz + 0.5} 0 0`);
  const tw = Date.now(); let fw = await serverFire(rcon); while (fw != null && fw > 0 && Date.now() - tw < 15000) { await sleep(500); fw = await serverFire(rcon); }
  const burnWaitMs = Date.now() - tw; if (fw == null || fw > 0) throw new Error(`body still burning after 15 s (Fire ${fw})`);
  if (OB(ep.layout)) { // the start cell and the zombie cell are kept free (same in every arm)""")
rep("  return { zSummon: [zx, ZY, zz], y: Y };\n}", "  return { zSummon: [zx, ZY, zz], y: Y, burnWaitMs };\n}")
rep("""  if (!OB(ep.layout)) return;
  const [sx, sz] = ep.start; const th = (ep.bearing * Math.PI) / 180;""",
    """  if (FL(ep.layout)) { const th0 = (ep.bearing * Math.PI) / 180; const fc = new Set(fireCells(ep.layout).map(([x, z]) => `${x},${z}`));
    for (const [x, z] of [[ep.start[0], ep.start[1]], [Math.floor(ep.start[0] + 0.5 + ep.dist * Math.cos(th0)), Math.floor(ep.start[1] + 0.5 + ep.dist * Math.sin(th0))]]) if (fc.has(`${x},${z}`)) await rcon.command(`setblock ${x} ${Y} ${z} minecraft:${CFG.FIRE_BLOCK}`);
    return; }
  if (!OB(ep.layout)) return;
  const [sx, sz] = ep.start; const th = (ep.bearing * Math.PI) / 180;""")
# episode loop: SC observation and per-step fire facts
rep("      const o = observe(bot);\n      const sp0", "      const o = await observeSC(bot, rcon);\n      const sp0")
rep("      const sp1 = job.verifyServerPos ? await serverPos(rcon) : null;\n      rec.steps.push({ t, obs: o.obs.map((v) => Math.round(v * 1e4) / 1e4), raw: o.raw,",
    "      const sp1 = job.verifyServerPos ? await serverPos(rcon) : null;\n      const fireEnd = await serverFire(rcon); const inFireEnd = fireCellsTouched(p1.x, p1.z, Math.floor(p1.y + 0.01), bot).length > 0;\n      rec.steps.push({ t, obs: o.obs.map((v) => Math.round(v * 1e4) / 1e4), obs2: o.obs2, raw: o.raw, fireEnd, inFireEnd,")
rep("module.exports = { OB, wallCells,", "module.exports = { FL, fireCells, OB, wallCells,")
s = s.replace("// SP4/SP5", "// SC (survival-cumulative) generated from sp5env.js by make_scenv.py; SP4/SP5", 1)
open(os.path.join(HERE, "scenv.js"), "w", encoding="utf8").write(s)
print("scenv.js written", hashlib.sha256(s.encode("utf8")).hexdigest()[:12])
