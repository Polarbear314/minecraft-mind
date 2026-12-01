// CD fixtures (run before freezing):  node cd.test.js
const fs = require('fs'); const path = require('path'); const os = require('os'); const assert = require('assert');
const E = require('./cdenv'); const S = require('./score_cd'); const R = require('./run_cd');
let n = 0; const ok = (name, fn) => { fn(); n += 1; console.log(`ok ${n} ${name}`); };
const FIX = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sco/fixtures/c3-fixture.json';
const W = JSON.parse(fs.readFileSync('C:/Users/hrisch/Documents/minecraft-mind/sandbox/sc/c3/C3.json', 'utf8'));

ok('JS C3 costs == Python sclib == torch on 300 dev states (<1e-4 HP)', () => { const fx = JSON.parse(fs.readFileSync(FIX, 'utf8')); assert.strictEqual(fx.n, 300);
  let gap = 0; for (const r of fx.rows) { const js = E.c3Costs(W, r.obs2); for (let k = 0; k < 5; k++) gap = Math.max(gap, Math.abs(js[k] - r.py[k]), Math.abs(js[k] - r.torch[k])); } assert(gap < 1e-4, `gap ${gap}`); });
ok('fire semantics: flagged act costs more than free act on dev (C3 reads the flag of the act it is asked about)', () => { const fx = JSON.parse(fs.readFileSync(FIX, 'utf8')); assert(fx.flaggedMean > fx.freeMean + 1); });
ok('flag-to-act alignment (aggregate): turning flag d on raises act d+1 most in > 50 % of 1200 dev cases (chance 25 %)', () => { const fx = JSON.parse(fs.readFileSync(FIX, 'utf8')); let win = 0; let tot = 0;
  for (const r of fx.rows) { const o = r.obs2.slice(); for (let d = 0; d < 4; d++) o[8 + d] = 0; const c0 = E.c3Costs(W, o);
    for (let d = 0; d < 4; d++) { const o2 = o.slice(); o2[8 + d] = 1; const inc = E.c3Costs(W, o2).map((v, k) => v - c0[k]); tot += 1; if (inc.indexOf(Math.max(...inc)) === d + 1) win += 1; } }
  assert(win / tot > 0.5, `${win}/${tot}`); });
ok('argmin ties: lowest index, tie count', () => { assert.deepStrictEqual(E.argminTies([2, 1, 1, 3, 1]), { a: 1, ties: 3 }); assert.deepStrictEqual(E.argminTies([0, 1, 2, 3, 4]), { a: 0, ties: 1 }); });
ok('criticOverride: executes C3 argmin, keeps S1 shadow, no exploration', () => { const fx = JSON.parse(fs.readFileSync(FIX, 'utf8')); const o2 = fx.rows[0].obs2;
  const c = E.criticOverride({ a: 3, greedy: 3, qprobs: [0.1, 0.1, 0.1, 0.6, 0.1], patch: 'S1', ms: 50 }, W, o2); const costs = E.c3Costs(W, o2);
  assert.strictEqual(c.a, costs.indexOf(Math.min(...costs))); assert.strictEqual(c.s1Greedy, 3); assert.strictEqual(c.criticChosen, true); assert.strictEqual(c.explored, false);
  assert.throws(() => E.criticOverride({}, null, o2)); });
const st = (o) => ({ qprobs: [0.1, 0.6, 0.1, 0.1, 0.1], patch: 'S1', explored: false, greedy: 1, a: 1, ...o });
ok('provenance init: S1 greedy accepted; critic/explore/wrong patch/non-argmax rejected', () => {
  const e = (s) => [{ arm: 'init', steps: [s] }];
  assert.strictEqual(R.provenanceBad(e(st()), 'init', 'S1').length, 0);
  for (const bad of [{ costs: [1, 1, 1, 1, 1] }, { criticChosen: true }, { explored: true }, { patch: 'S4' }, { a: 2 }, { qprobs: null }, { controlFreq: true }]) assert.strictEqual(R.provenanceBad(e(st(bad)), 'init', 'S1').length, 1, JSON.stringify(bad));
  assert.strictEqual(R.provenanceBad([{ arm: 'init', forced: 'stay', steps: [st()] }], 'init', 'S1').length, 1); assert.strictEqual(R.provenanceBad(e(st()), 'c3', 'S1').length, 1); });
ok('provenance c3: executed = argmin(costs), shadow = S1 argmax; anything else rejected', () => {
  const good = st({ criticChosen: true, costs: [3, 2, 1, 4, 5], a: 2, s1Greedy: 1 }); const e = (s) => [{ arm: 'c3', steps: [s] }];
  assert.strictEqual(R.provenanceBad(e(good), 'c3', 'S1').length, 0);
  for (const bad of [{ a: 1 }, { criticChosen: undefined }, { costs: null }, { costs: [1, NaN, 1, 1, 1] }, { s1Greedy: 2 }, { explored: true }, { patch: 'S4' }]) assert.strictEqual(R.provenanceBad(e({ ...good, ...bad }), 'c3', 'S1').length, 1, JSON.stringify(bad));
  assert.strictEqual(R.provenanceBad(e({ ...good, costs: [1, 1, 2, 2, 2], a: 0 }), 'c3', 'S1').length, 0); });
// synthetic episodes for the scorer
function synth(effect, nCl, sd, opts = {}) { const { rng } = E; const r = rng(opts.seed || 7); const g = () => { let u = 0; for (let i = 0; i < 12; i++) u += r(); return (u - 6) * sd; }; const out = [];
  for (let c = 0; c < nCl; c++) for (const tw of ['', 'r']) { const b = 10 + g(); for (const arm of ['init', 'c3']) { const dmg = Math.max(0, b + (arm === 'c3' ? effect + g() * 0.5 : g() * 0.5));
    const died = arm === 'c3' && opts.c3deaths && c < opts.c3deaths && tw === '';
    out.push({ id: `cFC${c}${tw}-${arm}`, arm, damage: dmg, died, moved: 5, steps: Array.from({ length: 20 }, (_, t) => ({ t, act: arm === 'c3' && opts.still ? 'stay' : '+x', moved: arm === 'c3' && opts.still ? 0 : 0.5, raw: { zombie: [1, 0, 1], pos: [0, 0, 0], fire: [0, 0, 0, 0] }, fireEnd: -20, a: 1 })) }); } }
  return out; }
ok('scorer: clear benefit -3 over 48 clusters -> USEFUL + transferGo', () => { const v = S.scoreAll(synth(-3, 48, 3)); assert.strictEqual(v.verdict, 'USEFUL'); assert.strictEqual(v.transferGo, true); assert.strictEqual(v.clusters, 48); assert(v.boot95[1] < 0); });
ok('scorer: benefit -1.2 significant -> USEFUL but no transferGo', () => { const v = S.scoreAll(synth(-1.2, 48, 1)); assert.strictEqual(v.verdict, 'USEFUL'); assert.strictEqual(v.transferGo, false); });
ok('scorer: null effect, tight -> NOT USEFUL', () => { const v = S.scoreAll(synth(0, 48, 1)); assert.strictEqual(v.verdict, 'NOT USEFUL'); });
ok('scorer: null effect, very noisy -> INCONCLUSIVE', () => { const v = S.scoreAll(synth(0, 48, 12)); assert.strictEqual(v.verdict, 'INCONCLUSIVE', JSON.stringify(v.boot95)); });
ok('scorer: too few clusters -> INCONCLUSIVE (support)', () => { const v = S.scoreAll(synth(-3, 20, 3)); assert.strictEqual(v.verdict, 'INCONCLUSIVE (support)'); });
ok('scorer: benefit bought with inactivity -> NOT USEFUL (still guard)', () => { const v = S.scoreAll(synth(-3, 48, 3, { still: true })); assert.strictEqual(v.guards.still, false); assert.strictEqual(v.verdict, 'NOT USEFUL'); });
ok('scorer: benefit with more deaths -> NOT USEFUL (death guard)', () => { const v = S.scoreAll(synth(-3, 48, 3, { c3deaths: 3 })); assert.strictEqual(v.guards.deaths, false); assert.strictEqual(v.verdict, 'NOT USEFUL'); });
ok('scorer stats == SP4/SC compare() on relabelled ids (mean, p, clusters)', () => { const { compare } = require('../sp4/score_sp4'); const eps = synth(-1.5, 48, 3);
  const rel = eps.map((e) => ({ ...e, id: e.id.replace(/-c3$/, '-trained'), arm: e.arm === 'c3' ? 'trained' : 'init' })); const a = compare(rel, 'trained', 'init', 39); const b = S.scoreAll(eps);
  assert(Math.abs(a.meanDiff - b.meanDiff) < 1e-12); assert(Math.abs(a.signFlipP - b.signFlipP) < 1e-12); assert.strictEqual(a.clusters, b.clusters); });
ok('scorer CLI: zero matched files fails loudly; refuses second score', () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-')); const ev = path.join(d, 'diag'); fs.mkdirSync(ev);
  const cp = require('child_process'); assert.throws(() => cp.execFileSync(process.execPath, [path.join(__dirname, 'score_cd.js'), ev], { stdio: 'pipe' }));
  fs.writeFileSync(path.join(d, 'verdict-cd.json'), '{}'); assert(/already scored once/.test(cp.execFileSync(process.execPath, [path.join(__dirname, 'score_cd.js'), ev]).toString())); });
ok('jobs: 24 files, 96 scenarios per arm, ABBA, twins at 180, same scenarios both arms, critic only in c3, FC only, fresh starts', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cdj-')); require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'jobs_cd.js')], { env: { ...process.env, CD_JOBS: d } });
  const fsn = fs.readdirSync(d).sort(); assert.strictEqual(fsn.length, 24); const jobs = fsn.map((f) => ({ f, j: JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')) }));
  for (const { f, j } of jobs) { assert.strictEqual(j.world, 'flat'); assert(f.endsWith(`-${j.arm}.json`)); assert.strictEqual(j.policy.eps, 0); assert.strictEqual(j.policy.qwen.sample, false);
    assert.strictEqual(!!j.policy.critic, j.arm === 'c3'); assert.strictEqual(!!j.policy.weights, j.arm === 'c3'); for (const e of j.episodes) { assert.strictEqual(e.layout, 'FC'); assert(e.id.endsWith(`-${j.arm}`)); } }
  for (let k = 0; k < 12; k++) { const a = jobs.filter((x) => x.f.startsWith(`cd-${String(k).padStart(2, '0')}`)); assert.strictEqual(a.length, 2); assert.strictEqual(a[0].j.arm, k % 2 === 0 ? 'init' : 'c3');
    assert.deepStrictEqual(a[0].j.episodes.map((e) => S.base(e.id) + e.start + e.bearing + e.dist), a[1].j.episodes.map((e) => S.base(e.id) + e.start + e.bearing + e.dist)); }
  const all = jobs.filter((x) => x.j.arm === 'init').flatMap((x) => x.j.episodes); assert.strictEqual(all.length, 96); assert.strictEqual(new Set(all.map((e) => S.cluster(e.id))).size, 48);
  const byId = Object.fromEntries(all.map((e) => [S.base(e.id), e])); for (const e of all) if (/r$/.test(S.base(e.id))) assert.strictEqual(e.bearing, (byId[S.base(e.id).slice(0, -1)].bearing + 180) % 360);
  const prior = [...fs.readFileSync('C:/Users/hrisch/Documents/minecraft-mind/sandbox/sc/jobs/devplay-FC-S1.json', 'utf8').matchAll(/"start": \[\s*(-?\d+),\s*(-?\d+)\s*\]/g)].map((m) => `${m[1]},${m[2]}`);
  const same = all.filter((e) => prior.includes(e.start.join(','))).length; assert(same <= 2, `overlap with need-check starts ${same}`); });
console.log(`${n} passed`);
