// SDC orchestrator / scorer / keep-reject fixtures on SYNTHETIC data (no held-out outcome is read).  node sdc_pipeline.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync, spawn } = require('child_process');
const { scoreAll } = require('./score_sdc');
const R = require('./run_sdc');
const { rng } = require('./sdcenv');

let n = 0; let ok = 0; const pend = [];
const t = (name, fn) => { n += 1; try { const r = fn(); if (r && r.then) { pend.push(r.then(() => { ok += 1; console.log(`ok   ${name}`); }, (e) => console.log(`FAIL ${name}: ${e.message}`))); return; } ok += 1; console.log(`ok   ${name}`); } catch (e) { console.log(`FAIL ${name}: ${e.message}`); } };
const step = (o) => ({ t: 0, act: '+x', a: 1, dmg: 0, explored: false, qprobs: [0.2, 0.2, 0.2, 0.2, 0.2], greedy: 1, patch: 'S1', moved: 2, inLavaEnd: false,
  raw: { pos: [0, -60, 0], zombie: [4, -60, 0], dist: 4, health: 20, blocked: [0, 0, 0, 0], fire: [0, 0, 0, 0], lava: [0, 0, 0, 0], burning: false }, ...o });
function evalEps(newEffect, oldEffect, seed, o = {}) {
  const r = rng(seed); const eps = [];
  const mk = (id, layout, arm, dmg, died) => ({ id: `${id}-${arm}`, arm, layout, damage: Math.max(0, dmg), died, steps: Array.from({ length: died ? 7 : 20 }, () => step({ moved: arm === 'trained' && o.still ? 0 : 2 })) });
  for (const [L1, L2, pre, eff] of [['WT', 'WU', 'h', newEffect], ['QG', 'QH', 'k', oldEffect]]) for (let i = 0; i < 48; i++) for (const tw of ['', 'r']) {
    const L = i % 2 ? L2 : L1; const b = 4 + r() * 6; const id = `${pre}${L}${i}${tw}`;
    eps.push(mk(id, L, 'init', b + (r() - 0.5) * 3, false)); eps.push(mk(id, L, 'trained', b + eff + (r() - 0.5) * 3, !!o.deaths && i < 3)); }
  return eps;
}
t('score: new -3 / old 0 -> LEARNED + RETAINED + KEEP', () => { const v = scoreAll(evalEps(-3, 0, 5)); assert.strictEqual(v.newSkill.verdict, 'LEARNED'); assert.strictEqual(v.retention.verdict, 'RETAINED'); assert.strictEqual(v.decision, 'KEEP'); assert.strictEqual(v.newSkill.clusters, 48); });
t('score: no new effect -> NOT LEARNED, REJECT', () => { const v = scoreAll(evalEps(0, 0, 6)); assert.strictEqual(v.newSkill.verdict, 'NOT LEARNED'); assert.strictEqual(v.decision, 'REJECT'); });
t('score: old +4 -> NOT RETAINED, REJECT', () => { const v = scoreAll(evalEps(-3, 4, 7)); assert.strictEqual(v.retention.verdict, 'NOT RETAINED'); assert.strictEqual(v.decision, 'REJECT'); });
t('score: more candidate deaths -> guard fails, REJECT', () => { const v = scoreAll(evalEps(-3, 0, 8, { deaths: true })); assert.strictEqual(v.newSkill.guards.deaths, false); assert.strictEqual(v.decision, 'REJECT'); });
t('score: candidate stands still -> still guard fails (no relief by inactivity)', () => { const v = scoreAll(evalEps(-3, 0, 9, { still: true })); assert.strictEqual(v.newSkill.guards.still, false); assert.strictEqual(v.decision, 'REJECT'); });
t('score CLI: zero files throws; duplicate ids throw; real files write once', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sdcscore-')); const ev = path.join(d, 'eval'); fs.mkdirSync(ev);
  assert.throws(() => execFileSync(process.execPath, [path.join(__dirname, 'score_sdc.js'), ev], { stdio: 'pipe' }));
  const eps = evalEps(-3, 0, 10); fs.writeFileSync(path.join(ev, 'newT-000-init.jsonl'), eps.map((e) => JSON.stringify(e)).join('\n') + '\n');
  fs.writeFileSync(path.join(ev, 'oldT-000-dup.jsonl'), JSON.stringify(eps[0]) + '\n');
  assert.throws(() => execFileSync(process.execPath, [path.join(__dirname, 'score_sdc.js'), ev], { stdio: 'pipe' }));
  fs.unlinkSync(path.join(ev, 'oldT-000-dup.jsonl'));
  execFileSync(process.execPath, [path.join(__dirname, 'score_sdc.js'), ev], { stdio: 'pipe' }); const v = JSON.parse(fs.readFileSync(path.join(d, 'verdict-sdc.json'), 'utf8'));
  assert.strictEqual(v.files, 1); assert.strictEqual(v.episodes, eps.length); assert.strictEqual(v.decision, 'KEEP');
  assert.ok(/already scored once/.test(execFileSync(process.execPath, [path.join(__dirname, 'score_sdc.js'), ev]).toString()));
});
t('provenance: eval rejects explored / wrong patch / costs / control / forced / no qprobs; collect allows explored', () => {
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'D1' })] }], 'D1', false).length, 0);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'D1', explored: true })] }], 'D1', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'S1', explored: true })] }], 'S1', true).length, 0);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'S1' })] }], 'D1', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'D1', costs: [1, 1, 1, 1, 1] })] }], 'D1', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'D1', controlFreq: true })] }], 'D1', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ forced: '+x', steps: [step({ patch: 'D1' })] }], 'D1', false).length, 1);
  assert.strictEqual(R.provenanceBad([{ steps: [step({ patch: 'D1', qprobs: undefined })] }], 'D1', false).length, 1);
});
t('arms: init/collect -> S1 bytes, trained -> D1 file, unknown arm throws', () => { assert.deepStrictEqual(R.patchFor('init'), ['S1', 'survival-sp4-S1.pt']); assert.deepStrictEqual(R.patchFor('collect'), ['S1', 'survival-sp4-S1.pt']); assert.deepStrictEqual(R.patchFor('trained'), ['D1', 'survival-sdc-D1.pt']); assert.throws(() => R.patchFor('ctrl')); });
t('frozen inputs: a changed sha fails; missing freeze sha fails', () => { assert.throws(() => R.verifyFrozen({ x: [R.FROZEN.S1[0], 'deadbeef'] })); assert.throws(() => R.verifyFrozen({ x: [R.FROZEN.S1[0], null] }, undefined, {})); assert.ok(R.verifyFrozen({ S1: R.FROZEN.S1 })); });
t('frozen code: changed file detected; missing record detected', () => { assert.throws(() => R.verifyCode({ code: { 'sdcenv.js': 'deadbeef' } })); assert.throws(() => R.verifyCode(null)); });
t('resume: nextJob returns first undone', () => { assert.strictEqual(R.nextJob(['a', 'b', 'c'], { a: 1 }), 'b'); assert.strictEqual(R.nextJob(['a'], { a: 1 }), undefined); });
t('keep/reject: KEEP writes candidate pointer with rollback; idempotent; conflicting re-decision throws', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sdcdream-')); const cand = { name: 'D1', file: 'x/D1.pt', sha: 'aa' }; const par = { name: 'S1', file: 'y/S1.pt', sha: 'bb' };
  const a = R.decide(d, { decision: 'KEEP', newSkill: { verdict: 'LEARNED' }, retention: { verdict: 'RETAINED' } }, cand, par);
  assert.strictEqual(a.decision, 'KEEP'); const p = JSON.parse(fs.readFileSync(path.join(d, 'sandbox-survival-current.json'), 'utf8')); assert.strictEqual(p.sha, 'aa'); assert.strictEqual(p.rollbackTo.sha, 'bb');
  const b = R.decide(d, { decision: 'KEEP' }, cand, par); assert.strictEqual(b.decidedAt, a.decidedAt);
  assert.throws(() => R.decide(d, { decision: 'REJECT' }, cand, par));
});
t('keep/reject: REJECT keeps the parent pointer and records the rejected candidate; bad decision throws', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sdcdream-')); const cand = { name: 'D1', file: 'x', sha: 'aa' }; const par = { name: 'S1', file: 'y', sha: 'bb' };
  R.decide(d, { decision: 'REJECT', newSkill: { verdict: 'NOT LEARNED' } }, cand, par); const p = JSON.parse(fs.readFileSync(path.join(d, 'sandbox-survival-current.json'), 'utf8'));
  assert.strictEqual(p.sha, 'bb'); assert.strictEqual(p.rejected.sha, 'aa'); assert.throws(() => R.decide(fs.mkdtempSync(path.join(os.tmpdir(), 'x')), { decision: 'MAYBE' }, cand, par));
});
t('keep/reject: the decision code never names a live pointer path', () => {
  const src = fs.readFileSync(path.join(__dirname, 'run_sdc.js'), 'utf8'); const dec = src.slice(src.indexOf('function decide('), src.indexOf('let service'));
  assert.ok(!/layers|survivala-current|PATCHES/.test(dec));
});
t('duplicate launch: a second runner exits on a live lock; stale lock is taken over and released', () => new Promise((res, rej) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sdchome-')); const env = { ...process.env, SDC_HOME: home };
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(()=>{},8000)']);
  fs.writeFileSync(path.join(home, 'run_sdc.lock'), JSON.stringify({ pid: sleeper.pid, ts: 'x' }));
  try {
    const o = execFileSync(process.execPath, [path.join(__dirname, 'run_sdc.js')], { env }).toString(); assert.ok(/another run_sdc.js is running/.test(o), o);
    sleeper.kill(); fs.writeFileSync(path.join(home, 'run_sdc.lock'), JSON.stringify({ pid: 999999, ts: 'x' }));
    const o2 = execFileSync(process.execPath, [path.join(__dirname, 'run_sdc.js')], { env }).toString(); assert.ok(/WAIT protocol not frozen/.test(o2), o2);
    assert.ok(!fs.existsSync(path.join(home, 'run_sdc.lock')), 'lock not released'); res();
  } catch (e) { sleeper.kill(); rej(e); }
}));
Promise.all(pend).then(() => { console.log(`${ok}/${n} passed`); if (ok !== n) process.exitCode = 1; });
