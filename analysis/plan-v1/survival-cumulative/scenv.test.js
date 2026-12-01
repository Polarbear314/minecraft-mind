// SC environment fixtures.  node survival-cumulative/scenv.test.js
// 1. hazard-free situations are byte-identical to the logged SP5/SP4E S1-interface situations (old skill = old interface)
// 2. the hazard line appears exactly when a fire flag / burning is set, in canonical direction order
// 3. fire layouts never overlap the old layouts and the retention layouts contain no fire
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const sc = require('./scenv');

let n = 0; let ok = 0;
const t = (name, fn) => { n += 1; try { fn(); ok += 1; console.log(`ok   ${name}`); } catch (e) { console.log(`FAIL ${name}: ${e.message}`); } };
const SP5 = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp5/eval';
const logged = fs.readdirSync(SP5).filter((f) => f.endsWith('.jsonl')).slice(0, 6)
  .flatMap((f) => fs.readFileSync(path.join(SP5, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l)))
  .flatMap((e) => e.steps).filter((s) => s.situation);

t(`hazard-free text == logged SP5 text (${logged.length} steps)`, () => { for (const s of logged) assert.strictEqual(sc.situationText(s.raw), s.situation); });
t('zero fire flags + not burning == old text', () => { for (const s of logged.slice(0, 300)) assert.strictEqual(sc.situationText({ ...s.raw, fire: [0, 0, 0, 0], burning: false }), s.situation); });
t('fire line appended only when flagged, canonical order', () => {
  const raw = { ...logged[0].raw, fire: [0, 1, 1, 0], burning: false };
  assert.ok(sc.situationText(raw).endsWith(' Fire is in my path within 2 blocks to the west (-x), south (+z).'));
  assert.ok(sc.situationText({ ...raw, fire: [0, 0, 0, 0], burning: true }).endsWith('. I am on fire.'));
});
t('fire layouts disjoint from all earlier centres (>= 61 blocks apart)', () => {
  const C = sc.CFG.CENTER; const fire = Object.keys(sc.CFG.FIRE);
  for (const f of [...fire, 'QE', 'QF']) for (const [k, c] of Object.entries(C)) if (k !== f && k !== 'N') assert.ok(Math.max(Math.abs(C[f][0] - c[0]), Math.abs(C[f][1] - c[1])) >= 61, `${f} vs ${k}`);
});
t('retention layouts QE/QF are not fire layouts; QE open, QF pillars', () => { assert.ok(!sc.FL('QE') && !sc.FL('QF')); assert.ok(!sc.OB('QE') && sc.OB('QF')); });
t('fire densities near 0.12', () => { for (const L of Object.keys(sc.CFG.FIRE)) { const k = sc.fireCells(L).length / (61 * 61); assert.ok(k > 0.10 && k < 0.14, `${L} ${k}`); } });
console.log(`${ok}/${n} passed`); if (ok !== n) process.exitCode = 1;
