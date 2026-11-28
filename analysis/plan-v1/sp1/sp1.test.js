// SP1 fixture tests of the pure decision logic (no server, no GPU). node analysis/plan-v1/sp1/sp1.test.js
const S = require('./sp1');
let fail = 0; const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
// schedules
ok('practice: 24 slots, parent, EXPLORE 0.2', S.practiceSlots().length === 24 && S.practiceSlots().every((s) => s.arm === 'parent' && s.explore === '0.2'), S.practiceSlots().length);
const ev = S.evalSlots();
ok('eval: 20 slots, 10 seeds x 2 arms, ABBA, EXPLORE 0', ev.length === 20 && ev[0].arm === 'parent' && ev[1].arm === 'candidate' && ev[2].arm === 'candidate' && ev[3].arm === 'parent' && ev.every((s) => s.explore === '0'), ev.slice(0, 4));
ok('eval seeds never practice seeds', !S.CFG.EVAL_SEEDS.some((s) => S.CFG.PRACTICE_SEEDS.includes(s)), null);
// slots: ok consumes; a failure is retried once; two failures consume
ok('nextSlot: first', S.nextSlot([], 'practice').slot === 0, null);
ok('nextSlot: failed once -> retried', S.nextSlot([{ kind: 'practice', slot: 0, status: 'failed' }], 'practice').slot === 0, null);
ok('nextSlot: failed twice -> next', S.nextSlot([{ kind: 'practice', slot: 0, status: 'failed' }, { kind: 'practice', slot: 0, status: 'failed' }], 'practice').slot === 1, null);
ok('nextSlot: ok -> next', S.nextSlot([{ kind: 'practice', slot: 0, status: 'ok' }], 'practice').slot === 1, null);
// stop rule
const ep = (i, enc) => ({ kind: 'practice', slot: i, n: i + 1, status: 'ok', labels: { encountersWithRows: enc } });
ok('practice continues below the stop rule', S.practiceDecision([ep(0, 10)], 50).next === 'practice', null);
ok('stop rule met -> train', S.practiceDecision(Array.from({ length: 6 }, (_, i) => ep(i, 11)), 310).next === 'train', null);
ok('rows without encounters do not stop', S.practiceDecision(Array.from({ length: 6 }, (_, i) => ep(i, 5)), 400).next === 'practice', null);
const all = Array.from({ length: 24 }, (_, i) => ep(i, 1));
ok('cap with too little -> nogo', S.practiceDecision(all, 70).next === 'nogo', S.practiceDecision(all, 70));
ok('cap with enough -> train', S.practiceDecision(Array.from({ length: 24 }, (_, i) => ep(i, 2)), 120).next === 'train', null);
// gate
const st = { phase: 'practice' }; const day = Date.parse('2026-11-28T14:00:00Z');
ok('gate: sky running -> wait', !S.gate({ now: day, skyStatus: 'running', writeLock: null, state: st }).act, null);
// timing amendment 2026-11-27 (deadline brief items 2-4): blackout removed; sky "suspended" frees the sandbox; locks unchanged
ok('amendment: 05:00Z (former blackout) -> act', S.gate({ now: Date.parse('2026-11-28T05:00:00Z'), skyStatus: 'done', writeLock: null, state: st }).act && !S.inBlackout(Date.parse('2026-11-28T08:00:00Z')), null);
ok('amendment: sky suspended (acknowledged at a run boundary) -> act', S.gate({ now: day, skyStatus: 'suspended', writeLock: null, state: st }).act, null);
ok('amendment: sky pending between runs (not acknowledged) -> wait', !S.gate({ now: day, skyStatus: 'pending', writeLock: null, state: st }).act, null);
ok('amendment: write.lock held by the dream still blocks at 05:00Z', !S.gate({ now: Date.parse('2026-11-28T05:00:00Z'), skyStatus: 'suspended', writeLock: { by: 'dream', ts: '2026-11-28T04:59:00Z' }, state: st }).act, null);
{
  const os = require('os'); const fs = require('fs'); const path = require('path');
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'sp1rel-'));
  ok('releaseSky: nothing to release -> null', S.releaseSky(h) === null, null);
  fs.writeFileSync(path.join(h, 'sky-suspend.json'), JSON.stringify({ by: 'someone else' }));
  ok('releaseSky: never releases another holder', S.releaseSky(h) === null && fs.existsSync(path.join(h, 'sky-suspend.json')), null);
  fs.writeFileSync(path.join(h, 'sky-suspend.json'), JSON.stringify({ by: 'sp1' }));
  const r = S.releaseSky(h);
  ok('releaseSky: own suspension renamed to a kept record', r && !fs.existsSync(path.join(h, 'sky-suspend.json')) && fs.existsSync(r), r);
  ok('terminal phases cover every finish', ['done', 'nogo', 'fail', 'failed', 'expired'].every((p) => S.TERMINAL.includes(p)), S.TERMINAL);
}
ok('gate: write.lock held by another -> wait', !S.gate({ now: day, skyStatus: 'done', writeLock: { by: 'dream', ts: new Date(day - 60e3).toISOString() }, state: st }).act, null);
ok('gate: stale write.lock ignored', S.gate({ now: day, skyStatus: 'done', writeLock: { by: 'dream', ts: new Date(day - 4 * 3600e3).toISOString() }, state: st }).act, null);
ok('gate: own write.lock ignored', S.gate({ now: day, skyStatus: 'done', writeLock: { by: 'sp1', ts: new Date(day).toISOString() }, state: st }).act, null);
ok('gate: sky expired -> act', S.gate({ now: day, skyStatus: 'expired', writeLock: null, state: st }).act, null);
ok('gate: finished -> no act', !S.gate({ now: day, skyStatus: 'done', writeLock: null, state: { phase: 'fail' } }).act, null);
ok('gate: after expiry -> expired', S.gate({ now: Date.parse('2026-12-02T00:00:00Z'), skyStatus: 'done', writeLock: null, state: st }).why === 'expired', null);
// exact sign-flip test
ok('signFlip: 6 all negative -> 1/64', Math.abs(S.signFlipP([-1, -1, -1, -1, -1, -1]) - 1 / 64) < 1e-12, S.signFlipP([-1, -1, -1, -1, -1, -1]));
ok('signFlip: mixed -> large', S.signFlipP([-1, 1, -1, 1, -1, 1]) > 0.3, S.signFlipP([-1, 1, -1, 1, -1, 1]));
// verdict
const m = (q, harmed, extra = {}) => ({ q, harmed, hostileQ: q, survivalQ: q, deaths: 1, traps: 0, stuckMs: 0, aliveMs: 600e3, patchOk: true, ...extra });
const evals = (cRate, pRate, cExtra = {}) => S.CFG.EVAL_SEEDS.flatMap((s) => [{ kind: 'eval', status: 'ok', seed: s, arm: 'parent', m: m(20, Math.round(20 * pRate)) }, { kind: 'eval', status: 'ok', seed: s, arm: 'candidate', m: m(20, Math.round(20 * cRate), cExtra) }]);
ok('verdict: clear improvement -> PASS', S.verdictOf(evals(0.2, 0.6)).verdict === 'PASS', S.verdictOf(evals(0.2, 0.6)).gates);
ok('verdict: no difference -> FAIL', S.verdictOf(evals(0.6, 0.6)).verdict === 'FAIL', null);
ok('verdict: better harm but more deaths -> FAIL', S.verdictOf(evals(0.2, 0.6, { deaths: 3 })).verdict === 'FAIL', S.verdictOf(evals(0.2, 0.6, { deaths: 3 })).gates);
ok('verdict: low authority -> FAIL', S.verdictOf(evals(0.2, 0.6, { hostileQ: 40 })).verdict === 'FAIL', null);
ok('verdict: adapter not verified -> FAIL', S.verdictOf(evals(0.2, 0.6, { patchOk: false })).verdict === 'FAIL', null);
ok('verdict: too few questions -> INSUFFICIENT', S.verdictOf(S.CFG.EVAL_SEEDS.flatMap((s) => [{ kind: 'eval', status: 'ok', seed: s, arm: 'parent', m: m(3, 2) }, { kind: 'eval', status: 'ok', seed: s, arm: 'candidate', m: m(3, 0) }])).verdict === 'INSUFFICIENT', null);
ok('verdict: failed episodes never count', S.verdictOf(evals(0.2, 0.6).map((e) => (e.arm === 'candidate' && e.seed > '1128305' ? { ...e, status: 'failed' } : e))).validPairs === 5, null);

(async () => {
  const st2 = { phase: 'prepare', prepTries: 1, prepRetryAt: new Date(Date.now() + 60e3).toISOString() };
  const r = await S.step(st2);
  ok('prepare backoff (async): retry time in the future -> WAIT, tries stay 1, phase stays prepare', /^WAIT /.test(r) && st2.prepTries === 1 && st2.phase === 'prepare', { r, st2 });
  ok('PREP_BACKOFF_MS is 5 min', S.CFG.PREP_BACKOFF_MS === 5 * 60e3, S.CFG.PREP_BACKOFF_MS);
  console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
})();
