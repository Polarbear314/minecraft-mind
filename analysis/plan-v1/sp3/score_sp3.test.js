// Fixture tests for the SP3 score/classification (synthetic episodes only). node score_sp3.test.js
const { scoreAll } = require('./score_sp3');
let fails = 0; const check = (n, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}`); if (!ok) fails++; };
const ep = (id, arm, dmg, act = '+x', moved = 2) => ({ id: `${id}-${arm}`, arm, layout: id.includes('B') ? 'B' : 'A', bearing: 0, damage: dmg, died: false, moved: 20 * moved,
  steps: Array.from({ length: 20 }, (_, t) => ({ t, act, moved, raw: { zombie: [1, 0, 1] } })) });
const mk = (fn) => { const e = []; for (let i = 0; i < 40; i++) { const id = `s${i % 2 ? 'B' : 'A'}${i}`; e.push(...fn(id, i)); } return e; };
let v = scoreAll(mk((id) => [ep(id, 'trained', 1), ep(id, 'init', 5), ep(id, 'ctrl', 4)]), 10);
check('situational when primary+secondary+mirror pass', v.classification === 'QWEN LEARNED A SITUATIONAL CHOICE');
v = scoreAll(mk((id) => [ep(id, 'trained', 1), ep(id, 'init', 5), ep(id, 'ctrl', 4)]), 50);
check('mirror-insensitive -> fixed policy', /^FIXED/.test(v.classification));
v = scoreAll(mk((id) => [ep(id, 'trained', 1), ep(id, 'init', 5), ep(id, 'ctrl', 1)]), 10);
check('no gain over freq control -> fixed policy', /^FIXED/.test(v.classification));
v = scoreAll(mk((id, i) => [ep(id, 'trained', i % 2 ? 3 : 2), ep(id, 'init', i % 2 ? 2 : 3), ep(id, 'ctrl', 2)]), 10);
check('no effect', v.classification === 'NO RELIABLE EFFECT');
v = scoreAll(mk((id) => [ep(id, 'trained', 1, 'stay', 0), ep(id, 'init', 5), ep(id, 'ctrl', 4)]), 10);
check('still guard fail is reported, not situational', v.classification === 'SIGNIFICANT HARM REDUCTION BUT A GUARD FAILED' && v.primary.verdict === 'FAIL');
v = scoreAll(mk((id, i) => (i < 10 ? [ep(id, 'trained', 1), ep(id, 'init', 5), ep(id, 'ctrl', 4)] : [])), 10);
check('insufficient support', v.classification === 'INSUFFICIENT SUPPORT');
v = scoreAll(mk((id) => [ep(id, 'trained', 1), ep(id, 'init', 5), ep(id, 'ctrl', 4)]), 10);
check('ctrl never leaks into primary', v.primary.arms.init.meanDamage === 5 && v.secondary.arms.init.meanDamage === 4);
console.log(`${fails} failed`); process.exit(fails ? 1 : 0);
