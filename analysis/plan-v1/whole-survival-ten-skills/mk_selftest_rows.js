// Builds selftest rows (plumbing only) from DEV-smoke P episodes: rows + anchors + targets from a critic over the same rows.
const fs = require('fs'); const path = require('path'); const W = require('./gate_wss');
const H = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/wss'; const O = path.join(H, 'selftest-rows'); fs.mkdirSync(O, { recursive: true });
const eps = process.argv.slice(2).map((d) => W.episodeRows(path.join(H, 'runs', d)));
const rows = eps.flatMap((e) => e.rows); const anchors = eps.flatMap((e) => e.anchors);
const C = W.critic(rows); const w = (f, xs) => fs.writeFileSync(path.join(O, f), xs.map((x) => JSON.stringify(x)).join('\n') + '\n');
w('train.jsonl', rows); w('dev.jsonl', rows.slice(0, 20)); w('anchors-train.jsonl', anchors); w('anchors-dev.jsonl', anchors.slice(0, 20));
w('train-targets.jsonl', rows.map((r) => ({ id: r.id, keys: r.q.keys, target: W.targetOf(r, C), w: W.weightsOf(r, C) }))); w('dev-targets.jsonl', rows.slice(0, 20).map((r) => ({ id: r.id, keys: r.q.keys, target: W.targetOf(r, C), w: W.weightsOf(r, C) })));
console.log({ rows: rows.length, anchors: anchors.length, cells: C.cells, missingQ: eps.map((e) => e.missingQ) });
