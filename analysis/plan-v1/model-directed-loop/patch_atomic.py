# One-time source patch (applied to .claude/worktrees/model-directed/agent/src): MINDBOT_ACTS=atomic body. Kept for provenance.
import sys, os
SRC = sys.argv[1]

def edit(rel, pairs):
    p = os.path.join(SRC, rel); s = open(p, encoding='utf8').read()
    for old, new in pairs:
        assert old in s, (rel, old[:60]); s = s.replace(old, new, 1)
    open(p, 'w', encoding='utf8', newline='\n').write(s)

ML_ADD = r'''// Model-directed loop (analysis/plan-v1/model-directed-loop/DESIGN.md; SANDBOX ONLY, default off = unchanged):
// MINDBOT_ACTS=atomic replaces Survival's and Gather's menus with single physical acts the model's weights choose one at a time:
// walk a compass direction WALK blocks, dig / place one adjacent block, climb one block, eat, attack or hunt one named creature,
// pick up one item, break one named log, stay. No "dig in" option, no "go looking for food" random walk, no Gather when-rule.
// Situation words add compass bearings (facts) of hostiles, animals and the nearest log.
const ATOMIC = () => (process.env.MINDBOT_ACTS || '').trim().toLowerCase() === 'atomic';
const WALK = 4;
const COMPASS = ['north', 'south', 'east', 'west'];
/** Compass bearing of a point from the body (north = -z, east = +x), 8-way, or null. */
function bearingOf(o, p) {
  if (!o.position || !p) return null;
  const dx = p.x - o.position.x; const dz = p.z - o.position.z;
  if (Math.hypot(dx, dz) < 0.5) return 'here';
  const ang = (Math.atan2(dx, -dz) * 180) / Math.PI; // 0 = north, 90 = east
  const names = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  return names[((Math.round(ang / 45) % 8) + 8) % 8];
}
function compassWords(o) {
  const out = [];
  const where = (e) => { const b = bearingOf(o, e.position); return `${e.name.replace(/_/g, ' ')} ${Math.round(e.distance)} blocks ${b === 'here' ? 'right here' : `to the ${b}`}`; };
  const hs = (o.nearbyEntities || []).filter((e) => e.hostile && e.position && e.distance != null).sort((x, y) => x.distance - y.distance).slice(0, 3);
  if (hs.length) out.push(`Hostile where: ${hs.map(where).join(', ')}.`);
  const an = (o.nearbyEntities || []).filter((e) => !e.hostile && !e.isPlayer && e.position && e.distance != null).sort((x, y) => x.distance - y.distance).slice(0, 3);
  if (an.length) out.push(`Animals where: ${an.map(where).join(', ')}.`);
  const log = (o.nearbyBlocks || []).filter((b) => isLog(b.name) && b.position && b.distance != null).sort((x, y) => x.distance - y.distance)[0];
  if (log) out.push(`Nearest wood: ${where(log)}.`);
  return out.length ? ' ' + out.join(' ') : '';
}
/** MINDBOT_ACTS=atomic: one-block / one-target physical acts (each a single motor primitive, actions.js). */
function atomicMenu(layer, o, add) {
  const a = o.affordances || {};
  const placeable = (a.placeable || []).length > 0;
  const walks = () => { for (const d of COMPASS) add(`walk ${d}`, `walk ${WALK} blocks ${d}`, { type: 'walk', dir: d }); };
  const sides = (a.canDig || []).filter((d) => ['ahead', 'behind', 'left', 'right'].includes(d));
  if (layer === 'survival') {
    walks();
    if (a.canDigBelow) add('dig below', 'break the block under my feet', { type: 'dig', at: 'below' });
    if ((a.canDig || []).includes('above')) add('dig above', 'break the block over my head', { type: 'dig', at: 'above' });
    for (const d of sides.slice(0, 2)) add(`dig ${d}`, `break the block ${d} of me`, { type: 'dig', at: d });
    if (placeable && (a.canPlace || []).includes('above')) add('place above', 'set a block over my head', { type: 'place', at: 'above' });
    for (const d of (a.canPlace || []).filter((x) => ['ahead', 'behind', 'left', 'right'].includes(x)).slice(0, 2)) if (placeable) add(`place ${d}`, `set a block on my open side ${d}`, { type: 'place', at: d });
    if (placeable) add('climb', 'jump and set a block under my feet (one block up)', { type: 'climb' });
    if (STEP_UP && a.canStepUp) add('step up', 'dig a step and climb one block up', { type: 'stepUp' });
    const food = (o.inventoryFood || [])[0];
    if (food && (o.food == null || o.food < 20)) add('eat', `eat a ${food.name.replace(/_/g, ' ')} I carry`, { type: 'eat', item: food.name });
    const drop = (o.nearbyItems || []).find((i) => FOOD_DROPS.includes(i.name) && (i.distance == null || i.distance <= ITEM_RANGE) && canReach(o, i));
    if (drop) add('pickup', `pick up the ${drop.name.replace(/_/g, ' ')} lying nearby`, { type: 'pickup', target: drop });
    const crop = (o.nearbyCrops || []).find((c) => c.ripe && c.position && (c.distance == null || c.distance <= CROP_REACH));
    if (crop) add('harvest', `harvest the ripe ${crop.name.replace(/_/g, ' ')}`, { type: 'dig', target: crop, harvest: crop.name });
    const prey = (o.nearbyEntities || []).filter((e) => FOOD_ANIMALS.includes(e.name) && e.distance != null && e.distance <= PREY_RANGE && canReach(o, e)).sort((x, y) => x.distance - y.distance)[0];
    if (prey) add('hunt', `hit the ${prey.name.replace(/_/g, ' ')} ${Math.round(prey.distance)} blocks away`, { type: 'swingAt', target: prey });
    const foe = (o.nearbyEntities || []).filter((e) => e.hostile && e.distance != null && e.distance <= 6).sort((x, y) => x.distance - y.distance)[0];
    if (foe) add('attack', `hit the ${foe.name.replace(/_/g, ' ')} ${Math.round(foe.distance)} blocks away`, { type: 'swingAt', target: foe, hostile: true });
    if (a.bed && a.bed.distance <= 24) add('use bed', 'go and lie in the bed', { type: 'use', target: 'bed' });
    add('stay', a.enclosed ? 'stay where I am, closed in' : 'stay where I am', { type: 'idle' });
  } else if (layer === 'gather') {
    const item = (o.nearbyItems || []).find((i) => i.distance == null || i.distance <= ITEM_RANGE);
    if (item) add('pickup', `pick up the ${item.name.replace(/_/g, ' ')} lying nearby`, { type: 'pickup', target: item });
    const log = (o.nearbyBlocks || []).filter((b) => isLog(b.name) && b.position && (b.distance == null || b.distance <= 16)).sort((x, y) => (x.distance || 0) - (y.distance || 0))[0];
    if (log) add('dig log', `break the ${log.name.replace(/_/g, ' ')} ${Math.round(log.distance || 0)} blocks away`, { type: 'dig', target: log });
    for (const d of sides.slice(0, 2)) add(`dig ${d}`, `break the block ${d} of me to carry it`, { type: 'dig', at: d });
    walks();
  }
}
'''

edit('brain/modelLayers.js', [
    ("const MEMORIES = 3;", ML_ADD + "const MEMORIES = 3;"),
    ("  if (layer === 'shelter') {\n    shelterActs();", "  if (ATOMIC() && (layer === 'survival' || layer === 'gather')) {\n    atomicMenu(layer, o, add);\n  } else if (layer === 'shelter') {\n    shelterActs();"),
    ("if (layer === 'gather' && gatherRule && !gatherSafe(o))", "if (layer === 'gather' && gatherRule && !ATOMIC() && !gatherSafe(o))"),
    ("a.unsafe = layer === 'gather' && gatherRule && !gatherSafe(o);", "a.unsafe = layer === 'gather' && gatherRule && !ATOMIC() && !gatherSafe(o);"),
    ("+ (v2 ? liquidWords(o, digSide) : '');", "+ (v2 ? liquidWords(o, digSide) : '') + (ATOMIC() && layer !== 'make' ? compassWords(o) : '');"),
    ("module.exports = { DIG_IN_TEXT,", "module.exports = { ATOMIC, bearingOf, compassWords, atomicMenu, WALK, DIG_IN_TEXT,"),
])

edit('brain/layers.js', [
    ("const BORDER_HARD = 1.0;", "const BORDER_HARD = 1.0;\n// Model-directed loop (MINDBOT_ACTS=atomic, SANDBOX ONLY): no hand-written policy layer acts (Shelter, Forage, Make, Gather, Wander\n// proposals are null; nobody acting = idle, logged 'idle_no_model_act'); the Survive floor keeps border, creeper, hostile-on-top at\n// night (<=3 blocks), hazard and starving/heal eating, but NOT the fear flee from 10 blocks (that choice is Survival's model's).\nconst ATOMIC = () => (process.env.MINDBOT_ACTS || '').trim().toLowerCase() === 'atomic';"),
    ("    if (!SURVIVE_FLEE_OFF && drives.fear > FEAR_THRESHOLD", "    if (!SURVIVE_FLEE_OFF && !ATOMIC() && drives.fear > FEAR_THRESHOLD"),
    ("    proposals.shelter = shelter(drives, avoid.length ? { ...o, avoid } : o, rx);\n    proposals.forage = forage(drives, o, rx);",
     "    const handOff = ATOMIC();\n    proposals.shelter = handOff ? null : shelter(drives, avoid.length ? { ...o, avoid } : o, rx);\n    proposals.forage = handOff ? null : forage(drives, o, rx);"),
    ("      proposals[name] = LAYERS[name](drives, o, rx, { inhibited, foodChance });", "      proposals[name] = handOff ? null : LAYERS[name](drives, o, rx, { inhibited, foodChance });"),
    ("    if (layer === 'wander') {\n      const rs",
     "    if (layer === 'wander') {\n      if (ATOMIC() && !proposals.wander) {\n        const rs0 = ['survival', 'make', 'gather'].map((n) => out.roles[n]).filter(Boolean);\n        const w0 = rs0.map((r) => (r.inhibited ? 'inhibited' : r.status !== 'answered' ? r.status : r.yieldWhy || 'other'));\n        return { ...base, cat: 'idle_no_model_act', reason: w0.length && w0.every((w) => w === 'nothing') ? 'all_nothing' : w0.find((w) => w !== 'nothing') || 'none' };\n      }\n      const rs"),
    ("        : p.type === 'swingAt' ? 'hunt'", "        : p.type === 'swingAt' ? (p.hostile ? 'attack' : 'hunt') : p.type === 'walk' ? `walk ${p.dir}`"),
])

WALK_CASE = r"""    case 'walk': {
      // Model-directed loop (MINDBOT_ACTS=atomic): walk 4 blocks in a model-chosen compass direction (north = -z, east = +x).
      // One goal, pulled inside the border; the pathfinder only resolves the physics (steps, jumps, going round a block).
      const V = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[action.dir];
      if (!V) return fail(`I did not know the way "${action.dir}"`);
      if (!pos || !goals) return fail('my legs would not answer');
      wanders.delete(bot);
      setGoal(bot, goalXZ(bot, pos.x + V[0] * 4, pos.z + V[1] * 4));
      return done(`walking ${action.dir}`);
    }

"""
edit('actions/actions.js', [("    case 'climb':\n", WALK_CASE + "    case 'climb':\n")])
print('patched')
