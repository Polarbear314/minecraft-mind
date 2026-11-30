// Learning-loop rethink A1 (analysis/plan-v1/loop-rethink/DESIGN.md): "owned, identified options", SANDBOX flags, default off.
//   OPTION_HOLD=gather: a Gather act the MODEL started keeps the body until it resolves (off its current menu, body ok:false,
//     10 s, a hostile within the hold-safety range) - the hand Survive reflex floor always pre-empts.
//   DIG_NAMES=on: the side-dig options name the block they would break; up to 2 side digs with different block names.
// Real layer stack + real model-layer readout, fake model service (as arbitration.test.js). node agent/src/brain/optionHold.test.js
const { createLayerStack } = require('./layers');
const { createModelLayers, menuFor } = require('./modelLayers');

let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got).slice(0, 400)}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prefer = (want, p = 0.9) => (acts) => { const i = acts.findIndex((t) => t.startsWith(want)); return acts.map((_, j) => (j === i ? p : (1 - p) / (acts.length - 1))); };
function service(answers) {
  return async (_url, { body }) => { const b = JSON.parse(body); return { ok: true, json: async () => ({ probs: answers[b.view](b.acts), ms: 1, model: 'fake', patch: 'test' }) }; };
}
const drives = { hunger: 10, fear: 0, curiosity: 50, dominant: () => 'curiosity' };
const day = (extra = {}, aff = {}) => ({
  ts: '2026-11-30T12:00:00.000Z', isDay: true, timeOfDay: 6000, health: 20, food: 20, position: { x: 0, y: 64, z: 0 },
  inventory: [], inventoryFood: [], craftable: [], placeableMade: [], nearbyEntities: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [],
  affordances: { roof: false, skyOverhead: true, walls: 1, enclosed: false, canDigBelow: true, canDig: ['below', 'ahead'], canPlace: [], placeable: [], digNames: { below: 'dirt', ahead: 'grass_block' }, digCells: { below: { x: 0, y: 63, z: 0 }, ahead: { x: 0, y: 64, z: 1 }, left: { x: 1, y: 64, z: 0 }, right: { x: -1, y: 64, z: 0 }, 'behind-down': { x: 0, y: 63, z: -1 } }, ...aff },
  ...extra,
});

/** A creature whose model answers can be switched between ticks; clock injectable. */
function creature(answers, { hold = 'gather', names = 'on' } = {}) {
  process.env.OPTION_HOLD = hold; process.env.DIG_NAMES = names;
  let t = 1_000_000; const now = () => t;
  const modelLayers = createModelLayers({ mode: 'on', explore: 0, gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service(answers), now });
  const decide = createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now });
  return { step: async (o, result = { ok: true, did: 'x' }) => { const a = decide(drives, o); await sleep(15); a.result = result; return a; }, advance: (ms) => { t += ms; } };
}

(async () => {
  // ---------------------------------------------------------------- DIG_NAMES
  process.env.DIG_NAMES = 'off';
  let m = menuFor('gather', day({}, { canDig: ['below', 'ahead', 'left'], digNames: { below: 'dirt', ahead: 'stone', left: 'dirt' } }));
  ok('DIG_NAMES off: one side dig, unnamed (old menu)', m.map((x) => x.key).join('|') === 'dig ahead|nothing' && m[0].text === 'break the block ahead to carry it', m);
  process.env.DIG_NAMES = 'on';
  m = menuFor('gather', day({}, { canDig: ['below', 'ahead', 'left', 'right'], digNames: { below: 'dirt', ahead: 'stone', left: 'stone', right: 'grass_block' } }));
  ok('DIG_NAMES on: side digs name their block', m[0].text === 'break the stone block ahead to carry it', m);
  ok('DIG_NAMES on: up to 2 side digs with DIFFERENT block names (ahead stone, right grass block; left stone skipped)', m.map((x) => x.key).join('|') === 'dig ahead|dig right|nothing' && m[1].text === 'break the grass block right to carry it', m);
  m = menuFor('gather', day({}, { canDig: ['below', 'ahead'], digNames: {} }));
  ok('DIG_NAMES on, name unknown: falls back to the unnamed text', m[0].text === 'break the block ahead to carry it', m);
  const { senseAffordances } = require('../perception/affordances');
  const { Vec3 } = require('vec3');
  const bot = { entity: { position: new Vec3(0.5, 64, 0.5), yaw: Math.PI }, inventory: { items: () => [] }, registry: null,
    blockAt: (p) => (Math.floor(p.y) <= 63 ? { name: 'stone', position: p, boundingBox: 'block', diggable: true } : (Math.floor(p.z) === 1 && Math.floor(p.y) === 64 ? { name: 'dirt', position: p, boundingBox: 'block', diggable: true } : { name: 'air', position: p, boundingBox: 'empty' })) };
  const aff = senseAffordances(bot);
  ok('affordances.digNames (DIG_NAMES on): the block at each diggable direction', aff.digNames && aff.digNames.ahead === 'dirt' && aff.digNames.below === 'stone' && Object.keys(aff.digNames).length === aff.canDig.length, aff);
  process.env.DIG_NAMES = 'off';
  ok('affordances without DIG_NAMES: no digNames field', !('digNames' in senseAffordances(bot)), senseAffordances(bot));

  // ---------------------------------------------------------------- OPTION_HOLD
  const ans = { survival: prefer('nothing'), make: prefer('nothing'), gather: prefer('break the') };
  for (const hold of ['off', 'gather']) {
    ans.survival = prefer('nothing'); ans.gather = prefer('break the');
    const c = creature(ans, { hold });
    await c.step(day()); const first = await c.step(day());
    ok(`hold ${hold}: Gather's model dig wins while Survival is quiet`, first.layer === 'gather' && first.learned === 'gather' && first.at === 'ahead', first);
    ans.survival = prefer('go looking'); // Survival a0 now says "look for food" (the W2 pattern)
    await c.step(day()); // lag: an answer acts on the tick after it is asked
    const second = await c.step(day());
    if (hold === 'off') ok('hold off: Survival pre-empts the started dig on the next tick (old behaviour)', second.layer === 'survival' && second.type === 'seekFood', second);
    else {
      ok('hold on: the started dig keeps the body over Survival', second.layer === 'gather' && second.at === 'ahead' && second.learned === 'gather', second);
      ok('hold on: held tick carries the ORIGINAL answer provenance + held flag', second.shadow.gather.held === true && second.shadow.gather.q === first.shadow.gather.q && second.shadow.gather.pick === first.shadow.gather.pick, second.shadow);
      const third = await c.step(day({}, { canDig: ['below'] })); // the block was broken: the option is off the current menu
      ok('hold on: option resolved (off the current menu) -> released, Survival acts', third.layer === 'survival', third);
    }
  }
  { // release on body failure
    ans.survival = prefer('nothing'); ans.gather = prefer('break the');
    const c = creature(ans); await c.step(day()); ans.survival = prefer('go looking'); await c.step(day(), { ok: false, reason: 'cannot reach' });
    const a = await c.step(day());
    ok('hold on: body reported ok:false -> no hold', a.layer === 'survival', a);
  }
  { // release at 10 s
    ans.survival = prefer('nothing'); ans.gather = prefer('break the');
    const c = creature(ans); await c.step(day()); await c.step(day());
    ans.survival = prefer('go looking'); await c.step(day());
    c.advance(12000); const a1 = await c.step(day());
    c.advance(3500); const a2 = await c.step(day());
    ok('hold on: still held at 12 s', a1.layer === 'gather' && a1.shadow.gather.held, a1);
    ok('hold on: released after 15 s (bare-hand stone needs > 10 s, sanity probe 2)', a2.layer === 'survival', a2);
  }
  { // the block named at that side changed -> it is not the same option
    ans.survival = prefer('nothing'); ans.gather = prefer('break the');
    const c = creature(ans); await c.step(day()); await c.step(day());
    ans.survival = prefer('go looking'); await c.step(day());
    const a = await c.step(day({}, { digNames: { below: 'dirt', ahead: 'stone' } }));
    ok('hold on: block at the held side changed -> released', a.layer === 'survival', a);
  }
  { // sanity-probe defect (2026-11-30 16:18Z): a held side dig that is still EXECUTABLE but no longer OFFERED (another side with the
    // same block name comes first, and the menu offers only differently-named sides) must stay held; the end reason is logged.
    ans.survival = prefer('nothing'); ans.gather = prefer('break the');
    const o1 = () => day({}, { canDig: ['below', 'behind-down'], digNames: { below: 'dirt', 'behind-down': 'grass_block' } });
    const c = creature(ans); await c.step(o1()); const first = await c.step(o1());
    ans.survival = prefer('go looking'); await c.step(o1());
    const o2 = day({}, { canDig: ['below', 'ahead', 'behind-down'], digNames: { below: 'dirt', ahead: 'grass_block', 'behind-down': 'grass_block' } });
    const a = await c.step(o2);
    ok('hold on: executable-but-not-offered side dig stays held', first.at === 'behind-down' && a.layer === 'gather' && a.at === 'behind-down' && a.shadow.gather.held, a);
    const b = await c.step(day({}, { canDig: ['below', 'ahead'], digNames: { below: 'dirt', ahead: 'grass_block' } }));
    ok('hold on: the end reason is in the journaled shadow (shadow.hold.end)', b.layer === 'survival' && b.shadow.hold && b.shadow.hold.end === 'resolved', b.shadow);
  }
  { // sanity probe 3 (16:41Z): the tracker resolved the FIRST tick's cell after the dig had already turned the head. The model's dig act
    // carries the cell its option referred to (decision-time observation) from its first tick.
    ans.survival = prefer('nothing'); ans.gather = prefer('break the');
    const c = creature(ans); await c.step(day()); const first = await c.step(day());
    ok('first tick: a model Gather dig carries the decision-time cell of its direction', first.layer === 'gather' && first.at === 'ahead' && first.cell && first.cell.x === 0 && first.cell.y === 64 && first.cell.z === 1, first);
  }
  { // sanity probe 2 (16:29Z): digging turns the head, so a body-relative direction points at another cell next tick. The held dig is
    // the ABSOLUTE cell the model chose: still held when that cell now lies "left", re-issued with that cell; released once it is gone.
    ans.survival = prefer('nothing'); ans.gather = prefer('break the');
    const c = creature(ans); await c.step(day()); const first = await c.step(day());
    ans.survival = prefer('go looking'); await c.step(day());
    const turned = day({}, { canDig: ['below', 'left'], digNames: { below: 'dirt', left: 'grass_block' }, digCells: { below: { x: 0, y: 63, z: 0 }, left: { x: 0, y: 64, z: 1 } } });
    const a = await c.step(turned);
    ok('hold on: body turned, the chosen cell is now "left" -> still held, same cell re-issued', first.at === 'ahead' && a.layer === 'gather' && a.at === 'ahead' && a.cell && a.cell.z === 1 && a.cell.x === 0 && a.shadow.gather.held, a);
    const gone = day({}, { canDig: ['below', 'left'], digNames: { below: 'dirt', left: 'grass_block' }, digCells: { below: { x: 0, y: 63, z: 0 }, left: { x: 2, y: 64, z: 0 } } });
    const b = await c.step(gone);
    ok('hold on: the chosen cell is no longer diggable (broken) -> released', b.layer === 'survival' && b.shadow.hold && b.shadow.hold.end === 'resolved', b);
  }
  { // the tracker attributes a held dig by its fixed cell (one attempt), not by the drifting body-relative direction
    const { createGatherOutcome } = require('./gatherOutcome');
    let k = 0; const cells = [{ x: 0, y: 64, z: 1 }, { x: 1, y: 64, z: 0 }];
    const bot = { on() {}, inventory: { items: () => [] }, entities: {}, blockAt: () => ({ name: 'grass_block' }) };
    const tr = createGatherOutcome({ bot, write: () => {}, resolveAt: () => cells[Math.min(k, 1)], episode: () => 'e1' });
    const sh = { gather: { pick: 'dig ahead', p: 0.9, q: 'q1' } };
    tr.noteTick({ action: { type: 'dig', at: 'ahead', layer: 'gather', learned: 'gather', shadow: sh, result: { ok: true } } }); k = 1;
    tr.noteTick({ action: { type: 'dig', at: 'ahead', cell: cells[0], layer: 'gather', learned: 'gather', shadow: { gather: { ...sh.gather, held: true } }, result: { ok: true } } });
    ok('tracker: held tick with the fixed cell continues the SAME attempt although the direction now resolves elsewhere', tr.openCount() === 1, tr.openCount());
  }
  { // the motor digs the given cell
    process.env.DIG_NAMES = 'on';
    const { Vec3 } = require('vec3'); const { act: doAct } = (() => { try { return { act: require('../actions/actions').execute }; } catch (_) { return {}; } })();
    const dug = []; const bot = { entity: { position: new Vec3(0.5, 64, 0.5), yaw: 0 }, inventory: { items: () => [] }, targetDigBlock: null,
      blockAt: (p) => ({ name: 'dirt', position: new Vec3(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)), boundingBox: 'block', diggable: true }), dig: (b) => { dug.push(b.position); return Promise.resolve(); } };
    const actions = require('../actions/actions');
    const fn = actions.digAt || null;
    if (fn) { fn(bot, 'ahead', { x: 5, y: 64, z: 5 }); ok('motor: digAt(bot, at, cell) digs the fixed cell', dug.length === 1 && dug[0].x === 5 && dug[0].z === 5, dug); }
    else ok('motor: digAt exported for the cell check', false, Object.keys(actions));
  }
  { // Survive reflex floor always pre-empts
    ans.survival = prefer('nothing'); ans.gather = prefer('break the');
    const c = creature(ans); await c.step(day()); await c.step(day());
    const a = await c.step(day({ borderDistance: 1 }));
    ok('hold on: Survive reflex (border) pre-empts a held option', a.layer === 'survive' && a.type === 'returnInside', a);
  }
  { // hostile close -> released (hold is never kept near danger)
    ans.survival = prefer('nothing'); ans.gather = prefer('break the');
    const c = creature(ans); await c.step(day()); await c.step(day());
    ans.survival = prefer('go looking'); await c.step(day());
    const a = await c.step(day({ nearestHostile: { name: 'zombie', distance: 9 }, nearbyEntities: [{ name: 'zombie', hostile: true, distance: 9 }] }));
    ok('hold on: hostile within 10 -> released', a.layer !== 'gather' || !(a.shadow.gather || {}).held, a);
  }
  { // pickup: a DIFFERENT item is not the held option
    const item = (name, x) => ({ name, distance: 3, position: { x, y: 64, z: 0 } });
    ans.survival = prefer('nothing'); ans.gather = prefer('pick up');
    const c = creature(ans); await c.step(day({ nearbyItems: [item('dirt', 3)] })); const p1 = await c.step(day({ nearbyItems: [item('dirt', 3)] }));
    ans.survival = prefer('go looking'); await c.step(day({ nearbyItems: [item('dirt', 3)] }));
    const p2 = await c.step(day({ nearbyItems: [item('dirt', 2.6)] }));
    const p3 = await c.step(day({ nearbyItems: [item('oak_sapling', -6)] }));
    ok('hold on: pickup held while the same item is still there', p1.layer === 'gather' && p1.type === 'pickup' && p2.layer === 'gather' && p2.shadow.gather.held, [p1.layer, p2.layer]);
    ok('hold on: pickup released when only a different item is offered', p3.layer === 'survival', p3);
  }
  { // hand-written Gather is never held (model options only)
    ans.survival = prefer('nothing'); ans.gather = prefer('nothing');
    const c = creature(ans); await c.step(day()); const a = await c.step(day());
    ok('hold on: nothing is held when Gather\'s model said "nothing"', !(a.shadow && a.shadow.gather && a.shadow.gather.held), a);
  }
  delete process.env.OPTION_HOLD; delete process.env.DIG_NAMES;
  console.log(fail ? `${fail} FAILED` : 'ALL PASS');
  process.exitCode = fail ? 1 : 0;
})();
