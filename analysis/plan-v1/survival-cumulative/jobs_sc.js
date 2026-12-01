// SC job files (deterministic; written once, never overwritten).  Same generator shape as sp5/jobs_s5.js.
//   node jobs_sc.js probe     forced-action physical probe, DEV layout FC (engineering control; never trained/scored)
//   node jobs_sc.js devplay   S1 greedy on DEV layout FC (need check: does S1 already avoid fire?) - development only
//   node jobs_sc.js collect   NEW experience: S1 acting (samples its rot read-out) + 30 % logged uniform exploration, FA/FB
//   node jobs_sc.js eval      new-skill test (FT/FU, 48 clusters) + retention test (QE open / QF pillars, 48): S4 vs S1
const fs = require('fs');
const path = require('path');
const { CFG, rng, obstacleCells, fireCells, FL } = require('./scenv');

const JOBS = process.env.SC_JOBS || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sc/jobs'; const PORT = 3018;
const write = (name, job) => { fs.mkdirSync(JOBS, { recursive: true }); const f = path.join(JOBS, `${name}.json`); if (fs.existsSync(f)) { console.log(`exists (kept): ${name}`); return; } fs.writeFileSync(f, JSON.stringify(job, null, 1)); console.log(`wrote ${name} (${job.episodes.length})`); };
function sc(r, id, L, cells) {
  const [cx, cz] = CFG.CENTER[L]; const half = 18; let sx; let sz; let k = 0;
  do { sx = cx + Math.floor((r() * 2 - 1) * half); sz = cz + Math.floor((r() * 2 - 1) * half); k += 1; } while (cells.has(`${sx},${sz}`) && k < 100);
  return { id, layout: L, start: [sx, sz], bearing: Math.round(r() * 360), dist: Math.round((3.5 + r() * 3.5) * 10) / 10 };
}
const cellsOf = (L) => new Set((FL(L) ? fireCells(L) : CFG.OBST[L] || CFG.WALLS[L] ? obstacleCells(L) : []).map(([x, z]) => `${x},${z}`));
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
  const r = rng(6363); const cs = cellsOf('FC'); const st = [0, 1, 2, 3].map((i) => ({ ...sc(r, `pf${i}`, 'FC', cs), bearing: i * 90 + 45 }));
  for (const a of CFG.ACTIONS) write(`probe-FC-${a.replace('+', 'p').replace('-', 'm')}`, { kind: 'probe', world: 'flat', forced: a, verifyServerPos: true, episodes: st.map((s) => ({ ...s, id: `${s.id}-${a}` })) });
} else if (cmd === 'devplay') {
  const r = rng(6464); const cs = cellsOf('FC');
  write('devplay-FC-S1', { kind: 'dev', world: 'flat', arm: 'S1-dev', policy: qpol(false, 0, 6464), episodes: Array.from({ length: 16 }, (_, i) => sc(r, `d${String(i).padStart(2, '0')}`, 'FC', cs)) });
} else if (cmd === 'collect') {
  const r = rng(6161); const cs = { FA: cellsOf('FA'), FB: cellsOf('FB') };
  const eps = Array.from({ length: 160 }, (_, i) => { const L = i % 2 ? 'FB' : 'FA'; return sc(r, `f${String(i).padStart(3, '0')}`, L, cs[L]); });
  for (let k = 0; k < 4; k++) write(`collect-${k}`, { kind: 'collect', world: 'flat', arm: 'S1-collect', policy: qpol(true, 0.3, 6161 + k), episodes: eps.slice(k * 40, k * 40 + 40) });
} else if (cmd === 'eval') {
  blocks('newT', testSet(7171, 'h', ['FT', 'FU'], 48), 7171);   // 48 base clusters, 96 scenarios, 12 blocks x 2 arms
  blocks('oldT', testSet(7575, 'k', ['QE', 'QF'], 48), 7575);   // 48 base clusters, 96 scenarios
} else console.log('usage: node jobs_sc.js probe|devplay|collect|eval');
module.exports = { sc, cellsOf, testSet };
