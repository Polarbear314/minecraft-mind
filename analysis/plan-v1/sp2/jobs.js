// SP2 job files (deterministic from seeds; written once, never edited after use).
//   node jobs.js probe     Stage A forced-action controllability probes (engineering controls, never training data)
//   node jobs.js collect   Stage B training collection (uniform-random behaviour, probabilities logged)
//   node jobs.js eval      Stage C untouched matched evaluation (trained vs identical initial weights, ABBA blocks)
const fs = require('fs');
const path = require('path');
const { CFG, rng, obstacleCells } = require('./sp2env');

const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp2';
const JOBS = path.join(HOME, 'jobs');
const W = path.join(HOME, 'weights');
const cells = new Set(obstacleCells().map(([x, z]) => `${x},${z}`));
const write = (name, job) => { fs.mkdirSync(JOBS, { recursive: true }); const f = path.join(JOBS, `${name}.json`); if (fs.existsSync(f)) { console.log(`exists (kept): ${f}`); return; } fs.writeFileSync(f, JSON.stringify(job, null, 1)); console.log(`wrote ${f} (${job.episodes.length} episodes)`); };

function scenario(r, id, layout, bearing = null) {
  const [cx, cz] = CFG.CENTER[layout]; const half = layout === 'A' ? 15 : 18;
  let sx; let sz; let k = 0;
  do { sx = cx + Math.floor((r() * 2 - 1) * half); sz = cz + Math.floor((r() * 2 - 1) * half); k += 1; } while (layout === 'B' && cells.has(`${sx},${sz}`) && k < 100);
  return { id, layout, start: [sx, sz], bearing: bearing == null ? Math.round(r() * 360) : bearing, dist: Math.round((3.5 + r() * 3.5) * 10) / 10 };
}

const cmd = process.argv[2];
if (cmd === 'probe') {
  // Matched states: same start, same zombie bearing/distance; every action held for the whole episode; 2 repeats.
  const eps = [];
  for (const L of ['A']) for (const b of [0, 90, 180, 270]) for (let rep = 0; rep < 2; rep++) eps.push({ layout: L, start: [CFG.CENTER[L][0], CFG.CENTER[L][1]], bearing: b, dist: 5, rep });
  for (const a of CFG.ACTIONS) write(`probe-A-${a.replace('+', 'p').replace('-', 'm')}`, { kind: 'probe', forced: a, verifyServerPos: true, episodes: eps.map((e) => ({ ...e, id: `probeA-${e.bearing}-${e.rep}-${a}` })) });
  // Layout B: two fixed starts in the pillar field, zombie at two bearings, every action once.
  const r = rng(7); const bE = [scenario(r, 'b1', 'B', 0), scenario(r, 'b2', 'B', 135)];
  for (const a of CFG.ACTIONS) write(`probe-B-${a.replace('+', 'p').replace('-', 'm')}`, { kind: 'probe', forced: a, verifyServerPos: true, episodes: bE.map((e) => ({ ...e, id: `probeB-${e.id}-${a}` })) });
} else if (cmd === 'collect') {
  const r = rng(101); const n = Number(process.argv[3] || 160);
  const eps = Array.from({ length: n }, (_, i) => scenario(r, `c${String(i).padStart(3, '0')}`, i % 2 ? 'B' : 'A'));
  write('collect-1', { kind: 'collect', policy: { weights: path.join(W, 'init.json'), eps: 1.0, seed: 101 }, episodes: eps });
} else if (cmd === 'eval') {
  // 40 untouched scenarios (seed 303, disjoint from training seed 101): 20 per layout; every bearing appears with its
  // 180-degree rotation (mirror check for fixed-direction memorisation). 4 blocks of 10; ABBA arm order across blocks.
  const r = rng(303); const sc = [];
  for (const L of ['A', 'B']) for (let i = 0; i < 10; i++) { const s = scenario(r, `e${L}${i}`, L); sc.push(s); sc.push({ ...scenario(r, `e${L}${i}r`, L), bearing: (s.bearing + 180) % 360 }); }
  const order = [0, 1, 2, 3].map((k) => sc.filter((_, i) => i % 4 === k));
  order.forEach((block, k) => {
    const arms = k % 2 === 0 ? ['init', 'trained'] : ['trained', 'init'];
    arms.forEach((arm, j) => write(`eval-${k}${j}-${arm}`, { kind: 'eval', arm, policy: { weights: path.join(W, `${arm}.json`), eps: 0, seed: 303 }, episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) }));
  });
} else console.log('usage: node jobs.js probe|collect|eval');
