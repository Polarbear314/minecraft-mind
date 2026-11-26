// v1.14 (dawn-stall repair): run one linear-layer fit (tools/trainLayers.fitLayer) in a
// worker thread so the bot's tick loop keeps answering the server during the old sleep.
//
// Diagnosis (2026-11-26, a copy of the live state, docs/plan-v1-progress.md v1.14): at every
// in-game dawn the sleep fitted forage (42.7 s) and wander (26.1 s) synchronously on the main
// thread over 334k ticks; past the server's 30 s keep-alive, so the bot was kicked and the
// launcher started a new process (the "20-min reconnect"), cutting every outcome window.
//
// Same function, same inputs: the worker re-reads the same tick files and keeps exactly the
// ticks the caller had (layer ticks with ts <= the caller's last tick), so the fit is the one
// the main thread would have made. The result is a plain object (model W/b, table, scores).
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

if (!isMainThread && workerData && workerData.fitWorker) {
  const { layer, until, now, extra, logsDir } = workerData;
  try {
    const { readTicks } = require('./days');
    const { fitLayer } = require('./trainLayers');
    const ticks = readTicks(logsDir || undefined).filter((t) => t.action && t.action.layer && Date.parse(t.ts) <= until);
    parentPort.postMessage({ ok: true, result: fitLayer(layer, ticks, { now: new Date(now), extra }) });
  } catch (err) {
    parentPort.postMessage({ ok: false, error: err && err.message });
  }
}

/** Promise of fitLayer(layer, ticks, { now, extra }) computed off the event loop. */
function fitLayerOffLoop(layer, ticks, { now = new Date(), extra = [], logsDir = null } = {}) {
  let until = -Infinity;
  for (const t of ticks) { const v = Date.parse(t.ts); if (v > until) until = v; }
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    const fail = (msg) => finish({ layer, route: 'train', at: now.toISOString(), passed: false, reason: `fit failed off the tick loop (${msg})` });
    let w;
    try {
      w = new Worker(path.join(__dirname, 'fitWorker.js'), { workerData: { fitWorker: true, layer, until, now: now.toISOString(), extra, logsDir } });
    } catch (err) { fail(err.message); return; }
    w.once('message', (m) => (m && m.ok ? finish(m.result) : fail((m && m.error) || 'no result')));
    w.once('error', (err) => fail(err.message));
    w.once('exit', (code) => fail(`worker exited ${code}`));
  });
}

module.exports = { fitLayerOffLoop };
