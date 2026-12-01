// SDC job files (deterministic; written once, never overwritten).  Same generator shape as survival-cumulative/jobs_sc.js.
//   node jobs_sdc.js probe     DEV layout LC: forced-act probe (5 acts x 4 starts) + uniform-random moves (no model, 16 eps).
//                              Physical/engineering diagnostics only: forced/random acts are NOT policy decisions, never trained or scored.
//   node jobs_sdc.js devplay   S1 greedy on DEV layout LC (need check: does S1 already avoid lava?) - development only
//   node jobs_sdc.js collect   NEW experience: S1 acting (samples its rot read-out) + 30 % logged uniform exploration, LA/LB, 160 eps
//   node jobs_sdc.js eval      new-skill test (LT/LU, 48 clusters) + retention test (QG open / QH pillars, 48): candidate vs S1
const fs = require('fs');
const path = require('path');
const { CFG, rng, obstacleCells, lavaCells, LV, OB } = require('./sdcenv');

const JOBS = process.env.SDC_JOBS || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sdc/jobs'; const PORT = 3018;
const write = (name, job) => { fs.mkdirSync(JOBS, { recursive: true }); const f = path.join(JOBS, `${name}.json`); if (fs.existsSync(f)) { console.log(`exists (kept): ${name}`); return; } fs.writeFileSync(f, JSON.stringify(job, null, 1)); console.log(`wrote ${name} (${job.episodes.length})`); };
const cellsOf = (L) => new Set((LV(L) ? lavaCells(L) : OB(L) ? obstacleCells(L) : []).map(([x, z]) => `${x},${z}`));
function sc(r, id, L, cells) {
  const [cx, cz] = CFG.CENTER[L]; const half = 18; let sx; let sz; let k = 0;
  do { sx = cx + Math.floor((r() * 2 - 1) * half); sz = cz + Math.floor((r() * 2 - 1) * half); k += 1; } while (cells.has(`${sx},${sz}`) && k < 100);
  return { id, layout: L, start: [sx, sz], bearing: Math.round(r() * 360), dist: Math.round((3.5 + r() * 3.5) * 10) / 10 };
}
function testSet(seed, prefix, layouts, nBase) {
  const r = rng(seed); const out = []; const cs = Object.fromEntries(layouts.map((L) => [L, cellsOf(L)]));
  for (let i = 0; i < nBase; i++) { const L = layouts[i % layouts.length]; const s = sc(r, `${prefix}${L}${i}`, L, cs[L]); out.push(s); out.push({ ...sc(r, `${prefix}${L}${i}r`, L, cs[L]), bearing: (s.bearing + 180) % 360 }); }
  return out;
}
const qpol = (sample, eps, seed) => ({ qwen: { port: PORT, view: 'survivala', sample, scoring: 'rot' }, eps, seed });
function blocks(prefix, scen, seed) {
  const nb = scen.length / 8;
  for (let k = 0; k < nb; k++) {
    const block = scen.filter((_, i) => i % nb === k);
    (k % 2 === 0 ? ['init', 'trained'] : ['trained', 'init']).forEach((arm, j) => write(`${prefix}-${String(k).padStart(2, '0')}${j}-${arm}`,
      { kind: 'eval', world: 'flat', arm, policy: qpol(false, 0, seed), episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) }));
  }
}
const cmd = process.argv[2];
if (cmd === 'probe') {
  const r = rng(8383); const cs = cellsOf('LC'); const st = [0, 1, 2, 3].map((i) => ({ ...sc(r, `pl${i}`, 'LC', cs), bearing: i * 90 + 45 }));
  for (const a of CFG.ACTIONS) write(`probe-LC-${a.replace('+', 'p').replace('-', 'm')}`, { kind: 'probe', world: 'flat', forced: a, verifyServerPos: true, episodes: st.map((s) => ({ ...s, id: `${s.id}-${a}` })) });
  write('probe-LC-random', { kind: 'probe', world: 'flat', arm: 'uniform-random', policy: { weights: null, eps: 1, seed: 8384 }, episodes: Array.from({ length: 16 }, (_, i) => sc(r, `pr${String(i).padStart(2, '0')}`, 'LC', cs)) });
} else if (cmd === 'devplay') {
  const r = rng(8484); const cs = cellsOf('LC');
  write('devplay-LC-S1', { kind: 'dev', world: 'flat', arm: 'S1-dev', policy: qpol(false, 0, 8484), episodes: Array.from({ length: 16 }, (_, i) => sc(r, `d${String(i).padStart(2, '0')}`, 'LC', cs)) });
} else if (cmd === 'collect') {
  const r = rng(8181); const cs = { LA: cellsOf('LA'), LB: cellsOf('LB') };
  const eps = Array.from({ length: 160 }, (_, i) => { const L = i % 2 ? 'LB' : 'LA'; return sc(r, `l${String(i).padStart(3, '0')}`, L, cs[L]); });
  for (let k = 0; k < 4; k++) write(`collect-${k}`, { kind: 'collect', world: 'flat', arm: 'S1-collect', policy: qpol(true, 0.3, 8181 + k), episodes: eps.slice(k * 40, k * 40 + 40) });
} else if (cmd === 'eval') {
  blocks('newT', testSet(9191, 'h', ['LT', 'LU'], 48), 9191);
  blocks('oldT', testSet(9595, 'k', ['QG', 'QH'], 48), 9595);
} else console.log('usage: node jobs_sdc.js probe|devplay|collect|eval');
module.exports = { sc, cellsOf, testSet };
