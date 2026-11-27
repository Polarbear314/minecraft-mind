// Plan v1.18 containment tests: the dream's runtime-read hold (logs/layers/dream/hold.json) on the REAL dream() trigger
// and promotion code, with a fake process runner (no GPU, temporary logs). node agent/src/learn/dreamHold.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { dream, heldLayers } = require('./adapterDream');

let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };

function setup() {
  const logs = fs.mkdtempSync(path.join(os.tmpdir(), 'hold-'));
  const rows = path.join(logs, 'layers', 'dream', 'rows'); fs.mkdirSync(rows, { recursive: true });
  const patches = path.join(logs, 'layers', 'patches'); fs.mkdirSync(patches, { recursive: true });
  // 400 distinct rows, one per 15 min (so every row is its own encounter), both classes in every day; a fresh hazard set.
  const lines = []; for (let i = 0; i < 400; i++) lines.push(JSON.stringify({ id: `g${i}`, ts: new Date(Date.UTC(2026, 10, 20) + i * 15 * 60e3).toISOString(), mcDay: 1 + Math.floor(i / 100), situation: `s${i}`, keys: ['pickup', 'nothing'], label: i % 3 ? 'nothing' : 'pickup' }));
  fs.writeFileSync(path.join(logs, 'layers', 'dream', 'gather-hazard.json'), JSON.stringify({ cut: '2026-11-28T00:00:00Z', unique: 160, encounters: 7 }));
  fs.writeFileSync(path.join(rows, 'gather-rows-2026-11-20.jsonl'), lines.join('\n') + '\n');
  const cur = { file: 'gather-v5.pt', adapter: 'gather-a0-empty.pt', version: 'a0' };
  fs.writeFileSync(path.join(patches, 'gathera-current.json'), JSON.stringify(cur));
  return { logs, patches, cur: JSON.stringify(cur) };
}
const hold = (logs, h) => fs.writeFileSync(path.join(logs, 'layers', 'dream', 'hold.json'), typeof h === 'string' ? h : JSON.stringify(h));
// Fake runner: labellers succeed; adapter_learn "passes" and writes its files; optionally places a hold mid-training.
const fakeRun = (logs, { holdDuring = null } = {}) => async (cmd, args) => {
  const s = args.find((a) => /adapter_learn\.py$/.test(a));
  if (!s) return { code: 0, out: '[labels] fake' };
  const v = args[args.indexOf('--version') + 1]; const out = args[args.indexOf('--out') + 1];
  fs.writeFileSync(path.join(out, `gather-a${v}.pt`), 'x'); fs.writeFileSync(path.join(out, `gather-a${v}.json`), JSON.stringify({ gates: { all: true } }));
  if (holdDuring) hold(logs, holdDuring);
  return { code: 0, out: `RESULT ${JSON.stringify({ layer: 'gather', version: Number(v), passed: true, gates: { all: true }, held: 0.9, unedited: 0.8 })}` };
};
const quiet = () => {};
const ops = { stop: () => false, start: () => {}, sleep: async () => {}, healthy: async () => ({}) };

(async () => {
  // 1. Control: without a hold the synthetic data are trainable and a passing candidate IS promoted (the path works).
  let w = setup();
  let r = await dream({ layers: ['gather', 'make'], logs: w.logs, mode: 'beside', log: quiet, ops, runImpl: fakeRun(w.logs), endpoint: 'http://127.0.0.1:1' });
  ok('control (no hold): trainable plan and a passing candidate is promoted', r.layers.gather.plan.ok === true && !!r.layers.gather.promoted && fs.readFileSync(path.join(w.patches, 'gathera-current.json'), 'utf8') !== w.cur, r.layers.gather);

  // 2. Hold at the trigger: labelled, not trained, not promoted; Make is not held.
  w = setup(); hold(w.logs, { gather: { since: '2026-11-27T00:00:00Z', reason: 'v1.18 containment', by: 'test' } });
  let trained = 0; const counting = fakeRun(w.logs); const runC = async (c, a) => { if (a.some((x) => /adapter_learn/.test(x))) trained += 1; return counting(c, a); };
  r = await dream({ layers: ['gather', 'make'], logs: w.logs, mode: 'beside', log: quiet, ops, runImpl: runC, endpoint: 'http://127.0.0.1:1' });
  ok('hold: Gather labelled but not trained', r.layers.gather.label && r.layers.gather.plan.ok === false && /HELD/.test(r.layers.gather.plan.why) && trained === 0, r.layers.gather.plan);
  ok('hold: serving pointer unchanged', fs.readFileSync(path.join(w.patches, 'gathera-current.json'), 'utf8') === w.cur);
  ok('hold names only Gather: Make plan is its own (not HELD)', !/HELD/.test(r.layers.make.plan.why || ''), r.layers.make.plan);

  // 3. Hold placed while training runs: the promotion step re-reads it and refuses.
  w = setup();
  r = await dream({ layers: ['gather'], logs: w.logs, mode: 'beside', log: quiet, ops, runImpl: fakeRun(w.logs, { holdDuring: { gather: { reason: 'placed mid-training' } } }), endpoint: 'http://127.0.0.1:1' });
  ok('hold placed during training blocks promotion', !r.layers.gather.promoted && r.layers.gather.heldAtPromotion && fs.readFileSync(path.join(w.patches, 'gathera-current.json'), 'utf8') === w.cur, r.layers.gather);

  // 4. Fail closed: a corrupt hold file holds every layer.
  w = setup(); hold(w.logs, '{not json');
  ok('corrupt hold.json holds every layer', Object.keys(heldLayers(w.logs)).sort().join() === 'gather,make,survival');
  ok('missing hold.json holds nothing', Object.keys(heldLayers(setup().logs)).length === 0);

  // 6. No hold, but no fresh hazard set: the v1.18 preflight blocks the GPU job inside dream().
  w = setup(); fs.unlinkSync(path.join(w.logs, 'layers', 'dream', 'gather-hazard.json')); trained = 0;
  r = await dream({ layers: ['gather'], logs: w.logs, mode: 'beside', log: quiet, ops, runImpl: runC, endpoint: 'http://127.0.0.1:1' });
  ok('no fresh hazard set -> PREFLIGHT blocks training inside dream()', r.layers.gather.plan.ok === false && /PREFLIGHT/.test(r.layers.gather.plan.why) && trained === 0, r.layers.gather.plan.why);

  // 5. The live hold file (if present) parses and names gather only.
  const live = path.join('C:/Users/hrisch/Documents/minecraft-mind', 'logs');
  if (fs.existsSync(path.join(live, 'layers', 'dream', 'hold.json'))) ok('live hold.json holds exactly Gather', Object.keys(heldLayers(live)).join() === 'gather', heldLayers(live));
  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exit(fail ? 1 : 0);
})();
