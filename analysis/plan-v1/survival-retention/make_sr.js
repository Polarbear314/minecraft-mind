// SR (Survival skill + retention): builds the SR runners by ASSERTED substitutions from frozen, completed studies' files (read only):
//   sr_arr.js     <- post-retention/pr_arr.js      (home sandbox/sr-arr, ports 25780/25790/3086, lock sr-arr.lock, lineage-sr.json)
//   sr_ret.js     <- dream-retention/dr_ret.js     (S1's arena harness, rule verbatim; home sandbox/sr-ret, service :3088, arena 25784/25794)
//   sr_sp4env.js  <- dream-retention/dr_sp4env.js
// and copies PR's agent tree (sandbox/pr-arr/code/agent: src + brain-map.json, tree 62b2d427...) into sandbox/sr-arr/code/agent.
// train_sr.py is a hand-edited copy of post-retention/train_pr.py (role scope flipped to Survival); its full diff is train_sr.diff.
//   node make_sr.js
const fs = require('fs'); const path = require('path');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HERE = __dirname; const PR = path.join(HERE, '..', 'post-retention'); const DR = path.join(HERE, '..', 'dream-retention');
const { treeHash } = require('../multicycle/make_agent.js');
function sub(src, pairs, label) {
  let s = src;
  for (const [a, b, n] of pairs) {
    const re = a instanceof RegExp ? a : new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const m = s.match(re); const k = m ? m.length : 0;
    if (n != null ? k !== n : k < 1) throw new Error(`${label}: "${a}" matched ${k} times (expected ${n ?? '>=1'})`);
    s = s.replace(re, () => b);
  }
  return s;
}
// ---- arranged-episode runner (body, arm env, snapshots, dream mode unchanged)
{
  const src = fs.readFileSync(path.join(PR, 'pr_arr.js'), 'utf8');
  let s = sub(src, [
    ['MC_PORT: 25760, RCON_PORT: 25770, CORTEX_PORT: 3082', 'MC_PORT: 25780, RCON_PORT: 25790, CORTEX_PORT: 3086', 1],
    ['lineage-pr.json', 'lineage-sr.json'],
    ['PR-ARR', 'SR-ARR'],
    [/'pr-arr'/g, "'sr-arr'"],
    ['pr-arr setup', 'sr-arr setup'],
    ['pr-arr.lock', 'sr-arr.lock', 1],
    ['[pr-arr]', '[sr-arr]', 1],
    ['pr-arr.log', 'sr-arr.log', 1],
    ['run post-retention/make_pr.js first', 'run survival-retention/make_sr.js first', 1],
  ], 'sr_arr');
  const left = s.split('\n').slice(2).filter((l) => /pr-arr|lineage-pr|25760|25770|3082/.test(l.replace(/\r$/, '').replace(/\/\/.*$/, '')));
  if (left.length) throw new Error(`sr_arr: residual PR references:\n${left.join('\n')}`);
  s = `// SR runner: DERIVED by survival-retention/make_sr.js from post-retention/pr_arr.js (home sandbox/sr-arr, ports 25780/25790/3086,\n// lineage-sr.json; body, arm env, snapshots and dream mode unchanged). PR header follows.\n${s}`;
  fs.writeFileSync(path.join(HERE, 'sr_arr.js'), s);
}
// ---- arena retention harness (S1's own Survival-only arena; rule verbatim: DELTA 1.5 HP, tq95 cluster CI, support 38, deaths guard)
{
  let e = fs.readFileSync(path.join(DR, 'dr_sp4env.js'), 'utf8');
  e = sub(e, [
    ["path.join(M, 'sandbox', 'dr-ret')", "path.join(M, 'sandbox', 'sr-ret')", 1],
    ["MC_PORT: WORLD === 'nat' ? 25743 : 25742, RCON_PORT: WORLD === 'nat' ? 25753 : 25752,", "MC_PORT: WORLD === 'nat' ? 25785 : 25784, RCON_PORT: WORLD === 'nat' ? 25795 : 25794,", 1],
    ['[dr-ret:', '[sr-ret:', 1],
  ], 'sr_sp4env');
  if (e.split('\n').slice(1).some((l) => /dr-ret|2574[23]|2575[23]/.test(l.replace(/\r$/, '').replace(/\/\/.*$/, '')))) throw new Error('sr_sp4env: residual DR references');
  fs.writeFileSync(path.join(HERE, 'sr_sp4env.js'), `// SR arena env: DERIVED by make_sr.js from dream-retention/dr_sp4env.js (home sandbox/sr-ret, ports 25784/25794).\n${e}`);
  let s = fs.readFileSync(path.join(DR, 'dr_ret.js'), 'utf8');
  s = sub(s, [
    ["path.join(M, 'sandbox', 'dr-ret')", "path.join(M, 'sandbox', 'sr-ret')", 1],
    ["'lineage-dr.json'", "'lineage-sr.json'", 1],
    ["'dr-ret.lock'", "'sr-ret.lock'", 1],
    ['const PORT = 3078;', 'const PORT = 3088;', 1],
    ["path.join(__dirname, 'dr_sp4env.js')", "path.join(__dirname, 'sr_sp4env.js')", 1],
    ['`[dr-ret] ${iso()} ${s}`', '`[sr-ret] ${iso()} ${s}`', 1],
    ["'dr-ret.log'", "'sr-ret.log'", 1],
    ["[['server-port', 25742], ['query.port', 25742], ['rcon.port', 25752]]", "[['server-port', 25784], ['query.port', 25784], ['rcon.port', 25794]]", 1],
    ["by: 'dr-ret', note: `DR retention ${which} (sandbox service only)`", "by: 'sr-ret', note: `SR retention ${which} (sandbox service only)`", 1],
    ["path.join(M, 'sandbox', 'dr-arr', 'code', 'logs', 'layers', 'patches', f)", "path.join(M, 'sandbox', 'sr-arr', 'code', 'logs', 'layers', 'patches', f)", 1],
  ], 'sr_ret');
  const left = s.split('\n').slice(1).filter((l) => /dr-ret|dr-arr|lineage-dr|dr_sp4env|3078|2574[23]|2575[23]/.test(l.replace(/\r$/, '').replace(/\/\/.*$/, '')));
  if (left.length) throw new Error(`sr_ret: residual DR references:\n${left.join('\n')}`);
  fs.writeFileSync(path.join(HERE, 'sr_ret.js'), `// SR arena retention: DERIVED by make_sr.js from dream-retention/dr_ret.js (home sandbox/sr-ret, service :3088, arena 25784/25794, SR lineage arms). DR header follows.\n${s}`);
}
// ---- agent copy (PR's tree, = DR's)
{
  const SRC = path.join(M, 'sandbox', 'pr-arr', 'code', 'agent'); const DST = path.join(M, 'sandbox', 'sr-arr', 'code', 'agent');
  const want = JSON.parse(fs.readFileSync(path.join(M, 'sandbox', 'pr-arr', 'manifest.json'), 'utf8')).agentTreeSha;
  if (treeHash(path.join(SRC, 'src')) !== want) throw new Error('PR agent copy does not match its manifest tree');
  const copy = (a, b) => { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { if (e.name === '__pycache__' || e.name === 'node_modules') continue; const s = path.join(a, e.name); const d = path.join(b, e.name); if (e.isDirectory()) copy(s, d); else if (!fs.existsSync(d)) fs.copyFileSync(s, d); } };
  copy(path.join(SRC, 'src'), path.join(DST, 'src')); fs.copyFileSync(path.join(SRC, 'brain-map.json'), path.join(DST, 'brain-map.json'));
  const got = treeHash(path.join(DST, 'src')); if (got !== want) throw new Error(`SR agent tree ${got} != PR ${want}`);
  console.log('agent tree', got.slice(0, 12), '(= PR = DR)');
}
console.log('SR tools written: sr_arr.js, sr_ret.js, sr_sp4env.js');
