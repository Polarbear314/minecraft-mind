// C2 old-skill retention (PROTOCOL.md): S1's ORIGINAL arena interface (SP4 flat world copy, ret_env.js = sp4env.js with HOME moved to
// sandbox/n3d/ret), layouts QA open + QB pillars, new seed 7373, 32 base clusters + 180-degree twins, P (S1, 'init') vs N1 ('trained'),
// greedy rot read-out on :3016, 8 blocks of 8 in ABBA order. Scored once with SP4's own cluster rule (score_sp4.compare) and margin.
//   node retention.js jobs | run | score
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const E = require('./ret_env');
const { compare } = require('../sp4/score_sp4');
const JOBS = path.join(__dirname, 'plans', 'retention'); const OUT = path.join('C:/Users/hrisch/Documents/minecraft-mind/sandbox/n3d', 'retention'); const PORT = 3016;
const DELTA = 1.5; const SUPPORT = 26;
const tq95 = (df) => { const t = { 1: 6.314, 2: 2.92, 3: 2.353, 4: 2.132, 5: 2.015, 10: 1.812, 15: 1.753, 20: 1.725, 25: 1.708, 30: 1.697, 40: 1.684, 60: 1.671, 120: 1.658 }; for (const k of Object.keys(t).map(Number).sort((a, b) => a - b)) if (df <= k) return t[k]; return 1.645; };
const cellsOf = (L) => new Set((E.CFG.OBST[L] || E.CFG.WALLS[L] ? E.obstacleCells(L) : []).map(([x, z]) => `${x},${z}`));
function sc(r, id, L, cells) { const [cx, cz] = E.CFG.CENTER[L]; const half = 18; let sx; let sz; let k = 0; do { sx = cx + Math.floor((r() * 2 - 1) * half); sz = cz + Math.floor((r() * 2 - 1) * half); k += 1; } while (cells.has(`${sx},${sz}`) && k < 100); return { id, layout: L, start: [sx, sz], bearing: Math.round(r() * 360), dist: Math.round((3.5 + r() * 3.5) * 10) / 10 }; }
function testSet(seed, prefix, layouts, nBase) { const r = E.rng(seed); const out = []; const cs = Object.fromEntries(layouts.map((L) => [L, cellsOf(L)])); for (let i = 0; i < nBase; i++) { const L = layouts[i % layouts.length]; const s = sc(r, `${prefix}${L}${i}`, L, cs[L]); out.push(s); out.push({ ...sc(r, `${prefix}${L}${i}r`, L, cs[L]), bearing: (s.bearing + 180) % 360 }); } return out; }
const VIEW = { init: 'survivals1', trained: 'survivaln1' };
function jobs() {
  if (fs.existsSync(JOBS)) { console.log('retention jobs exist (kept)'); return; }
  fs.mkdirSync(JOBS, { recursive: true }); const scen = testSet(7373, 'r', ['QA', 'QB'], 32); const nb = 8;
  for (let k = 0; k < nb; k++) { const block = scen.filter((_, i) => i % nb === k);
    (k % 2 === 0 ? ['init', 'trained'] : ['trained', 'init']).forEach((arm, j) => fs.writeFileSync(path.join(JOBS, `ret-${String(k).padStart(2, '0')}${j}-${arm}.json`),
      JSON.stringify({ kind: 'eval', world: 'flat', arm, policy: { qwen: { port: PORT, view: VIEW[arm], sample: false, scoring: 'rot' }, eps: 0, seed: 7373 }, episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) }, null, 1))); }
  console.log(`wrote ${nb * 2} retention jobs (${scen.length} scenarios per arm)`);
}
function run() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(JOBS).sort()) {
    const out = path.join(OUT, f.replace('.json', '.jsonl')); if (fs.existsSync(out)) continue;
    console.log(new Date().toISOString(), 'run', f);
    execFileSync(process.execPath, [path.join(__dirname, 'ret_env.js'), 'run', path.join(JOBS, f), out], { cwd: __dirname, stdio: ['ignore', 'inherit', 'inherit'], timeout: 3600e3, env: { ...process.env, SP4_WORLD: 'flat' } });
  }
}
function score() {
  const eps = fs.readdirSync(OUT).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(OUT, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const ol = compare(eps, 'trained', 'init', SUPPORT);
  const se = ol.sdCluster != null ? ol.sdCluster / Math.sqrt(ol.clusters) : null; const t = tq95(Math.max(1, ol.clusters - 1));
  const U = ol.meanDiff != null && se != null ? ol.meanDiff + t * se : null; const Lb = ol.meanDiff != null && se != null ? ol.meanDiff - t * se : null;
  const verdict = !ol.support ? 'INCONCLUSIVE (support)' : U < DELTA && ol.guards.deaths ? 'RETAINED' : Lb > DELTA ? 'NOT RETAINED' : 'INCONCLUSIVE';
  return { rule: { DELTA, SUPPORT, unit: 'base+twin cluster' }, verdict, upper95: U, lower95: Lb, ...ol, episodes: eps.length };
}
module.exports = { score, jobs, run };
if (require.main === module) { const c = process.argv[2]; if (c === 'jobs') jobs(); else if (c === 'run') run(); else if (c === 'score') console.log(JSON.stringify(score(), null, 1)); }
