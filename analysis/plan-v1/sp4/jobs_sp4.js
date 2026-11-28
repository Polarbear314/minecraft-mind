// SP4 Stage 1 job files (deterministic from seeds; written once, never edited after use). PROTOCOL-SP4.md.
//   node jobs_sp4.js probe   motor/observation probes (forced actions, server positions): engineering controls, never scored
//   node jobs_sp4.js eval    R (fresh flat reference: RA open + RB fresh pillars) and O (ordinary natural terrain) x 3 arms
const fs = require('fs');
const path = require('path');
const { CFG, rng, obstacleCells } = require('./sp4env');

const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp4';
const JOBS = path.join(HOME, 'jobs');
const PORT = 3014;
const CONTROL_FREQ = [0, 0.1721, 0.4838, 0.0519, 0.2922]; // frozen from SP3 development validation (S1 train-report controlFreq)
const PERMS = [['init', 'trained', 'ctrl'], ['trained', 'ctrl', 'init'], ['ctrl', 'init', 'trained'], ['init', 'ctrl', 'trained'], ['trained', 'init', 'ctrl'], ['ctrl', 'trained', 'init']];
const write = (name, job) => { fs.mkdirSync(JOBS, { recursive: true }); const f = path.join(JOBS, `${name}.json`); if (fs.existsSync(f)) { console.log(`exists (kept): ${name}`); return; } fs.writeFileSync(f, JSON.stringify(job, null, 1)); console.log(`wrote ${name} (${job.episodes.length})`); };

// ---- natural-terrain eligibility (declared before any policy played here; PROTOCOL-SP4.md section 2)
let H = null;
function heights() { if (!H) H = JSON.parse(fs.readFileSync(path.join(HOME, 'heightmap-nat.json'), 'utf8')).cols; return H; }
const BAD = (name) => name === 'water' || name === 'lava' || /leaves/.test(name);
function walkable(x, z) { const c = heights()[`${x},${z}`]; return c && !BAD(c[1]) ? c[0] + 1 : null; } // feet y, or null
function liquidNear(x, z, r = 3) { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const c = heights()[`${x + i},${z + j}`]; if (!c || c[1] === 'water' || c[1] === 'lava') return true; } return false; }
function natScenario(r, id, bearing = null, counts) {
  for (let k = 0; k < 500; k++) {
    const sx = Math.floor((r() * 2 - 1) * CFG.NAT_HALF); const sz = Math.floor((r() * 2 - 1) * CFG.NAT_HALF);
    const b = bearing == null ? Math.round(r() * 360) : bearing; const dist = Math.round((3.5 + r() * 3.5) * 10) / 10;
    counts.draws += 1;
    const y = walkable(sx, sz); if (y == null || liquidNear(sx, sz)) continue;
    const th = (b * Math.PI) / 180; const zxc = Math.floor(sx + 0.5 + dist * Math.cos(th)); const zzc = Math.floor(sz + 0.5 + dist * Math.sin(th));
    const zy = walkable(zxc, zzc); if (zy == null || Math.abs(zy - y) > 3) continue;
    counts.kept += 1;
    return { id, layout: 'N', start: [sx, sz], y, zy, bearing: b, dist };
  }
  throw new Error('no eligible natural start in 500 draws');
}
function flatScenario(r, id, layout, cells) {
  const [cx, cz] = CFG.CENTER[layout]; const half = layout === 'RA' ? 15 : 18; let sx; let sz; let k = 0;
  do { sx = cx + Math.floor((r() * 2 - 1) * half); sz = cz + Math.floor((r() * 2 - 1) * half); k += 1; } while (layout === 'RB' && cells.has(`${sx},${sz}`) && k < 100);
  return { id, layout, start: [sx, sz], bearing: Math.round(r() * 360), dist: Math.round((3.5 + r() * 3.5) * 10) / 10 };
}
function blocks(prefix, world, sc, freqSeed) {
  for (let k = 0; k < sc.length / 8; k++) {
    const block = sc.filter((_, i) => i % (sc.length / 8) === k);
    PERMS[k % 6].forEach((arm, j) => {
      const policy = { qwen: { port: PORT, view: 'survivala', sample: false, scoring: 'rot' }, eps: 0, seed: freqSeed };
      if (arm === 'ctrl') { policy.freq = CONTROL_FREQ; policy.freqSeed = freqSeed; }
      write(`${prefix}-${k}${j}-${arm}`, { kind: 'eval', world, arm, policy, episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) });
    });
  }
}

const cmd = process.argv[2];
if (cmd === 'probe') {
  const counts = { draws: 0, kept: 0 }; const r = rng(3333); const starts = [0, 1, 2, 3].map((i) => natScenario(r, `pn${i}`, (i * 90) % 360, counts));
  for (const a of CFG.ACTIONS) write(`probe-N-${a.replace('+', 'p').replace('-', 'm')}`, { kind: 'probe', world: 'nat', forced: a, verifyServerPos: true, episodes: starts.map((s) => ({ ...s, id: `${s.id}-${a}` })) });
  const cells = new Set(obstacleCells('RB').map(([x, z]) => `${x},${z}`)); const r2 = rng(4444); const rb = [0, 1].map((i) => ({ ...flatScenario(r2, `pr${i}`, 'RB', cells), bearing: i * 135 }));
  for (const a of CFG.ACTIONS) write(`probe-RB-${a.replace('+', 'p').replace('-', 'm')}`, { kind: 'probe', world: 'flat', forced: a, verifyServerPos: true, episodes: rb.map((s) => ({ ...s, id: `${s.id}-${a}` })) });
  console.log('nat eligibility (probe draws)', counts);
} else if (cmd === 'eval') {
  const cells = new Set(obstacleCells('RB').map(([x, z]) => `${x},${z}`));
  const r = rng(1111); const R = [];
  for (let i = 0; i < 24; i++) { const L = i % 2 ? 'RB' : 'RA'; const s = flatScenario(r, `r${L}${i}`, L, cells); R.push(s); R.push({ ...flatScenario(r, `r${L}${i}r`, L, cells), bearing: (s.bearing + 180) % 360 }); }
  blocks('evalR', 'flat', R, 1111);
  const counts = { draws: 0, kept: 0 }; const r2 = rng(2222); const O = [];
  for (let i = 0; i < 32; i++) { const s = natScenario(r2, `oN${i}`, null, counts); O.push(s); O.push(natScenario(r2, `oN${i}r`, (s.bearing + 180) % 360, counts)); }
  blocks('evalO', 'nat', O, 2222);
  fs.writeFileSync(path.join(HOME, 'eligibility-O.json'), JSON.stringify({ ...counts, scenarios: O.length, rule: 'walkable start (top collidable block not water/lava/leaves), no liquid within Chebyshev 3, walkable zombie cell, |zy-y|<=3' }, null, 1));
  console.log('O eligibility', counts);
} else console.log('usage: node jobs_sp4.js probe|eval');
module.exports = { CONTROL_FREQ, PERMS };
