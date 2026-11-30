"""Native 3-D interface N1 (sandbox only; analysis/plan-v1/native-3d-learning/PREFLIGHT.md). Exact-string patcher for the
claude/native3d worktree (base: claude/la-bridge @ 36f46b9). Flags (all unset = unchanged behaviour):
  MINDBOT_NATIVE=n1      native facts + Survival's native threat question while a zombie is within 16 blocks
  NATIVE_SAMPLE=on       collection only: own-distribution sampling with 10% logged uniform exploration (evaluation: argmax)
  MINDBOT_ZOMBIE_FLEE=off sandbox isolation: the hand flee branches do not act when the nearest hostile is a zombie
Also (always on, truthful reporting only): the B1 stepDir motor reports measured displacement and fails on no progress.
  python apply_native.py <agent/src dir>"""
import sys, os
src = sys.argv[1]
def patch(rel, pairs):
    f = os.path.join(src, rel); s = open(f, encoding="utf8").read()
    if "MINDBOT_NATIVE" in s or "NATIVE N1" in s:
        print("already applied", rel); return
    for a, b in pairs:
        assert s.count(a) == 1, f"{rel}: anchor not unique/found: {a[:80]!r}"
        s = s.replace(a, b)
    open(f, "w", encoding="utf8", newline="").write(s); print("patched", rel)

# ---------------------------------------------------------------- perception: factual native facts
patch("perception/perceive.js", [
("  const avoidRaw = (process.env.MINDBOT_AVOID_BRIDGE || '').trim().toLowerCase() === 's1' && myPos ? avoidFacts(bot, myPos, nearbyEntities) : null;\n",
 "  const avoidRaw = (process.env.MINDBOT_AVOID_BRIDGE || '').trim().toLowerCase() === 's1' && myPos ? avoidFacts(bot, myPos, nearbyEntities) : null;\n"
 "  // Native 3-D interface N1 (MINDBOT_NATIVE=n1, sandbox only): factual body/hostile xyz, terrain kinds per direction, headroom, facing.\n"
 "  const nativeRaw = (process.env.MINDBOT_NATIVE || '').trim().toLowerCase() === 'n1' && myPos ? nativeFacts(bot, myPos, nearbyEntities) : null;\n"),
("    ...(avoidRaw ? { avoidRaw } : {}),\n",
 "    ...(avoidRaw ? { avoidRaw } : {}),\n    ...(nativeRaw ? { nativeRaw } : {}),\n"),
("function perceive(bot) {\n",
 "/** N1 facts. Terrain kind of the adjacent cell in each world direction, judged at the body's feet level:\n"
 " *  water/lava (liquid at feet or head), step (solid at feet, free above it and room over my own head), wall (otherwise blocked),\n"
 " *  open (free and solid ground at the same level), dropN (free, ground N blocks lower; 4+ capped). Facts only, no advice. */\n"
 "const N1_DIRV = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };\n"
 "const N1_YAW = { '+x': -Math.PI / 2, '-x': Math.PI / 2, '+z': Math.PI, '-z': 0 };\n"
 "function nativeFacts(bot, p, ents) {\n"
 "  try {\n"
 "    const { Vec3 } = require('vec3');\n"
 "    const at = (x, y, z) => bot.blockAt(new Vec3(x, y, z));\n"
 "    const solid = (b) => !!(b && b.boundingBox === 'block');\n"
 "    const liquid = (b) => (b && (b.name === 'water' || b.name === 'lava') ? b.name : null);\n"
 "    const fx = Math.floor(p.x); const fy = Math.floor(p.y + 0.01); const fz = Math.floor(p.z);\n"
 "    const headroom = solid(at(fx, fy + 2, fz)) ? 'block' : 'open';\n"
 "    const kind = (x, z) => {\n"
 "      const feet = at(x, fy, z); const head = at(x, fy + 1, z); const up2 = at(x, fy + 2, z);\n"
 "      const lq = liquid(feet) || liquid(head); if (lq) return lq;\n"
 "      if (solid(feet)) return !solid(head) && !solid(up2) && headroom === 'open' ? 'step' : 'wall';\n"
 "      if (solid(head)) return 'wall';\n"
 "      let drop = 0; for (let k = 1; k <= 4; k++) { const b = at(x, fy - k, z); if (solid(b)) break; if (liquid(b)) return liquid(b); drop += 1; }\n"
 "      return drop === 0 ? 'open' : drop >= 4 ? 'drop4+' : `drop${drop}`;\n"
 "    };\n"
 "    const dirs = {}; for (const [d, [vx, vz]] of Object.entries(N1_DIRV)) dirs[d] = kind(fx + vx, fz + vz);\n"
 "    const r1 = (v) => Math.round(v * 10) / 10;\n"
 "    const host = ents.filter((e) => e.hostile !== false && e.position && e.name && (e.hostile || e.name === 'zombie')).map((e) => ({ name: e.name, dx: r1(e.position.x - p.x), dy: r1(e.position.y - p.y), dz: r1(e.position.z - p.z), dist: e.distance != null ? e.distance : r1(e.position.distanceTo ? e.position.distanceTo(p) : 0) }));\n"
 "    host.sort((a, b) => a.dist - b.dist);\n"
 "    const zombie = host.find((h) => h.name === 'zombie') || null;\n"
 "    const others = host.filter((h) => h !== zombie).slice(0, 2);\n"
 "    const yaw = bot.entity.yaw || 0; const ang = (a) => Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)));\n"
 "    const facing = Object.keys(N1_YAW).sort((a, b) => ang(N1_YAW[a]) - ang(N1_YAW[b]))[0];\n"
 "    return { v: 'n1', pos: [r1(p.x), r1(p.y), r1(p.z)], zombie, others, dirs, headroom, facing, health: bot.health, food: bot.food, isDay: bot.time ? !!bot.time.isDay : true };\n"
 "  } catch (_) { return null; }\n"
 "}\n\n"
 "function perceive(bot) {\n"),
])

# perceive: entities without an explicit hostile flag come from the loop above; the mock/real both set `hostile`.
# ---------------------------------------------------------------- the native question, menu, sampling
patch("brain/modelLayers.js", [
("const avoidable = (o) =>",
 "// Native 3-D interface N1 (MINDBOT_NATIVE=n1, sandbox only; unset = unchanged). While a zombie is within NATIVE_RANGE, Survival is\n"
 "// asked a factual native question (heights, terrain kinds, headroom, facing) with 6 canonical body acts and the 'rot' read-out,\n"
 "// on the arm's fixed Survival view. NATIVE_SAMPLE=on (collection only): own-distribution sample, 10% logged uniform exploration.\n"
 "const NATIVE_ON = () => (process.env.MINDBOT_NATIVE || '').trim().toLowerCase() === 'n1';\n"
 "const NATIVE_SAMPLE = () => (process.env.NATIVE_SAMPLE || '').trim().toLowerCase() === 'on';\n"
 "const NATIVE_RANGE = 16; const NATIVE_EPS = 0.1; const NATIVE_FRESH_MS = 3000;\n"
 "const N1_NAMES = { '+x': 'east (+x)', '-x': 'west (-x)', '+z': 'south (+z)', '-z': 'north (-z)' };\n"
 "const N1_KIND = { open: 'open ground', step: 'a one-block step up', wall: 'a wall I cannot walk through', water: 'water', lava: 'lava', drop1: 'a drop of 1 block', drop2: 'a drop of 2 blocks', drop3: 'a drop of 3 blocks', 'drop4+': 'a drop of 4 or more blocks' };\n"
 "const NACTS = ['stay where I am', 'walk east (+x) for half a second, jumping as I go', 'walk west (-x) for half a second, jumping as I go', 'walk south (+z) for half a second, jumping as I go', 'walk north (-z) for half a second, jumping as I go', 'dig a step in front of me and climb one block up'];\n"
 "const NATIVE_MENU = [['n stay', { type: 'nativeStep', dir: 'stay' }], ['n +x', { type: 'nativeStep', dir: '+x' }], ['n -x', { type: 'nativeStep', dir: '-x' }], ['n +z', { type: 'nativeStep', dir: '+z' }], ['n -z', { type: 'nativeStep', dir: '-z' }], ['n climb', { type: 'stepUp' }]].map(([key, act], i) => ({ key, text: NACTS[i], act }));\n"
 "function nativeSituation(n) {\n"
 "  const r1 = (x) => Math.abs(x).toFixed(1);\n"
 "  const vert = (dy) => (Math.abs(dy) < 0.5 ? 'level with me' : `${r1(dy)} blocks ${dy > 0 ? 'above' : 'below'} me`);\n"
 "  const z = n.zombie ? `A zombie is ${n.zombie.dist.toFixed(1)} blocks away: ${r1(n.zombie.dx)} blocks ${n.zombie.dx >= 0 ? 'east (+x)' : 'west (-x)'}, ${r1(n.zombie.dz)} blocks ${n.zombie.dz >= 0 ? 'south (+z)' : 'north (-z)'}, and ${vert(n.zombie.dy)}.` : 'No zombie is in sight.';\n"
 "  const o = n.others && n.others.length ? ` Also near: ${n.others.map((h) => `a ${h.name.replace(/_/g, ' ')} ${Number(h.dist).toFixed(1)} blocks away, ${vert(h.dy)}`).join('; ')}.` : '';\n"
 "  return `It is ${n.isDay ? 'day' : 'night'}. ${z}${o} My health is ${Math.round(n.health)}/20 and my food is ${Math.round(n.food)}/20. I am facing ${N1_NAMES[n.facing]}. Around me: ${['+x', '-x', '+z', '-z'].map((d) => `${N1_NAMES[d]} ${N1_KIND[n.dirs[d]] || n.dirs[d]}`).join('; ')}. Above my head: ${n.headroom === 'open' ? 'room to stand and jump' : 'a block right over my head'}.`;\n"
 "}\n"
 "const nativeActive = (o) => NATIVE_ON() && !!(o && o.nativeRaw && o.nativeRaw.zombie && o.nativeRaw.zombie.dist <= NATIVE_RANGE);\n"
 "const avoidable = (o) =>"),
("  } else if (layer === 'survival' && avoidable(o)) {\n",
 "  } else if (layer === 'survival' && nativeActive(o)) {\n"
 "    for (const m of NATIVE_MENU) out.push({ key: m.key, text: m.text, act: { ...m.act } });\n"
 "    return out; // native threat menu: 6 body acts, no 'nothing'\n"
 "  } else if (layer === 'survival' && avoidable(o)) {\n"),
("      if (layer === 'survival' && avoidable(o)) { await askAvoid(st, menu, o); return; }\n",
 "      if (layer === 'survival' && nativeActive(o)) { await askNative(st, menu, o); return; }\n"
 "      if (layer === 'survival' && avoidable(o)) { await askAvoid(st, menu, o); return; }\n"),
("  async function ask(layer, o, drives, extra) {\n",
 "  /** N1: the native question, one 'rot' request; argmax, or (NATIVE_SAMPLE) own-distribution sample / 10% uniform exploration. */\n"
 "  async function askNative(st, menu, o) {\n"
 "    const situation = nativeSituation(o.nativeRaw);\n"
 "    const res = await fetchImpl(`${endpoint}/choose`, {\n"
 "      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),\n"
 "      body: JSON.stringify({ layer: SERVICE.survival, view: VIEW.survival, scoring: 'rot', job: QJOB, situation, memories: [], acts: menu.map((m) => m.text) }),\n"
 "    });\n"
 "    if (!res.ok) throw new Error(`service ${res.status}`);\n"
 "    const j = await res.json();\n"
 "    if (j.error) throw new Error(j.error);\n"
 "    if (j.scoring !== 'rot' || !Array.isArray(j.probs) || j.probs.length !== menu.length) throw new Error('native read-out not served');\n"
 "    const probs = j.probs; const n = menu.length;\n"
 "    let g = 0; for (let k = 1; k < n; k++) if (probs[k] > probs[g]) g = k;\n"
 "    const tops = probs.slice().sort((x, y) => y - x); const tie = n > 1 && Math.abs(tops[0] - tops[1]) < 1e-9;\n"
 "    let a = g; let how = 'argmax'; let explored = false; let behaviorProb = 1;\n"
 "    if (NATIVE_SAMPLE()) {\n"
 "      if (random() < NATIVE_EPS) { a = Math.min(n - 1, Math.floor(random() * n)); explored = true; how = 'explored'; }\n"
 "      else { let u = random(); a = 0; while (a < n - 1 && u > probs[a]) { u -= probs[a]; a += 1; } how = 'sample'; }\n"
 "      behaviorProb = NATIVE_EPS / n + (1 - NATIVE_EPS) * probs[a];\n"
 "    }\n"
 "    const ranked = menu.map((m, i) => ({ key: m.key, p: Math.round(probs[i] * 1000) / 1000, act: m.act })).sort((x, y) => y.p - x.p);\n"
 "    const at = now();\n"
 "    st.answer = { layer: 'survival', kind: 'native', key: menu[a].key, how, argmaxKey: menu[g].key, p: Math.round(probs[a] * 1000) / 1000, act: menu[a].act, at, q: new Date(at).toISOString(), ms: j.ms || 0, model: j.model, menuSize: n, memories: 0, patch: j.patch, view: j.view, ranked, tie: how === 'argmax' && tie, uses: 0, probs, behaviorProb, explored, situation };\n"
 "    if (logQuestion) { try { logQuestion({ kind: 'native', v: 'n1', ts: st.answer.q, layer: 'survival', job: QJOB, situation, raw: o.nativeRaw, memories: [], keys: menu.map((m) => m.key), acts: menu.map((m) => m.text), probs, picked: menu[a].key, argmax: menu[g].key, how, explored, behaviorProb, patch: j.patch, view: j.view }); } catch (_) { /* never */ } }\n"
 "  }\n\n"
 "  async function ask(layer, o, drives, extra) {\n"),
("    if (a.kind === 'avoid' && now() - a.at >= AVOID_FRESH_MS) { st.status = 'stale'; return null; } // B1: a moving zombie\n",
 "    if (a.kind === 'avoid' && now() - a.at >= AVOID_FRESH_MS) { st.status = 'stale'; return null; } // B1: a moving zombie\n"
 "    if (a.kind === 'native' && now() - a.at >= NATIVE_FRESH_MS) { st.status = 'stale'; return null; } // N1: a moving zombie\n"),
("    let key = answer.key; let how = 'argmax'; let p = answer.p; let tie = !!answer.tie;\n",
 "    let key = answer.key; let how = answer.how || 'argmax'; let p = answer.p; let tie = !!answer.tie;\n"),
("module.exports = { s1Situation,",
 "module.exports = { nativeSituation, NATIVE_MENU, NACTS, s1Situation,"),
])

# ---------------------------------------------------------------- sandbox flee release (zombie only; creeper/hazard/border unchanged)
patch("brain/layers.js", [
("const SURVIVE_FLEE_OFF = (process.env.SURVIVE_FLEE || '').trim().toLowerCase() === 'off';\n",
 "const SURVIVE_FLEE_OFF = (process.env.SURVIVE_FLEE || '').trim().toLowerCase() === 'off';\n"
 "// NATIVE N1 sandbox isolation (MINDBOT_ZOMBIE_FLEE=off): the two hand flee branches (evening hostile-on-top, fear flee) do not act\n"
 "// when the nearest hostile is a zombie, so they cannot supply the zombie-avoidance being learned. Creeper reflex, hazards, border,\n"
 "// eating and flee from every other hostile are unchanged. Unset (the real creature): unchanged.\n"
 "const ZOMBIE_FLEE_OFF = (process.env.MINDBOT_ZOMBIE_FLEE || '').trim().toLowerCase() === 'off';\n"
 "const zombieReleased = (o) => ZOMBIE_FLEE_OFF && !!(o.nearestHostile && o.nearestHostile.name === 'zombie');\n"),
("    if (!SURVIVE_FLEE_OFF && isEvening(o) && !(o.affordances && o.affordances.enclosed) && hostileWithin(o, HOSTILE_ON_TOP)) {\n",
 "    if (!SURVIVE_FLEE_OFF && !zombieReleased(o) && isEvening(o) && !(o.affordances && o.affordances.enclosed) && hostileWithin(o, HOSTILE_ON_TOP)) {\n"),
("    if (!SURVIVE_FLEE_OFF && drives.fear > FEAR_THRESHOLD && hostileWithin(o, FLEE_RANGE) && !(isEvening(o) && o.affordances && o.affordances.enclosed)) {\n",
 "    if (!SURVIVE_FLEE_OFF && !zombieReleased(o) && drives.fear > FEAR_THRESHOLD && hostileWithin(o, FLEE_RANGE) && !(isEvening(o) && o.affordances && o.affordances.enclosed)) {\n"),
])

# ---------------------------------------------------------------- truthful motors
MEASURE = (
 "      const p0 = bot.entity && bot.entity.position ? { x: bot.entity.position.x, y: bot.entity.position.y, z: bot.entity.position.z } : null;\n"
 "      if (bot.pathfinder && typeof bot.pathfinder.setGoal === 'function') bot.pathfinder.setGoal(null);\n"
 "      bot.clearControlStates();\n"
 "      if (action.dir !== 'stay') { await bot.look(YAW[action.dir], 0, true); bot.setControlState('forward', true);%JUMP% }\n"
 "      await new Promise((r) => setTimeout(r, 500));\n"
 "      bot.clearControlStates();\n"
 "      await new Promise((r) => setTimeout(r, 150)); // let the server's position settle before measuring\n"
 "      const p1 = bot.entity && bot.entity.position; const moved = p0 && p1 ? Math.round(Math.hypot(p1.x - p0.x, p1.z - p0.z) * 100) / 100 : null; const dy = p0 && p1 ? Math.round((p1.y - p0.y) * 100) / 100 : null;\n"
 "      if (action.dir === 'stay') return { ok: true, did: 'stood still for half a second', moved, dy };\n"
 "      if (moved == null || moved < 0.3) return { ok: false, reason: `blocked: tried to walk ${action.dir} but moved only ${moved} blocks`, moved, dy, blocked: true };\n"
 "      return { ok: true, did: `walked ${action.dir}: moved ${moved} blocks${dy != null && Math.abs(dy) >= 0.5 ? `, ${dy > 0 ? 'up' : 'down'} ${Math.abs(dy)}` : ''}`, moved, dy };\n"
 "    }\n")
patch("actions/actions.js", [
("      if (bot.pathfinder && typeof bot.pathfinder.setGoal === 'function') bot.pathfinder.setGoal(null);\n"
 "      bot.clearControlStates();\n"
 "      if (action.dir !== 'stay') { await bot.look(YAW[action.dir], 0, true); bot.setControlState('forward', true); }\n"
 "      await new Promise((r) => setTimeout(r, 500));\n"
 "      bot.clearControlStates();\n"
 "      return done(action.dir === 'stay' ? 'stood still for half a second' : `walked ${action.dir} for half a second`);\n"
 "    }\n",
 "      // NATIVE N1 truthfulness fix (2026-11-30): measured displacement; no progress = failure (was: always 'walked').\n"
 + MEASURE.replace("%JUMP%", "") +
 "\n    case 'nativeStep': { // NATIVE N1 (MINDBOT_NATIVE=n1 only): look along a world axis, walk + jump 0.5 s; measured, truthful result\n"
 "      const YAW = { '+x': -Math.PI / 2, '-x': Math.PI / 2, '+z': Math.PI, '-z': 0 };\n"
 "      if (action.dir !== 'stay' && !(action.dir in YAW)) return fail('no such direction');\n"
 + MEASURE.replace("%JUMP%", " bot.setControlState('jump', true);")),
])

# ---------------------------------------------------------------- logging only
patch("reflection/bodyJournal.js", [
("        ...(o.avoidRaw ? { avoid: o.avoidRaw } : {}),",
 "        ...(o.avoidRaw ? { avoid: o.avoidRaw } : {}),\n        ...(o.nativeRaw ? { native: o.nativeRaw } : {}), // NATIVE N1 (logging only)"),
])
