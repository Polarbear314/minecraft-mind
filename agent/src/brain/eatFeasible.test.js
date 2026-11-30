// Control-27 diagnosis §5 C1 (2026-11-30): Survival's menu offers "eat" only where the body can eat (EAT_FEASIBLE=on,
// default off), plus logging-only: the set-aside list and every proposal it nulled are written into the tick record.
// Offline: real menu, real layer stack (STACK=three) with a fake model service, real body journal into a temp dir.
// node agent/src/brain/eatFeasible.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { menuFor, createModelLayers } = require('./modelLayers');
const { createLayerStack } = require('./layers');
const { createBodyJournal } = require('../reflection/bodyJournal');

let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const obs = (food, extra = {}) => ({
  ts: '2026-11-30T12:00:00.000Z', isDay: true, timeOfDay: 6000, health: 20, food, position: { x: 0, y: 64, z: 0 },
  inventory: [{ name: 'bread', count: 3 }], inventoryFood: [{ name: 'bread', count: 3 }], craftable: [], placeableMade: [],
  nearbyEntities: [], nearbyItems: [], nearbyBlocks: [], nearbyCrops: [],
  affordances: { roof: false, skyOverhead: true, walls: 0, enclosed: false, canDigBelow: true, canDig: ['below'], canPlace: [], placeable: [] },
  ...extra,
});
const keys = (o) => menuFor('survival', o).map((m) => m.key);
const withFlag = (v, f) => { const old = process.env.EAT_FEASIBLE; if (v == null) delete process.env.EAT_FEASIBLE; else process.env.EAT_FEASIBLE = v; try { return f(); } finally { if (old == null) delete process.env.EAT_FEASIBLE; else process.env.EAT_FEASIBLE = old; } };

// 1. Menu: flag off (unset, 'off') = the old menu at every food level; flag on drops only "eat", only at food 20.
for (const flag of [undefined, 'off', 'on']) {
  for (const food of [20, 19, 11, 0, undefined]) {
    const ks = withFlag(flag, () => keys(obs(food)));
    const old = withFlag(undefined, () => keys(obs(food)));
    const wantEat = !(flag === 'on' && food === 20);
    ok(`flag ${flag}, food ${food}: eat ${wantEat ? 'offered' : 'withheld'}`, ks.includes('eat') === wantEat, ks);
    ok(`flag ${flag}, food ${food}: every other choice unchanged and in order`, JSON.stringify(ks.filter((k) => k !== 'eat')) === JSON.stringify(old.filter((k) => k !== 'eat')), { ks, old });
  }
}
// No food carried: no eat either way (unchanged).
ok('flag on, no food carried, food 5: no eat (as before)', !withFlag('on', () => keys(obs(5, { inventoryFood: [] }))).includes('eat'));
// The other layers' menus are untouched by the flag.
for (const layer of ['make', 'gather', 'shelter']) {
  const a = withFlag(undefined, () => JSON.stringify(menuFor(layer, obs(20))));
  const b = withFlag('on', () => JSON.stringify(menuFor(layer, obs(20))));
  ok(`flag on: ${layer} menu identical`, a === b);
}

// 2. Logging: after 5 refusals the set-aside nulls Survival's "eat"; the act and the tick record say so.
function service(answers) {
  return async (_url, { body }) => {
    const b = JSON.parse(body);
    const probs = answers[b.view](b.acts);
    return { ok: true, json: async () => ({ probs, ms: 1, model: 'fake', patch: 'test' }) };
  };
}
const prefer = (want, p = 0.9) => (acts) => { const i = acts.findIndex((t) => t.startsWith(want)); return acts.map((_, j) => (j === i ? p : (1 - p) / (acts.length - 1))); };
const drives = { hunger: 10, fear: 0, curiosity: 50, dominant: () => 'curiosity', levels: () => ({}) };

(async () => {
  delete process.env.EAT_FEASIBLE; // the old menu: the full-food eat is offered and refused, as in the diagnosis
  const modelLayers = createModelLayers({ mode: 'on', explore: 0, gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service({ survival: prefer('eat a'), make: prefer('nothing'), gather: prefer('nothing') }), random: () => 0.99 });
  let t = 0;
  const decide = createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now: () => 1e12 + t });
  const o = obs(20);
  decide(drives, o); await sleep(20);
  let act = null;
  const seen = [];
  for (let i = 0; i < 7; i += 1) {
    act = decide(drives, o);
    seen.push({ layer: act.layer, type: act.type, setAside: act.setAside || null, nulled: act.nulled || null });
    act.result = act.type === 'eat' ? { ok: false, reason: 'I was too full to eat' } : { ok: true };
    t += 1000;
  }
  ok('the old menu reproduces the chain: 5 refused eats, then eat is set aside', seen.slice(0, 5).every((s) => s.type === 'eat' && !s.setAside) && seen[6].setAside && seen[6].setAside.includes('eat'), seen);
  ok('the nulled Survival proposal is named on the act', seen[6].nulled && seen[6].nulled.survival === 'eat', seen[6]);
  ok('decision unchanged by logging: Wander takes the tick', seen[6].layer === 'wander', seen[6]);
  // The decision itself is identical to what it was: only fields were added.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eatfeas-'));
  const journal = createBodyJournal({ logDir: dir });
  journal.observe({ observation: o, action: act, tookDamage: false, drives: {}, now: new Date('2026-11-30T12:00:07Z') });
  const files = fs.readdirSync(dir).filter((f) => f.startsWith('ticks-'));
  const rec = files.length ? JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf8').trim().split('\n').pop()) : null;
  ok('tick record carries setAside', rec && rec.action && JSON.stringify(rec.action.setAside) === JSON.stringify(['eat']), rec && rec.action);
  ok('tick record carries the nulled role and act', rec && rec.action && rec.action.nulled && rec.action.nulled.survival === 'eat', rec && rec.action);
  // A tick with no set-aside writes no extra fields (records stay as they were).
  journal.observe({ observation: o, action: { type: 'idle', layer: 'wander', voices: [] }, tookDamage: false, drives: {}, now: new Date('2026-11-30T12:00:08Z') });
  const rec2 = JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf8').trim().split('\n').pop());
  ok('no set-aside -> no setAside/nulled keys', !('setAside' in rec2.action) && !('nulled' in rec2.action), rec2.action);
  fs.rmSync(dir, { recursive: true, force: true });

  // 3. With the flag on at full food, Survival is never offered eat, so nothing is refused or set aside.
  process.env.EAT_FEASIBLE = 'on';
  const ml2 = createModelLayers({ mode: 'on', explore: 0, gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service({ survival: prefer('eat a'), make: prefer('nothing'), gather: prefer('nothing') }), random: () => 0.99 });
  let t2 = 0;
  const decide2 = createLayerStack({ modelLayers: ml2, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99, now: () => 1e12 + t2 });
  decide2(drives, o); await sleep(20);
  const seen2 = [];
  for (let i = 0; i < 7; i += 1) {
    const a2 = decide2(drives, o);
    seen2.push({ layer: a2.layer, type: a2.type, setAside: a2.setAside || null });
    a2.result = a2.type === 'eat' ? { ok: false, reason: 'I was too full to eat' } : { ok: true };
    t2 += 1000;
  }
  ok('flag on, food 20: no eat executed, nothing set aside', seen2.every((s) => s.type !== 'eat' && !s.setAside), seen2);
  // At food 11 the eat is offered and executes as before (feasible eats are not removed).
  const ml3 = createModelLayers({ mode: 'on', explore: 0, gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: service({ survival: prefer('eat a'), make: prefer('nothing'), gather: prefer('nothing') }), random: () => 0.99 });
  const decide3 = createLayerStack({ modelLayers: ml3, stack: 'three', learnedMode: 'off', experimentChance: 0, random: () => 0.99 });
  decide3(drives, obs(11)); await sleep(20);
  const a3 = decide3(drives, obs(11));
  ok('flag on, food 11: Survival own-choice eat still acts', a3.layer === 'survival' && a3.type === 'eat' && a3.learned === 'survival', a3);
  delete process.env.EAT_FEASIBLE;

  console.log(fail ? `${fail} FAILED` : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
