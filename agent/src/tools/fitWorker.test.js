// v1.14: the off-loop fit equals the main-thread fit, and the event loop keeps running meanwhile.
// node agent/src/tools/fitWorker.test.js [ticks-YYYY-MM-DD.jsonl]  (default: the 11-24 tick log, copied read-only
// to a temp dir). Prints PASS/FAIL per case, exit 1 on any failure.
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { readTicks } = require('./days');
const { fitLayer } = require('./trainLayers');
const { fitLayerOffLoop } = require('./fitWorker');

const ROOT = process.env.MINDBOT_ROOT || path.resolve(__dirname, '..', '..', '..');
const src = process.argv[2] || path.join(ROOT, 'logs', 'ticks-2026-11-24.jsonl');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitworker-'));
fs.copyFileSync(src, path.join(dir, path.basename(src)));
const all = readTicks(dir).filter((t) => t.action && t.action.layer);
// The caller's ticks stop earlier than the file (as when the log grows during the fit).
const ticks = all.slice(0, Math.floor(all.length * 0.9));
const now = new Date('2026-11-26T12:00:00.000Z');
let fails = 0;
const check = (name, fn) => Promise.resolve().then(fn).then(() => console.log('PASS', name), (e) => { fails += 1; console.log('FAIL', name, e.message); });

(async () => {
  for (const layer of ['wander', 'forage']) {
    let t = Date.now();
    const sync = fitLayer(layer, ticks, { now, extra: [] });
    const syncMs = Date.now() - t;
    let maxGap = 0; let last = Date.now();
    const iv = setInterval(() => { const n = Date.now(); maxGap = Math.max(maxGap, n - last); last = n; }, 50);
    t = Date.now();
    const off = await fitLayerOffLoop(layer, ticks, { now, extra: [], logsDir: dir });
    const offMs = Date.now() - t;
    clearInterval(iv);
    console.log(`${layer}: ${ticks.length} ticks, main-thread fit ${syncMs} ms; off-loop ${offMs} ms, longest event-loop gap ${maxGap} ms`);
    await check(`${layer}: off-loop result equals the main-thread fit`, () => assert.deepStrictEqual(off, sync));
    await check(`${layer}: event loop never blocked > 1 s during the fit`, () => assert.ok(maxGap < 1000, `gap ${maxGap} ms`));
  }
  await check('a failing fit resolves (never throws, never blocks)', async () => {
    const r = await fitLayerOffLoop('no-such-layer', ticks, { now, logsDir: dir });
    assert.strictEqual(r.passed, false);
  });
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(fails ? 1 : 0);
})();
