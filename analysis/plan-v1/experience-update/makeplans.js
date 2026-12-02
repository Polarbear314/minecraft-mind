// EXU eval plan (PROTOCOL.md §5): seeds 1201341-350 x {P, D, U}; order rotates through the 6 permutations by seed index.
const fs = require('fs'); const path = require('path');
const P = path.join(__dirname, 'plans'); fs.mkdirSync(P, { recursive: true });
const PERMS = [['P', 'D', 'U'], ['D', 'U', 'P'], ['U', 'P', 'D'], ['P', 'U', 'D'], ['D', 'P', 'U'], ['U', 'D', 'P']];
const seeds = Array.from({ length: 10 }, (_, i) => String(1201341 + i));
const plan = { name: 'eval', split: 'eval', needFrozen: 'EVAL-FROZEN.json', harmStop: { arm: 'D', ref: 'P', max: 8 },
  episodes: seeds.flatMap((s, i) => PERMS[i % 6].map((a) => ({ id: `e-${s}-${a}`, seed: s, arm: a }))) };
fs.writeFileSync(path.join(P, 'eval.json'), JSON.stringify(plan, null, 1) + '\n'); console.log(`eval plan: ${plan.episodes.length} episodes`);
