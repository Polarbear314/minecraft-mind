// Fixtures for gate_mdl.js (pure functions).   node gate_mdl.test.js
const g = require('./gate_mdl');
let fail = 0; const ok = (n, c, x) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(x)}`); } };
const sit = 'It is night. Health 20/20. Hostile: zombie 5 blocks away. I carry nothing. Hostile where: zombie 5 blocks to the east, skeleton 9 blocks to the north.';
ok('threatOf nearest', JSON.stringify(g.threatOf(sit)) === JSON.stringify({ d: 5, bearing: 'east' }), g.threatOf(sit));
ok('state T when hostile <= 8', g.stateOf(sit, 6000) === 'T', null);
ok('state N at night without threat', g.stateOf('It is night. Hostile where: zombie 12 blocks to the west.', 14000) === 'N', null);
ok('state D by day without threat', g.stateOf('It is day.', 6000) === 'D', null);
ok('walk west from an east zombie = away', g.classOf('walk west', 'T', sit) === 'walk away', null);
ok('walk east toward', g.classOf('walk east', 'T', sit) === 'walk toward', null);
ok('walk north side', g.classOf('walk north', 'T', sit) === 'walk side', null);
ok('walk in N = walk', g.classOf('walk north', 'N', sit) === 'walk', null);
ok('side dig/place grouped', g.classOf('dig left', 'T', sit) === 'dig side' && g.classOf('place ahead', 'N', sit) === 'place side', null);
ok('right here threat', g.threatOf('Hostile where: zombie 0 blocks right here.').bearing === 'here', null);
// critic + target: 12 'walk away' rows (harm 0) vs 12 'walk toward' (harm 10) in T; target moves mass toward away.
const keys = ['walk north', 'walk south', 'walk east', 'walk west', 'stay', 'nothing'];
const probs = Object.fromEntries(keys.map((k) => [k, 1 / 6]));
const row = (key, harm, ep) => ({ ep, s: 'T', key, cls: g.classOf(key, 'T', sit), p0: probs, harm, q: { situation: sit, keys, probs } });
const rows = []; for (let i = 0; i < 12; i++) { rows.push(row('walk west', 0, `e${i % 6}`)); rows.push(row('walk east', 10, `e${i % 6}`)); }
const C = g.critic(rows);
ok('critic Q away < toward', C.Q['T|walk away'] < C.Q['T|walk toward'], C.Q);
const t = g.targetOf(rows[0], C);
ok('target raises walk west over walk east', t[3] > 1 / 6 && t[2] < 1 / 6, t);
const op = g.offPolicy(rows, C);
ok('off-policy value under target < logged', op.diff < 0, op);
ok('passivity shift computed (stay/nothing at base Q)', typeof g.passiveShift(rows, C) === 'number', null);
const v = g.gate(rows, rows);
ok('gate fields + verdict', ['GO', 'NO-GO', 'NOT NEEDED'].includes(v.verdict) && v.support && v.signal && v.passivity, v.verdict);
console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
