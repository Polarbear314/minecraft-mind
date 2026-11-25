// The nightly weight write for the model layers (docs/design-subsumption.md):
// at dawn, after the classifiers' nightly learning, the day's moments become
// outcome labels (learn/gatherLabels.js, quick, here), then the lesson is
// written into the layer's weights and gated on the latest day
// (cortex/nightly_write.py). The write runs as its OWN detached process: it
// takes ~10 minutes, and an agent restart (a disconnect, a death) used to kill it
// midway (2026-11-18, twice). If its edit passes, it applies it itself
// (POST /reload on the model service). Its log: logs/layers/write/nightly-<layer>-<date>.log;
// every version's report: logs/layers/patches/<layer>-v<N>.json.
//
// On with NIGHTLY_WRITE=gather (or survival) in agent/.env (off by default).
//
// The write needs the GPU to itself: a 3B write beside the live model service runs out of
// memory (2026-11-19). So by default (WRITE_PAUSE=on) the write runs inside a small detached
// runner (this file, --paused): it stops the model service, writes each layer in turn,
// and starts the service again, even if the write failed, then waits until it answers.
// A patch that passed is current on disk, so the service loads it as it starts; one that
// was refused is kept in patches/runs/ and set aside. While the models are paused (~15
// minutes) the bot plays on its hand-written layers, as whenever the service is down.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// MINDBOT_ROOT: run this code against another checkout's venv, launchers and data (a worktree has none).
const ROOT = process.env.MINDBOT_ROOT ? path.resolve(process.env.MINDBOT_ROOT) : path.resolve(__dirname, '..', '..', '..');
// Survival's rows: its starter rows (what the hand-written Shelter and Forage did, from
// days in shadow). The teacher's rows join them in the same folder with TEACHER_TRAIN=on.
const LABELLERS = { gather: path.join(__dirname, 'gatherLabels.js'), survival: path.join(__dirname, 'starter.js'), make: path.join(__dirname, 'experience.js') };
// Make (mission plan, 11-25) has no starter rows: its only rows are its own tries (experience.js --layer make).
const LABEL_ARGS = { make: ['--max-old-space-size=8192'] };
const LABEL_TAIL = { make: ['--layer', 'make'] };
// Survival also learns from what came of its own tries (learn/experience.js): those rows,
// not the starter's, are what nightly_write.py teaches once they exist.
const EXPERIENCE = { survival: path.join(__dirname, 'experience.js') };
const WRITE_LOGS = path.join(ROOT, 'logs', 'layers', 'write');

const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function run(cmd, args, { spawnImpl = spawn, env = process.env } = {}) {
  return new Promise((resolve) => {
    let out = '';
    let p;
    try { p = spawnImpl(cmd, args, { cwd: ROOT, env, windowsHide: true }); } catch (err) { resolve({ code: -1, out: String(err.message) }); return; }
    if (p.stdout) p.stdout.on('data', (d) => { out += d; });
    if (p.stderr) p.stderr.on('data', (d) => { out += d; });
    p.on('error', (err) => resolve({ code: -1, out: `${out}\n${err.message}` }));
    p.on('close', (code) => resolve({ code, out }));
  });
}

/**
 * Is a write due? Every `every` Minecraft days (WRITE_EVERY, default 3): the write
 * learns from the days up to its last run and is gated on the days since, so each
 * run has new days to judge by (<layer>-state.json, kept by nightly_write.py).
 */
function due(layer, currentMcDay, every = 3, dir = WRITE_LOGS) {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(dir, `${layer}-state.json`), 'utf8'));
    return currentMcDay - Number(s.lastMcDay) >= every;
  } catch (_) { return true; } // no write yet
}

/** The newest version's report for a layer (what the last write decided), or null. */
function lastResult(layer, dir = path.join(ROOT, 'logs', 'layers', 'patches')) {
  try {
    const files = fs.readdirSync(dir).filter((f) => new RegExp(`^${layer}-v\\d+\\.json$`).test(f));
    const v = Math.max(...files.map((f) => Number(f.match(/-v(\d+)\./)[1])));
    if (!Number.isFinite(v)) return null;
    return JSON.parse(fs.readFileSync(path.join(dir, `${layer}-v${v}.json`), 'utf8'));
  } catch (_) { return null; }
}

/**
 * runNightlyWrite({ layers, now, endpoint, spawnImpl, python }) -> Promise<[{ layer, started, log, pid } | { layer, error }]>
 * Labels in-process (seconds), then starts each layer's write detached and returns.
 */
async function runNightlyWrite({ layers = ['gather'], now = new Date(), endpoint = 'http://127.0.0.1:3010', spawnImpl = spawn, python = path.join(ROOT, 'agent', '.venv-laya', 'Scripts', 'python.exe'),
  pause = (process.env.WRITE_PAUSE || 'on').trim().toLowerCase() !== 'off' } = {}) {
  const results = [];
  const paused = [];
  // Label today, and yesterday only if it hasn't been (a finished day's labels don't change).
  const yesterday = localDate(new Date(now.getTime() - 86400000));
  // Food for the held world, on the same clock as the write (brain/restock.js, nature.restock).
  // (only for a real write: a test's fake spawn must not add animals to the live world)
  if (spawnImpl === spawn) try { await require('../brain/restock').scheduledRestock({ why: 'with the weight write' }); } catch (err) { console.log(`[world] restock failed: ${err.message}`); }
  for (const layer of layers) {
    if (!LABELLERS[layer]) { results.push({ layer, error: 'no outcome labels for this layer yet' }); continue; }
    const days = [...(fs.existsSync(path.join(WRITE_LOGS, `${layer}-rows-${yesterday}.jsonl`)) ? [] : [yesterday]), localDate(now)];
    const lab = await run(process.execPath, [...(LABEL_ARGS[layer] || []), LABELLERS[layer], ...(LABEL_TAIL[layer] || []), '--days', days.join(',')], { spawnImpl });
    if (lab.code !== 0) { results.push({ layer, error: `labelling failed: ${lab.out.slice(-300)}` }); continue; }
    if (EXPERIENCE[layer]) { // what came of the body's own tries, relabelled from every day (learn/experience.js)
      const ex = await run(process.execPath, ['--max-old-space-size=8192', EXPERIENCE[layer]], { spawnImpl });
      for (const l of String(ex.out || '').split('\n').filter((x) => /^\[experience\]/.test(x))) console.log(l.slice(0, 600));
      if (ex.code !== 0) console.log(`[experience] labelling failed (the write goes on with the rows it has): ${String(ex.out || '').slice(-300)}`);
    }
    const log = path.join(WRITE_LOGS, `nightly-${layer}-${localDate(now)}.log`);
    if (pause) { paused.push(layer); results.push({ layer, started: true, paused: true, log }); continue; }
    let fd = 'ignore';
    try { fs.mkdirSync(WRITE_LOGS, { recursive: true }); fd = fs.openSync(log, 'a'); } catch (_) { /* no log file: still run */ }
    const env = { ...process.env, TRANSFORMERS_VERBOSITY: 'error', HF_HUB_DISABLE_PROGRESS_BARS: '1', PYTHONUNBUFFERED: '1' };
    try {
      const p = spawnImpl(python, [path.join(ROOT, 'agent', 'src', 'cortex', 'nightly_write.py'), '--layer', layer, '--reload', endpoint, ...targetArgs()],
        { cwd: ROOT, env, detached: true, windowsHide: true, stdio: ['ignore', fd, fd] });
      if (p && typeof p.unref === 'function') p.unref(); // survives the agent restarting
      results.push({ layer, started: true, log, pid: p && p.pid });
    } catch (err) {
      results.push({ layer, error: `could not start the write: ${err.message}` });
    }
    if (typeof fd === 'number') { try { fs.closeSync(fd); } catch (_) { /* fine */ } }
  }
  if (paused.length) { // one runner for all of them: they take the GPU in turn
    const log = path.join(WRITE_LOGS, `nightly-runner-${localDate(now)}.log`);
    for (const r of results) if (r.paused) r.log = log;
    let fd = 'ignore';
    try { fs.mkdirSync(WRITE_LOGS, { recursive: true }); fd = fs.openSync(log, 'a'); } catch (_) { /* no log file: still run */ }
    try {
      const p = spawnImpl(process.execPath, [__filename, '--paused', '--layers', paused.join(','), '--endpoint', endpoint],
        { cwd: ROOT, env: process.env, detached: true, windowsHide: true, stdio: ['ignore', fd, fd] });
      if (p && typeof p.unref === 'function') p.unref();
      for (const r of results) if (r.paused) r.pid = p && p.pid;
    } catch (err) {
      for (const r of results) if (r.paused) { delete r.started; r.error = `could not start the write: ${err.message}`; }
    }
    if (typeof fd === 'number') { try { fs.closeSync(fd); } catch (_) { /* fine */ } }
  }
  return results;
}

// WRITE_TARGET=auto (the default): each write aims at the layer's weakest answers, picked by the
// write itself (nightly_write.py, --only auto); off: every answer at once, as before.
const targetArgs = () => ((process.env.WRITE_TARGET || 'auto').trim().toLowerCase() === 'off' ? [] : ['--only', 'auto']);

const LOCK_MS = 60 * 60 * 1000; // a runner older than this is taken to have died

/** The model service's processes (python layer_service.py and the cmd window holding it), by PowerShell. */
function serviceProcs() {
  const { execFileSync } = require('child_process');
  const ps = "$s = Get-CimInstance Win32_Process -Filter \"Name='python.exe'\" | Where-Object { $_.CommandLine -like '*layer_service*' }; "
    + "$c = $s | ForEach-Object { Get-CimInstance Win32_Process -Filter \"ProcessId=$($_.ParentProcessId)\" } | Where-Object { $_.Name -eq 'cmd.exe' }; "
    + '@($s) + @($c) | Where-Object { $_ } | ForEach-Object { $_.ProcessId }';
  const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8', windowsHide: true });
  return out.split(/\s+/).map(Number).filter((n) => n > 0);
}

const live = {
  stop() { const ids = serviceProcs(); for (const id of ids) { try { process.kill(id); } catch (_) { /* gone */ } } return ids.length > 0; },
  // CORTEX_BAT (plan v1 Stage 1): which launcher brings the service back (start-cortex-onebase.bat = Qwen3-1.7B only).
  start() { const p = spawn('cmd.exe', ['/c', path.join(ROOT, 'windows', (process.env.CORTEX_BAT || 'start-cortex.bat').trim())], { cwd: ROOT, detached: true, windowsHide: true, stdio: 'ignore' }); p.unref(); },
  async healthy(endpoint) { try { const r = await fetch(`${endpoint}/health`, { signal: AbortSignal.timeout(5000) }); return r.ok ? await r.json() : null; } catch (_) { return null; } },
  write(layer, python) {
    const env = { ...process.env, TRANSFORMERS_VERBOSITY: 'error', HF_HUB_DISABLE_PROGRESS_BARS: '1', PYTHONUNBUFFERED: '1' };
    return run(python, [path.join(ROOT, 'agent', 'src', 'cortex', 'nightly_write.py'), '--layer', layer, ...targetArgs()], { env });
  },
  check(layer, python) { // enough rows to write? (nightly_write.py --check: no model loaded)
    return run(python, [path.join(ROOT, 'agent', 'src', 'cortex', 'nightly_write.py'), '--layer', layer, ...targetArgs(), '--check'], { env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  },
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

/**
 * pausedWrite({ layers, endpoint, ops, log }) -> [{ layer, code, result }]
 * Stops the model service, writes each layer, starts the service again (always, if it was
 * running), and waits up to 5 minutes for it to answer. A lock keeps two from running.
 */
async function pausedWrite({ layers, endpoint = 'http://127.0.0.1:3010', ops = live, log = console.log, dir = WRITE_LOGS,
  python = path.join(ROOT, 'agent', '.venv-laya', 'Scripts', 'python.exe'), now = () => new Date() }) {
  const lock = path.join(dir, 'write.lock');
  fs.mkdirSync(dir, { recursive: true });
  try {
    const held = JSON.parse(fs.readFileSync(lock, 'utf8'));
    if (now().getTime() - Date.parse(held.ts) < LOCK_MS) { log(`[write] another write is running (pid ${held.pid}, since ${held.ts}): not starting`); return []; }
  } catch (_) { /* no lock */ }
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, ts: now().toISOString() }));
  const out = [];
  let wasUp = false;
  try {
    // Only pause the live models for a layer that has enough to write (a new experiment waits
    // a few Minecraft days for rows; pausing for nothing each dawn would cost the bot its models).
    if (ops.check) {
      const ready = [];
      for (const layer of layers) {
        const c = await ops.check(layer, python);
        const res = String(c.out || '').split('\n').reverse().find((l) => l.startsWith('[write] RESULT '));
        let r = null; try { r = res ? JSON.parse(res.slice('[write] RESULT '.length)) : null; } catch (_) { /* unreadable */ }
        if (r && r.ready) ready.push(layer);
        else { log(`[write] ${now().toISOString()} ${layer}: not writing yet (${r ? r.skipped || 'not ready' : `check failed: ${String(c.out || '').slice(-300)}`}); models not paused`); out.push({ layer, code: c.code, result: r }); }
      }
      layers = ready;
      if (!layers.length) return out;
    }
    wasUp = ops.stop();
    log(`[write] ${now().toISOString()} ${wasUp ? 'models paused' : 'the model service was not running'}; writing ${layers.join(', ')}`);
    await ops.sleep(5000);
    for (const layer of layers) {
      const r = await ops.write(layer, python);
      const lines = String(r.out || '').split('\n').filter((l) => /^\[write\]/.test(l));
      for (const l of lines) log(l.slice(0, 1500));
      const res = lines.slice().reverse().find((l) => l.startsWith('[write] RESULT '));
      let result = null; try { result = res ? JSON.parse(res.slice('[write] RESULT '.length)) : null; } catch (_) { /* unreadable */ }
      out.push({ layer, code: r.code, result });
      if (r.code !== 0 && !result) log(`[write] ${layer} failed (exit ${r.code}): ${String(r.out || '').slice(-600)}`);
    }
  } finally {
    if (wasUp) {
      ops.start();
      let h = null;
      for (let k = 0; k < 30 && !h; k++) { await ops.sleep(10000); h = await ops.healthy(endpoint); }
      log(`[write] ${now().toISOString()} ${h ? `models back: patches ${JSON.stringify(h.patches || {})}` : 'models started but not answering after 5 minutes (see the CORTEX window)'}`);
    }
    try { fs.unlinkSync(lock); } catch (_) { /* gone */ }
  }
  return out;
}

if (require.main === module && process.argv.includes('--paused')) {
  require('dotenv').config({ path: path.join(ROOT, 'agent', '.env') });
  const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
  pausedWrite({ layers: arg('layers', '').split(',').filter(Boolean), endpoint: arg('endpoint', 'http://127.0.0.1:3010') })
    .catch((err) => { console.log(`[write] runner failed: ${err.message}`); process.exitCode = 1; });
}

module.exports = { runNightlyWrite, pausedWrite, lastResult, localDate, due, live, run };
