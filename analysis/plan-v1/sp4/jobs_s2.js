// SP4 Stage 2 job files (deterministic; written once). PROTOCOL-SP4.md Stage 2.
//   node jobs_s2.js probe     forced-action probes in the new wall layout TC (engineering controls, never scored/trained)
//   node jobs_s2.js collect   NEW experience: S1 acting (samples its own rot-readout probabilities) + 30 % logged uniform exploration, TB/TC
//   node jobs_s2.js eval      new-skill test (TD pillars .30 / TE walls) and original-skill retention test (QA open / QB pillars .22): S2 vs S1
const fs = require('fs');
const path = require('path');
const { CFG, rng, obstacleCells } = require('./sp4env');

const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp4';
const JOBS = process.env.SP4_JOBS2 || path.join(HOME, 'jobs2'); const PORT = 3014; // SP4E amendment: output dir override only
const write = (name, job) => { fs.mkdirSync(JOBS, { recursive: true }); const f = path.join(JOBS, `${name}.json`); if (fs.existsSync(f)) { console.log(`exists (kept): ${name}`); return; } fs.writeFileSync(f, JSON.stringify(job, null, 1)); console.log(`wrote ${name} (${job.episodes.length})`); };
function sc(r, id, L, cells) {
  const [cx, cz] = CFG.CENTER[L]; const half = 18; let sx; let sz; let k = 0;
  do { sx = cx + Math.floor((r() * 2 - 1) * half); sz = cz + Math.floor((r() * 2 - 1) * half); k += 1; } while (cells.has(`${sx},${sz}`) && k < 100);
  return { id, layout: L, start: [sx, sz], bearing: Math.round(r() * 360), dist: Math.round((3.5 + r() * 3.5) * 10) / 10 };
}
const cellsOf = (L) => new Set((CFG.OBST[L] || CFG.WALLS[L] ? obstacleCells(L) : []).map(([x, z]) => `${x},${z}`));
function testSet(seed, prefix, layouts, nBase) {
  const r = rng(seed); const out = []; const cs = Object.fromEntries(layouts.map((L) => [L, cellsOf(L)]));
  for (let i = 0; i < nBase; i++) { const L = layouts[i % layouts.length]; const s = sc(r, `${prefix}${L}${i}`, L, cs[L]); out.push(s); out.push({ ...sc(r, `${prefix}${L}${i}r`, L, cs[L]), bearing: (s.bearing + 180) % 360 }); }
  return out;
}
function blocks(prefix, scen, seed) {
  const nb = scen.length / 8;
  for (let k = 0; k < nb; k++) {
    const block = scen.filter((_, i) => i % nb === k);
    (k % 2 === 0 ? ['init', 'trained'] : ['trained', 'init']).forEach((arm, j) => write(`${prefix}-${String(k).padStart(2, '0')}${j}-${arm}`,
      { kind: 'eval', world: 'flat', arm, policy: { qwen: { port: PORT, view: 'survivala', sample: false, scoring: 'rot' }, eps: 0, seed }, episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) }));
  }
}

const cmd = process.argv[2];
if (cmd === 'probe') {
  const r = rng(7171); const cs = cellsOf('TC'); const st = [0, 1].map((i) => ({ ...sc(r, `pt${i}`, 'TC', cs), bearing: i * 135 }));
  for (const a of CFG.ACTIONS) write(`probe-TC-${a.replace('+', 'p').replace('-', 'm')}`, { kind: 'probe', world: 'flat', forced: a, verifyServerPos: true, episodes: st.map((s) => ({ ...s, id: `${s.id}-${a}` })) });
} else if (cmd === 'collect') {
  const r = rng(5151); const cs = { TB: cellsOf('TB'), TC: cellsOf('TC') };
  const eps = Array.from({ length: 160 }, (_, i) => { const L = i % 2 ? 'TC' : 'TB'; return sc(r, `n${String(i).padStart(3, '0')}`, L, cs[L]); });
  for (let k = 0; k < 4; k++) write(`collect-${k}`, { kind: 'collect', world: 'flat', arm: 'S1-collect', policy: { qwen: { port: PORT, view: 'survivala', sample: true, scoring: 'rot' }, eps: 0.3, seed: 5151 + k }, episodes: eps.slice(k * 40, k * 40 + 40) });
} else if (cmd === 'eval') {
  blocks('newT', testSet(6161, 'k', ['TD', 'TE'], 32), 6161);   // 32 base clusters, 64 scenarios
  blocks('oldT', testSet(6262, 'q', ['QA', 'QB'], 48), 6262);   // 48 base clusters, 96 scenarios
} else console.log('usage: node jobs_s2.js probe|collect|eval');
