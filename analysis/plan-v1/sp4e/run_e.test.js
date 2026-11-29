// SP4E runner fixtures: immutable hashes, arm->patch, canonical execution, one-score/duplicate protection, original thresholds.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const R = require('./run_e');
const S = require('../sp4/score_s2');
let n = 0; const t = (name, f) => { f(); n += 1; console.log(`ok ${n} ${name}`); };

t('immutable inputs: exact expected shas, mismatch throws', () => {
  assert.strictEqual(R.FROZEN.S1[1], '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c');
  assert.strictEqual(R.FROZEN.S2[1], '424e332d04d62756042b509938230ebf7553182cba0518ce8099a705066f9bb6');
  const fake = { A: ['x', 'good'] };
  assert.ok(R.verifyFrozen(fake, () => 'good'));
  assert.throws(() => R.verifyFrozen(fake, () => 'bad'), /immutable input changed: A/);
});
t('real frozen files verify now', () => assert.ok(R.verifyFrozen()));
t('arm -> patch: init=S1, trained=S2, unknown arm throws', () => {
  assert.deepStrictEqual(R.patchFor('init'), ['S1', 'survival-sp4-S1.pt']);
  assert.deepStrictEqual(R.patchFor('trained'), ['S2', 'survival-sp4-S2.pt']);
  assert.throws(() => R.patchFor('control'));
});
t('canonical execution: Qwen-chosen steps pass; critic/control/forced/wrong-patch steps fail', () => {
  const good = { qprobs: [0.2, 0.2, 0.2, 0.2, 0.2], costs: null, greedy: 1, patch: 'S2' };
  const ep = (s, forced = null) => [{ forced, steps: [s] }];
  assert.strictEqual(R.provenanceBad(ep(good), 'S2').length, 0);
  assert.strictEqual(R.provenanceBad(ep({ ...good, patch: 'S1' }), 'S2').length, 1);
  assert.strictEqual(R.provenanceBad(ep({ ...good, qprobs: undefined, costs: [1, 2, 3, 4, 5] }), 'S2').length, 1);
  assert.strictEqual(R.provenanceBad(ep({ ...good, controlFreq: true, greedy: null }), 'S2').length, 1);
  assert.strictEqual(R.provenanceBad(ep(good, '+x'), 'S2').length, 1);
});
t('restart/duplicate: completed jobs are never rerun', () => {
  assert.strictEqual(R.nextJob(['a', 'b', 'c'], { a: {}, b: {} }), 'c');
  assert.strictEqual(R.nextJob(['a', 'b'], { a: {}, b: {} }), undefined);
});
t('one score: score_s2 refuses when a verdict exists', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sp4e-')); const ev = path.join(d, 'eval'); fs.mkdirSync(ev);
  fs.writeFileSync(path.join(d, 'verdict-stage2.json'), '{}');
  const out = require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'sp4', 'score_s2.js'), ev]).toString();
  assert.match(out, /already scored once/); assert.strictEqual(fs.readFileSync(path.join(d, 'verdict-stage2.json'), 'utf8'), '{}');
});
t('original thresholds unchanged: delta 1.5; support 26/38 inside scoreAll source', () => {
  assert.strictEqual(S.DELTA, 1.5);
  const src = fs.readFileSync(path.join(__dirname, '..', 'sp4', 'score_s2.js'), 'utf8');
  assert.match(src, /compare\(n, 'trained', 'init', 26\)/); assert.match(src, /compare\(o, 'trained', 'init', 38\)/);
  assert.match(src, /U < DELTA && ol\.guards\.deaths/); assert.match(src, /Lb > DELTA \? 'NOT RETAINED'/);
});
t('job definitions reproduce: eval seeds 6161/6262, 32 and 48 base clusters', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'sp4', 'jobs_s2.js'), 'utf8');
  assert.match(src, /testSet\(6161, 'k', \['TD', 'TE'\], 32\), 6161/); assert.match(src, /testSet\(6262, 'q', \['QA', 'QB'\], 48\), 6262/);
});
console.log(`${n}/8 passed`);
