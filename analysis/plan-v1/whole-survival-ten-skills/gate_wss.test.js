// Fixtures for the frozen gate (synthetic rows).   node gate_wss.test.js
const W = require('./gate_wss');
let fail = 0; const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const KEYS = ['dig in', 'stay', 'step up'];
const row = (ep, s, key, p, harm) => { const probs = { 'dig in': p[0], stay: p[1], 'step up': p[2] }; return { ep: String(ep), s, key, p0: probs, harm, q: { keys: KEYS, probs } }; };
// world: open (s=0): dig in harm 0, stay harm 4, step up 4; enclosed (s=1): stay 0, step up 5, dig in 0. a0: open .2/.6/.2, enclosed .1/.5/.4
function world(n, e0, nEps = 10, rnd = (() => { let x = 7; return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; }; })(), effect = true) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = i % 2; const p = s ? [0.1, 0.5, 0.4] : [0.2, 0.6, 0.2]; const u = rnd();
    const key = u < p[0] ? 'dig in' : u < p[0] + p[1] ? 'stay' : 'step up';
    const harm = !effect ? (i % 3) : s === 0 ? { 'dig in': 0, stay: 4, 'step up': 4 }[key] : { 'dig in': 0, stay: 0, 'step up': 5 }[key];
    out.push(row(e0 + (i % nEps), s, key, p, harm));
  }
  return out;
}
// critic recovers per-state act values; targets favour dig in when open and stay when enclosed
{ const C = W.critic(world(400, 0)); ok('critic: open dig in < open stay', C.Q['0|dig in'] < C.Q['0|stay'], C.Q); ok('critic: enclosed stay < enclosed step up', C.Q['1|stay'] < C.Q['1|step up'], C.Q);
  const t0 = W.targetOf(row(0, 0, 'stay', [0.2, 0.6, 0.2], 0), C); const t1 = W.targetOf(row(0, 1, 'stay', [0.1, 0.5, 0.4], 0), C);
  ok('target: open -> dig in mass rises above a0 0.2', t0[0] > 0.2, t0); ok('target: enclosed -> step up mass falls below a0 0.4', t1[2] < 0.4, t1); }
// GO: real per-state effect, support, efficacy
{ const g = W.gate(world(400, 0), world(120, 100, 6), { starts: 40, sealed: 30 }); ok('gate: real effect -> GO', g.verdict === 'GO', { v: g.verdict, s: g.signal, sup: g.support, h: g.headroom }); }
// no effect -> targets ~ a0 -> NOT NEEDED (headroom) or NO-GO
{ const g = W.gate(world(400, 0, 10, undefined, false), world(120, 100, 6, undefined, false), { starts: 40, sealed: 30 }); ok('gate: no effect -> not GO', g.verdict !== 'GO', { v: g.verdict, h: g.headroom, s: g.signal.dev }); }
// efficacy fail -> NO-GO
{ const g = W.gate(world(400, 0), world(120, 100, 6), { starts: 40, sealed: 5 }); ok('gate: option rarely seals -> NO-GO', g.verdict === 'NO-GO' && !g.efficacy.pass, g.efficacy); }
// support fail (3 episodes) -> NO-GO
{ const g = W.gate(world(400, 0, 3), world(120, 100, 6), { starts: 40, sealed: 30 }); ok('gate: 3 train episodes -> NO-GO (support)', g.verdict === 'NO-GO' && !g.support.pass, g.support); }
console.log(fail ? `\n${fail} FAILED` : '\nALL PASS'); process.exit(fail ? 1 : 0);
