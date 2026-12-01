// SC runner (PROTOCOL.md): freeze check -> S1 collection (FA/FB, sampled rot read-out + 30 % logged uniform exploration) ->
// C3 critic (CPU, C1 continued) -> ONE signal gate on dev (STOP before any policy fit if invalid) -> S4 (GPU, from S1,
// write.lock) + implementation validity -> held-out new-skill + retention evaluation (S4 vs S1, ABBA blocks) -> ONE score.
// Resumable (state sandbox/sc/state.json); single instance (run_sc.lock with live pid); stops on any failure.
//   node run_sc.js
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFileSync, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sc'); const CORTEX = path.join(HOME, 'code', 'agent', 'src', 'cortex'); const PATCHES = path.join(HOME, 'code', 'logs', 'layers', 'patches');
const JOBS = path.join(HOME, 'jobs'); const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3018;
const STATE = path.join(HOME, 'state.json'); const LOCK = path.join(HOME, 'run_sc.lock'); const FREEZE = path.join(HOME, 'PROTOCOL-SC-FROZEN.json');
const WLOCK = path.join(M, 'logs', 'layers', 'write', 'write.lock');
const S1_SHA = '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c';
const FROZEN = { S1: [path.join(M, 'sandbox', 'sp4', 'frozen', 'S1-survival-sp3-a1.pt'), S1_SHA], S1served: [path.join(PATCHES, 'survival-sp4-S1.pt'), S1_SHA],
  C1: [path.join(M, 'sandbox', 'sp4', 'frozen', 'C1-critic-trained.json'), '3150ffffcafd8cf7b8f70106f1357576381c5ba53d2da5c7fbd55179d8503a28'],
  service: [path.join(CORTEX, 'layer_service.py'), '4eca88fc59a0011b194cf9fe14725fda292aae7a928cea2622b5cdfca1a7383c'] };
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const say = (s) => { const l = `[sc] ${iso()} ${s}`; console.log(l); fs.appendFileSync(path.join(HOME, 'sc.log'), l + '\n'); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }

function verifyFrozen(frozen = FROZEN, shaFn = sha) { for (const [k, [f, want]] of Object.entries(frozen)) if (shaFn(f) !== want) throw new Error(`immutable input changed: ${k}`); return true; }
function verifyCode(fr = readJson(FREEZE), shaFn = sha) { if (!fr || !fr.code) throw new Error('freeze record missing'); for (const [f, want] of Object.entries(fr.code)) if (shaFn(path.join(__dirname, f)) !== want) throw new Error(`frozen code changed: ${f}`); return true; }
const ARM = { init: ['S1', 'survival-sp4-S1.pt'], trained: ['S4', 'survival-sc-S4.pt'], collect: ['S1', 'survival-sp4-S1.pt'] };
function patchFor(arm) { const p = ARM[arm]; if (!p) throw new Error(`unknown arm ${arm}`); return p; }
// canonical execution: every step is the served model's own choice (qprobs present, served patch = arm, no critic costs,
// no frequency control, no forced act); collection steps may be logged uniform exploration (explored flag), eval steps may not.
function provenanceBad(eps, version, allowExplore) { return eps.flatMap((e) => e.steps.map((s) => ({ ...s, epForced: e.forced }))).filter((s) => !Array.isArray(s.qprobs) || s.costs || s.controlFreq || s.greedy === null || s.epForced || (version && s.patch !== version) || (!allowExplore && s.explored)); }
function nextJob(names, done) { return names.find((f) => !done[f]); }

let service = null;
async function startService() {
  if (service) return; if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const out = fs.openSync(path.join(HOME, 'service.log'), 'a');
  service = spawn(PY, [path.join(CORTEX, 'layer_service.py'), '--port', String(PORT), '--layers', 'gather'], { cwd: CORTEX, stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  for (let i = 0; i < 180; i++) { await sleep(2000); try { const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json(); if (h.loaded && h.loaded.gather) return; } catch (_) { /* not yet */ } }
  throw new Error('service did not come up');
}
async function stopService() { if (service) { killTree(service.pid); service = null; await sleep(3000); } }
async function point(arm, st) {
  const [which, file] = patchFor(arm); verifyFrozen();
  const want = which === 'S4' ? st.s4Sha : S1_SHA; if (!want || sha(path.join(PATCHES, file)) !== want) throw new Error(`checkpoint sha mismatch for ${which}`);
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: file, version: which, ts: iso(), by: 'survival-cumulative', note: `SC ${which} (sandbox service only)` });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== which) throw new Error(`patch not verified for ${which}: ${JSON.stringify(h.patches)}`);
  return which;
}
const envRun = (job, out) => { if (readJson(job).world !== 'flat') throw new Error('SC jobs are flat-world'); return execFileSync(process.execPath, [path.join(__dirname, 'scenv.js'), 'run', job, out], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3, env: { ...process.env, SP4_WORLD: 'flat' } }).toString(); };
function runPy(args, logName, maxMs) {
  return new Promise((res) => { const lf = fs.openSync(path.join(HOME, logName), 'a'); const p = spawn(PY, args, { cwd: __dirname, stdio: ['ignore', lf, lf], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
    const k = setTimeout(() => killTree(p.pid), maxMs); p.on('close', (c) => { clearTimeout(k); res(c); }); });
}
function runJob(dir, name, outDir) { // interrupted job: partial output kept aside, whole job rerun (predeclared)
  const outF = path.join(outDir, name.replace('.json', '.jsonl')); fs.mkdirSync(outDir, { recursive: true });
  if (fs.existsSync(outF)) fs.renameSync(outF, path.join(HOME, `partial-${Date.now()}-${path.basename(outF)}`));
  envRun(path.join(dir, name), outF); return outF;
}

async function step(st) {
  if (!fs.existsSync(FREEZE)) return 'WAIT protocol not frozen';
  verifyFrozen(); verifyCode();
  if (!st.jobs) { execFileSync(process.execPath, [path.join(__dirname, 'jobs_sc.js'), 'collect'], { cwd: __dirname }); st.jobs = iso(); return 'collect jobs written'; }
  const collects = fs.readdirSync(JOBS).filter((f) => f.startsWith('collect-')).sort(); st.collectDone = st.collectDone || {};
  const cn = nextJob(collects, st.collectDone);
  if (cn) { await startService(); const v = await point('collect', st); const t0 = Date.now(); const outF = runJob(JOBS, cn, path.join(HOME, 'collect'));
    const eps = lines(outF); const bad = provenanceBad(eps, v, true);
    if (bad.length) { st.failed = `provenance check failed in ${cn}: ${bad.length}`; return st.failed; }
    if (eps.length !== readJson(path.join(JOBS, cn)).episodes.length) { st.failed = `episode count mismatch in ${cn}`; return st.failed; }
    st.collectDone[cn] = { at: iso(), secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, outSha: sha(outF) }; return `collect ${cn} done (${eps.length} eps, ${st.collectDone[cn].secs}s)`; }
  const merged = path.join(HOME, 'collect', 'collect-all.jsonl');
  if (!st.collectSha) { await stopService(); fs.writeFileSync(merged, collects.map((f) => fs.readFileSync(path.join(HOME, 'collect', f.replace('.json', '.jsonl')), 'utf8').trim()).join('\n') + '\n'); st.collectSha = sha(merged); return `collection merged ${st.collectSha.slice(0, 12)}`; }
  if (sha(merged) !== st.collectSha) throw new Error('collection changed after merge');
  const C3 = path.join(HOME, 'c3');
  if (!st.c3) { const c = await runPy([path.join(__dirname, 'train_c3sc.py'), merged, '--out', C3], 'c3.log', 60 * 60e3); const rep = readJson(path.join(C3, 'c3-report.json'));
    if (c !== 0 || !rep) { st.failed = `C3 training failed (exit ${c})`; return st.failed; }
    st.c3 = { at: iso(), sha: rep.C3sha, rows: rep.rows, mseStart: rep.mseStart, mseBest: rep.mseBest, fireOnNewVal: rep.fireOnNewVal }; return `C3 fitted ${JSON.stringify(st.c3)}`; }
  if (!st.signal) { const out = execFileSync(process.execPath, [path.join(__dirname, 'signal_sc.js'), merged, path.join(C3, 'c3-report.json'), path.join(HOME, 'signal.json')], { cwd: __dirname }).toString();
    const sg = readJson(path.join(HOME, 'signal.json')); st.signal = { at: iso(), VALID: sg.VALID, explored: sg.explored, line: out.trim().slice(0, 1500) };
    if (!sg.VALID) { st.failed = `STOP (predeclared): signal gate INVALID on dev - no policy fit ${JSON.stringify(sg.explored)}`; return st.failed; }
    return `signal gate VALID ${JSON.stringify(sg.explored)}`; }
  if (!st.s4) {
    if (fs.existsSync(WLOCK)) return 'WAIT write.lock held';
    await stopService(); const c = await runPy([path.join(__dirname, 'train_s4.py'), merged, C3], 's4.log', 60 * 60e3);
    const rep = readJson(path.join(HOME, 's4-report.json')); if (c !== 0 || !rep || !rep.adapter) { st.failed = `S4 training failed (exit ${c})${rep && rep.validity ? ' ' + JSON.stringify(rep.validity) : ''}`; return st.failed; }
    st.s4 = { at: iso(), validity: rep.validity, adapter: rep.adapter, trainSecs: rep.trainSecs, states: rep.states, S1: rep.S1, S4: rep.S4 }; st.s4Sha = rep.adapter.sha;
    if (sha(path.join(PATCHES, 'survival-sc-S4.pt')) !== st.s4Sha) { st.failed = 'served S4 copy differs from trained S4'; return st.failed; }
    if (!rep.validity.PASS) { st.failed = `STOP: S4 implementation validity failed ${JSON.stringify(rep.validity)}`; return st.failed; }
    return `S4 trained; validity ${JSON.stringify(rep.validity)}`;
  }
  if (!st.evalJobs) { const ED = path.join(HOME, 'jobs-eval'); execFileSync(process.execPath, [path.join(__dirname, 'jobs_sc.js'), 'eval'], { cwd: __dirname, env: { ...process.env, SC_JOBS: ED } });
    const names = fs.readdirSync(ED).filter((f) => /^(newT|oldT)-/.test(f)).sort(); for (const f of names) fs.chmodSync(path.join(ED, f), 0o444);
    st.evalJobs = { at: iso(), n: names.length, sha: Object.fromEntries(names.map((f) => [f, sha(path.join(ED, f))])) }; return `eval jobs written (${names.length}), hashed, read-only`; }
  const ED = path.join(HOME, 'jobs-eval'); const EV = path.join(HOME, 'eval'); const names = Object.keys(st.evalJobs.sha).sort(); st.evalDone = st.evalDone || {};
  const en = nextJob(names, st.evalDone);
  if (en) { if (sha(path.join(ED, en)) !== st.evalJobs.sha[en]) throw new Error(`job file changed: ${en}`);
    const job = readJson(path.join(ED, en)); await startService(); const v = await point(job.arm, st); const t0 = Date.now(); const outF = runJob(ED, en, EV); const eps = lines(outF);
    const bad = provenanceBad(eps, v, false); if (bad.length) { st.failed = `provenance check failed in ${en}: ${bad.length}`; return st.failed; }
    if (eps.length !== job.episodes.length) { st.failed = `episode count ${eps.length} != ${job.episodes.length} in ${en}`; return st.failed; }
    st.evalDone[en] = { at: iso(), arm: job.arm, patch: v, secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, outSha: sha(outF) };
    return `eval ${en} (${v}) done in ${st.evalDone[en].secs}s [${Object.keys(st.evalDone).length}/${names.length}]`; }
  if (!st.score) { await stopService(); for (const f of names) if (sha(path.join(EV, f.replace('.json', '.jsonl'))) !== st.evalDone[f].outSha) throw new Error(`output changed before scoring: ${f}`);
    const out = execFileSync(process.execPath, [path.join(__dirname, 'score_sc.js'), EV], { cwd: __dirname }).toString(); st.score = iso(); st.verdict = out.trim().split('\n').pop().slice(0, 3000); return st.verdict; }
  st.finished = st.finished || iso(); return null;
}

if (require.main === module) {
  (async () => {
    const held = readJson(LOCK); if (held && alive(held.pid)) { console.log(`another run_sc.js is running (pid ${held.pid})`); return; }
    writeJson(LOCK, { pid: process.pid, ts: iso() }); const st = readJson(STATE, { created: iso() });
    try {
      for (let k = 0; k < 200 && !st.failed && !st.finished; k++) { const r = await step(st); writeJson(STATE, st); if (r == null || String(r).startsWith('WAIT')) { if (r) say(r); break; } say(r); }
    } catch (e) { st.errors = (st.errors || 0) + 1; say(`error: ${e.message}`); if (st.errors >= 3) st.failed = `3 errors: ${e.message}`; }
    finally { await stopService(); writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } say(`runner exit ${JSON.stringify({ failed: st.failed || null, finished: st.finished || null, errors: st.errors || 0 })}`); }
  })();
}
module.exports = { verifyFrozen, verifyCode, patchFor, provenanceBad, nextJob, FROZEN, ARM, startService, stopService, point, runJob, HOME, JOBS };
