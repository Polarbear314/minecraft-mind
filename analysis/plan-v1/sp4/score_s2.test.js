// Fixtures for the Stage 2 score (synthetic only). node score_s2.test.js
const { scoreAll, DELTA } = require('./score_s2');
let fails = 0; const check = (n, ok, i = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : '  ' + i}`); if (!ok) fails++; };
const ep = (id, arm, L, dmg, act = '+x', moved = 2, died = false) => ({ id: `${id}-${arm}`, arm, layout: L, damage: dmg, died, steps: Array.from({ length: 20 }, () => ({ act, moved, raw: { zombie: [1, 0, 1] } })) });
function make(fNew, fOld) { const e = []; for (let i = 0; i < 32; i++) for (const t of ['', 'r']) { const L = i % 2 ? 'TE' : 'TD'; const id = `k${L}${i}${t}`; const [a, b] = fNew(i); e.push(ep(id, 'trained', L, a), ep(id, 'init', L, b)); }
  for (let i = 0; i < 48; i++) for (const t of ['', 'r']) { const L = i % 2 ? 'QB' : 'QA'; const id = `q${L}${i}${t}`; const [a, b] = fOld(i); e.push(ep(id, 'trained', L, a), ep(id, 'init', L, b)); } return e; }
let v = scoreAll(make(() => [2, 6], (i) => [3 + (i % 3) * 0.2 - 0.2, 3]));
check('new learned + retained -> PASS', v.stage2 === 'PASS' && v.newSkill.verdict === 'LEARNED' && v.retention.verdict === 'RETAINED', JSON.stringify({ n: v.newSkill.verdict, r: v.retention.verdict, U: v.retention.upper95 }));
v = scoreAll(make(() => [2, 6], () => [6, 3]));
check('old skill clearly worse -> NOT RETAINED', v.retention.verdict === 'NOT RETAINED' && v.stage2 === 'FAIL');
v = scoreAll(make(() => [2, 6], (i) => [3 + (i % 2 ? 8.3 : -7.7), 3]));
check('noisy old skill -> INCONCLUSIVE (p>.05 is not retention)', v.retention.verdict === 'INCONCLUSIVE', JSON.stringify({ U: v.retention.upper95, m: v.retention.meanDiff }));
v = scoreAll(make(() => [6, 6], () => [3, 3]));
check('no new-skill gain -> NOT LEARNED', v.newSkill.verdict === 'NOT LEARNED' && v.stage2 === 'FAIL');
check('matrix has S1/S2 x old/new', v.matrix.S1.old === 3 && v.matrix.S2.new === 6 && DELTA === 1.5);
console.log(`${fails} failed`); process.exit(fails ? 1 : 0);
