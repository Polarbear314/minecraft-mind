// Survival reflexes (phase 2, docs/design-born-knowing.md): what an animal is
// born doing, not what it chooses to do with its days. They run inside the
// rule layer (decide.js) only when born-knowing is on, and only when the need
// is real:
//
//   creeper  — a creeper within 6 blocks: move away, whatever the fear drive says.
//   shelter  — from dusk: if already closed in, stay put until morning; a bed in
//              reach at night: lie in it; otherwise DIG IN — down until the head
//              is below the ground, then seal the opening overhead with a carried
//              block (and any open side). Phase 1 never managed this six-step act
//              under attack; here it is an instinct.
//   hunt     — hungry with nothing to eat: gather meat lying nearby, else strike
//              the nearest food animal until it falls.
//
// Shelter and creeper reflexes count as emergencies at night (the cortex can't
// talk the body out of its hole after dark); hunting yields to the cortex.
const { FOOD_ANIMALS, MEAT_DROPS } = require('../vault/inheritance');
const { edgeDistance } = require('../perception/worldBorder');

// Prey (or meat) this close to the world border is out of reach: chasing it
// walks the body into the border reflex and back, forever (2026-11-16: the
// pigs and cows grazed at the terrarium's edge and every hunt looped).
const PREY_BORDER_MARGIN = 6;
const reachable = (o, thing) => !o.border || !thing.position ||
  edgeDistance(o.border, thing.position.x, thing.position.z) > PREY_BORDER_MARGIN;

const DUSK = 11800; // timeOfDay: start getting ready
const DAWN = 23000; // timeOfDay: night is over
const CREEPER_RANGE = 8; // 6 was too late: three creeper deaths on the first evening of phase 2
const DIG_DEPTH = 3; // blocks below where the dig began: head below ground, room for a roof
const PREY_RANGE = 16;
const SIDES = ['ahead', 'behind', 'left', 'right', 'ahead-up', 'behind-up', 'left-up', 'right-up'];

function isEvening(o) {
  if (!o.isDay) return true;
  return o.timeOfDay != null && o.timeOfDay >= DUSK && o.timeOfDay < DAWN;
}

const CLIMBS_PER_DAY = 60; // a bound, so a narrow cave can't keep it pillaring all day

function createReflexes() {
  let dig = null; // { startY } while digging in
  let climbs = 0; // climbs out of a hole this morning

  /** A creeper close by: get away from it. */
  function creeper(o) {
    const c = (o.nearbyEntities || []).find((e) => e.name === 'creeper' && e.distance != null && e.distance <= CREEPER_RANGE);
    return c ? { type: 'flee', target: c, reflex: 'creeper' } : null;
  }

  /** Evening and night: stay sheltered, sleep, or dig in. */
  function shelter(o) {
    if (!isEvening(o)) { dig = null; return climbOut(o); }
    climbs = 0;
    const a = o.affordances;
    if (!a || !o.position) return null;
    if (a.enclosed) return { type: 'idle', reflex: 'shelter', reason: 'sheltered until morning' };

    // Acts the stack has set aside after refusing them again and again (layers.js).
    const avoid = new Set(o.avoid || []);
    // A bed close by, once it's late enough to sleep (beds work from ~12542).
    if (!avoid.has('use bed') && a.bed && a.bed.distance <= 24 && (!o.isDay || (o.timeOfDay != null && o.timeOfDay >= 12542))) {
      return { type: 'use', target: 'bed', reflex: 'shelter' };
    }

    // In water, or water right beside the hole: digging down floods it. Leave it to the other instincts
    // to move us (sandbox v4: two drownings, hand-breaking stone underwater, 2026-11-23).
    if (a.wet) { dig = null; return null; }
    const canDigDown = a.canDigBelow && !a.waterBeside && !avoid.has('dig below');
    const feetY = Math.floor(o.position.y);
    if (!dig || feetY > dig.startY) dig = { startY: feetY }; // (re)start where we stand
    const depth = dig.startY - feetY;
    // Already down a shaft (every side closed, nothing overhead) though the count
    // says it hasn't dug yet: seal it, don't dig deeper. Live, that count was
    // sometimes lost and the body dug straight down a dozen blocks, into stone
    // and water (2026-11-18: two deaths). A normal dig-in is untouched: it starts
    // in the open, and at 1-2 blocks deep the spot over its head still sits above ground.
    // (A block goes over the head only where something holds it: canPlace says so.)
    const canRoof = !avoid.has('place above') && !!(a.placeable && a.placeable.length && (a.canPlace || []).includes('above'));
    if (depth === 0 && a.walls >= 4 && !a.roof && canRoof) return { type: 'place', at: 'above', reflex: 'shelter' };
    // Already in a closed shaft with nothing to roof it: digging deeper gains nothing (no roof, and stone
    // mined by hand drops nothing to climb out on), and climbOut needs blocks by day. Live, this ratcheted
    // the body down a few blocks every night to bedrock (y -61) where it starved for days (2026-11-22/23).
    if (depth === 0 && a.walls >= 4 && !a.roof && !canRoof) return { type: 'idle', reflex: 'shelter', reason: 'in a shaft with nothing to seal it; not digging deeper' };
    if (depth < DIG_DEPTH) {
      if (canDigDown) return { type: 'dig', at: 'below', reflex: 'shelter' };
      dig = null; // can't dig here (water, air below...): let other instincts move us
      return null;
    }
    // Deep enough: seal overhead, then any open side.
    if (!a.roof) {
      if (canRoof) return { type: 'place', at: 'above', reflex: 'shelter' };
      // Dig for something to seal with (or deeper, until the spot over the head has
      // walls to hold a roof), but at most two blocks more.
      if (canDigDown && depth < DIG_DEPTH + 2) return { type: 'dig', at: 'below', reflex: 'shelter' };
      return { type: 'idle', reflex: 'shelter', reason: a.placeable && a.placeable.length ? 'nothing here to hold a roof; waiting here' : 'nothing to seal with; waiting here' };
    }
    const open = (a.canPlace || []).filter((d) => SIDES.includes(d) && !avoid.has(`place ${d}`));
    if (open.length && a.placeable && a.placeable.length) return { type: 'place', at: open[0], reflex: 'shelter' };
    return { type: 'idle', reflex: 'shelter', reason: 'in my hole, waiting for morning' };
  }

  /**
   * By day, down a hole (every side closed at feet and head): climb out, breaking
   * the night's roof first. The dig-in instinct's other half: without it the body
   * stayed at the bottom of its shaft for days (2026-11-18).
   */
  function climbOut(o) {
    const a = o.affordances;
    if (!a || a.walls < 4 || climbs >= CLIMBS_PER_DAY) return null;
    if (!a.roof && !(a.placeable && a.placeable.length)) return null; // nothing to stand on: other layers
    climbs += 1;
    return { type: 'climb', reflex: 'shelter', reason: 'climbing out of my hole into the day' };
  }

  /** Hungry with nothing to eat: gather meat, or strike a food animal. */
  function hunt(drives, o) {
    if ((o.inventoryFood || []).length) return null;
    const meat = (o.nearbyItems || []).find((i) => MEAT_DROPS.includes(i.name) && reachable(o, i));
    if (meat) return { type: 'pickup', target: meat, reflex: 'hunt' };
    const hostileNear = o.nearestHostile && o.nearestHostile.distance != null && o.nearestHostile.distance <= 8;
    if (hostileNear) return null;
    const prey = (o.nearbyEntities || [])
      .filter((e) => FOOD_ANIMALS.includes(e.name) && e.distance != null && e.distance <= PREY_RANGE && reachable(o, e))
      .sort((x, y) => x.distance - y.distance)[0];
    return prey ? { type: 'swingAt', target: prey, reflex: 'hunt' } : null;
  }

  return { creeper, shelter, hunt, _state: () => dig };
}

/** Reflex actions that outrank even the cortex's plan (night shelter, creepers). */
function isOverriding(action, observation) {
  if (!action || !action.reflex) return false;
  if (action.reflex === 'creeper') return true;
  return action.reflex === 'shelter' && isEvening(observation);
}

module.exports = { createReflexes, isOverriding, isEvening, reachable, DUSK, DIG_DEPTH };
