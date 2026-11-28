// Regression test for the SP3 18:01Z defect: the per-step decision must use Qwen's answer for Qwen jobs (not the
// zero-cost fallback), the frequency draw only for control jobs, and the critic only for weight jobs. node decide.test.js
const path = require('path');
const env = require(path.join(__dirname, '..', 'sp2', 'sp2env'));
let fails = 0; const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : '  ' + info}`); if (!ok) fails++; };
const raw = { pos: [0, -60, 0], zombie: [3, -60, 0], dist: 3, health: 20, blocked: [0, 0, 0, 0] };
const o = { raw, obs: [3 / 8, 0, 3 / 8, 1, 0, 0, 0, 0] };
let lastBody = null;
global.fetch = async (url, opt) => { lastBody = JSON.parse(opt.body); return { json: async () => ({ probs: [0.05, 0.05, 0.8, 0.05, 0.05], ms: 1, patch: 'x' }) }; };
(async () => {
  check('decide is exported', typeof env.decide === 'function');
  if (typeof env.decide !== 'function') { console.log(`${fails} failed`); process.exit(1); }
  const q = { kind: 'eval', policy: { qwen: { port: 1, view: 'survivala', sample: false, scoring: 'rot' }, eps: 0, seed: 1 } };
  let c = await env.decide(q, { id: 's1-trained' }, o, null, env.rng(1));
  check('qwen job uses Qwen argmax (-x)', c.a === 2 && c.qprobs && !c.costs, JSON.stringify(c));
  check('scoring flag reaches the service', lastBody && lastBody.scoring === 'rot');
  const f = { kind: 'eval', policy: { qwen: { port: 1, view: 'survivala', sample: false, scoring: 'rot' }, freq: [0, 0, 0, 0, 1], freqSeed: 909, eps: 0, seed: 1 } };
  c = await env.decide(f, { id: 's1-ctrl' }, o, null, env.rng(1));
  check('control job uses the frequency draw', c.a === 4 && c.controlFreq === true, JSON.stringify(c));
  const ctrlSeq = async (id) => { const ep = { id }; const out = []; for (let i = 0; i < 10; i++) out.push((await env.decide({ ...f, policy: { ...f.policy, freq: [0.2, 0.2, 0.2, 0.2, 0.2] } }, ep, o, null, env.rng(1))).a); return out.join(''); };
  check('control draw seeded per scenario (same id -> same sequence)', (await ctrlSeq('s7-ctrl')) === (await ctrlSeq('s7-ctrl')));
  const W = { layers: [{ W: [Array(13).fill(0)], b: [0] }] }; W.layers[0].W[0][8] = 1; // stay costs 1, others 0
  c = await env.decide({ kind: 'eval', policy: { weights: 'w', eps: 0, seed: 1 } }, { id: 's1' }, o, W, env.rng(1));
  check('weight job uses the critic', c.a !== 0 && Array.isArray(c.costs), JSON.stringify(c));
  c = await env.decide({ kind: 'probe', forced: '+z', policy: null }, { id: 'p' }, o, null, env.rng(1));
  check('forced job uses the forced act', c.a === 3);
  console.log(`${fails} failed`); process.exit(fails ? 1 : 0);
})();
