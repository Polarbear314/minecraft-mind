// SP4 fixture tests: decision seam (no critic/hand fallback may overwrite the learned policy), natural-terrain reset
// heights, cluster scoring (twins are not independent), one-score refusal. node sp4.test.js
const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process');
const env = require('./sp4env'); const { scoreAll, cluster } = require('./score_sp4');
let fails = 0; const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : '  ' + info}`); if (!ok) fails++; };
const raw = { pos: [0, 70, 0], zombie: [3, 70, 0], dist: 3, health: 20, blocked: [1, 0, 0, 0] };
const o = { raw, obs: [3 / 8, 0, 3 / 8, 1, 1, 0, 0, 0] };
let lastBody = null;
global.fetch = async (url, opt) => { lastBody = JSON.parse(opt.body); return { json: async () => ({ probs: [0.05, 0.05, 0.8, 0.05, 0.05], ms: 1, patch: 'S1' }) }; };
(async () => {
  const q = { kind: 'eval', policy: { qwen: { port: 1, view: 'survivala', sample: false, scoring: 'rot' }, eps: 0, seed: 1 } };
  let c = await env.decide(q, { id: 'oN1-trained' }, o, null, env.rng(1));
  check('qwen job uses Qwen argmax, no critic costs', c.a === 2 && c.qprobs && !c.costs);
  check('rot read-out flag reaches the service', lastBody.scoring === 'rot');
  check('situation text is the unchanged SP2/SP3 template', /^It is night on flat ground\. A zombie is 3\.0 blocks away: 3\.0 blocks east \(\+x\)/.test(lastBody.situation) && /A block is in the way next to me to the east \(\+x\)\./.test(lastBody.situation));
  c = await env.decide({ ...q, policy: { ...q.policy, freq: [0, 0, 0, 0, 1], freqSeed: 2 } }, { id: 'oN1-ctrl' }, o, null, env.rng(1));
  check('control uses frequency draw', c.a === 4 && c.controlFreq === true && c.greedy === null);
  // reset heights: a natural episode summons/teleports at its own y and zy
  const cmds = []; const rcon = { command: async (x) => { cmds.push(x); return ''; } };
  const src = fs.readFileSync(path.join(__dirname, 'sp4env.js'), 'utf8');
  check('reset uses per-episode y/zy', /const Y = ep\.y != null \? ep\.y : Y0; const ZY = ep\.zy != null \? ep\.zy : Y;/.test(src) && /summon minecraft:zombie \$\{zx\} \$\{ZY\}/.test(src));
  check('obstacle clearing only on obstacle layouts', /if \(CFG\.OBST\[ep\.layout\]\)/.test(src) || (/if \(OB\(ep\.layout\)\)/.test(src) && /const OB = \(L\) => !!\(CFG\.OBST\[L\] \|\| CFG\.WALLS\[L\]\)/.test(src)));
  check('stage-1 layouts unchanged by stage-2 additions (B+RB cells md5)', require('crypto').createHash('md5').update(JSON.stringify(env.obstacleCells('RB'))+JSON.stringify(env.obstacleCells('B'))).digest('hex') === 'cd6e6022eaad52874877f84ef8e6bd52');
  check('sp4env refuses a job for the other world', /if \(job\.world !== WORLD\) throw/.test(src));
  // cluster scoring
  check('cluster id strips arm and twin suffix', cluster('oN12r-ctrl') === 'oN12' && cluster('rRB3-trained') === 'rRB3');
  const ep = (id, arm, layout, dmg) => ({ id: `${id}-${arm}`, arm, layout, damage: dmg, died: false, steps: Array.from({ length: 20 }, () => ({ act: '+x', moved: 2, raw: { zombie: [1, 0, 1] } })) });
  const eps = []; for (let i = 0; i < 24; i++) for (const t of ['', 'r']) { const L = i % 2 ? 'RB' : 'RA'; eps.push(ep(`r${L}${i}${t}`, 'trained', L, 1), ep(`r${L}${i}${t}`, 'init', L, 6), ep(`r${L}${i}${t}`, 'ctrl', L, 4)); }
  let v = scoreAll(eps);
  check('R counts 24 clusters from 48 scenarios', v.R.vsA0.clusters === 24 && v.R.vsA0.pairs === 48);
  check('R replicated on clear fixture', v.R.verdict === 'REPLICATED');
  check('O insufficient with no episodes', v.O.verdict === 'INSUFFICIENT');
  const eps2 = eps.map((e) => (e.arm === 'ctrl' ? { ...e, damage: 1 } : e));
  check('no gain over control -> FAIL', scoreAll(eps2).R.verdict === 'FAIL');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sp4s-')); const ed = path.join(tmp, 'eval'); fs.mkdirSync(ed);
  fs.writeFileSync(path.join(ed, 'a.jsonl'), eps.map((e) => JSON.stringify(e)).join('\n'));
  execFileSync(process.execPath, [path.join(__dirname, 'score_sp4.js'), ed]);
  const out2 = execFileSync(process.execPath, [path.join(__dirname, 'score_sp4.js'), ed]).toString();
  check('second score refused', /already scored once/.test(out2));
  console.log(`${fails} failed`); process.exit(fails ? 1 : 0);
})();
