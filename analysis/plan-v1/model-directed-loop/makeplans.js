// Run plans (deterministic). smoke: unscored body check. pilot: A vs H engineering pilot (frozen weights). collect: AP own experience.
const fs = require('fs'); const path = require('path');
const P = path.join(__dirname, 'plans'); fs.mkdirSync(P, { recursive: true });
const w = (n, x) => fs.writeFileSync(path.join(P, `${n}.json`), JSON.stringify(x, null, 1) + '\n');
const ep = (id, seed, arm) => ({ id, seed, arm });
w('smoke', { name: 'smoke', split: 'smoke', needFrozen: null, episodes: [ep('s1-A-1201301', '1201301', 'A')] });
w('smoke2', { name: 'smoke2', split: 'smoke', needFrozen: null, episodes: [ep('s2-A-1201302', '1201302', 'A')] });
const pil = ['1201311', '1201312', '1201313'];
w('pilot', { name: 'pilot', split: 'pilot', needFrozen: 'PILOT-FROZEN.json', harmStop: { arm: 'A', ref: 'H', max: 8 }, episodes: pil.flatMap((s, i) => (i % 2 ? ['H', 'A'] : ['A', 'H']).map((a) => ep(`p-${s}-${a}`, s, a))) });
const col = Array.from({ length: 12 }, (_, i) => String(1201321 + i));
w('collect', { name: 'collect', split: 'collect', needFrozen: 'PROTOCOL-FROZEN.json', episodes: col.map((s) => ep(`k-${s}`, s, 'AP')) });
const evs = Array.from({ length: 10 }, (_, i) => String(1201341 + i));
w('eval', { name: 'eval', split: 'eval', needFrozen: 'EVAL-FROZEN.json', harmStop: { arm: 'D', ref: 'A', max: 8 }, episodes: evs.flatMap((s, i) => (i % 2 ? ['D', 'A'] : ['A', 'D']).map((a) => ep(`v-${s}-${a}`, s, a))) });
console.log('plans:', fs.readdirSync(P).join(', '));
