// CD diagnostic job files (deterministic; written once, never overwritten). DEV layout FC only (never trained on; used before
// only by the SC physical probe, seed 6363, and the S1 need check, seed 6464, 16 episodes). New starts: seed 8181.
// 48 independent base clusters x (base + 180-degree twin) = 96 scenarios per arm; 12 ABBA blocks of 8 scenarios.
// Arms: init = S1 greedy (served S1, eps 0); c3 = C3 argmin acting directly (S1 is still queried at the same moment and
// logged as a shadow; its answer is not used). Same body, reset, cadence and exposure in both arms.
//   node jobs_cd.js
const fs = require('fs');
const path = require('path');
const { testSet } = require('../survival-cumulative/jobs_sc');

const JOBS = process.env.CD_JOBS || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sco/jobs-cd';
const C3 = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sc/c3/C3.json';
const PORT = 3018; const SEED = 8181;
const write = (name, job) => { fs.mkdirSync(JOBS, { recursive: true }); const f = path.join(JOBS, `${name}.json`); if (fs.existsSync(f)) { console.log(`exists (kept): ${name}`); return; } fs.writeFileSync(f, JSON.stringify(job, null, 1)); console.log(`wrote ${name} (${job.episodes.length})`); };
const pol = (arm) => ({ qwen: { port: PORT, view: 'survivala', sample: false, scoring: 'rot' }, eps: 0, seed: SEED, ...(arm === 'c3' ? { critic: true, weights: C3 } : {}) });
function build() {
  const scen = testSet(SEED, 'c', ['FC'], 48); const nb = scen.length / 8;
  for (let k = 0; k < nb; k++) {
    const block = scen.filter((_, i) => i % nb === k);
    (k % 2 === 0 ? ['init', 'c3'] : ['c3', 'init']).forEach((arm, j) => write(`cd-${String(k).padStart(2, '0')}${j}-${arm}`,
      { kind: 'diag', world: 'flat', arm, policy: pol(arm), episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) }));
  }
  return scen;
}
if (require.main === module) build();
module.exports = { build, SEED, C3 };
