// Fixtures for wss_score.js (synthetic episode dirs in a temp folder).   node wss_score.test.js
const fs = require('fs'); const path = require('path'); const os = require('os');
const S = require('./wss_score');
let fail = 0; const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wss-score-'));
const t0 = Date.parse('2026-12-01T20:00:00Z');
function ep(id, arm, seed, ticks, { deaths = [], status = 'ok', patch = 'a0' } = {}) {
  const d = path.join(tmp, id); fs.mkdirSync(path.join(d, 'logs'), { recursive: true });
  const ts = (i) => new Date(t0 + i * 1500).toISOString();
  fs.writeFileSync(path.join(d, 'episode.json'), JSON.stringify({ id, arm, seed, status, playStart: ts(0), playEnd: ts(ticks.length), servingStart: { patch }, servingEnd: { patches: { survivala: patch } }, restarts: 0 }));
  fs.writeFileSync(path.join(d, 'logs', 'ticks-2026-12-01.jsonl'), ticks.map((t, i) => JSON.stringify({ ts: ts(i), ...t })).join('\n') + '\n');
  fs.writeFileSync(path.join(d, 'logs', 'deaths-2026-12-01.jsonl'), deaths.map((i) => JSON.stringify({ ts: ts(i) })).join('\n') + (deaths.length ? '\n' : ''));
  return d;
}
const mk = (cat, learned, extra = {}) => ({ type: 'idle', prov: { cat }, ...(learned ? { learned } : {}), ...extra });
const night = (h, act, aff = {}) => ({ tod: 15000, health: h, pos: { x: 0, y: 64, z: 0 }, aff: { enclosed: false, ...aff }, action: act });

// 1. categories: cross-checks
ok('cat: model_argmax with learned', S.category(mk('model_argmax', 'survival')) === 'model_argmax');
ok('cat: model_argmax WITHOUT learned -> unknown', S.category(mk('model_argmax', null)) === 'unknown');
ok('cat: learned with hand category -> unknown', S.category(mk('hand_other', 'survival')) === 'unknown');
ok('cat: held_option (not learned)', S.category(mk('held_option', null)) === 'held_option');
ok('cat: held_option claimed learned -> unknown', S.category(mk('held_option', 'survival')) === 'unknown');
ok('cat: no prov -> unknown', S.category({ type: 'idle' }) === 'unknown');

// 2. measures: authority over ALL ticks (held, hand, unknown in the denominator), night harm and deaths, enclosure, dig-in events
{ const ticks = [
  night(20, mk('model_argmax', 'survival', { type: 'dig', at: 'below', digIn: { event: 'start' } })),
  night(20, mk('held_option', null, { type: 'dig' })),
  night(18, mk('held_option', null, { type: 'place', at: 'above' })),
  night(18, mk('model_argmax', 'survival', { digIn: { event: 'release', reason: 'sealed' } }), { enclosed: true }),
  night(18, mk('hand_emergency', null, { type: 'flee' })),
  night(10, { type: 'idle' }), // unknown (no prov)
  night(20, mk('model_sample', 'survival')), // respawn jump +10 is not harm
  { tod: 6000, health: 5, action: mk('model_argmax', 'gather') }, // day: not night harm
];
  const m = S.episodeMeasures(ep('e1', 'C', '1', ticks, { deaths: [6] }));
  ok('authority = model ticks / all ticks (4/8)', Math.abs(m.authority - 4 / 8) < 1e-9, m.authority);
  ok('held share 2/8', Math.abs(m.heldShare - 2 / 8) < 1e-9, m.heldShare);
  ok('night harm = 2 + 8 (respawn rise ignored, day ignored)', m.nightHarm === 10, m.nightHarm);
  ok('one night death -> nightOutcome = 10 + 20', m.nightDeaths === 1 && m.nightOutcome === 30, m);
  ok('whole-episode outcome counts the day drop too: 10 + 15 (day 20->5) + 20', m.harm === 25 && m.outcome === 45, { h: m.harm, o: m.outcome });
  ok('enclosed night share 1/7', Math.abs(m.nightEnclosedShare - 1 / 7) < 1e-9, m.nightEnclosedShare);
  ok('dig-in starts 1, sealed 1', m.digIn.starts === 1 && m.digIn.sealed === 1, m.digIn);
  ok('unknown share 1/8', Math.abs(m.unknownShare - 1 / 8) < 1e-9, m.unknownShare); }

// 3. sign-flip exact p
ok('signflip: all negative n=6 -> 1/64', Math.abs(S.signFlipP([-1, -2, -3, -1, -2, -1]) - 1 / 64) < 1e-12, S.signFlipP([-1, -2, -3, -1, -2, -1]));
ok('signflip: all zero -> 1', S.signFlipP([0, 0, 0]) === 1);
ok('signflip: symmetric -> about half', S.signFlipP([-1, 1]) === 0.75);

// 4. verdicts on a synthetic plan: C better than H on 5 seeds with >70 % authority -> engineering PASS; D absent -> NOT TRAINED
{ const plan = { name: 'fx', episodes: [] }; const R = path.join(S.RULE && tmp, 'runs-fx');
  // planMeasures reads sandbox/wss/runs/<plan>; emulate by monkeypatching via verdict on measures directly
  const ms = [];
  for (let s = 1; s <= 5; s++) {
    const good = Array.from({ length: 10 }, () => night(20, mk('model_argmax', 'survival'), { enclosed: true }));
    const bad = [...Array.from({ length: 5 }, (_, i) => night(20 - i, mk('model_argmax', 'survival'))), ...Array.from({ length: 5 }, () => night(15, mk('hand_wander_fallback', null)))];
    ms.push(S.episodeMeasures(ep(`c${s}`, 'C', String(s), good)), S.episodeMeasures(ep(`h${s}`, 'H', String(s), bad)));
  }
  const e = S.compare(ms, 'C', 'H');
  ok('compare: 5 pairs, C harm 0 vs H 5 each (20->16 then 16->15) -> mean diff -5, p = 1/32', e.pairs === 5 && e.outcome.meanDiff === -5 && Math.abs(e.outcome.pOneSided - 1 / 32) < 1e-12, e.outcome);
  ok('compare: authority C 1.0, H 0.5', e.authority.C === 1 && e.authority.H === 0.5, e.authority);
  ok('compare: enclosed C 1 vs H 0', e.nightEnclosed.C === 1 && e.nightEnclosed.H === 0, e.nightEnclosed);
  const fails = ms.map((m) => (m.id === 'c1' ? { ...m, status: 'failed' } : m));
  ok('compare: a failed episode drops its pair (never imputed)', S.compare(fails, 'C', 'H').pairs === 4); }

fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `\n${fail} FAILED` : '\nALL PASS'); process.exit(fail ? 1 : 0);
