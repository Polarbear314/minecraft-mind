// SDC environment fixtures.  node survival-dream-cycle/sdcenv.test.js
// 1. hazard-free situations byte-identical to logged SP5 S1-interface situations AND to SC's text (old skill = old interface)
// 2. lava / in-lava lines appear exactly when set, canonical order, before the burning line
// 3. lava layouts and fresh retention layouts are disjoint from every earlier centre; QG/QH contain no lava
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const sdc = require('./sdcenv');
const sc = require('../survival-cumulative/scenv');

let n = 0; let ok = 0;
const t = (name, fn) => { n += 1; try { fn(); ok += 1; console.log(`ok   ${name}`); } catch (e) { console.log(`FAIL ${name}: ${e.message}`); } };
const SP5 = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp5/eval';
const logged = fs.readdirSync(SP5).filter((f) => f.endsWith('.jsonl')).slice(0, 6)
  .flatMap((f) => fs.readFileSync(path.join(SP5, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l)))
  .flatMap((e) => e.steps).filter((s) => s.situation);
t(`hazard-free text == logged SP5 text (${logged.length} steps)`, () => { for (const s of logged) assert.strictEqual(sdc.situationText(s.raw), s.situation); });
t('zero lava flags, not in lava, not burning == old text', () => { for (const s of logged.slice(0, 300)) assert.strictEqual(sdc.situationText({ ...s.raw, lava: [0, 0, 0, 0], inLava: false, burning: false }), s.situation); });
t('SDC text == SC text whenever lava is absent', () => { for (const s of logged.slice(0, 300)) for (const b of [true, false]) assert.strictEqual(sdc.situationText({ ...s.raw, fire: [1, 0, 0, 1], burning: b }), sc.situationText({ ...s.raw, fire: [1, 0, 0, 1], burning: b })); });
t('lava line only when flagged, canonical order, then in-lava, then burning', () => {
  const raw = { ...logged[0].raw, lava: [1, 0, 0, 1], burning: false };
  assert.ok(sdc.situationText(raw).endsWith(' Lava is in my path within 2 blocks to the east (+x), north (-z).'));
  assert.ok(sdc.situationText({ ...raw, inLava: true, burning: true }).endsWith(' Lava is in my path within 2 blocks to the east (+x), north (-z). I am in lava. I am on fire.'));
});
t('new layouts disjoint from all other centres (>= 61 blocks apart, DECON too)', () => {
  const C = { ...sdc.CFG.CENTER, DECON: sdc.CFG.DECON };
  for (const f of [...Object.keys(sdc.CFG.LAVA), 'QG', 'QH', 'DECON']) for (const [k, c] of Object.entries(C)) if (k !== f && k !== 'N') assert.ok(Math.max(Math.abs(C[f][0] - c[0]), Math.abs(C[f][1] - c[1])) >= 61, `${f} vs ${k}`);
});
t('retention layouts QG/QH: no lava, no fire; QG open, QH pillars', () => { assert.ok(!sdc.LV('QG') && !sdc.LV('QH') && !sdc.FL('QG') && !sdc.FL('QH')); assert.ok(!sdc.OB('QG') && sdc.OB('QH')); });
t('lava densities near 0.08', () => { for (const L of Object.keys(sdc.CFG.LAVA)) { const k = sdc.lavaCells(L).length / (61 * 61); assert.ok(k > 0.065 && k < 0.095, `${L} ${k}`); } });
t('menu, motors, exposure unchanged vs SC', () => { assert.deepStrictEqual(sdc.QACTS, sc.QACTS); assert.strictEqual(sdc.QJOB, sc.QJOB); assert.deepStrictEqual(sdc.YAW, sc.YAW); assert.strictEqual(sdc.CFG.STEPS, 20); assert.strictEqual(sdc.CFG.STEP_MS, 500); });
console.log(`${ok}/${n} passed`); if (ok !== n) process.exitCode = 1;
