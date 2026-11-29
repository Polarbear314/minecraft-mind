// Scorer fixtures (synthetic episodes in a temp dir): category reconciliation, unknown handling, respawn exclusion, gates.
//   node ca2_score.test.js
const fs = require('fs'); const os = require('os'); const path = require('path');
const S = require('./ca2_score');
let fail = 0; const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const T0 = Date.parse('2026-11-29T16:00:00Z');
const tk = (i, action, over = {}) => ({ ts: new Date(T0 + 1500 * i).toISOString(), pos: { x: 0, y: 64, z: 0 }, health: 20, border: 20, inv: null, action, ...over });
const model = (role = 'survival', type = 'seekFood', fresh = true) => ({ type, layer: role, learned: role, prov: { cat: 'model_argmax', fresh, roles: { survival: { status: 'answered', key: 'look for food' } } } });
const wander = (reason = 'all_nothing') => ({ type: 'explore', layer: 'wander', prov: { cat: 'hand_wander_fallback', reason, roles: {} } });
function episode(root, id, ticks, rec = {}) {
  const d = path.join(root, id); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'ticks-x.jsonl'), ticks.map((t) => JSON.stringify(t)).join('\n') + '\n');
  fs.writeFileSync(path.join(d, 'agent.log'), (rec.deathsLog || ''));
  if (rec.deathTs) fs.writeFileSync(path.join(d, 'deaths-x.jsonl'), rec.deathTs.map((ts) => JSON.stringify({ ts })).join('\n') + '\n');
  const P = { survivala: 'a0', gathera: 'v5+a0', makea: 'a0' };
  fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify({ id, playStart: ticks[0].ts, playEnd: ticks[ticks.length - 1].ts, errors: [], restarts: 0, patchesStart: P, patchesEnd: P, posLog: rec.posLog || [], ...rec.over }));
  return d;
}
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ca2s-'));
// 1. categories reconcile to the denominator; mismatch and missing provenance -> unknown
{
  const ticks = [];
  for (let i = 0; i < 70; i++) ticks.push(tk(i, model()));
  for (let i = 70; i < 90; i++) ticks.push(tk(i, wander()));
  ticks.push(tk(90, { type: 'dig', layer: 'survival', learned: 'survival', shadow: { survival: { explored: true } }, prov: { cat: 'model_argmax' } })); // mismatch
  ticks.push(tk(91, { type: 'idle', layer: 'wander' })); // no provenance
  for (let i = 92; i < 100; i++) ticks.push(tk(i, { type: 'flee', layer: 'survive', prov: { cat: 'hand_emergency' } }));
  const m = S.episodeMeasures(episode(root, 'a', ticks));
  const tot = Object.values(m.categories).reduce((s, v) => s + v, 0);
  ok('categories sum to all ticks (no exclusions)', tot === m.ticks && m.ticks === 100, m.categories);
  ok('model share = 70/100 (mismatch and missing prov never counted as model)', m.model === 70 && Math.abs(m.modelShare - 0.70) < 1e-9, m);
  ok('unknown = 2 with reasons mismatch + no_prov', m.categories.unknown === 2 && m.unknownWhy.mismatch === 1 && m.unknownWhy.no_prov === 1, m.unknownWhy);
  ok('exactly 70% is NOT > 70%', !(m.modelShare > S.RULE.AUTH), m.modelShare);
}
// 2. respawn jumps do not inflate pre-respawn displacement
{
  const ticks = [];
  for (let i = 0; i < 50; i++) ticks.push(tk(i, model(), { pos: { x: i * 0.05, y: 2, z: 0 } })); // 2.45 blocks
  for (let i = 50; i < 100; i++) ticks.push(tk(i, model(), { pos: { x: 30, y: 70, z: 10 } })); // respawn far away
  const m = S.episodeMeasures(episode(root, 'b', ticks, { deathsLog: '[mind] Died.\n', deathTs: [ticks[50].ts], posLog: [{ ts: ticks[0].ts, pos: [0, 2, 0] }, { ts: ticks[60].ts, pos: [30, 70, 10] }] }));
  ok('pre-respawn displacement uses ticks before the jump (2.45 < 4)', m.preRespawnMaxDisplacement < 4 && m.firstRespawnTick === 50, m.preRespawnMaxDisplacement);
  ok('server pre-death displacement excludes the post-respawn sample', m.serverPreDeathMaxDisplacement === 0, m.serverPreDeathMaxDisplacement);
}
// 2b. a fast move (jump > 8 between ticks) with NO death is not a respawn: it counts as progress
{
  const ticks = [];
  for (let i = 0; i < 20; i++) ticks.push(tk(i, model(), { pos: { x: 0, y: 2, z: 0 } }));
  for (let i = 20; i < 40; i++) ticks.push(tk(i, model(), { pos: { x: 12, y: 2, z: 0 } }));
  const m = S.episodeMeasures(episode(root, 'b2', ticks, { posLog: [{ ts: ticks[0].ts, pos: [0, 2, 0] }, { ts: ticks[30].ts, pos: [12, 2, 0] }] }));
  ok('no death: a 12-block jump is progress (12), not a respawn cut', m.preRespawnMaxDisplacement === 12 && m.serverPreDeathMaxDisplacement === 12 && m.deathSource === 'none', [m.preRespawnMaxDisplacement, m.serverPreDeathMaxDisplacement, m.deathSource]);
}
// 3. fresh/reused, inventory gains, idle
{
  const ticks = [tk(0, model('gather', 'dig', true), { inv: 'dirt x1' }), tk(1, model('gather', 'dig', false), { inv: 'dirt x3, oak_log x1' }), tk(2, model('survival', 'idle', true), { inv: 'dirt x2, oak_log x1' })];
  const m = S.episodeMeasures(episode(root, 'c', ticks));
  ok('fresh 2 / reused 1; gains 3 (only increases); model idle 1', m.modelFresh === 2 && m.modelReused === 1 && m.inventoryGains === 3 && m.modelIdle === 1, m);
}
// 4. fresh-pilot gates: a full synthetic 16-episode set; M all 75%, one M pit with no progress -> FAIL usefulness
{
  const EP = path.join(root, 'fresh'); const plan = require('./ca2').PLAN;
  for (const e of plan) {
    const ticks = []; const share = e.arm === 'M' ? 0.75 : 0.6; const n = 1100;
    for (let i = 0; i < n; i++) ticks.push(tk(i, i < share * n ? model() : wander(), { pos: { x: (e.id === 'p3-pit-M' ? 0 : i * 0.02), y: 64, z: (i % 7) } }));
    const d = episode(EP, e.id, ticks, { over: { arm: e.arm, cond: e.cond, pair: e.pair } });
  }
  const v = S.scoreFresh(EP, plan, {});
  ok('synthetic: valid, AUTH passes at 75% each', v.gates.valid && v.gates.AUTH, v.gates);
  ok('synthetic: one M pit episode without 4-block progress -> PIT_PROGRESS fails -> FAIL', !v.gates.PIT_PROGRESS && v.gates.VERDICT === 'FAIL', v.summary);
  ok('per-pair table has 8 pairs', v.pairs.length === 8, v.pairs.length);
}
console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
