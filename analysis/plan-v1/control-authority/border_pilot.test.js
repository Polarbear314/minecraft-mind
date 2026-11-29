// Fixtures: env filter (no training / writing / outside reach; live model config kept), tick classification, strict >70 %,
// explored not counted, pit progress needs server displacement, safety guards.   node border_pilot.test.js
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('./border_pilot');
const S = require('./border_score');
let n = 0; const t = (name, f) => { f(); n += 1; console.log(`ok ${n} ${name}`); };

t('env: drops writing/training/outside keys, keeps live model config, arms differ only by MINDBOT_BORDER', () => {
  const live = ['MC_PORT=25565', 'RCON_PASSWORD=x', 'NIGHTLY_WRITE=gather', 'NIGHTLY_DREAM=on', 'WRITE_EVERY=3', 'TEACHER=survival', 'DREAM_GPU=on', 'DREAM_INTERVAL_MS=1000', 'WRITE_PAUSE=on', 'DECISION_MODE=claude-code',
    'CORTEX_BAT=x.bat', 'STACK=three', 'SURVIVAL_MODE=on', 'SURVIVAL_VIEW=survivala', 'GATHER_VIEW=gathera', 'MAKE_VIEW=makea', 'EXPLORE=0.2', 'OWN_LIFE=on', 'MINDBOT_BORDER=hard'];
  const e = P.sandboxEnv(live, 'pw'); const keys = e.filter((l) => /^[A-Z_]+=/.test(l)).map((l) => l.split('=')[0]);
  for (const k of ['NIGHTLY_WRITE', 'NIGHTLY_DREAM', 'WRITE_EVERY', 'TEACHER', 'DREAM_GPU', 'DREAM_INTERVAL_MS', 'WRITE_PAUSE', 'CORTEX_BAT', 'MINDBOT_BORDER']) assert.ok(!keys.includes(k), k);
  for (const k of ['STACK', 'SURVIVAL_MODE', 'SURVIVAL_VIEW', 'GATHER_VIEW', 'MAKE_VIEW', 'EXPLORE', 'OWN_LIFE']) assert.ok(keys.includes(k), k);
  assert.ok(e.includes('MC_PORT=25566') && e.includes('DECISION_MODE=rules') && !e.includes('MC_PORT=25565'));
  assert.deepStrictEqual(P.ARM_ENV, { B: {}, H: { MINDBOT_BORDER: 'hard' } });
  assert.deepStrictEqual(P.PLAN.map((e2) => e2.arm).join(''), 'BHHB');
});
t('classify: learned argmax = model; learned + explored = programmed exploration; hand; unknown', () => {
  assert.strictEqual(S.classify({ learned: 'survival', shadow: { survival: { pick: 'stay' } } }), 'model_pref');
  assert.strictEqual(S.classify({ learned: 'gather', shadow: { gather: { explored: true } } }), 'explored');
  assert.strictEqual(S.classify({ source: 'layer:survive', type: 'returnInside' }), 'hand:layer:survive:returnInside');
  assert.strictEqual(S.classify(null), 'unknown');
});
function mkEp(root, id, arm, { model, explored = 0, hand = 0, idle = 0, posMove = 0, srvMove = 0, border = 3, deaths = 0 }) {
  const dir = path.join(root, id); fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.parse('2026-11-29T09:00:00Z'); const ticks = []; let k = 0;
  const push = (action, type) => { ticks.push({ ts: new Date(t0 + 1500 * (k + 1)).toISOString(), pos: { x: (k * posMove) / 10, y: 64, z: 0 }, health: 20, border, items: [], action: { ...action, type } }); k += 1; };
  for (let i = 0; i < model; i++) push({ learned: 'survival', shadow: { survival: {} } }, i < idle ? 'idle' : 'explore');
  for (let i = 0; i < explored; i++) push({ learned: 'gather', shadow: { gather: { explored: true } } }, 'dig');
  for (let i = 0; i < hand; i++) push({ source: 'layer:wander' }, 'explore');
  fs.writeFileSync(path.join(dir, 'ticks-2026-11-29.jsonl'), ticks.map((x) => JSON.stringify(x)).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'agent.log'), '[mind] Died.\n'.repeat(deaths));
  fs.writeFileSync(path.join(dir, 'episode.json'), JSON.stringify({ id, arm, playStart: new Date(t0).toISOString(), playEnd: new Date(t0 + 1500 * (k + 2)).toISOString(), errors: [], restarts: 0,
    posLog: [{ pos: [0, 2, 0] }, { pos: [srvMove, 2, 0] }] }));
}
const root = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bp-'));
t('strict >70 %: exactly 70 % fails; explored never counts', () => {
  const r = root();
  mkEp(r, 'e1-pit-B', 'B', { model: 0, hand: 100 }); mkEp(r, 'e2-pit-H', 'H', { model: 70, hand: 30, srvMove: 6, posMove: 3 });
  mkEp(r, 'e3-ord-H', 'H', { model: 60, explored: 30, hand: 10, posMove: 3 }); mkEp(r, 'e4-ord-B', 'B', { model: 60, hand: 40, posMove: 3 });
  const v = S.scoreAll(r, P.PLAN); assert.strictEqual(v.gates.AUTH_eachH, false); assert.strictEqual(v.gates.PASS, false);
  assert.strictEqual(v.episodes['e3-ord-H'].explored, 30); assert.ok(Math.abs(v.episodes['e3-ord-H'].modelShare - 0.6) < 1e-9);
});
t('all gates pass only with >70 %, server displacement >= 4, no breach, no worse deaths/traps, useful movement', () => {
  const r = root();
  mkEp(r, 'e1-pit-B', 'B', { model: 0, hand: 100 }); mkEp(r, 'e2-pit-H', 'H', { model: 80, hand: 20, srvMove: 6, posMove: 3 });
  mkEp(r, 'e3-ord-H', 'H', { model: 80, hand: 20, posMove: 3 }); mkEp(r, 'e4-ord-B', 'B', { model: 60, hand: 40, posMove: 3 });
  let v = S.scoreAll(r, P.PLAN); assert.strictEqual(v.gates.PASS, true, JSON.stringify(v.gates));
  mkEp(r, 'e2-pit-H', 'H', { model: 80, hand: 20, srvMove: 2, posMove: 3 }); v = S.scoreAll(r, P.PLAN); assert.strictEqual(v.gates.PIT_PROGRESS, false);
  mkEp(r, 'e2-pit-H', 'H', { model: 80, hand: 20, srvMove: 6, posMove: 3, border: -0.5 }); v = S.scoreAll(r, P.PLAN); assert.strictEqual(v.gates.PIT_PROGRESS, false); assert.strictEqual(v.gates.SAFETY, false);
  mkEp(r, 'e2-pit-H', 'H', { model: 80, hand: 20, srvMove: 6, posMove: 3 }); mkEp(r, 'e3-ord-H', 'H', { model: 80, hand: 20, posMove: 3, deaths: 1 }); v = S.scoreAll(r, P.PLAN); assert.strictEqual(v.gates.SAFETY, false);
  mkEp(r, 'e3-ord-H', 'H', { model: 80, idle: 75, hand: 20, posMove: 3 }); v = S.scoreAll(r, P.PLAN); assert.strictEqual(v.gates.ORD_USEFUL, false);
});
console.log(`${n}/4 passed`);
