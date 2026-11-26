// CPU tests of skyCheck.js measures and the frozen verdict rule (synthetic ticks; no server, no run).
// node analysis/plan-v1/v117/skyCheck.test.js
const S = require('./skyCheck');

let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };
const t0 = Date.parse('2026-11-28T00:00:00Z');
// One tick every 1.5 s for `min` minutes; pos(k) gives the position; day by default (tod 2000).
function ticks(min, { pos = () => ({ x: 0, y: 40, z: 0 }), sky = () => false, tod = () => 2000, inv = () => 'dirt x1', health = () => 20, from = 0 } = {}) {
  const out = []; const n = Math.round(min * 40);
  for (let k = 0; k < n; k++) out.push({ ts: new Date(t0 + (from + k) * 1500).toISOString(), pos: pos(k), aff: { sky: sky(k) }, tod: tod(k), inv: inv(k), health: health(k), food: 20, action: { type: 'idle', layer: 'survival', learned: 'survival' } });
  return out;
}

let m = S.measureTicks(ticks(21));
ok('21 min still in daylight -> 1 trap, 1 stall, 0.35 alive h', m.traps === 1 && m.stalls === 1 && Math.abs(m.aliveH - 0.35) < 0.002, m);
m = S.measureTicks(ticks(20, { tod: () => 15000 }));
ok('20 min still at night -> no trap, no stall (daylight needed)', m.traps === 0 && m.stalls === 0, m);
m = S.measureTicks(ticks(20, { pos: (k) => ({ x: k * 0.2, y: 40, z: 0 }) }));
ok('walking -> no trap, no stall', m.traps === 0 && m.stalls === 0, m);
m = S.measureTicks(ticks(20, { inv: (k) => `dirt x${1 + Math.floor(k / 100)}` }));
ok('still but inventory changing -> trap yes, stall no', m.traps === 1 && m.stalls === 0, m);
m = S.measureTicks(ticks(14));
ok('14 min still -> no trap (needs 15)', m.traps === 0, m);
m = S.measureTicks(ticks(10, { health: (k) => (k === 199 ? 4 : 20) }));
ok('health 4 -> 20 counted as a death', m.deathsFromHealth === 1, m);
m = S.measureTicks(ticks(6, { sky: (k) => k >= 120, pos: (k) => ({ x: k * 0.2, y: 40, z: 0 }) }));
ok('3 min covered then 3 min under real sky -> one unaided exit', m.unaidedExits === 1 && m.realSkyShare === 0.5, m);

// Verdict rule.
const run = (n, seed, arm, mm, extra = {}) => ({ n, seed, arm, restarts: 0, errors: [], gameTicks: 48000, m: { aliveH: 0.6, deaths: 0, stalls: 0, traps: 0, realSkyShare: 0.1, ticks: 1400, saidCoveredHigherUp: arm === 'on' ? 50 : 0, ...mm }, ...extra });
const all = (on, off) => S.ORDER.map(([s, a], i) => run(i + 1, s, a, a === 'on' ? on : off));
let v = S.verdictOf(all({ deaths: 1 }, { deaths: 1 }));
ok('equal rates -> PASS', v.verdict === 'PASS', v);
v = S.verdictOf(all({ deaths: 2 }, { deaths: 1 }));
ok('on deaths+stalls 2x off -> FAIL', v.verdict === 'FAIL' && v.guards.deathsPlusStalls === false, v.guards);
v = S.verdictOf(all({ traps: 1 }, { traps: 0 }));
ok('on traps > off (off zero) -> FAIL (zero denominator is not a pass)', v.verdict === 'FAIL' && v.guards.traps === false, v.guards);
v = S.verdictOf(all({}, {}));
ok('both arms zero events, full exposure -> PASS (0 <= 0, supported)', v.verdict === 'PASS', v);
v = S.verdictOf(all({ deaths: 1 }, { deaths: 1 }).slice(0, 7));
ok('7 of 8 runs -> INCONCLUSIVE', v.verdict === 'INCONCLUSIVE' && /7 of 8/.test(v.why.join()), v.why);
v = S.verdictOf(all({ aliveH: 0.4 }, {}));
ok('a run with < 30 alive min -> INCONCLUSIVE', v.verdict === 'INCONCLUSIVE', v.why);
const bad = all({}, {}); bad[0].m.saidCoveredHigherUp = 3;
v = S.verdictOf(bad);
ok('off arm shows corrected words -> INCONCLUSIVE (tooling)', v.verdict === 'INCONCLUSIVE' && /tooling/.test(v.why.join()), v.why);
const silent = all({ saidCoveredHigherUp: 0 }, {});
v = S.verdictOf(silent);
ok('on arm never shows corrected words while covered -> INCONCLUSIVE (tooling)', v.verdict === 'INCONCLUSIVE', v.why);
const short = all({}, {}); short[3].gameTicks = 30000;
v = S.verdictOf(short);
ok('a run under 80 % of 2 days -> INCONCLUSIVE', v.verdict === 'INCONCLUSIVE', v.why);
ok('frozen order: 4 seeds, each off and on once, counterbalanced', S.SEEDS.every((s) => S.ORDER.filter(([x]) => x === s).map(([, a]) => a).sort().join() === 'off,on') && S.ORDER.filter(([, a], i) => i % 2 === 0 && a === 'off').length === 2, S.ORDER);

console.log(fail ? `${fail} FAILED` : 'all passed');
process.exit(fail ? 1 : 0);
