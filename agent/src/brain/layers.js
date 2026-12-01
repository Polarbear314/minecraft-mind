// The behaviour stack (docs/design-subsumption.md, stage 1): MindBot organised
// by BEHAVIOURS, after Rodney Brooks's subsumption architecture, instead of by
// brain regions. Turned on with MIND=layers; MIND=regions (default) keeps the
// region design (brain/arbiter.js).
//
// Every tick each layer looks at the same situation and either stays quiet
// (null) or proposes an act. The highest layer that speaks wins:
//
//   0 Survive  — always first and never learns: the floor that keeps the body
//                alive while the others learn (border, creepers, fear, hazards,
//                starving with food in hand, a hostile on top of it at night).
//   5 Make     — runs a plan or skill from the vault; makes planks, a table, bread.
//   4 Shelter  — evening and night: bed, stay closed in, or dig in and seal.
//   3 Gather   — by day, fed and safe: pick things up, break wood, keep blocks.
//   2 Forage   — hungry: eat, take meat, hunt, taste, go looking.
//   1 Wander   — the default: go to a person to watch, fiddle, explore.
//
// Brooks's wires across layers: Survive acting, Shelter holding the body in
// the evening, urgent hunger, or food within reach while carrying little
// inhibits Make; food within reach also quiets Gather (a running plan pauses rather than keeping the
// body out after dark).
//
// Stage 1 layers are hand-written, taken from today's reflexes (reflexes.js)
// and instinct (decide.js). Later stages swap each learned layer's propose()
// for a model, with the same shape: (drives, o) -> action | null.
const { createReflexes, isOverriding, isEvening, DUSK } = require('../decision/reflexes');
const { lookup } = require('../vault/ontologyMap');
const { FEAR_THRESHOLD, HUNGER_THRESHOLD, BORDER_MARGIN } = require('../decision/decide');
const { FOOD_DROPS, FOOD_ANIMALS } = require('../vault/inheritance');
const { recordFromObservation, vector } = require('../learn/features');
const { predict } = require('../learn/softmax');

const HUNGER_URGENT = 75;
const HEALTH_SAFE = 10;
const HEAL_FOOD = 18; // the food bar must be at least this for health to come back
const AVOID_RANGE = 5;
const EXPERIMENT_CHANCE = 0.15; // Wander's salt: fiddle instead of walking on
const TASTE_CHANCE = 0.25; // Forage's salt: starving, try something carried
const HOSTILE_ON_TOP = 3;
const FLEE_RANGE = 10; // fear sends it running only from a hostile this close (2026-11-17: fleeing from 16 blocks away took 10% of the first day)
const GATHER_SAFE = 8; // no hostile this close to stop and gather
const ITEM_RANGE = 8;
const LOG_RANGE = 16;
const ENOUGH_BLOCKS = 8; // carried placeable blocks: enough to seal a shelter
const ENOUGH_LOGS = 16;
const MAKE_COOLDOWN_MS = 30000;
const CROP_REACH = 16;
const STOCK = 4; // carrying fewer bites than this, Forage goes for food in reach even when not hungry
const BREAD_WHEAT = 3;
const BREAD_COOLDOWN_MS = 4000; // the steps to bread (planks, table, set it down, bake) follow quickly

const ORDER = ['survive', 'make', 'shelter', 'gather', 'forage', 'wander']; // who wins, first to last
const RANK = { survive: 0, wander: 1, forage: 2, gather: 3, shelter: 4, make: 5 };
// STACK=three (docs/design-three-layers-and-a-teacher.md): the reflexes, then
// Survival (one model layer in place of Shelter and Forage), then Make, Gather, Wander.
const ORDER_THREE = ['survive', 'survival', 'make', 'gather', 'wander'];
const NIGHT_HAND = (process.env.SURVIVAL_NIGHT || '').trim().toLowerCase() === 'hand';
// SURVIVAL_DUSKPREP=hand (sandbox trial v4, docs/sandbox-plan-v4-2026-11-22.md): in the last
// stretch of the afternoon, hand-written rules get it ready for the night before Shelter takes over.
const DUSK_PREP = (process.env.SURVIVAL_DUSKPREP || '').trim().toLowerCase() === 'hand';
// SURVIVE_FLEE=off (SP1 sandbox experiment ONLY, analysis/plan-v1/sp1/PROTOCOL-SP1.md): the hand-written hostile-flee
// branches of Survive (creeper reflex, evening hostile-on-top, fear flee) do not act, so Survival's own model choice
// meets the hostile. Border return, hazard avoidance and eating are unchanged. Unset (the real creature): unchanged.
const SURVIVE_FLEE_OFF = (process.env.SURVIVE_FLEE || '').trim().toLowerCase() === 'off';
// Control-authority audit 2026-11-29 (analysis/plan-v1/control-authority): MINDBOT_BORDER=hard makes the border override a
// HARD geometric limit (fires only within BORDER_HARD of the edge) instead of a 4-block steering zone. All motor destinations
// stay clamped BORDER_KEEP_IN (6) inside (actions.js, unchanged). Unset = unchanged (BORDER_MARGIN 4). SANDBOX ONLY.
const BORDER_HARD_MODE = (process.env.MINDBOT_BORDER || '').trim().toLowerCase() === 'hard';
const BORDER_HARD = 1.0;
// Model-directed loop (MINDBOT_ACTS=atomic, SANDBOX ONLY): no hand-written policy layer acts (Shelter, Forage, Make, Gather, Wander
// proposals are null; nobody acting = idle, logged 'idle_no_model_act'); the Survive floor keeps border, creeper, hostile-on-top at
// night (<=3 blocks), hazard and starving/heal eating, but NOT the fear flee from 10 blocks (that choice is Survival's model's).
const ATOMIC = () => (process.env.MINDBOT_ACTS || '').trim().toLowerCase() === 'atomic';
const BORDER_TRIGGER = BORDER_HARD_MODE ? BORDER_HARD : BORDER_MARGIN;
const PREP_TICKS = 2400; // game ticks before DUSK (2 minutes of game time)
const PREP_FOOD = 18; // eat up to this before dark, if carrying food
// An act refused this many times in a row is set aside for a while, and the layers choose
// something else (2026-11-19: a bed refused as "occupied" 157 and 298 times, all night,
// with the body out in the open; before that, digs at air and impossible placements).
const REFUSALS = 5;
const SET_ASIDE_MS = 2 * 60 * 1000;
// Whole-creature survival increment (SHELTER_OPTION=digin, SANDBOX ONLY; analysis/plan-v1/whole-survival-ten-skills/DESIGN.md):
// once Survival's MODEL chose "dig in" (modelLayers.js), the option is HELD: each tick the body takes the next physical step
// (dig below until two below where it began, then set a carried block over the head, then any open side) until the body is
// enclosed, a reflex (Survive) needs the body, it is day, nothing more can be done, or DIG_IN_MAX_MS passes. Held ticks are
// logged prov.cat = 'held_option' (scaffolding, NOT model choices); only the choosing tick is the model's.
const DIG_IN_DEPTH = 3; // DEV 2026-12-01 18:20Z: at 2 deep the head is level with the ground and the cell over it has no side to hold a roof (the hand reflex's DIG_DEPTH is 3 for this reason)
// Falling blocks (sand, gravel, concrete powder) are never set over the head: they would fall onto it.
const FALLS = (n) => /^(sand|red_sand|gravel|.*_concrete_powder|suspicious_sand|suspicious_gravel)$/.test(n);
const DIG_IN_MAX_MS = 30000;
const DIG_IN_MAX_STEPS = 24;
// DEV 2026-12-01 18:30Z: only a solid full block seals (sugar cane is a "block" item but cannot close a cell) — a physical fact.
const SOLID = (n) => /^(dirt|coarse_dirt|rooted_dirt|grass_block|podzol|mycelium|mud|packed_mud|clay|moss_block|cobblestone|cobbled_deepslate|stone|deepslate|andesite|diorite|granite|tuff|calcite|sandstone|red_sandstone|netherrack|snow_block|terracotta|.*_terracotta|.*_planks|.*_log|.*_wood|stripped_.*|bricks|.*_bricks|blackstone|basalt|.*_wool|crafting_table)$/.test(n) && !FALLS(n);
/** The next physical step of a held dig-in, or { release: reason }. Pure (exported for fixtures).
 *  Seal as soon as the cell can be sealed (4 sides closed and a roof can be set); otherwise dig down (at most DIG_IN_DEPTH from where
 *  the option began); never dig on in a closed shaft with nothing to seal it (DEV 18:30Z: a re-chosen dig-in kept digging down). */
function digInStep(o, hold, nowMs) {
  if (!isEvening(o)) return { release: 'day' };
  if (nowMs - hold.since > DIG_IN_MAX_MS) return { release: 'timeout' };
  if (hold.steps >= DIG_IN_MAX_STEPS) return { release: 'steps' };
  const a = o.affordances;
  if (!a || !o.position) return { release: 'no_body' };
  if (a.enclosed) return { release: 'sealed' };
  const depth = hold.startY - Math.floor(o.position.y);
  if (depth < 0) return { release: 'moved_up' };
  const solid = (a.placeable || []).filter(SOLID);
  const roofOk = !a.roof && solid.length && (a.canPlace || []).includes('above');
  const walls = a.walls || 0;
  if (roofOk && walls >= 4) return { type: 'place', at: 'above', item: solid[0] };
  if (walls >= 4 && !a.roof && !solid.length) return { release: 'no_roof_block' };
  if (depth < DIG_IN_DEPTH && a.canDigBelow) return { type: 'dig', at: 'below' };
  if (roofOk) return { type: 'place', at: 'above', item: solid[0] };
  const side = (a.canPlace || []).find((d) => ['ahead', 'behind', 'left', 'right', 'ahead-up', 'behind-up', 'left-up', 'right-up'].includes(d));
  if (walls < 4 && solid.length && side) return { type: 'place', at: side, item: solid[0] };
  return { release: solid.length ? 'cannot_seal' : 'no_roof_block' };
}

/** An act as a model layer's menu key (brain/modelLayers.js menuFor), or 'nothing'. */
const keyOf = (p) => (!p ? 'nothing' : p.plan ? 'plan step' : p.type === 'idle' ? 'stay'
  : p.type === 'craft' ? `craft ${String(p.item || '').replace(/^.*_planks$/, 'planks').replace('crafting_table', 'table')}`
    : p.type === 'dig' && p.harvest ? 'harvest'
      : p.type === 'dig' && p.target && /_(log|stem)$/.test(p.target.name || '') ? 'dig log'
        : p.type === 'swingAt' ? (p.hostile ? 'attack' : 'hunt') : p.type === 'walk' ? `walk ${p.dir}` : p.type === 'seekFood' ? 'look for food' : p.type === 'stepUp' ? 'step up'
          : p.type === 'place' && p.item === 'crafting_table' ? 'place table' : `${p.type}${p.at ? ` ${p.at}` : p.target && p.target === 'bed' ? ' bed' : ''}`);

const count = (o, test) => (o.inventory || []).filter((i) => test(i.name)).reduce((n, i) => n + (i.count || 1), 0);
const isLog = (n) => /_(log|stem)$/.test(n);
const isPlanks = (n) => /_planks$/.test(n);
const foodCarried = (o) => (o.inventoryFood || []).reduce((n, i) => n + (i.count || 1), 0);
const hostileWithin = (o, d) => !!(o.nearestHostile && o.nearestHostile.distance != null && o.nearestHostile.distance <= d);

function createLayerStack({
  planRunner = null,
  blackboard = null,
  experimentChance = EXPERIMENT_CHANCE,
  tasteChance = TASTE_CHANCE,
  random = Math.random,
  now = () => Date.now(),
  // Stage 4: learned layers. learned() -> { forage?: { model, served }, wander?: ... }
  // (fresh each call, so new nightly models are picked up). mode: 'off' |
  // 'shadow' (log what the learned layer would do; the hand-written one acts) |
  // 'on' (a model that passed the gate acts; otherwise the hand-written one).
  learned = () => ({}),
  learnedMode = 'shadow',
  learnedSalt = 0.1, // a learned layer sometimes samples instead of taking its top pick
  // Stage 6: the language-model layers for Make, Shelter and Gather
  // (brain/modelLayers.js), shadowing or replacing the hand-written ones.
  modelLayers = null,
  // 'six' (default: the stack as it was) or 'three': Survival, a model layer,
  // stands in for Shelter and Forage whenever it has an answer that acts.
  stack = 'six',
} = {}) {
  const ownReflexes = createReflexes();
  let lastMade = 0;
  // Refusals: what the body said about the last act (loop.js puts it on the act as .result).
  let lastAct = null;
  const refused = new Map(); // act key -> { n, until, reason }
  let digHold = null; // SHELTER_OPTION=digin: { startY, since, steps, startTs }
  function noteRefusals() {
    if (!lastAct || !lastAct.result || lastAct.layer === 'survive') return;
    const k = keyOf(lastAct);
    if (lastAct.result.ok !== false) { refused.delete(k); return; }
    const r = refused.get(k) || { n: 0, until: 0 };
    r.n += 1;
    r.reason = lastAct.result.reason;
    if (r.n >= REFUSALS && r.until <= now()) {
      r.until = now() + SET_ASIDE_MS;
      r.n = 0;
      console.log(`[layers] set "${k}" aside for ${SET_ASIDE_MS / 60000} minutes after ${REFUSALS} refusals in a row: ${r.reason}`);
      if (blackboard) blackboard.post('layers', 'set aside', { act: k, reason: r.reason }, `set aside "${k}": ${r.reason}`);
    }
    refused.set(k, r);
  }
  const setAside = () => [...refused].filter(([, r]) => r.until > now()).map(([k]) => k);

  // ------------------------------------------------------------ 0 Survive
  function survive(drives, o, rx) {
    if (o.borderDistance != null && o.borderDistance <= BORDER_TRIGGER) return { type: 'returnInside' };
    const c = SURVIVE_FLEE_OFF ? null : rx.creeper(o);
    if (c) return c;
    // Evening and something right on top of us while still out: run.
    if (!SURVIVE_FLEE_OFF && isEvening(o) && !(o.affordances && o.affordances.enclosed) && hostileWithin(o, HOSTILE_ON_TOP)) {
      return { type: 'flee', target: o.nearestHostile };
    }
    if (!SURVIVE_FLEE_OFF && !ATOMIC() && drives.fear > FEAR_THRESHOLD && hostileWithin(o, FLEE_RANGE) && !(isEvening(o) && o.affordances && o.affordances.enclosed)) {
      return { type: 'flee', target: o.nearestHostile };
    }
    const hazard = (o.nearbyBlocks || []).find(
      (b) => b.distance != null && b.distance <= AVOID_RANGE && lookup('block', b.name).drives.fear >= 0.5,
    );
    if (hazard) return { type: 'avoid', target: hazard };
    const lowHealth = o.health != null && o.health <= HEALTH_SAFE;
    if ((drives.hunger > HUNGER_URGENT || (lowHealth && drives.hunger > HUNGER_THRESHOLD)) && (o.inventoryFood || []).length) {
      return { type: 'eat', item: o.inventoryFood[0].name };
    }
    // Eat to heal: health only comes back while the food bar is nearly full,
    // so badly hurt with food in the pack, eat whatever the hunger drive says
    // (2026-11-17, found by Opus's first night review: it sat at 2-4 health
    // for a whole day carrying carrots).
    if (lowHealth && o.food != null && o.food < HEAL_FOOD && (o.inventoryFood || []).length) {
      return { type: 'eat', item: o.inventoryFood[0].name, reason: 'to heal' };
    }
    return null;
  }

  // ------------------------------------------------------------ 4 Shelter
  function shelter(drives, o, rx) {
    return rx.shelter(o);
  }

  // ------------------------------------------------------------ 5 Make
  /** What Make would make now: { act, bread } or null. bread = part of turning wheat into bread. */
  function makingNow(o) {
    const log = (o.inventory || []).find((i) => isLog(i.name));
    const planks = count(o, isPlanks);
    const planksFrom = (l) => l.name.replace(/^stripped_/, '').replace(/_(log|stem)$/, '_planks'); // stripped_oak_log -> oak_planks
    const hasTable = count(o, (n) => n === 'crafting_table') > 0;
    if (count(o, (n) => n === 'wheat') >= BREAD_WHEAT) {
      // Bread needs a crafting table within reach: use one, set one down, or make one.
      if (o.tableNear) return { act: { type: 'craft', item: 'bread' }, bread: true };
      if (hasTable) return { act: { type: 'place', at: 'ahead', item: 'crafting_table' }, bread: true };
      if (planks >= 4) return { act: { type: 'craft', item: 'crafting_table' }, bread: true };
      if (log) return { act: { type: 'craft', item: planksFrom(log) }, bread: true };
    }
    if (log && planks < 8) return { act: { type: 'craft', item: planksFrom(log) }, bread: false };
    if (planks >= 4 && !hasTable) return { act: { type: 'craft', item: 'crafting_table' }, bread: false };
    return null;
  }

  function make(drives, o, rx, { inhibited }) {
    const free = !inhibited && !hostileWithin(o, GATHER_SAFE);
    // Bread comes before a running plan (2026-11-17: it carried 7 wheat for a
    // whole day while a plan kept Make busy). The plan pauses meanwhile.
    const m = free ? makingNow(o) : null;
    if (m && m.bread && now() - lastMade >= BREAD_COOLDOWN_MS) {
      if (planRunner) planRunner.next(o, { emergency: true });
      lastMade = now();
      return m.act;
    }
    if (planRunner) {
      const step = planRunner.next(o, { emergency: inhibited });
      if (step) return step;
    }
    if (!m || now() - lastMade < MAKE_COOLDOWN_MS) return null;
    lastMade = now();
    return m.act;
  }

  // ------------------------------------------------------------ dusk prep (v4 switch only)
  /** Just before dusk: dig for blocks while under ENOUGH_BLOCKS (Gather's own rule), then eat to PREP_FOOD. */
  function duskPrep(o) {
    if (!o.isDay || o.timeOfDay == null || o.timeOfDay < DUSK - PREP_TICKS || o.timeOfDay >= DUSK) return null;
    const a = o.affordances;
    const blocks = a && a.placeable ? count(o, (n) => a.placeable.includes(n)) : 0;
    const safe = !hostileWithin(o, GATHER_SAFE) && !(o.health != null && o.health <= HEALTH_SAFE);
    if (safe && a && blocks < ENOUGH_BLOCKS) {
      const side = (a.canDig || []).find((d) => d !== 'below' && d !== 'above');
      if (side) return { type: 'dig', at: side, reason: 'dusk prep: blocks' };
    }
    if (o.food != null && o.food < PREP_FOOD && foodCarried(o)) return { type: 'eat', item: o.inventoryFood[0].name, reason: 'dusk prep: eat' };
    return null;
  }

  // ------------------------------------------------------------ 3 Gather
  function gather(drives, o, rx, { foodChance }) {
    if (foodChance) return null; // food in reach and none carried: Forage's turn
    if (isEvening(o) || drives.hunger > HUNGER_THRESHOLD || hostileWithin(o, GATHER_SAFE)) return null;
    if (o.health != null && o.health <= HEALTH_SAFE) return null;
    const item = (o.nearbyItems || []).find((i) => i.distance == null || i.distance <= ITEM_RANGE);
    if (item) return { type: 'pickup', target: item };
    if (count(o, isLog) < ENOUGH_LOGS) {
      const log = (o.nearbyBlocks || []).filter((b) => isLog(b.name) && b.position && (b.distance == null || b.distance <= LOG_RANGE))
        .sort((x, y) => (x.distance || 0) - (y.distance || 0))[0];
      if (log) return { type: 'dig', target: log };
    }
    const a = o.affordances;
    const blocks = a && a.placeable ? count(o, (n) => a.placeable.includes(n)) : 0;
    if (a && blocks < ENOUGH_BLOCKS) {
      const side = (a.canDig || []).find((d) => d !== 'below' && d !== 'above');
      if (side) return { type: 'dig', at: side };
    }
    return null;
  }

  // ------------------------------------------------------------ 2 Forage
  /** Food that can be had right here: lying on the ground, a ripe crop, an animal. */
  function foodInReach(drives, o, rx) {
    const item = (o.nearbyItems || []).find((i) => FOOD_DROPS.includes(i.name) && (i.distance == null || i.distance <= ITEM_RANGE));
    if (item) return { type: 'pickup', target: item };
    const crop = (o.nearbyCrops || []).find((c) => c.ripe && c.position && (c.distance == null || c.distance <= CROP_REACH));
    if (crop) return { type: 'dig', target: crop, harvest: crop.name };
    return rx.hunt(drives, o); // (hunts only when carrying no food)
  }

  function forage(drives, o, rx) {
    const hungry = drives.hunger > HUNGER_THRESHOLD;
    if (hungry && foodCarried(o)) return { type: 'eat', item: o.inventoryFood[0].name };
    if (!hungry) {
      // Fed, but carrying little: by day and with no hostile close, take the
      // food that's right here (2026-11-17: it walked past cows, carrots and
      // wheat while fed, and starved later).
      if (foodCarried(o) >= STOCK || isEvening(o) || hostileWithin(o, GATHER_SAFE)) return null;
      return foodInReach(drives, o, rx);
    }
    const f = foodInReach(drives, o, rx);
    if (f) return f;
    if (drives.hunger > HUNGER_URGENT) {
      const blocks = new Set((o.affordances && o.affordances.placeable) || []);
      const untried = (o.inventory || []).filter((i) => !blocks.has(i.name) && !(o.inedible || []).includes(i.name));
      if (untried.length && random() < tasteChance) {
        return { type: 'eat', item: untried[Math.floor(random() * untried.length)].name };
      }
    }
    return { type: 'seekFood' };
  }

  // ------------------------------------------------------------ 1 Wander
  function experiment(o) {
    const options = [];
    const a = o.affordances;
    const pick = (arr) => arr[Math.floor(random() * arr.length)];
    const creature = (o.nearbyEntities || []).find((e) => !e.isPlayer);
    if (creature) options.push({ type: 'swingAt', target: creature });
    if (a && a.canDig && a.canDig.length) options.push({ type: 'dig', at: pick(a.canDig) });
    if (a && a.canPlace && a.canPlace.length) options.push({ type: 'place', at: pick(a.canPlace) });
    options.push({ type: 'jump' });
    for (const kind of ['door', 'bed', 'trapdoor', 'gate']) if (a && a[kind]) options.push({ type: 'use', target: kind });
    return pick(options);
  }

  function wander(drives, o) {
    const teacher = (o.nearbyEntities || []).find((e) => e.isPlayer);
    const lowHealth = o.health != null && o.health <= HEALTH_SAFE;
    if (!lowHealth && teacher && drives.dominant() === 'curiosity' && drives.curiosity > 40) {
      return { type: 'approach', target: teacher, reason: 'learn' };
    }
    if (drives.curiosity > 40 && random() < experimentChance) return experiment(o);
    if (drives.curiosity > 40 || isEvening(o) === false) return { type: 'explore' };
    return { type: 'idle' };
  }

  const LAYERS = { survive, make, shelter, gather, forage, wander };

  // ------------------------------------------------------------ learned layers
  /** Turn a learned layer's act class into a concrete act here, or null if it can't be done. */
  function resolve(layer, cls, drives, o, rx) {
    if (cls === 'none') return null;
    if (layer === 'forage') {
      if (cls === 'eat') return foodCarried(o) ? { type: 'eat', item: o.inventoryFood[0].name } : undefined;
      if (cls === 'pickup') {
        const item = (o.nearbyItems || []).find((i) => FOOD_DROPS.includes(i.name) && (i.distance == null || i.distance <= ITEM_RANGE));
        return item ? { type: 'pickup', target: item } : undefined;
      }
      if (cls === 'harvest') {
        const crop = (o.nearbyCrops || []).find((c) => c.ripe && c.position && (c.distance == null || c.distance <= CROP_REACH));
        return crop ? { type: 'dig', target: crop, harvest: crop.name } : undefined;
      }
      if (cls === 'hunt') {
        if (hostileWithin(o, GATHER_SAFE)) return undefined;
        const prey = (o.nearbyEntities || []).filter((e) => FOOD_ANIMALS.includes(e.name) && e.distance != null && e.distance <= 16)
          .sort((a, b) => a.distance - b.distance)[0];
        return prey ? { type: 'swingAt', target: prey } : undefined;
      }
      if (cls === 'seekFood') return { type: 'seekFood' };
    }
    if (layer === 'wander') {
      if (cls === 'explore') return { type: 'explore' };
      if (cls === 'fiddle') return experiment(o) || undefined;
      if (cls === 'approach') { const p = (o.nearbyEntities || []).find((e) => e.isPlayer); return p ? { type: 'approach', target: p } : undefined; }
      if (cls === 'idle') return { type: 'idle' };
    }
    return undefined; // undefined = can't here; try the next pick
  }

  /** A learned layer's proposal: its most likely act that can be done here (or quiet). */
  function learnedProposal(layer, model, drives, o, rx, x) {
    const { probs } = predict(model, x);
    let order = Object.entries(probs).sort((a, b) => b[1] - a[1]);
    let sampled = false;
    if (random() < learnedSalt) { // sample one by its probability, then the rest in order
      sampled = true;
      let r = random(); let chosen = order[0];
      for (const e of order) { r -= e[1]; if (r <= 0) { chosen = e; break; } }
      order = [chosen, ...order.filter((e) => e !== chosen)];
    }
    for (const [i, [cls, p]] of order.entries()) {
      const act = resolve(layer, cls, drives, o, rx);
      if (act === undefined) continue;
      return { act, cls, p, sampled: sampled && i === 0, rank: i };
    }
    return { act: null, cls: 'none', p: probs.none || 0 };
  }

  /** Swap in (or shadow) the learned layers. Returns { shadow, learnedBy }. */
  function applyLearned(layerName, proposals, drives, o, rx, x, out) {
    const m = (learned() || {})[layerName];
    if (!m || learnedMode === 'off') return;
    const pick = learnedProposal(layerName, m.model, drives, o, rx, x);
    const handCls = proposals[layerName] ? (require('../learn/examples').actClass(layerName, proposals[layerName]) || proposals[layerName].type) : 'none';
    out.shadow[layerName] = { pick: pick.cls, p: Math.round(pick.p * 100) / 100, hand: handCls, v: m.version || null };
    if (learnedMode === 'on' && m.served) {
      proposals[layerName] = pick.act;
      out.learnedBy.push(layerName);
      if (pick.act) out.info[layerName] = { how: pick.sampled ? 'sample' : pick.rank > 0 ? 'valid_argmax' : 'argmax', key: pick.cls, p: pick.p, tie: false, stage4: true };
    }
  }

  /** Control-authority v2 provenance, identical in both arms: which kind of source executed this tick. */
  function provenance(act, layer, voices, proposals, out) {
    const proposed = {};
    for (const [n, pr] of Object.entries(proposals)) if (pr) proposed[n] = keyOf(pr);
    const base = { control: modelLayers && modelLayers.control || 'hybrid', proposed, preempted: voices.slice(1), roles: out.roles };
    if (act.held) return { ...base, cat: 'held_option', role: layer, option: act.held.option, step: act.held.step };
    if (act.learned) {
      const i = out.info[layer];
      if (!i) return { ...base, cat: 'unknown', role: layer };
      const cat = i.how === 'explored' ? 'explored' : i.tie ? 'tie' : i.how === 'sample' ? 'model_sample' : i.how === 'valid_argmax' ? 'model_valid_argmax' : 'model_argmax';
      return { ...base, cat, role: layer, key: i.key, argmax: i.argmax || i.key, p: i.p, q: i.q || null, ageMs: i.ageMs ?? null, uses: i.uses ?? null, fresh: i.uses != null ? i.uses === 1 : null };
    }
    if (layer === 'survive') return { ...base, cat: ['returnInside', 'flee', 'avoid'].includes(act.type) || act.reflex ? 'hand_emergency' : 'hand_survive' };
    if (layer === 'wander') {
      if (ATOMIC() && !proposals.wander) {
        const rs0 = ['survival', 'make', 'gather'].map((n) => out.roles[n]).filter(Boolean);
        const w0 = rs0.map((r) => (r.inhibited ? 'inhibited' : r.status !== 'answered' ? r.status : r.yieldWhy || 'other'));
        return { ...base, cat: 'idle_no_model_act', reason: w0.length && w0.every((w) => w === 'nothing') ? 'all_nothing' : w0.find((w) => w !== 'nothing') || 'none' };
      }
      const rs = ['survival', 'make', 'gather'].map((n) => out.roles[n]).filter(Boolean);
      const why = (r) => (r.inhibited ? 'inhibited' : r.status !== 'answered' ? r.status : r.yieldWhy || 'other');
      const ws = rs.map(why);
      const pre = ws.find((w) => ['lowp', 'explored_nothing', 'gone', 'unsafe', 'inhibited', 'other'].includes(w));
      const reason = !rs.length ? 'none' : pre || (ws.every((w) => w === 'nothing') ? 'all_nothing' : ws.includes('stale') ? 'stale' : ws.includes('none') ? 'none' : 'all_nothing');
      return { ...base, cat: 'hand_wander_fallback', reason };
    }
    return { ...base, cat: 'hand_other' };
  }

  /** decide(drives, o): every layer proposes; the highest that speaks wins. */
  return function decideByLayers(drives, o) {
    const rx = o.reflexes || ownReflexes;
    noteRefusals();
    const avoid = setAside();
    const proposals = {};
    proposals.survive = survive(drives, o, rx);
    const handOff = ATOMIC();
    proposals.shelter = handOff ? null : shelter(drives, avoid.length ? { ...o, avoid } : o, rx);
    proposals.forage = handOff ? null : forage(drives, o, rx);
    const learnedOut = { shadow: {}, learnedBy: [], info: {}, roles: {} };
    // provenance (behaviour-neutral): each model role's state this tick
    const noteRole = (name, ans) => {
      if (!ans) { learnedOut.roles[name] = { status: modelLayers.statusOf ? modelLayers.statusOf(name) : 'none' }; return; }
      const r = { status: 'answered', key: ans.key, p: ans.p, q: ans.q || null, ageMs: ans.at != null ? now() - ans.at : null, uses: ans.uses || 0 };
      if (ans.pickInfo) Object.assign(r, { acts: true, how: ans.pickInfo.how, pick: ans.pickInfo.key, tie: ans.pickInfo.tie }); else r.yieldWhy = ans.yieldWhy || null;
      learnedOut.roles[name] = r;
      if (ans.pickInfo) learnedOut.info[name] = { ...ans.pickInfo, q: r.q, ageMs: r.ageMs, uses: r.uses };
    };
    const anyLearned = learnedMode !== 'off' && Object.keys(learned() || {}).length;
    const x = anyLearned ? vector(recordFromObservation(o, drives)) : null;
    if (anyLearned) applyLearned('forage', proposals, drives, o, rx, x, learnedOut);
    // Survival (STACK=three). Its hand-written counterpart is Shelter, else Forage.
    // No answer yet, or in shadow mode: the six-layer stack acts as it did.
    let survival; // undefined = no say this tick
    let prepped = false; // survival is a hand-written dusk-prep act, not a learned one
    if (modelLayers && stack === 'three') {
      const ans = modelLayers.consider('survival', o, drives);
      if (ans) {
        const hand = proposals.shelter || proposals.forage || null;
        learnedOut.shadow.survival = { pick: ans.key, p: Math.round(ans.p * 100) / 100, hand: keyOf(hand), ms: ans.ms ?? null, ...(ans.patch ? { patch: ans.patch } : {}), ...(ans.q ? { q: ans.q } : {}) };
        const swap = modelLayers.actFor(ans, 'survival');
        if (ans.explored) learnedOut.shadow.survival.explored = true;
        if (modelLayers.gone && modelLayers.gone(ans)) learnedOut.shadow.survival.gone = true;
        noteRole('survival', ans);
        survival = swap;
        // SURVIVAL_NIGHT=hand (sandbox trial v3, docs/sandbox-plan-v3-2026-11-22.md): from dusk to dawn
        // (Shelter's own isEvening) Survival has no say, so the hand-written Shelter and Forage keep the
        // night exactly as today. Unset (the real creature): unchanged.
        if (NIGHT_HAND && isEvening(o)) { learnedOut.shadow.survival.nightHand = true; survival = undefined; }
        // SURVIVAL_DUSKPREP=hand (v4): just before dusk, top blocks up (Gather's rule) then eat up.
        else if (DUSK_PREP) { const prep = duskPrep(o); if (prep) { learnedOut.shadow.survival.duskPrep = prep.type; survival = prep; prepped = true; } }
      } else noteRole('survival', null);
    }
    const three = survival !== undefined;
    if (three) {
      proposals.survival = survival; // null: it chose "nothing", and the layers above it act
      proposals.shelter = null;
      proposals.forage = null;
      if (survival && !prepped) learnedOut.learnedBy.push('survival');
    }
    // Food right here (a concrete act, not just "go looking") while carrying
    // little: Make and Gather give way to it.
    const foodChance = !!(proposals.forage && proposals.forage.type !== 'seekFood' && foodCarried(o) < STOCK);
    // Make is inhibited (a running plan pauses) while Survive has the body or
    // Shelter is holding it at night.
    // Urgent hunger inhibits it too: a starving body isn't kept busy with a
    // project (2026-11-17: hunger reached 90 while a plan kept exploring).
    const inhibited = !!proposals.survive || !!proposals.survival || !!(proposals.shelter && isOverriding(proposals.shelter, o)) ||
      drives.hunger > HUNGER_URGENT || foodChance;
    for (const name of ORDER) {
      if (name === 'shelter' || name === 'survive' || name === 'forage') continue;
      proposals[name] = handOff ? null : LAYERS[name](drives, o, rx, { inhibited, foodChance });
    }
    if (anyLearned) applyLearned('wander', proposals, drives, o, rx, x, learnedOut);
    if (modelLayers) {
      // With STACK=three, Shelter's model answers as Survival instead.
      for (const name of stack === 'three' ? ['make', 'gather'] : ['make', 'shelter', 'gather']) {
        const ans = modelLayers.consider(name, o, drives, { planStep: name === 'make' && proposals.make && proposals.make.plan ? proposals.make : null });
        if (!ans) { noteRole(name, null); continue; }
        learnedOut.shadow[name] = { pick: ans.key, p: Math.round(ans.p * 100) / 100, hand: keyOf(proposals[name]), ms: ans.ms ?? null, ...(ans.gated ? { gated: true } : {}), ...(ans.patch ? { patch: ans.patch } : {}), ...(ans.q ? { q: ans.q } : {}) };
        const swap = modelLayers.actFor(ans, name);
        if (ans.explored) learnedOut.shadow[name].explored = true; // its second choice, on purpose
        if (modelLayers.gone && modelLayers.gone(ans)) learnedOut.shadow[name].gone = true; // its pick isn't on the menu any more: it stayed quiet
        noteRole(name, ans);
        if (swap === undefined) continue; // shadow mode: logged only
        if (name === 'make' && inhibited) { if (swap) learnedOut.roles.make.inhibited = true; delete learnedOut.info.make; continue; } // Brooks's wires still hold over a model layer
        proposals[name] = swap;
        learnedOut.learnedBy.push(name);
      }
      modelLayers.tick(); // after asking: every layer is asked on the first tick
    }
    // A set-aside act isn't proposed again until its time is up (the reflex floor excepted).
    if (avoid.length) for (const n of Object.keys(proposals)) if (n !== 'survive' && proposals[n] && avoid.includes(keyOf(proposals[n]))) proposals[n] = null;
    const voices = (three ? ORDER_THREE : ORDER).filter((n) => proposals[n]);
    const layer = voices[0] || 'wander';
    const act = { ...(proposals[layer] || { type: 'idle' }) };
    act.layer = layer;
    act.voices = voices;
    if (Object.keys(learnedOut.shadow).length) act.shadow = learnedOut.shadow;
    if (learnedOut.learnedBy.includes(layer)) act.learned = layer;
    // SHELTER_OPTION=digin: start / continue / end a held dig-in (a reflex always wins and ends it).
    let holdInfo = null;
    // (holdInfo may record a release that precedes a re-start in the same tick)
    // A hold whose own next step is a release this tick is ended first (so a re-choice in the same tick never hides it).
    let prevHold = null;
    if (digHold && act.type === 'digIn') {
      const st0 = digInStep(o, digHold, now());
      if (st0.release) { holdInfo = { option: 'dig in', event: 'release', reason: st0.release, ms: now() - digHold.since, steps: digHold.steps }; digHold = null; }
      else prevHold = digHold;
    }
    if (act.type === 'digIn') {
      const prevRelease = holdInfo;
      const pos = o.position;
      if (layer === 'survival' && act.learned === 'survival' && pos) {
        // Chosen again while its hold still runs: the SAME option goes on (same start depth), this tick being the model's.
        digHold = prevHold || { startY: Math.floor(pos.y), since: now(), steps: 0, startTs: new Date(now()).toISOString() };
        const ev = prevHold ? 'continue' : 'start';
        const st = digInStep(o, digHold, now());
        if (st.release) { holdInfo = { option: 'dig in', event: `${ev}_release`, reason: st.release, ms: now() - digHold.since, steps: digHold.steps }; digHold = null; Object.assign(act, { type: 'idle' }); }
        else { digHold.steps += 1; holdInfo = { option: 'dig in', event: ev, startY: digHold.startY }; Object.assign(act, st); }
        if (prevRelease) holdInfo.after = { reason: prevRelease.reason, ms: prevRelease.ms, steps: prevRelease.steps };
      } else { Object.assign(act, { type: 'idle' }); }
    } else if (digHold) {
      if (layer === 'survive') { holdInfo = { option: 'dig in', event: 'release', reason: 'survive', ms: now() - digHold.since, steps: digHold.steps }; digHold = null; }
      else {
        const st = digInStep(o, digHold, now());
        if (st.release) { holdInfo = { option: 'dig in', event: 'release', reason: st.release, ms: now() - digHold.since, steps: digHold.steps }; digHold = null; }
        else {
          digHold.steps += 1;
          const replaced = { layer: act.layer, type: act.type, at: act.at || null, learned: act.learned || null };
          for (const k of Object.keys(act)) if (!['voices', 'shadow'].includes(k)) delete act[k];
          Object.assign(act, st, { layer: 'survival', voices, held: { option: 'dig in', step: digHold.steps, since: digHold.startTs, replaced } });
          if (learnedOut.shadow && Object.keys(learnedOut.shadow).length) act.shadow = learnedOut.shadow;
        }
      }
    }
    if (holdInfo) act.digIn = holdInfo;
    act.prov = provenance(act, layer, voices, proposals, learnedOut);
    // A plan step keeps source 'plan': the plan runner only advances steps it
    // recognises as its own (planRunner.afterTick).
    if (!act.plan) act.source = `layer:${layer}`;
    if (blackboard) {
      blackboard.post('layers', layer, { action: act.type, voices },
        `${layer} → ${act.type}${act.at ? ' ' + act.at : ''}${act.item ? ' ' + act.item : ''}${voices.length > 1 ? ` (over ${voices.slice(1).join(', ')})` : ''}`);
    }
    if (avoid.length) act.setAside = avoid; // logged with the tick
    lastAct = act; // its .result arrives from the body (loop.js); read at the next decision
    return act;
  };
}

/**
 * Load the learned layers from logs/layers/ (stage 4), re-reading a file only
 * when it changes. Served = <layer>.json (passed the gate); for shadowing, the
 * newest version is used even if it didn't pass.
 */
function learnedLoader(dir, { layers = ['forage', 'wander'] } = {}) {
  const fs = require('fs');
  const path = require('path');
  const cache = {};
  const read = (file) => {
    try {
      const st = fs.statSync(file);
      if (cache[file] && cache[file].mtime === st.mtimeMs) return cache[file].data;
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      cache[file] = { mtime: st.mtimeMs, data };
      return data;
    } catch (_) { return null; }
  };
  return function learned() {
    const out = {};
    let names = [];
    try { names = fs.readdirSync(dir); } catch (_) { return out; }
    for (const layer of layers) {
      const served = read(path.join(dir, `${layer}.json`));
      const prefix = `${layer}-v`;
      const versions = names.filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
        .map((f) => Number(f.slice(prefix.length, -'.json'.length))).filter((n) => Number.isInteger(n) && n > 0);
      const newest = versions.length ? read(path.join(dir, `${layer}-v${Math.max(...versions)}.json`)) : null;
      const pickFile = served || newest;
      if (pickFile && pickFile.model) out[layer] = { model: pickFile.model, served: !!served, version: pickFile.version };
    }
    return out;
  };
}

module.exports = { digInStep, createLayerStack, learnedLoader, keyOf, ORDER, ORDER_THREE, RANK };
