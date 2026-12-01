// Writes the run plans (prospective; PROTOCOL.md §4). Deterministic; rerunning rewrites identical files.
const fs = require('fs'); const path = require('path');
const P = path.join(__dirname, 'plans'); fs.mkdirSync(P, { recursive: true });
const w = (n, x) => fs.writeFileSync(path.join(P, `${n}.json`), JSON.stringify(x, null, 1) + '\n');
const ep = (id, seed, arm) => ({ id, seed, arm });
// DEV smoke (unscored, never rows, never evidence): body/option/observer/provenance plumbing in all three bodies.
w('dev', { name: 'dev', split: 'dev-smoke', needFrozen: null, episodes: [ep('d1-C-1201001', '1201001', 'C'), ep('d2-P-1201002', '1201002', 'P'), ep('d3-H-1201002', '1201002', 'H')] });
// DEV smoke 2 (after the 18:20Z depth fix and the 18:25Z RCON serialisation fix; dev plan stopped after d1): fixed C, P, H.
w('dev2', { name: 'dev2', split: 'dev-smoke', needFrozen: null, episodes: [ep('d4-C-1201002', '1201002', 'C'), ep('d5-P-1201001', '1201001', 'P'), ep('d6-H-1201002', '1201002', 'H')] });
// DEV smoke 3 (after DEV fix 2, 4a69670): fixed body, C / P / H.
w('dev3', { name: 'dev3', split: 'dev-smoke', needFrozen: null, episodes: [ep('d7-C-1201002', '1201002', 'C'), ep('d8-P-1201001', '1201001', 'P'), ep('d9-H-1201002', '1201002', 'H')] });
// COLLECTION (Survival own experience on the candidate body, own-distribution sampling): train 1201101-112, dev 1201113-118.
const col = Array.from({ length: 18 }, (_, i) => String(1201101 + i));
w('collect', { name: 'collect', split: 'collect', needFrozen: 'PROTOCOL-FROZEN.json', episodes: col.map((s) => ep(`k-${s}`, s, 'P')) });
// EVALUATION with a dream candidate: seeds 1201201-206, arms H, C, D, rotated order per seed (each arm first twice).
const ORD = [['H', 'C', 'D'], ['C', 'D', 'H'], ['D', 'H', 'C'], ['C', 'H', 'D'], ['D', 'C', 'H'], ['H', 'D', 'C']];
const evs = Array.from({ length: 6 }, (_, i) => String(1201201 + i));
w('eval-hcd', { name: 'eval-hcd', split: 'eval', needFrozen: 'EVAL-FROZEN.json', harmStop: true, episodes: evs.flatMap((s, i) => ORD[i].map((a) => ep(`v-${s}-${a}`, s, a))) });
// EVALUATION without a candidate (gate NO-GO / NOT NEEDED / validity reject): seeds 1201201-209, arms H, C, ABBA by seed.
const ev9 = Array.from({ length: 9 }, (_, i) => String(1201201 + i));
w('eval-hc', { name: 'eval-hc', split: 'eval', needFrozen: 'EVAL-FROZEN.json', harmStop: true, episodes: ev9.flatMap((s, i) => (i % 2 ? ['C', 'H'] : ['H', 'C']).map((a) => ep(`v-${s}-${a}`, s, a))) });
console.log('plans written:', fs.readdirSync(P).join(', '));
