// Fixture tests of the SP2 one-score rule (synthetic episodes; no game). node score.test.js
const { verdictOf, signFlipP } = require('./score');
let fail = 0; const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail++; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const step = (moved = 1, act = '+x') => ({ moved, act, raw: { zombie: [1, 0, 1] } });
const ep = (id, arm, damage, o = {}) => ({ id: `${id}-${arm}`, arm, layout: o.layout || 'A', bearing: 0, damage, died: !!o.died, moved: 10, steps: Array.from({ length: 20 }, () => step(o.moved ?? 1, o.act || '+x')) });
const set = (n, dT, dI, oT = {}) => Array.from({ length: n }, (_, i) => [ep(`s${i}`, 'trained', typeof dT === 'function' ? dT(i) : dT, oT), ep(`s${i}`, 'init', typeof dI === 'function' ? dI(i) : dI)]).flat();
ok('clear improvement -> PASS', verdictOf(set(40, 1, 6)).verdict === 'PASS', verdictOf(set(40, 1, 6)).gates);
ok('no difference -> FAIL', verdictOf(set(40, 3, 3)).verdict === 'FAIL', null);
ok('worse -> FAIL', verdictOf(set(40, 6, 1)).verdict === 'FAIL', null);
ok('29 pairs -> INCONCLUSIVE', verdictOf(set(29, 1, 6)).verdict === 'INCONCLUSIVE', null);
ok('better damage but standing still -> FAIL (still guard)', verdictOf(set(40, 1, 6, { moved: 0 })).verdict === 'FAIL', verdictOf(set(40, 1, 6, { moved: 0 })).gates);
ok('better damage but more deaths -> FAIL', verdictOf(set(40, 1, 6, { died: true })).verdict === 'FAIL', null);
ok('incomplete episode -> pair invalid', verdictOf([...set(30, 1, 6), { ...ep('x', 'trained', 0), steps: [step()] }, ep('x', 'init', 9)]).validPairs === 30, null);
ok('sign-flip: all 10 negative -> ~1/1024', Math.abs(signFlipP(Array(10).fill(-1)) - 1 / 1024) < 0.001, signFlipP(Array(10).fill(-1)));
ok('sign-flip: symmetric -> large', signFlipP([-1, 1, -1, 1, -2, 2]) > 0.4, null);
ok('mixed noisy small effect -> FAIL', verdictOf(set(40, (i) => (i % 2 ? 4 : 2), (i) => (i % 3 ? 3 : 3.2))).verdict === 'FAIL', null);
console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
