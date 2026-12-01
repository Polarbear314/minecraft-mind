// Fixtures for the frozen gate (synthetic rows).   node gate_wss.test.js
const W = require('./gate_wss');
let fail = 0; const ok = (n, c, g) => { if (c) console.log(`PASS ${n}`); else { fail += 1; console.log(`FAIL ${n}: ${JSON.stringify(g)}`); } };
const row = (ep, key, pd, harm) => ({ ep: String(ep), key, p0: { 'dig in': pd, stay: 1 - pd }, harm });
// IPW: policy picks dig in more where harm is low anyway (confounded); IPW recovers the per-state contrast.
{ const rows = []; for (let i = 0; i < 100; i++) { const safe = i % 2 === 0; const pd = safe ? 0.8 : 0.2; const k = (i % 10) < (safe ? 8 : 2) ? 'dig in' : 'stay'; rows.push(row(i % 10, k, pd, safe ? (k === 'dig in' ? 0 : 1) : (k === 'dig in' ? 4 : 5))); }
  const c = W.ipwContrast(rows); ok('ipw: true effect -1 recovered (naive is biased)', Math.abs(c.diff - -1) < 0.15, c); }
// Gate: NOT NEEDED when a0 already prefers dig in
{ const dev = Array.from({ length: 20 }, (_, i) => row(i % 4, 'dig in', 0.9, 0)); const g = W.gate([], dev, { starts: 0, sealed: 0 }); ok('gate: a0 already digs in -> NOT NEEDED', g.verdict === 'NOT NEEDED', g.need); }
// Gate: GO with strong, supported, efficacious, dev-agreeing contrast
{ const mk = (n, e0) => Array.from({ length: n }, (_, i) => row(e0 + (i % 10), i % 3 === 0 ? 'dig in' : 'stay', 0.3, i % 3 === 0 ? 0 : 3 + (i % 2)));
  const g = W.gate(mk(150, 0), mk(30, 100), { starts: 40, sealed: 30 }); ok('gate: strong signal -> GO', g.verdict === 'GO', { v: g.verdict, s: g.signal, sup: g.support, d: g.devSign }); }
// Gate: NO-GO when the contrast is null
{ const mk = (n, e0) => Array.from({ length: n }, (_, i) => row(e0 + (i % 10), i % 3 === 0 ? 'dig in' : 'stay', 0.3, i % 4));
  const g = W.gate(mk(150, 0), mk(30, 100), { starts: 40, sealed: 30 }); ok('gate: no signal -> NO-GO', g.verdict === 'NO-GO' && !g.signal.pass, g.signal); }
// Gate: NO-GO when the option rarely seals (efficacy)
{ const mk = (n, e0) => Array.from({ length: n }, (_, i) => row(e0 + (i % 10), i % 3 === 0 ? 'dig in' : 'stay', 0.3, i % 3 === 0 ? 0 : 3));
  const g = W.gate(mk(150, 0), mk(30, 100), { starts: 40, sealed: 5 }); ok('gate: efficacy 12% -> NO-GO', g.verdict === 'NO-GO' && !g.efficacy.pass, g.efficacy); }
// Gate: NO-GO with too few episodes (support)
{ const mk = (n, e0) => Array.from({ length: n }, (_, i) => row(e0 + (i % 3), i % 3 === 0 ? 'dig in' : 'stay', 0.3, i % 3 === 0 ? 0 : 3));
  const g = W.gate(mk(150, 0), mk(30, 100), { starts: 40, sealed: 30 }); ok('gate: 3 episodes -> NO-GO (support)', g.verdict === 'NO-GO' && !g.support.pass, g.support); }
console.log(fail ? `\n${fail} FAILED` : '\nALL PASS'); process.exit(fail ? 1 : 0);
