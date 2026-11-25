// Plan v1 Stage 0.3 (one-base service: memory, latency, can it train beside?) and 0.6 (can the service stack an
// adapter on Gather's closed-form v5?). One GPU window, run only when no one else holds the write lock:
//   1. note the live service's state; stop it (the creature plays on its hand layers meanwhile, as in a write pause)
//   2. start the one-base service (Qwen3-1.7B only, views survivala / gathera / makea); measure GPU and latency
//   3. 0.6: gathera = v5 + an empty adapter; its answers must equal the gather view's (v5 alone)
//   4. train a short Survival adapter (40 steps, adapter_learn.py --gates v1) BESIDE it, while asking it questions
//   5. stop the one-base service; start the original three-model service; check it answers with the same patches
// Output: analysis/plan-v1/stage03.json + stage03.log. Nothing promoted; no live pointer changed except the
// sandbox-only view file gathera-current.json (no live layer asks gathera before Stage 1).
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const MAIN = 'C:/Users/hrisch/Documents/minecraft-mind';
const WT = path.resolve(__dirname, '..', '..');
const OUT = __dirname;
const EP = 'http://127.0.0.1:3010';
const PY = `${MAIN}/agent/.venv-laya/Scripts/python.exe`;
const LOCK = `${MAIN}/logs/layers/write/write.lock`;
const PATCHES = `${MAIN}/logs/layers/patches`;
const res = { started: new Date().toISOString() };
const logf = path.join(OUT, 'stage03.log');
const say = (s) => { const l = `[0.3] ${new Date().toISOString()} ${s}`; console.log(l); fs.appendFileSync(logf, l + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { live } = require(path.join(WT, 'agent', 'src', 'learn', 'nightlyWrite.js'));

async function health() { try { const r = await fetch(`${EP}/health`, { signal: AbortSignal.timeout(5000) }); return r.ok ? await r.json() : null; } catch (_) { return null; } }
async function waitHealthy(maxS = 400) { for (let k = 0; k < maxS / 10; k++) { const h = await health(); if (h && Object.keys(h.loaded || {}).length) return h; await sleep(10000); } return null; }
function gpuUsed() { try { return Number(execFileSync('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits'], { encoding: 'utf8' }).trim().split('\n')[0]); } catch (_) { return null; } }
async function choose(q, view) {
  const t = Date.now();
  try {
    const r = await fetch(`${EP}/choose`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ layer: 'gather', view, job: q.job, situation: q.situation, memories: q.memories || [], acts: q.acts }) });
    const j = await r.json();
    return { wall: Date.now() - t, ...j };
  } catch (err) { return { wall: Date.now() - t, error: err.message }; }
}
const pct = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
function readJsonl(f) { return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean); }

async function main() {
  // 0. Nobody else may hold the lock (N1 holds it while it runs).
  if (!fs.existsSync(`${MAIN}/sandbox/report-n1.md`)) { say('N1 report not written yet: not starting'); res.error = 'N1 running'; return; }
  const n1 = execFileSync('powershell.exe', ['-NoProfile', '-Command', "@(Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*nightTest*' }).Count"], { encoding: 'utf8' }).trim();
  if (n1 !== '0') { say(`N1 runner still alive (${n1} process): not starting`); res.error = 'N1 running'; return; }
  try { const held = JSON.parse(fs.readFileSync(LOCK, 'utf8')); say(`write.lock held by pid ${held.pid} since ${held.ts}: not starting`); res.error = 'lock held'; return; } catch (_) { /* free */ }
  fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, ts: new Date().toISOString(), note: 'plan v1 Stage 0.3/0.6 check (analysis/plan-v1/stage03.js)' }));
  const qs = readJsonl(`${MAIN}/logs/questions-2026-11-25.jsonl`);
  const byLayer = (l) => qs.filter((q) => q.layer === l && Array.isArray(q.acts) && q.acts.length).slice(-200).filter((_, i) => i % 5 === 0).slice(0, 30);
  const Q = { survivala: byLayer('survival'), gathera: byLayer('gather'), makea: byLayer('make') };
  res.questions = Object.fromEntries(Object.entries(Q).map(([k, v]) => [k, v.length]));
  let oneBaseUp = false;
  try {
    res.before = await health();
    res.gpuBefore = gpuUsed();
    say(`live service: ${JSON.stringify(res.before && res.before.loaded)}; GPU ${res.gpuBefore} MiB`);
    live.stop(); await sleep(8000);
    res.gpuEmpty = gpuUsed();
    say(`live service stopped; GPU ${res.gpuEmpty} MiB`);
    // 0.6 setup: gathera = v5 + empty adapter.
    fs.copyFileSync(`${MAIN}/logs/layers/adapters/gather-a0-empty.pt`, `${PATCHES}/gather-a0-empty.pt`);
    fs.writeFileSync(`${PATCHES}/gathera-current.json`, JSON.stringify({ file: 'gather-v5.pt', adapter: 'gather-a0-empty.pt', version: 'v5+a0', note: 'plan v1 0.6: Gather v5 under an empty adapter (B = 0)' }, null, 1));
    spawn('cmd.exe', ['/c', path.join(OUT, 'onebase-check.bat')], { cwd: MAIN, detached: true, windowsHide: true, stdio: 'ignore' }).unref();
    const h = await waitHealthy();
    oneBaseUp = !!h;
    res.oneBase = h;
    res.gpuOneBase = gpuUsed();
    say(`one-base service: ${h ? JSON.stringify(h) : 'NOT answering'}; GPU ${res.gpuOneBase} MiB`);
    if (!h) throw new Error('one-base service did not answer');
    // 2. Latency, all three views, idle GPU.
    const lat = {};
    for (const [view, qq] of Object.entries(Q)) {
      const xs = [];
      for (const q of qq) { const r = await choose(q, view); if (!r.error) xs.push(r.ms); }
      lat[view] = { n: xs.length, p50: pct(xs, 0.5), p95: pct(xs, 0.95), max: Math.max(...xs) };
    }
    res.latencyIdle = lat;
    say(`latency idle (ms): ${JSON.stringify(lat)}`);
    // 3. 0.6: gathera (v5 + empty adapter) vs gather (v5).
    let same = 0; let maxd = 0; let n = 0;
    for (const q of Q.gathera) {
      const a = await choose(q, 'gather'); const b = await choose(q, 'gathera');
      if (a.error || b.error) continue;
      n += 1; if (a.pick === b.pick) same += 1;
      for (let i = 0; i < a.probs.length; i++) maxd = Math.max(maxd, Math.abs(a.probs[i] - b.probs[i]));
    }
    res.stack06 = { n, samePick: same, maxProbDiff: Math.round(maxd * 1e4) / 1e4, patchShown: (await health()).patches };
    say(`0.6 stack check: ${JSON.stringify(res.stack06)}`);
    // 4. Train beside the service while asking it.
    const tout = `${MAIN}/logs/layers/dream/stage03`;
    fs.mkdirSync(tout, { recursive: true });
    const args = [path.join(WT, 'agent', 'src', 'cortex', 'adapter_learn.py'), '--layer', 'survival', '--rows', `${MAIN}/logs/layers/dream/rows`,
      '--rows-prefix', 'survival-rows-experience-', '--train-to', '393', '--held-from', '394', '--version', '900', '--out', tout,
      '--parent', `${MAIN}/sandbox/whole-agent/adapters/survival-a1.pt`, '--steps', '40', '--eval-every', '20', '--held-per', '15', '--val-per', '8', '--gates', 'v1'];
    const t0 = Date.now();
    let peak = 0; const lats = []; let errs = 0; let done = false;
    const p = spawn(PY, args, { cwd: path.join(WT, 'agent', 'src', 'cortex'), env: { ...process.env, PYTHONUNBUFFERED: '1', TRANSFORMERS_VERBOSITY: 'error', HF_HUB_DISABLE_PROGRESS_BARS: '1' }, windowsHide: true });
    let tlog = '';
    p.stdout.on('data', (d) => { tlog += d; }); p.stderr.on('data', (d) => { tlog += d; });
    const exit = new Promise((r) => p.on('close', (c) => { done = true; r(c); }));
    let k = 0;
    while (!done) {
      const g = gpuUsed(); if (g > peak) peak = g;
      const view = ['survivala', 'gathera', 'makea'][k % 3];
      const qq = Q[view]; if (qq.length) { const r = await choose(qq[k % qq.length], view); if (r.error) errs += 1; else lats.push(r.ms); }
      k += 1; await sleep(1500);
    }
    const code = await exit;
    fs.writeFileSync(path.join(OUT, 'stage03-train.log'), tlog);
    const oom = /out of memory|CUDA error/i.test(tlog);
    res.beside = { exit: code, oom, minutes: Math.round((Date.now() - t0) / 6000) / 10, gpuPeakMiB: peak, asked: lats.length + errs, errors: errs,
      p50: pct(lats, 0.5), p95: pct(lats, 0.95), max: lats.length ? Math.max(...lats) : null, result: (tlog.split('\n').reverse().find((l) => l.includes('RESULT')) || '').slice(0, 400) };
    res.pass03 = code === 0 && !oom && res.beside.p95 != null && res.beside.p95 <= 1000 && Math.max(...Object.values(lat).map((x) => x.p95 || 0)) <= 1000;
    say(`train beside: ${JSON.stringify(res.beside)}; 0.3 ${res.pass03 ? 'PASS' : 'FAIL'}`);
  } catch (err) {
    res.error = err.message; say(`error: ${err.message}`);
  } finally {
    // 5. Restore the live service as it was.
    live.stop(); await sleep(8000);
    spawn('cmd.exe', ['/c', `${MAIN}/windows/start-cortex.bat`.replace(/\//g, '\\')], { cwd: MAIN, detached: true, windowsHide: true, stdio: 'ignore' }).unref();
    const h = await waitHealthy(600);
    res.after = h;
    res.restored = !!h && Object.entries((res.before && res.before.patches) || {}).every(([v, x]) => h.patches[v] === x);
    say(`restored: ${h ? JSON.stringify(h.patches) : 'NOT answering'}; same patches as before: ${res.restored}`);
    try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ }
    res.ended = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'stage03.json'), JSON.stringify(res, null, 1));
    say('done');
  }
}
main();
