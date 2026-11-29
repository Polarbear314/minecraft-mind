// SP5 job files (deterministic; written once). PROTOCOL-SP5.md. Same generator logic as sp4/jobs_s2.js.
//   node jobs_s5.js probe     forced-action probes in the fresh wall layout UG (engineering control; never scored/trained)
//   node jobs_s5.js collect   NEW experience: S2 acting (samples its rot read-out) + 30 % logged uniform exploration (unchanged recipe), TB/TC
//   node jobs_s5.js eval      new-skill test (UF pillars / UG walls, 48 clusters) + retention test (QC open / QD pillars, 48): S3 vs S2
const fs = require('fs');
const path = require('path');
const { CFG, rng, obstacleCells } = require('./sp5env');

const JOBS = process.env.SP5_JOBS || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp5/jobs'; const PORT = 3014;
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
  const r = rng(9191); const cs = cellsOf('UG'); const st = [0, 1].map((i) => ({ ...sc(r, `pu${i}`, 'UG', cs), bearing: i * 135 }));
  for (const a of CFG.ACTIONS) write(`probe-UG-${a.replace('+', 'p').replace('-', 'm')}`, { kind: 'probe', world: 'flat', forced: a, verifyServerPos: true, episodes: st.map((s) => ({ ...s, id: `${s.id}-${a}` })) });
} else if (cmd === 'collect') {
  const r = rng(7272); const cs = { TB: cellsOf('TB'), TC: cellsOf('TC') };
  const eps = Array.from({ length: 160 }, (_, i) => { const L = i % 2 ? 'TC' : 'TB'; return sc(r, `m${String(i).padStart(3, '0')}`, L, cs[L]); });
  for (let k = 0; k < 4; k++) write(`collect-${k}`, { kind: 'collect', world: 'flat', arm: 'S2-collect', policy: { qwen: { port: PORT, view: 'survivala', sample: true, scoring: 'rot' }, eps: 0.3, seed: 7272 + k }, episodes: eps.slice(k * 40, k * 40 + 40) });
} else if (cmd === 'eval') {
  blocks('newT', testSet(8181, 'u', ['UF', 'UG'], 48), 8181);   // 48 base clusters, 96 scenarios, 12 blocks x 2 arms
  blocks('oldT', testSet(8282, 'c', ['QC', 'QD'], 48), 8282);   // 48 base clusters, 96 scenarios
} else console.log('usage: node jobs_s5.js probe|collect|eval');
