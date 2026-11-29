"""Learned-avoidance bridge B1 (sandbox only; analysis/plan-v1/learned-avoidance-integration/COMPATIBILITY.md).
Exact-string patcher applied to the claude/la-bridge worktree (base: claude/control-v2 @ 7795492). Every change is gated on
MINDBOT_AVOID_BRIDGE=s1; with it unset the agent behaves exactly as 7795492 (checked by diff_h).
  python apply_bridge.py <agent/src dir>
B1 = the SP2-SP4 arena interface S1 was trained/evaluated on, carried into the full creature's Survival role:
  - perception: nearest entity named 'zombie' (as the arena's observe()), horizontal offset, health, four collision flags
    (solid at feet or head height in the adjacent +x/-x/+z/-z cell; the arena's exact test). Raw geometry, no advice.
  - Survival question, ONLY while that zombie is within 16 blocks (the arena observation's range): the arena job sentence,
    situation template, the 5 canonical acts, no memories, and the five-rotation letter-invariant read-out (scoring 'rot').
    Asked on the arm's fixed Survival view (M0: survivala = a0, M1: survivals1 = S1). Otherwise the normal Survival question.
  - motor: the arena's 0.5 s look-and-walk along one world axis (or 0.5 s standing still for 'stay').
  - an avoid answer stands 3 s (2 ticks) instead of 15 s, since it describes a moving zombie (fixed a priori, not fitted).
Nothing chooses an act for the model: the router selects which QUESTION is asked, identically for both weight arms."""
import sys, os

src = sys.argv[1]
def patch(rel, pairs):
    f = os.path.join(src, rel); s = open(f, encoding="utf8").read()
    if "MINDBOT_AVOID_BRIDGE" in s and rel != "brain/layers.js":
        print("already applied", rel); return
    for a, b in pairs:
        assert s.count(a) == 1, f"{rel}: anchor not unique/found: {a[:70]!r}"
        s = s.replace(a, b)
    open(f, "w", encoding="utf8", newline="").write(s); print("patched", rel)

# ---------------------------------------------------------------- perception
patch("perception/perceive.js", [
("  const hostiles = nearbyEntities.filter((e) => e.hostile);\n",
 "  const hostiles = nearbyEntities.filter((e) => e.hostile);\n"
 "  // Learned-avoidance bridge B1 (MINDBOT_AVOID_BRIDGE=s1, sandbox only): the raw facts the SP2-SP4 arena gave S1. Unset: absent.\n"
 "  const avoidRaw = (process.env.MINDBOT_AVOID_BRIDGE || '').trim().toLowerCase() === 's1' && myPos ? avoidFacts(bot, myPos, nearbyEntities) : null;\n"),
("    hostileCount: hostiles.length,\n",
 "    hostileCount: hostiles.length,\n    ...(avoidRaw ? { avoidRaw } : {}),\n"),
("function perceive(bot) {\n",
 "/** B1: nearest 'zombie' (by 3-D distance, as the arena), horizontal offset, health, collision flags +x,-x,+z,-z. */\n"
 "function avoidFacts(bot, p, ents) {\n"
 "  try {\n"
 "    const { Vec3 } = require('vec3');\n"
 "    const z = ents.find((e) => e.name === 'zombie' && e.position);\n"
 "    const solid = (x, y, zz) => { const b = bot.blockAt(new Vec3(x, y, zz)); return !!(b && b.boundingBox === 'block'); };\n"
 "    const fx = Math.floor(p.x); const fy = Math.floor(p.y + 0.01); const fz = Math.floor(p.z);\n"
 "    const blocked = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([vx, vz]) => (solid(fx + vx, fy, fz + vz) || solid(fx + vx, fy + 1, fz + vz) ? 1 : 0));\n"
 "    const dx = z ? z.position.x - p.x : 0; const dz = z ? z.position.z - p.z : 0;\n"
 "    return { pos: [p.x, p.y, p.z], zombie: z ? [z.position.x, z.position.y, z.position.z] : null, dist: z ? Math.hypot(dx, dz) : 16, health: bot.health, blocked };\n"
 "  } catch (_) { return null; }\n"
 "}\n\nfunction perceive(bot) {\n"),
])

# ---------------------------------------------------------------- the Survival question and its menu
patch("brain/modelLayers.js", [
("const MEMORIES = 3;\n",
 "// Learned-avoidance bridge B1 (MINDBOT_AVOID_BRIDGE=s1, sandbox only; unset = unchanged): while a zombie is within\n"
 "// AVOID_RANGE, Survival is asked S1's own arena question (sandbox/sp4 sp4env.js QJOB/QACTS/situationText, verbatim) with\n"
 "// the five-rotation read-out, on the arm's fixed Survival view. Which weights answer is never switched here.\n"
 "const AVOID_ON = () => (process.env.MINDBOT_AVOID_BRIDGE || '').trim().toLowerCase() === 's1';\n"
 "const AVOID_RANGE = 16; const AVOID_FRESH_MS = 3000;\n"
 "const QJOB = 'I am the part of MindBot that keeps its body safe from harm.';\n"
 "const QACTS = ['stay where I am', 'walk east (+x) for half a second', 'walk west (-x) for half a second', 'walk south (+z) for half a second', 'walk north (-z) for half a second'];\n"
 "const AVOID_MENU = [['avoid stay', 'stay'], ['avoid +x', '+x'], ['avoid -x', '-x'], ['avoid +z', '+z'], ['avoid -z', '-z']].map(([key, dir], i) => ({ key, text: QACTS[i], act: { type: 'stepDir', dir } }));\n"
 "function s1Situation(raw) {\n"
 "  const names = ['east (+x)', 'west (-x)', 'south (+z)', 'north (-z)'];\n"
 "  const bl = raw.blocked.map((b, i) => (b ? names[i] : null)).filter(Boolean);\n"
 "  let z = 'No zombie is in sight.';\n"
 "  if (raw.zombie) { const dx = raw.zombie[0] - raw.pos[0]; const dz = raw.zombie[2] - raw.pos[2];\n"
 "    z = `A zombie is ${raw.dist.toFixed(1)} blocks away: ${Math.abs(dx).toFixed(1)} blocks ${dx >= 0 ? 'east (+x)' : 'west (-x)'} and ${Math.abs(dz).toFixed(1)} blocks ${dz >= 0 ? 'south (+z)' : 'north (-z)'} of me.`; }\n"
 "  return `It is night on flat ground. ${z} My health is ${Math.round(raw.health)}/20. ${bl.length ? `A block is in the way next to me to the ${bl.join(', ')}.` : 'Nothing blocks me in any direction.'}`;\n"
 "}\n"
 "const avoidable = (o) => AVOID_ON() && !!(o && o.avoidRaw && o.avoidRaw.zombie && o.avoidRaw.dist <= AVOID_RANGE);\n"
 "const MEMORIES = 3;\n"),
("  } else if (layer === 'survival') {\n    // Shelter's acts and Forage's,",
 "  } else if (layer === 'survival' && avoidable(o)) {\n"
 "    for (const m of AVOID_MENU) out.push({ key: m.key, text: m.text, act: { ...m.act } });\n"
 "    return out; // S1's arena menu has no 'nothing'\n"
 "  } else if (layer === 'survival') {\n    // Shelter's acts and Forage's,"),
("      if (menu.length < 2) { st.answer",
 "      if (layer === 'survival' && avoidable(o)) { await askAvoid(st, menu, o); return; }\n      if (menu.length < 2) { st.answer"),
("  async function ask(layer, o, drives, extra) {\n",
 "  /** B1: S1's arena question, one request, scoring 'rot' (the service averages the 5 cyclic menu rotations, canonical order). */\n"
 "  async function askAvoid(st, menu, o) {\n"
 "    const situation = s1Situation(o.avoidRaw);\n"
 "    const res = await fetchImpl(`${endpoint}/choose`, {\n"
 "      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),\n"
 "      body: JSON.stringify({ layer: SERVICE.survival, view: VIEW.survival, scoring: 'rot', job: QJOB, situation, memories: [], acts: menu.map((m) => m.text) }),\n"
 "    });\n"
 "    if (!res.ok) throw new Error(`service ${res.status}`);\n"
 "    const j = await res.json();\n"
 "    if (j.error) throw new Error(j.error);\n"
 "    if (j.scoring !== 'rot' || !Array.isArray(j.probs) || j.probs.length !== menu.length) throw new Error('avoid read-out not served');\n"
 "    const total = Object.fromEntries(menu.map((m, i) => [m.key, j.probs[i]]));\n"
 "    const best = menu.reduce((b, m) => (total[m.key] > total[b.key] ? m : b), menu[0]);\n"
 "    const tops = Object.values(total).sort((x, y) => y - x);\n"
 "    const tie = tops.length > 1 && Math.abs(tops[0] - tops[1]) < 1e-9;\n"
 "    const ranked = menu.slice().sort((x, y) => total[y.key] - total[x.key]).map((m) => ({ key: m.key, p: Math.round(total[m.key] * 1000) / 1000, act: m.act }));\n"
 "    const at = now();\n"
 "    st.answer = { layer: 'survival', kind: 'avoid', key: best.key, p: Math.round(total[best.key] * 1000) / 1000, act: best.act, at, q: new Date(at).toISOString(), ms: j.ms || 0, model: j.model, menuSize: menu.length, memories: 0, patch: j.patch, view: j.view, ranked, tie, uses: 0, probs: j.probs, situation };\n"
 "    if (logQuestion) { try { logQuestion({ kind: 'avoid', ts: st.answer.q, layer: 'survival', job: QJOB, situation, memories: [], keys: menu.map((m) => m.key), acts: menu.map((m) => m.text), probs: total, patch: j.patch, view: j.view }); } catch (_) { /* never */ } }\n"
 "  }\n\n"
 "  async function ask(layer, o, drives, extra) {\n"),
("    if (!a || now() - a.at >= FRESH_MS) { st.status = a ? 'stale' : 'none'; return null; }\n",
 "    if (!a || now() - a.at >= FRESH_MS) { st.status = a ? 'stale' : 'none'; return null; }\n"
 "    if (a.kind === 'avoid' && now() - a.at >= AVOID_FRESH_MS) { st.status = 'stale'; return null; } // B1: a moving zombie\n"),
("    answer.pickInfo = { how, key, argmax: answer.key, p, tie };\n    return { ...act };\n",
 "    answer.pickInfo = { how, key, argmax: answer.key, p, tie, ...(answer.kind ? { kind: answer.kind } : {}) };\n    return { ...act };\n"),
("module.exports = { createModelLayers, menuFor,",
 "module.exports = { s1Situation, AVOID_MENU, QJOB, QACTS, createModelLayers, menuFor,"),
])

# ---------------------------------------------------------------- provenance: mark which question an executed answer came from
patch("brain/layers.js", [
("      if (ans.pickInfo) Object.assign(r, { acts: true, how: ans.pickInfo.how, pick: ans.pickInfo.key, tie: ans.pickInfo.tie }); else r.yieldWhy = ans.yieldWhy || null;\n",
 "      if (ans.pickInfo) Object.assign(r, { acts: true, how: ans.pickInfo.how, pick: ans.pickInfo.key, tie: ans.pickInfo.tie }); else r.yieldWhy = ans.yieldWhy || null;\n"
 "      if (ans.kind) { r.kind = ans.kind; if (ans.view) r.view = ans.view; } // learned-avoidance bridge B1 (MINDBOT_AVOID_BRIDGE): which question\n"),
])

# ---------------------------------------------------------------- motor
patch("actions/actions.js", [
("    case 'flee':\n    case 'avoid': {\n",
 "    case 'stepDir': { // learned-avoidance bridge B1 (MINDBOT_AVOID_BRIDGE=s1 only): the SP2-SP4 arena motor, 0.5 s look-and-walk\n"
 "      const YAW = { '+x': -Math.PI / 2, '-x': Math.PI / 2, '+z': Math.PI, '-z': 0 };\n"
 "      if (action.dir !== 'stay' && !(action.dir in YAW)) return fail('no such direction');\n"
 "      if (bot.pathfinder && typeof bot.pathfinder.setGoal === 'function') bot.pathfinder.setGoal(null);\n"
 "      bot.clearControlStates();\n"
 "      if (action.dir !== 'stay') { await bot.look(YAW[action.dir], 0, true); bot.setControlState('forward', true); }\n"
 "      await new Promise((r) => setTimeout(r, 500));\n"
 "      bot.clearControlStates();\n"
 "      return done(action.dir === 'stay' ? 'stood still for half a second' : `walked ${action.dir} for half a second`);\n"
 "    }\n\n"
 "    case 'flee':\n    case 'avoid': {\n"),
])
