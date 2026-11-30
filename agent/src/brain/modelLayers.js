// The language-model layers (docs/design-subsumption.md, stage 6):
//
//   Make     ~4B  (Qwen3-4B-Instruct)    answers every ~5 ticks
//   Shelter  ~3B  (Qwen2.5-3B-Instruct)  answers every 2-3 ticks
//   Gather   ~2B  (Qwen3-1.7B)           answers every 1-2 ticks
//
// Each tick a layer that's due builds its menu: the acts it could do RIGHT
// NOW (from what the body sees and carries), plus "nothing for me to do".
// Its question to the model is the situation in words, its own job, and its
// top memories (vault/memory.js retrieval, embeddings: FreeLAB's role by day).
// The model service (cortex/layer_service.py) scores the menu in one pass.
//
// Answers arrive asynchronously; a layer's last answer stands until its next
// (a slow mind's word holds, as Claude's did in the region design). Modes
// (UPPER_LAYERS): 'off'; 'shadow' (default: logged next to what the
// hand-written layer did, in action.shadow); 'on' (the model's pick acts,
// unless it chose "nothing" or isn't sure enough).
const { situationWords } = require('./narrator');
const { isEvening, reachable } = require('../decision/reflexes');
const { FOOD_DROPS, FOOD_ANIMALS } = require('../vault/inheritance');

const EVERY = { make: 5, shelter: 2, gather: 1, survival: 1 }; // ticks between questions
// Which model in the service answers for a layer (docs/design-three-layers-and-a-teacher.md):
// Survival (STACK=three) is asked on Shelter's model; every other layer on its own.
// SURVIVAL_SERVICE / MAKE_SERVICE (three-layer redesign, sandbox only): ask that layer on another loaded model, e.g.
// 'gather' (the open Qwen3-1.7B) through its adapter view (SURVIVAL_VIEW=survivala). Unset: as before.
const SERVICE = { survival: (process.env.SURVIVAL_SERVICE || '').trim() || 'shelter', ...((process.env.MAKE_SERVICE || '').trim() ? { make: process.env.MAKE_SERVICE.trim() } : {}) };
// The sandbox trial (docs/sandbox-plan-2026-11-22.md): SURVIVAL_VIEW names the service view Survival is asked
// on (default its own, 'survival'); SURVIVAL_SCORING=act scores each act by its own words (cortex/act_scoring.py).
// Unset in the real creature's .env, so it is asked exactly as before.
// GATHER_VIEW (sandbox staged comparison W1, docs/whole-agent-mission-progress.md): the view Gather is asked on
// (gatheru = unedited, gatherl = the trial's fixed learned patch). Unset in the real creature: 'gather', as before.
const VIEW = { survival: (process.env.SURVIVAL_VIEW || '').trim() || 'survival', gather: (process.env.GATHER_VIEW || '').trim() || 'gather', make: (process.env.MAKE_VIEW || '').trim() || 'make' };
// SURVIVAL_REACH=border (sandbox trial v4, docs/sandbox-plan-v4-2026-11-23.md): offer Survival the same
// reachable prey and food drops the hand-written hunt already uses (reflexes.js PREY_BORDER_MARGIN, the
// 2026-11-16 fix). Without it, Survival is offered prey at the border's edge and the chase loops against
// the border reflex (v3: swingAt -> returnInside 68 per episode in L vs 24 in H). Unset = unchanged.
const REACH_BORDER = (process.env.SURVIVAL_REACH || '').trim().toLowerCase() === 'border';
const canReach = (o, thing) => !REACH_BORDER || reachable(o, thing);
const SCORING = { survival: (process.env.SURVIVAL_SCORING || '').trim() || null };
const FRESH_MS = 15000; // an answer older than this no longer stands
const STEP_UP = (process.env.ACT_STEP_UP || '').trim().toLowerCase() === 'on';
const SURE = 0.35; // in 'on' mode, below this the layer stays quiet
// Control-authority v2 candidate M (MINDBOT_CONTROL=model; sandbox only, default off = unchanged): the acting
// controller executes each layer's own argmax: no programmed second-choice exploration, no SURE gate handing the
// tick to the hand-written wander; a pick no longer on the current menu is replaced by the answer's highest-ranked
// option that IS on it (logged as valid_argmax). 'nothing' still yields. Read when the layers are created.
const controlModel = () => (process.env.MINDBOT_CONTROL || '').trim().toLowerCase() === 'model';
// Learned-avoidance bridge B1 (MINDBOT_AVOID_BRIDGE=s1, sandbox only; unset = unchanged): while a zombie is within
// AVOID_RANGE, Survival is asked S1's own arena question (sandbox/sp4 sp4env.js QJOB/QACTS/situationText, verbatim) with
// the five-rotation read-out, on the arm's fixed Survival view. Which weights answer is never switched here.
const AVOID_ON = () => (process.env.MINDBOT_AVOID_BRIDGE || '').trim().toLowerCase() === 's1';
const AVOID_RANGE = 16; const AVOID_FRESH_MS = 3000;
const QJOB = 'I am the part of MindBot that keeps its body safe from harm.';
const QACTS = ['stay where I am', 'walk east (+x) for half a second', 'walk west (-x) for half a second', 'walk south (+z) for half a second', 'walk north (-z) for half a second'];
const AVOID_MENU = [['avoid stay', 'stay'], ['avoid +x', '+x'], ['avoid -x', '-x'], ['avoid +z', '+z'], ['avoid -z', '-z']].map(([key, dir], i) => ({ key, text: QACTS[i], act: { type: 'stepDir', dir } }));
function s1Situation(raw) {
  const names = ['east (+x)', 'west (-x)', 'south (+z)', 'north (-z)'];
  const bl = raw.blocked.map((b, i) => (b ? names[i] : null)).filter(Boolean);
  let z = 'No zombie is in sight.';
  if (raw.zombie) { const dx = raw.zombie[0] - raw.pos[0]; const dz = raw.zombie[2] - raw.pos[2];
    z = `A zombie is ${raw.dist.toFixed(1)} blocks away: ${Math.abs(dx).toFixed(1)} blocks ${dx >= 0 ? 'east (+x)' : 'west (-x)'} and ${Math.abs(dz).toFixed(1)} blocks ${dz >= 0 ? 'south (+z)' : 'north (-z)'} of me.`; }
  return `It is night on flat ground. ${z} My health is ${Math.round(raw.health)}/20. ${bl.length ? `A block is in the way next to me to the ${bl.join(', ')}.` : 'Nothing blocks me in any direction.'}`;
}
// Native 3-D interface N1 (MINDBOT_NATIVE=n1, sandbox only; unset = unchanged). While a zombie is within NATIVE_RANGE, Survival is
// asked a factual native question (heights, terrain kinds, headroom, facing) with 6 canonical body acts and the 'rot' read-out,
// on the arm's fixed Survival view. NATIVE_SAMPLE=on (collection only): own-distribution sample, 10% logged uniform exploration.
const NATIVE_ON = () => (process.env.MINDBOT_NATIVE || '').trim().toLowerCase() === 'n1';
const NATIVE_SAMPLE = () => (process.env.NATIVE_SAMPLE || '').trim().toLowerCase() === 'on';
const NATIVE_RANGE = 16; const NATIVE_EPS = 0.1; const NATIVE_FRESH_MS = 3000;
const N1_NAMES = { '+x': 'east (+x)', '-x': 'west (-x)', '+z': 'south (+z)', '-z': 'north (-z)' };
const N1_KIND = { open: 'open ground', step: 'a one-block step up', wall: 'a wall I cannot walk through', water: 'water', lava: 'lava', drop1: 'a drop of 1 block', drop2: 'a drop of 2 blocks', drop3: 'a drop of 3 blocks', 'drop4+': 'a drop of 4 or more blocks' };
const NACTS = ['stay where I am', 'walk east (+x) for half a second, jumping as I go', 'walk west (-x) for half a second, jumping as I go', 'walk south (+z) for half a second, jumping as I go', 'walk north (-z) for half a second, jumping as I go', 'dig a step in front of me and climb one block up'];
const NATIVE_MENU = [['n stay', { type: 'nativeStep', dir: 'stay' }], ['n +x', { type: 'nativeStep', dir: '+x' }], ['n -x', { type: 'nativeStep', dir: '-x' }], ['n +z', { type: 'nativeStep', dir: '+z' }], ['n -z', { type: 'nativeStep', dir: '-z' }], ['n climb', { type: 'stepUp', native: true }]].map(([key, act], i) => ({ key, text: NACTS[i], act }));
function nativeSituation(n) {
  const r1 = (x) => Math.abs(x).toFixed(1);
  const vert = (dy) => (Math.abs(dy) < 0.5 ? 'level with me' : `${r1(dy)} blocks ${dy > 0 ? 'above' : 'below'} me`);
  const z = n.zombie ? `A zombie is ${n.zombie.dist.toFixed(1)} blocks away: ${r1(n.zombie.dx)} blocks ${n.zombie.dx >= 0 ? 'east (+x)' : 'west (-x)'}, ${r1(n.zombie.dz)} blocks ${n.zombie.dz >= 0 ? 'south (+z)' : 'north (-z)'}, and ${vert(n.zombie.dy)}.` : 'No zombie is in sight.';
  const o = n.others && n.others.length ? ` Also near: ${n.others.map((h) => `a ${h.name.replace(/_/g, ' ')} ${Number(h.dist).toFixed(1)} blocks away, ${vert(h.dy)}`).join('; ')}.` : '';
  return `It is ${n.isDay ? 'day' : 'night'}. ${z}${o} My health is ${Math.round(n.health)}/20 and my food is ${Math.round(n.food)}/20. I am facing ${N1_NAMES[n.facing]}. Around me: ${['+x', '-x', '+z', '-z'].map((d) => `${N1_NAMES[d]} ${N1_KIND[n.dirs[d]] || n.dirs[d]}`).join('; ')}. Above my head: ${n.headroom === 'open' ? 'room to stand and jump' : 'a block right over my head'}.`;
}
const nativeActive = (o) => NATIVE_ON() && !!(o && o.nativeRaw && o.nativeRaw.zombie && o.nativeRaw.zombie.dist <= NATIVE_RANGE);
const avoidable = (o) => AVOID_ON() && !!(o && o.avoidRaw && o.avoidRaw.zombie && o.avoidRaw.dist <= AVOID_RANGE);
const MEMORIES = 3;
const MAKE_CHOICES = 6; // craftable things offered to Make at once (besides planks / table / bread)
const PASSES = 2; // each question asked this many times, options shuffled, probabilities averaged

const JOB = {
  // 11-25: plans are gone (plans off, OWN_LIFE); Make's menu is the body's recipe book (loop.js scanCraftable).
  make: 'I am the part of MindBot that makes things: from what I carry, the tools, blocks and food my body knows how to craft, and setting down what I made.',
  shelter: 'I am the part of MindBot that keeps it safe at night: digging in at dusk, sealing the roof and the open sides, lying in a bed, and staying put until morning.',
  gather: 'I am the part of MindBot that gathers by day: picking up what lies about, breaking wood, keeping enough blocks to build a shelter.',
  survival: 'I am the part of MindBot that keeps it alive: finding food and eating when it is needed, and at dusk digging in, sealing the roof and the open sides, lying in a bed, and staying put until morning.',
};
const NOTHING = 'nothing: this is not for me right now (let another part of me act)';
const GATHER_SAFE = 10; // Gather's model is asked only by day with no hostile this close
const ITEM_RANGE = 8;
const CROP_REACH = 16;
const PREY_RANGE = 16;

/**
 * Whether Gather's model is asked at all (2026-11-17, docs/results-7b-trial.md).
 * The 1.7B is good at WHICH thing to gather but not at WHETHER it's safe: on 80
 * logged situations it gathered at night and near zombies as often as by day,
 * even when the danger was spelled out. So the "when" is wired, Brooks-style,
 * as the hand-written Gather has it, and the model only chooses "what".
 */
function gatherSafe(o) {
  if (isEvening(o)) return false;
  return !(o.nearbyEntities || []).some((e) => e.hostile && (e.distance == null || e.distance < GATHER_SAFE));
}

/**
 * Plan v1.8 observation schema v2 (OBS_SCHEMA=v2): what the body perceives of water and lava, as facts. Nearest
 * of each from the 8-block scan (loop.js scanBlocks) with distance and height against the feet; whether the body
 * is in water; whether the block the dig act would break touches water or lava. No advice: the model chooses.
 */
const OBS_V2 = () => (process.env.OBS_SCHEMA || '').trim() === 'v2';
function liquidWords(o, digSide = null) {
  const out = [];
  const feetY = o.position ? Math.floor(o.position.y) : null;
  for (const name of ['water', 'lava']) {
    const b = (o.nearbyBlocks || []).filter((x) => x.name === name && x.distance != null).sort((x, y) => x.distance - y.distance)[0];
    if (!b) continue;
    const dy = feetY != null && b.position ? Math.floor(b.position.y) - feetY : null;
    const h = dy == null ? '' : dy === 0 ? ', level with my feet' : dy < 0 ? `, ${-dy} below my feet` : `, ${dy} above my feet`;
    out.push(`${name === 'water' ? 'Water' : 'Lava'} ${Math.round(b.distance)} blocks away${h}.`);
  }
  const L = (o.affordances || {}).liquid || {};
  if (L.inWater) out.push('I am in water.');
  if (digSide && L.digTouches && L.digTouches[digSide]) out.push(`The block ${digSide} touches ${L.digTouches[digSide]}.`);
  if (!out.length) out.push('No water or lava within 8 blocks.');
  return ' ' + out.join(' ');
}

/** What lies on the ground in reach, in words (only the menu said so before: 12 -> 21 of 40 right in the trial). */
function itemsWords(o) {
  const near = (o.nearbyItems || []).filter((i) => i.distance == null || i.distance <= ITEM_RANGE).slice(0, 3)
    .map((i) => `${i.name.replace(/_/g, ' ')}${i.distance != null ? ` ${Math.round(i.distance)} blocks away` : ''}`);
  return near.length ? ` Lying on the ground near me: ${near.join(', ')}.` : '';
}

const isLog = (n) => /_(log|stem)$/.test(n);
const count = (o, test) => (o.inventory || []).filter((i) => test(i.name)).reduce((s, i) => s + (i.count || 1), 0);

/** The acts a layer could do right now: [{ key, text, act }]; "nothing" always last. */
function menuFor(layer, o, { planStep = null } = {}) {
  const out = [];
  const a = o.affordances || {};
  const add = (key, text, act) => out.push({ key, text, act });
  const shelterActs = () => {
    if (a.canDigBelow) add('dig below', 'dig down where I stand', { type: 'dig', at: 'below' });
    // Plan v1.6 candidate (ACT_STEP_UP=on; default off, so the live menu is unchanged): one staircase step up,
    // offered whenever the body could physically take it; the model decides when.
    if (STEP_UP && a.canStepUp) add('step up', 'dig a step and climb one block up', { type: 'stepUp' });
    if (!a.roof && (a.placeable || []).length && (a.canPlace || []).includes('above')) add('place above', 'set a block over my head', { type: 'place', at: 'above' });
    for (const side of (a.canPlace || []).filter((d) => ['ahead', 'behind', 'left', 'right'].includes(d)).slice(0, 2)) {
      if ((a.placeable || []).length) add(`place ${side}`, `wall in the open side ${side}`, { type: 'place', at: side });
    }
    if (a.bed && a.bed.distance <= 24) add('use bed', 'go and lie in the bed', { type: 'use', target: 'bed' });
    // Staying put is a shelter act only once it's evening or the body is closed in
    // (2026-11-17: untested, the 3B model chose "stay closed in" at sunny midday).
    if (isEvening(o) || a.enclosed) add('stay', a.enclosed ? 'stay where I am, closed in' : 'stay where I am', { type: 'idle' });
  };
  if (layer === 'shelter') {
    shelterActs();
  } else if (layer === 'survival' && nativeActive(o)) {
    for (const m of NATIVE_MENU) out.push({ key: m.key, text: m.text, act: { ...m.act } });
    return out; // native threat menu: 6 body acts, no 'nothing'
  } else if (layer === 'survival' && avoidable(o)) {
    for (const m of AVOID_MENU) out.push({ key: m.key, text: m.text, act: { ...m.act } });
    return out; // S1's arena menu has no 'nothing'
  } else if (layer === 'survival') {
    // Shelter's acts and Forage's, the slower half of staying alive (the reflexes
    // below it still flee, avoid hazards, and eat when starving or badly hurt).
    shelterActs();
    const food = (o.inventoryFood || [])[0];
    if (food) add('eat', `eat a ${food.name.replace(/_/g, ' ')} I carry`, { type: 'eat', item: food.name });
    const drop = (o.nearbyItems || []).find((i) => FOOD_DROPS.includes(i.name) && (i.distance == null || i.distance <= ITEM_RANGE) && canReach(o, i));
    if (drop) add('pickup', `pick up the ${drop.name.replace(/_/g, ' ')} lying nearby`, { type: 'pickup', target: drop });
    const crop = (o.nearbyCrops || []).find((c) => c.ripe && c.position && (c.distance == null || c.distance <= CROP_REACH));
    if (crop) add('harvest', `harvest the ripe ${crop.name.replace(/_/g, ' ')}${crop.distance != null ? ` ${Math.round(crop.distance)} blocks away` : ''}`, { type: 'dig', target: crop, harvest: crop.name });
    const prey = (o.nearbyEntities || []).filter((e) => FOOD_ANIMALS.includes(e.name) && e.distance != null && e.distance <= PREY_RANGE && canReach(o, e))
      .sort((x, y) => x.distance - y.distance)[0];
    if (prey) add('hunt', `hunt the ${prey.name.replace(/_/g, ' ')} ${Math.round(prey.distance)} blocks away`, { type: 'swingAt', target: prey });
    add('look for food', 'go looking for food', { type: 'seekFood' });
  } else if (layer === 'gather') {
    const item = (o.nearbyItems || []).find((i) => i.distance == null || i.distance <= ITEM_RANGE);
    if (item) add('pickup', `pick up the ${item.name.replace(/_/g, ' ')} lying nearby`, { type: 'pickup', target: item });
    const log = (o.nearbyBlocks || []).filter((b) => isLog(b.name) && b.position).sort((x, y) => (x.distance || 0) - (y.distance || 0))[0];
    if (log) add('dig log', `break the ${log.name.replace(/_/g, ' ')} ${Math.round(log.distance || 0)} blocks away`, { type: 'dig', target: log });
    const side = (a.canDig || []).find((d) => d !== 'below' && d !== 'above');
    if (side) add(`dig ${side}`, `break the block ${side} to carry it`, { type: 'dig', at: side });
  } else if (layer === 'make') {
    const log = (o.inventory || []).find((i) => isLog(i.name));
    const planksName = log ? log.name.replace(/^stripped_/, '').replace(/_(log|stem)$/, '_planks') : null;
    if (planStep) add('plan step', `go on with my plan "${planStep.plan}" (${planStep.type}${planStep.at ? ` ${planStep.at}` : ''})`, planStep);
    if (count(o, (n) => n === 'wheat') >= 3 && o.tableNear) add('craft bread', 'bake bread from my wheat at the crafting table', { type: 'craft', item: 'bread' });
    // Plan v1.14 (3), MAKE_FEASIBLE=on: a placement is offered only where the body could set a block ahead (the cell is
    // empty and something solid is beside it: affordances.canPlace, the same check the hand makes in actions.placeAt).
    // Body feasibility only: what to make, when, and the arbitration are unchanged.
    const canSetAhead = (process.env.MAKE_FEASIBLE || '').trim().toLowerCase() !== 'on' || (a.canPlace || []).includes('ahead');
    if (canSetAhead && count(o, (n) => n === 'crafting_table')) add('place table', 'set my crafting table down', { type: 'place', at: 'ahead', item: 'crafting_table' });
    if (log) add('craft planks', `turn a ${log.name.replace(/_/g, ' ')} into planks`, { type: 'craft', item: planksName });
    if (count(o, (n) => /_planks$/.test(n)) >= 4 && !count(o, (n) => n === 'crafting_table')) add('craft table', 'make a crafting table from planks', { type: 'craft', item: 'crafting_table' });
    // The body's whole recipe book (loop.js scanCraftable, 11-25): whatever the game says it can make from what it
    // carries. Up to MAKE_CHOICES at a time: things it doesn't carry yet first, the rest rotated each minute (stable
    // between a question and its act ~1 s later), so over time every craftable thing is offered. No preference here.
    const have = new Set();
    for (const i of o.inventory || []) have.add(i.name);
    const minute = Math.floor((o.ts ? Date.parse(o.ts) : Date.now()) / 60000);
    const rot = (n) => { let h = minute; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
    const pool = (o.craftable || []).filter((n) => n !== 'bread' && n !== 'crafting_table' && !/_planks$/.test(n))
      .sort((x, y) => (have.has(x) - have.has(y)) || (rot(x) - rot(y)));
    for (const n of pool.slice(0, MAKE_CHOICES)) add(`craft ${n}`, `make ${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n.replace(/_/g, ' ')}`, { type: 'craft', item: n });
    for (const n of (canSetAhead ? o.placeableMade || [] : []).filter((x) => x !== 'crafting_table').slice(0, 3)) add(`place ${n}`, `set my ${n.replace(/_/g, ' ')} down`, { type: 'place', at: 'ahead', item: n });
  }
  out.push({ key: 'nothing', text: NOTHING, act: null });
  return out;
}

/**
 * createModelLayers({ endpoint, memory, mode, fetchImpl, now })
 *   .consider(layer, o, drives, extra) -> { key, p, act, ms, model } | null  (latest standing answer)
 *   .tick() -> advance the per-layer tick counters (call once per decide)
 */
// memoryKinds (OWN_LIFE, 11-25): which vault notes a layer may recall (null = all; own life = ['experience', 'gist']).
function createModelLayers({ endpoint = 'http://127.0.0.1:3010', memory = null, memoryKinds = null, mode = 'shadow', modes = {}, gatherRule = true, explore = 0, fetchImpl = (...a) => fetch(...a), now = () => Date.now(), every = EVERY, random = Math.random, logQuestion = null } = {}) {
  // Each layer's own mode (modes.gather = 'on' ...), else the shared one.
  const modeOf = (layer) => modes[layer] || mode;
  const M = controlModel();
  if (M) explore = 0; // programmed exploration OFF in the acting controller (not moved elsewhere)
  const state = { make: {}, shelter: {}, gather: {}, survival: {} };
  let ticks = 0;
  let down = 0; // when the service was last found unreachable

  /** B1: S1's arena question, one request, scoring 'rot' (the service averages the 5 cyclic menu rotations, canonical order). */
  async function askAvoid(st, menu, o) {
    const situation = s1Situation(o.avoidRaw);
    const res = await fetchImpl(`${endpoint}/choose`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ layer: SERVICE.survival, view: VIEW.survival, scoring: 'rot', job: QJOB, situation, memories: [], acts: menu.map((m) => m.text) }),
    });
    if (!res.ok) throw new Error(`service ${res.status}`);
    const j = await res.json();
    if (j.error) throw new Error(j.error);
    if (j.scoring !== 'rot' || !Array.isArray(j.probs) || j.probs.length !== menu.length) throw new Error('avoid read-out not served');
    const total = Object.fromEntries(menu.map((m, i) => [m.key, j.probs[i]]));
    const best = menu.reduce((b, m) => (total[m.key] > total[b.key] ? m : b), menu[0]);
    const tops = Object.values(total).sort((x, y) => y - x);
    const tie = tops.length > 1 && Math.abs(tops[0] - tops[1]) < 1e-9;
    const ranked = menu.slice().sort((x, y) => total[y.key] - total[x.key]).map((m) => ({ key: m.key, p: Math.round(total[m.key] * 1000) / 1000, act: m.act }));
    const at = now();
    st.answer = { layer: 'survival', kind: 'avoid', key: best.key, p: Math.round(total[best.key] * 1000) / 1000, act: best.act, at, q: new Date(at).toISOString(), ms: j.ms || 0, model: j.model, menuSize: menu.length, memories: 0, patch: j.patch, view: j.view, ranked, tie, uses: 0, probs: j.probs, situation };
    if (logQuestion) { try { logQuestion({ kind: 'avoid', ts: st.answer.q, layer: 'survival', job: QJOB, situation, memories: [], keys: menu.map((m) => m.key), acts: menu.map((m) => m.text), probs: total, patch: j.patch, view: j.view }); } catch (_) { /* never */ } }
  }

  /** N1: the native question, one 'rot' request; argmax, or (NATIVE_SAMPLE) own-distribution sample / 10% uniform exploration. */
  async function askNative(st, menu, o) {
    const situation = nativeSituation(o.nativeRaw);
    const res = await fetchImpl(`${endpoint}/choose`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ layer: SERVICE.survival, view: VIEW.survival, scoring: 'rot', job: QJOB, situation, memories: [], acts: menu.map((m) => m.text) }),
    });
    if (!res.ok) throw new Error(`service ${res.status}`);
    const j = await res.json();
    if (j.error) throw new Error(j.error);
    if (j.scoring !== 'rot' || !Array.isArray(j.probs) || j.probs.length !== menu.length) throw new Error('native read-out not served');
    const probs = j.probs; const n = menu.length;
    let g = 0; for (let k = 1; k < n; k++) if (probs[k] > probs[g]) g = k;
    const tops = probs.slice().sort((x, y) => y - x); const tie = n > 1 && Math.abs(tops[0] - tops[1]) < 1e-9;
    let a = g; let how = 'argmax'; let explored = false; let behaviorProb = 1;
    if (NATIVE_SAMPLE()) {
      if (random() < NATIVE_EPS) { a = Math.min(n - 1, Math.floor(random() * n)); explored = true; how = 'explored'; }
      else { let u = random(); a = 0; while (a < n - 1 && u > probs[a]) { u -= probs[a]; a += 1; } how = 'sample'; }
      behaviorProb = NATIVE_EPS / n + (1 - NATIVE_EPS) * probs[a];
    }
    const ranked = menu.map((m, i) => ({ key: m.key, p: Math.round(probs[i] * 1000) / 1000, act: m.act })).sort((x, y) => y.p - x.p);
    const at = now();
    st.answer = { layer: 'survival', kind: 'native', key: menu[a].key, how, argmaxKey: menu[g].key, p: Math.round(probs[a] * 1000) / 1000, act: menu[a].act, at, q: new Date(at).toISOString(), ms: j.ms || 0, model: j.model, menuSize: n, memories: 0, patch: j.patch, view: j.view, ranked, tie: how === 'argmax' && tie, uses: 0, probs, behaviorProb, explored, situation };
    if (logQuestion) { try { logQuestion({ kind: 'native', v: 'n1', ts: st.answer.q, layer: 'survival', job: QJOB, situation, raw: o.nativeRaw, memories: [], keys: menu.map((m) => m.key), acts: menu.map((m) => m.text), probs, picked: menu[a].key, argmax: menu[g].key, how, explored, behaviorProb, patch: j.patch, view: j.view }); } catch (_) { /* never */ } }
  }

  async function ask(layer, o, drives, extra) {
    const st = state[layer];
    st.busy = true;
    try {
      const menu = menuFor(layer, o, extra);
      if (layer === 'survival' && nativeActive(o)) { await askNative(st, menu, o); return; }
      if (layer === 'survival' && avoidable(o)) { await askAvoid(st, menu, o); return; }
      if (menu.length < 2) { st.answer = { key: 'nothing', p: 1, act: null, at: now(), menuSize: 1 }; return; }
      if (layer === 'gather' && gatherRule && !gatherSafe(o)) { st.answer = { key: 'nothing', p: 1, act: null, at: now(), menuSize: menu.length, gated: true }; return; }
      const v2 = OBS_V2() && layer === 'gather';
      const digSide = v2 ? (((o.affordances || {}).canDig || []).find((d) => d !== 'below' && d !== 'above') || null) : null;
      const situation = situationWords(o, drives) + (isEvening(o) ? ' Evening is here or coming.' : '') + (layer === 'gather' || layer === 'survival' ? itemsWords(o) : '') + (v2 ? liquidWords(o, digSide) : '');
      let memories = [];
      if (memory) {
        try { memories = (await memory.retrieve(situation, { layer, k: MEMORIES, ...(memoryKinds ? { kinds: memoryKinds } : {}) })).map((h) => `${h.title}: ${h.text.replace(/\s+/g, ' ').slice(0, 160)}`); } catch (_) { /* none */ }
      }
      // Asked PASSES times, the options shuffled each time, and the
      // probabilities averaged per act: small models favour some letter
      // positions (2026-11-17: the 1.7B said "nothing" 100% whenever it was
      // the last option, and picked up the carrot 99% when it wasn't).
      const total = Object.fromEntries(menu.map((m) => [m.key, 0]));
      let ms = 0; let model = null; let patch = null;
      for (let pass = 0; pass < PASSES; pass++) {
        const order = menu.slice();
        for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
        const res = await fetchImpl(`${endpoint}/choose`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
          body: JSON.stringify({ layer: SERVICE[layer] || layer, view: VIEW[layer] || layer, ...(SCORING[layer] ? { scoring: SCORING[layer] } : {}), job: JOB[layer], situation, memories, acts: order.map((m) => m.text) }),
        });
        if (!res.ok) throw new Error(`service ${res.status}`);
        const j = await res.json();
        if (j.error) throw new Error(j.error);
        order.forEach((m, i) => { total[m.key] += (j.probs && j.probs[i] != null ? j.probs[i] : (i === j.pick ? 1 : 0)) / PASSES; });
        ms += j.ms || 0; model = j.model || model; patch = j.patch || patch;
      }
      const best = menu.reduce((b, m) => (total[m.key] > total[b.key] ? m : b), menu[0]);
      const tops = Object.values(total).sort((x, y) => y - x);
      const tie = tops.length > 1 && Math.abs(tops[0] - tops[1]) < 1e-9; // menu order broke it
      const ranked = menu.slice().sort((x, y) => total[y.key] - total[x.key]).map((m) => ({ key: m.key, p: Math.round(total[m.key] * 1000) / 1000, act: m.act }));
      const at = now();
      st.answer = { layer, key: best.key, p: Math.round(total[best.key] * 1000) / 1000, act: best.act, at, q: new Date(at).toISOString(), ms, model, menuSize: menu.length, memories: memories.length, patch, ranked, tie, uses: 0 };
      // The exact question, for nightly learning (cortex/nightly_write.py): what the
      // model saw, so a lesson is fitted to real prompts, not reconstructions.
      if (logQuestion) {
        try {
          logQuestion({ ...(v2 ? { obs: 'v2' } : {}), ts: st.answer.q, layer, job: JOB[layer], situation, memories, keys: menu.map((m) => m.key), acts: menu.map((m) => m.text), probs: Object.fromEntries(menu.map((m) => [m.key, Math.round(total[m.key] * 1000) / 1000])), patch });
        } catch (_) { /* logging must never stop a layer */ }
      }
    } catch (_) {
      down = now();
    } finally {
      st.busy = false;
    }
  }

  function consider(layer, o, drives, extra = {}) {
    if (modeOf(layer) === 'off' || !state[layer]) return null;
    const st = state[layer];
    st.status = null;
    const due = ticks % (every[layer] || 1) === 0;
    if (due && !st.busy && now() - down > 30000) ask(layer, o, drives, extra); // fire and forget: the body doesn't wait
    const a = st.answer;
    if (!a || now() - a.at >= FRESH_MS) { st.status = a ? 'stale' : 'none'; return null; }
    if (a.kind === 'avoid' && now() - a.at >= AVOID_FRESH_MS) { st.status = 'stale'; return null; } // B1: a moving zombie
    if (a.kind === 'native' && now() - a.at >= NATIVE_FRESH_MS) { st.status = 'stale'; return null; } // N1: a moving zombie
    st.status = 'answered';
    // An answer is always to an EARLIER observation (it arrives while the body
    // goes on: at least one tick old). Its acts are re-read from the menu of
    // what the body sees NOW: an option that's no longer there doesn't act
    // (2026-11-19: ~30% of Gather's side-digs hit air, the block already broken
    // by the last tick's dig or the body moved since the question).
    try {
      a.current = Object.fromEntries(menuFor(layer, o, extra).map((m) => [m.key, m.act]));
      a.unsafe = layer === 'gather' && gatherRule && !gatherSafe(o);
    } catch (_) { a.current = null; a.unsafe = false; }
    return a;
  }

  /** Candidate M: the layer's own argmax, re-read on the current menu; no exploration, no SURE gate. */
  function actForModel(answer) {
    if (answer.unsafe) { answer.yieldWhy = 'unsafe'; return null; }
    let key = answer.key; let how = answer.how || 'argmax'; let p = answer.p; let tie = !!answer.tie;
    if (answer.current && !(key in answer.current)) {
      const valid = (answer.ranked || []).filter((r) => r.key in answer.current);
      if (!valid.length) { answer.yieldWhy = 'gone'; return null; }
      key = valid[0].key; p = valid[0].p; how = 'valid_argmax';
      tie = valid.length > 1 && Math.abs(valid[0].p - valid[1].p) < 1e-9;
    }
    if (key === 'nothing') { answer.yieldWhy = how === 'valid_argmax' ? 'gone' : 'nothing'; return null; }
    const act = answer.current ? answer.current[key] : ((answer.ranked || []).find((r) => r.key === key) || answer).act;
    if (!act) { answer.yieldWhy = 'nothing'; return null; }
    answer.pickInfo = { how, key, argmax: answer.key, p, tie, ...(answer.kind ? { kind: answer.kind } : {}) };
    return { ...act };
  }

  return {
    mode,
    modes,
    consider,
    tick() { ticks += 1; },
    control: M ? 'model' : 'hybrid',
    /** Provenance (behaviour-neutral): why the layer had no standing answer this tick ('none' | 'stale' | 'answered'). */
    statusOf(layer) { return (state[layer] && state[layer].status) || 'none'; },
    /** Was this answer's pick dropped because it's no longer on the current menu (or no longer safe)? */
    gone(answer) {
      if (!answer) return false;
      const pick = answer.explored ? (answer.ranked || [])[1] || answer : answer;
      return pick.key !== 'nothing' && (!!answer.unsafe || !!(answer.current && !(pick.key in answer.current)));
    },
    /** In 'on' mode, the act to use in place of the hand-written proposal (undefined = keep the hand-written one). */
    actFor(answer, layer = answer && answer.layer) {
      if (!answer || modeOf(layer) !== 'on') return undefined;
      answer.uses = (answer.uses || 0) + 1;
      answer.pickInfo = null; answer.yieldWhy = null;
      if (M) return actForModel(answer);
      // Exploration (stage 2): now and then an acting layer takes its second
      // choice, so it meets outcomes it would never choose, and can learn from them.
      // Decided once per answer, so the body doesn't flicker between choices.
      if (explore > 0 && answer.explored === undefined) answer.explored = !answer.gated && (answer.ranked || []).length > 1 && random() < explore;
      const pick = answer.explored ? answer.ranked[1] : answer;
      const how = answer.explored ? 'explored' : 'argmax';
      if (pick.key === 'nothing') { answer.yieldWhy = answer.explored ? 'explored_nothing' : 'nothing'; return null; }
      if (!answer.explored && answer.p < SURE) { answer.yieldWhy = 'lowp'; return null; }
      // The act as it stands now (consider() re-read the current menu); gone = quiet.
      if (answer.unsafe) { answer.yieldWhy = 'unsafe'; return null; }
      if (answer.current) {
        if (!(pick.key in answer.current)) { answer.yieldWhy = 'gone'; return null; }
        const act = answer.current[pick.key];
        if (act) answer.pickInfo = { how, key: pick.key, argmax: answer.key, p: pick.p, tie: how === 'argmax' && !!answer.tie };
        else answer.yieldWhy = 'nothing';
        return act ? { ...act } : null;
      }
      if (pick.act) answer.pickInfo = { how, key: pick.key, argmax: answer.key, p: pick.p, tie: how === 'argmax' && !!answer.tie };
      return pick.act ? { ...pick.act } : null;
    },
    modeOf,
  };
}

module.exports = { nativeSituation, NATIVE_MENU, NACTS, s1Situation, AVOID_MENU, QJOB, QACTS, createModelLayers, menuFor, gatherSafe, itemsWords, liquidWords, JOB, EVERY, NOTHING, SERVICE };
