// SP5 fixtures: immutable inputs, arm -> patch, canonical execution, restart/duplicate, one score, verdict rules, fresh test sets.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const R = require('./run5');
const S = require('./score_s5');
let n = 0; const t = (name, f) => { f(); n += 1; console.log(`ok ${n} ${name}`); };

t('immutable inputs: S2 / C2 shas, mismatch throws', () => {
  assert.strictEqual(R.FROZEN.S2[1], '424e332d04d62756042b509938230ebf7553182cba0518ce8099a705066f9bb6');
  assert.strictEqual(R.FROZEN.C2[1], '891502b6c76e9750149caf8dc874057716611e07e4321838ef83670c2924729e');
  assert.throws(() => R.verifyFrozen({ A: ['x', 'good'] }, () => 'bad'), /immutable input changed/);
  assert.ok(R.verifyFrozen());
});
t('arm -> patch: init = S2 (parent), trained = S3, collection actor = S2', () => {
  assert.deepStrictEqual(R.patchFor('init'), ['S2', 'survival-sp4-S2.pt']); assert.deepStrictEqual(R.patchFor('trained'), ['S3', 'survival-sp5-S3.pt']);
  assert.deepStrictEqual(R.patchFor('collect'), ['S2', 'survival-sp4-S2.pt']); assert.throws(() => R.patchFor('S1'));
});
t('canonical execution: only served-Qwen steps of the right patch pass', () => {
  const g = { qprobs: [0.2, 0.2, 0.2, 0.2, 0.2], costs: null, greedy: 2, patch: 'S3' }; const ep = (s, forced = null) => [{ forced, steps: [s] }];
  assert.strictEqual(R.provenanceBad(ep(g), 'S3').length, 0);
  for (const bad of [{ ...g, patch: 'S2' }, { ...g, qprobs: undefined, costs: [1, 1, 1, 1, 1] }, { ...g, controlFreq: true }, { ...g, greedy: null }]) assert.strictEqual(R.provenanceBad(ep(bad), 'S3').length, 1);
  assert.strictEqual(R.provenanceBad(ep(g, '+x'), 'S3').length, 1);
});
t('restart / duplicate: done jobs never rerun', () => { assert.strictEqual(R.nextJob(['a', 'b'], { a: 1 }), 'b'); assert.strictEqual(R.nextJob(['a'], { a: 1 }), undefined); });
t('one score: refuses when verdict exists', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sp5-')); fs.mkdirSync(path.join(d, 'eval')); fs.writeFileSync(path.join(d, 'verdict-sp5.json'), '{}');
  assert.match(execFileSync(process.execPath, [path.join(__dirname, 'score_s5.js'), path.join(d, 'eval')]).toString(), /already scored once/);
});
// synthetic episodes for the verdict rules
const mk = (layout, id, arm, damage, died = false, moved = 1) => ({ id: `${id}-${arm}`, arm, layout, damage, died,
  steps: Array.from({ length: 20 }, () => ({ act: '+x', moved, raw: { zombie: [0, 0, 0] } })) });
function set(newDiffs, oldDiffs) {
  const e = []; newDiffs.forEach((d, i) => { for (const tw of ['', 'r']) { e.push(mk(i % 2 ? 'UG' : 'UF', `u${i}${tw}`, 'init', 5)); e.push(mk(i % 2 ? 'UG' : 'UF', `u${i}${tw}`, 'trained', 5 + d)); } });
  oldDiffs.forEach((d, i) => { for (const tw of ['', 'r']) { e.push(mk(i % 2 ? 'QD' : 'QC', `c${i}${tw}`, 'init', 3)); e.push(mk(i % 2 ? 'QD' : 'QC', `c${i}${tw}`, 'trained', 3 + d)); } });
  return e;
}
const noisy = (mu, sd, k, seed) => { let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; return Array.from({ length: k }, () => mu + sd * (r() + r() + r() - 1.5) * 2); };
t('verdict: clear gain + tight retention -> PASS', () => { const v = S.scoreAll(set(noisy(-2, 2, 48, 3), noisy(0, 1, 48, 5))); assert.strictEqual(v.newSkill.verdict, 'LEARNED'); assert.strictEqual(v.retention.verdict, 'RETAINED'); assert.strictEqual(v.sp5, 'PASS'); });
t('verdict: no gain -> NOT LEARNED / FAIL', () => { const v = S.scoreAll(set(noisy(0, 3, 48, 7), noisy(0, 1, 48, 9))); assert.strictEqual(v.newSkill.verdict, 'NOT LEARNED'); assert.strictEqual(v.sp5, 'FAIL'); });
t('verdict: old skill much worse -> NOT RETAINED; noisy -> INCONCLUSIVE', () => {
  assert.strictEqual(S.scoreAll(set(noisy(-2, 2, 48, 3), noisy(4, 1, 48, 11))).retention.verdict, 'NOT RETAINED');
  assert.strictEqual(S.scoreAll(set(noisy(-2, 2, 48, 3), Array.from({ length: 48 }, (_, i) => 1.5 + (i % 2 ? 10 : -10)))).retention.verdict, 'INCONCLUSIVE');
});
t('verdict: support thresholds 39 / 38 of 48', () => { assert.strictEqual(S.scoreAll(set(noisy(-2, 2, 38, 3), noisy(0, 1, 48, 5))).newSkill.verdict, 'INSUFFICIENT'); assert.deepStrictEqual(S.MIN, { NEW: 39, OLD: 38 }); assert.strictEqual(S.DELTA, 1.5); });
t('fresh test sets: UF/UG/QC/QD only, 48 jobs, disjoint from every consumed layout', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sp5j-'));
  execFileSync(process.execPath, [path.join(__dirname, 'jobs_s5.js'), 'eval'], { cwd: __dirname, env: { ...process.env, SP5_JOBS: d } });
  const js = fs.readdirSync(d).map((f) => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))); assert.strictEqual(js.length, 48);
  const lays = new Set(js.flatMap((j) => j.episodes.map((e) => e.layout))); assert.deepStrictEqual([...lays].sort(), ['QC', 'QD', 'UF', 'UG']);
  assert.strictEqual(js.filter((j) => j.arm === 'trained').length, 24); assert.ok(js.every((j) => j.policy.eps === 0 && j.policy.qwen.sample === false && j.policy.qwen.scoring === 'rot'));
  const { CFG } = require('./sp5env'); const used = ['A', 'B', 'RA', 'RB', 'TB', 'TC', 'TD', 'TE', 'QA', 'QB'].map((L) => CFG.CENTER[L].join());
  for (const L of ['UF', 'UG', 'QC', 'QD']) assert.ok(!used.includes(CFG.CENTER[L].join()));
});
console.log(`${n}/10 passed`);
