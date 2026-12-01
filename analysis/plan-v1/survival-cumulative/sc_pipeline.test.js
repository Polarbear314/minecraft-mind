// Preflight fixtures for every SC gate and scorer on SYNTHETIC data (no held-out outcome is read).
//   node sc_pipeline.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');
const { gate } = require('./signal_sc');
const { scoreAll } = require('./score_sc');
const R = require('./run_sc');
const { rng } = require('./scenv');

let n = 0; let ok = 0;
const t = (name, fn) => { n += 1; try { fn(); ok += 1; console.log(`ok   ${name}`); } catch (e) { console.log(`FAIL ${name}: ${e.message}`); } };
const step = (o) => ({ t: 0, act: '+x', a: 1, dmg: 0, explored: false, qprobs: [0.2, 0.2, 0.2, 0.2, 0.2], greedy: 1, patch: 'S1', moved: 2, fireEnd: -20, inFireEnd: false,
  raw: { pos: [0, -60, 0], zombie: [4, -60, 0], dist: 4, health: 20, blocked: [0, 0, 0, 0], fire: [0, 0, 0, 0], burning: false }, ...o });

// --- signal gate
function devEps(flagCost, freeCost, seed) {
  const r = rng(seed); const eps = [];
  for (let e = 0; e < 40; e++) { const steps = []; for (let k = 0; k < 20; k++) { const flagged = r() < 0.4; const s = step({ explored: r() < 0.3, act: '+x', raw: { ...step().raw, fire: [flagged ? 1 : 0, 0, 0, 0] } });
    s.dmg = flagged ? (r() < flagCost ? 2 : 0) : (r() < freeCost ? 2 : 0); steps.push(s); } eps.push({ id: `f${String(e).padStart(3, '0')}`, steps }); }
  return eps;
}
t('signal: strong flagged cost -> VALID', () => { const eps = devEps(0.6, 0.05, 1); assert.strictEqual(gate(eps, new Set(eps.map((e) => e.id))).VALID, true); });
t('signal: no difference -> INVALID', () => { const eps = devEps(0.1, 0.1, 2); assert.strictEqual(gate(eps, new Set(eps.map((e) => e.id))).VALID, false); });
t('signal: only dev episodes used (empty dev -> INVALID, 0 moves)', () => { const eps = devEps(0.6, 0.05, 3); const g = gate(eps, new Set()); assert.strictEqual(g.VALID, false); assert.strictEqual(g.explored.nFlagged, 0); });
t('signal: non-explored moves never enter the gate', () => { const eps = devEps(0.6, 0.05, 4).map((e) => ({ ...e, steps: e.steps.map((s) => ({ ...s, explored: false })) })); assert.strictEqual(gate(eps, new Set(eps.map((e) => e.id))).explored.nFlagged, 0); });

// --- scorer
function evalEps(newEffect, oldEffect, seed) {
  const r = rng(seed); const eps = [];
  const mk = (id, layout, arm, dmg) => ({ id: `${id}-${arm}`, arm, layout, damage: Math.max(0, dmg), died: false, steps: Array.from({ length: 20 }, () => step({ moved: 2 })) });
  for (const [L1, L2, pre, eff] of [['FT', 'FU', 'h', newEffect], ['QE', 'QF', 'k', oldEffect]]) for (let i = 0; i < 48; i++) for (const tw of ['', 'r']) {
    const L = i % 2 ? L2 : L1; const b = 4 + r() * 6; const id = `${pre}${L}${i}${tw}`;
    eps.push(mk(id, L, 'init', b + (r() - 0.5) * 3)); eps.push(mk(id, L, 'trained', b + eff + (r() - 0.5) * 3)); }
  return eps;
}
t('score: new -3 / old 0 -> LEARNED + RETAINED + PASS, 48 clusters each', () => { const v = scoreAll(evalEps(-3, 0, 5)); assert.strictEqual(v.newSkill.verdict, 'LEARNED'); assert.strictEqual(v.retention.verdict, 'RETAINED'); assert.strictEqual(v.scAB, 'PASS'); assert.strictEqual(v.newSkill.clusters, 48); assert.strictEqual(v.retention.clusters, 48); });
t('score: no new effect -> NOT LEARNED, FAIL', () => { const v = scoreAll(evalEps(0, 0, 6)); assert.strictEqual(v.newSkill.verdict, 'NOT LEARNED'); assert.strictEqual(v.scAB, 'FAIL'); });
t('score: old +4 -> NOT RETAINED', () => { const v = scoreAll(evalEps(-3, 4, 7)); assert.strictEqual(v.retention.verdict, 'NOT RETAINED'); });
t('score CLI: zero matching files throws; real files match and write once', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'scscore-')); const ev = path.join(d, 'eval'); fs.mkdirSync(ev);
  let threw = false; try { execFileSync(process.execPath, [path.join(__dirname, 'score_sc.js'), ev], { stdio: 'pipe' }); } catch (_) { threw = true; } assert.ok(threw, 'zero-match did not fail');
  const eps = evalEps(-3, 0, 8); fs.writeFileSync(path.join(ev, 'newT-000-init.jsonl'), eps.map((e) => JSON.stringify(e)).join('\n') + '\n');
  execFileSync(process.execPath, [path.join(__dirname, 'score_sc.js'), ev], { stdio: 'pipe' }); const v = JSON.parse(fs.readFileSync(path.join(d, 'verdict-sc.json'), 'utf8'));
  assert.strictEqual(v.files, 1); assert.strictEqual(v.episodes, eps.length); assert.strictEqual(v.scAB, 'PASS');
  const again = execFileSync(process.execPath, [path.join(__dirname, 'score_sc.js'), ev]).toString(); assert.ok(/already scored once/.test(again));
});

// --- runner guards
t('provenance: eval rejects explored / wrong patch / costs / control / forced; collect allows explored', () => {
  const good = { steps: [step({ patch: 'S4' })] };
  assert.strictEqual(R.provenanceBad([good], 'S4', false).length, 0);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'S4', explored: true })] }], 'S4', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'S4', explored: true })] }], 'S4', true).length, 0);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'S1' })] }], 'S4', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'S4', costs: [1, 1, 1, 1, 1] })] }], 'S4', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'S4', controlFreq: true })] }], 'S4', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ forced: '+x', steps: [step({ patch: 'S4' })] }], 'S4', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'S4', qprobs: undefined })] }], 'S4', false).length, 1);
});
t('arms: init/collect -> S1 bytes, trained -> S4 file', () => { assert.deepStrictEqual(R.patchFor('init'), ['S1', 'survival-sp4-S1.pt']); assert.deepStrictEqual(R.patchFor('collect'), ['S1', 'survival-sp4-S1.pt']); assert.deepStrictEqual(R.patchFor('trained'), ['S4', 'survival-sc-S4.pt']); assert.throws(() => R.patchFor('ctrl')); });
t('frozen inputs: real S1/C1/service shas verify; a changed sha fails', () => { assert.ok(R.verifyFrozen()); assert.throws(() => R.verifyFrozen({ x: [R.FROZEN.S1[0], 'deadbeef'] })); });
t('frozen code: changed file detected', () => { assert.throws(() => R.verifyCode({ code: { 'scenv.js': 'deadbeef' } })); assert.throws(() => R.verifyCode(null)); });
t('nextJob resumes at first undone', () => { assert.strictEqual(R.nextJob(['a', 'b', 'c'], { a: 1 }), 'b'); assert.strictEqual(R.nextJob(['a'], { a: 1 }), undefined); });
console.log(`${ok}/${n} passed`); if (ok !== n) process.exitCode = 1;
