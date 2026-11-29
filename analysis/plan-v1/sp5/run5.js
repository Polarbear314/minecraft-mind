// SP5 runner (PROTOCOL-SP5.md): freeze check -> UG motor probe -> S2 collection (TB/TC, 30 % logged exploration) ->
// S3 (GPU, from S2, write.lock; target = one-hot C2 argmin, the one correction) + validity checks ->
// held-out new-skill + retention evaluation (S3 vs S2) -> one score. Resumable; state sandbox/sp5/state.json.  node sp5/run5.js
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFileSync, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sp5'); const CORTEX = path.join(HOME, 'code', 'agent', 'src', 'cortex'); const PATCHES = path.join(HOME, 'code', 'logs', 'layers', 'patches');
const JOBS = path.join(HOME, 'jobs'); const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3014;
const STATE = path.join(HOME, 'state.json'); const LOCK = path.join(HOME, 'run5.lock');
const S2_SHA = '424e332d04d62756042b509938230ebf7553182cba0518ce8099a705066f9bb6';
const FROZEN = { S2: [path.join(M, 'sandbox', 'sp4', 's2', 'survival-sp4-S2.pt'), S2_SHA], S2served: [path.join(PATCHES, 'survival-sp4-S2.pt'), S2_SHA],
  C2: [path.join(M, 'sandbox', 'sp4', 'c2', 'C2.json'), '891502b6c76e9750149caf8dc874057716611e07e4321838ef83670c2924729e'] };
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const say = (s) => { const l = `[sp5] ${iso()} ${s}`; console.log(l); fs.appendFileSync(path.join(HOME, 'sp5.log'), l + '\n'); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
const med = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };

function verifyFrozen(frozen = FROZEN, shaFn = sha) { for (const [k, [f, want]] of Object.entries(frozen)) if (shaFn(f) !== want) throw new Error(`immutable input changed: ${k}`); return true; }
const ARM = { init: ['S2', 'survival-sp4-S2.pt'], trained: ['S3', 'survival-sp5-S3.pt'], collect: ['S2', 'survival-sp4-S2.pt'] };
function patchFor(arm) { const p = ARM[arm]; if (!p) throw new Error(`unknown arm ${arm}`); return p; }
function provenanceBad(eps, version) { return eps.flatMap((e) => e.steps.map((s) => ({ ...s, epForced: e.forced }))).filter((s) => !Array.isArray(s.qprobs) || s.costs || s.controlFreq || s.greedy === null || s.epForced || (version && s.patch !== version)); }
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
  const want = which === 'S3' ? st.s3Sha : S2_SHA; if (!want || sha(path.join(PATCHES, file)) !== want) throw new Error(`checkpoint sha mismatch for ${which}`);
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: file, version: which, ts: iso(), by: 'sp5', note: `SP5 ${which} (sandbox service only)` });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== which) throw new Error(`patch not verified for ${which}: ${JSON.stringify(h.patches)}`);
  return which;
}
const envRun = (job, out) => { const w = readJson(job).world; if (w !== 'flat') throw new Error('SP5 jobs are flat-world'); return execFileSync(process.execPath, [path.join(__dirname, 'sp5env.js'), 'run', job, out], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3, env: { ...process.env, SP4_WORLD: w } }).toString(); };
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
  if (!fs.existsSync(path.join(HOME, 'PROTOCOL-SP5-FROZEN'))) return 'WAIT protocol not frozen';
  verifyFrozen();
  if (!st.jobs) { for (const c of ['probe', 'collect']) execFileSync(process.execPath, [path.join(__dirname, 'jobs_s5.js'), c], { cwd: __dirname }); st.jobs = iso(); return 'probe/collect jobs written'; }
  if (!st.probe) {
    const pj = fs.readdirSync(JOBS).filter((f) => f.startsWith('probe-')).sort(); st.probeDone = st.probeDone || {};
    const nxt = nextJob(pj, st.probeDone); if (nxt) { runJob(JOBS, nxt, path.join(HOME, 'probe')); st.probeDone[nxt] = iso(); return `probe ${nxt} done`; }
    const free = []; const flagged = [];
    for (const f of pj) for (const e of lines(path.join(HOME, 'probe', f.replace('.json', '.jsonl')))) for (const s of e.steps) { if (s.act === 'stay' || s.serverMoved == null) continue; const k = ['+x', '-x', '+z', '-z'].indexOf(s.act); (s.raw.blocked[k] ? flagged : free).push(s.serverMoved); }
    st.probe = { freeSteps: free.length, freeMedian: med(free), flaggedSteps: flagged.length, flaggedMedian: med(flagged), valid: free.length > 0 && med(free) >= 1.0 && (!flagged.length || med(flagged) < 0.5), at: iso() };
    if (!st.probe.valid) { st.failed = `STOP: UG motor/observation probe invalid ${JSON.stringify(st.probe)}`; return st.failed; }
    return `UG probe valid ${JSON.stringify(st.probe)}`;
  }
  const collects = fs.readdirSync(JOBS).filter((f) => f.startsWith('collect-')).sort(); st.collectDone = st.collectDone || {};
  const cn = nextJob(collects, st.collectDone);
  if (cn) { await startService(); const v = await point('collect', st); const t0 = Date.now(); const outF = runJob(JOBS, cn, path.join(HOME, 'collect'));
    const eps = lines(outF); const bad = eps.flatMap((e) => e.steps).filter((s) => !Array.isArray(s.qprobs) || s.costs || s.controlFreq || s.patch !== v);
    if (bad.length) { st.failed = `provenance check failed in ${cn}: ${bad.length}`; return st.failed; }
    st.collectDone[cn] = { at: iso(), secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, outSha: sha(outF) }; return `collect ${cn} done (${eps.length} eps, ${st.collectDone[cn].secs}s)`; }
  const merged = path.join(HOME, 'collect', 'collect-all.jsonl');
  if (!st.collectSha) { await stopService(); fs.writeFileSync(merged, collects.map((f) => fs.readFileSync(path.join(HOME, 'collect', f.replace('.json', '.jsonl')), 'utf8').trim()).join('\n') + '\n'); st.collectSha = sha(merged); return `collection merged ${st.collectSha.slice(0, 12)}`; }
  if (!st.s3) {
    if (fs.existsSync(path.join(M, 'logs', 'layers', 'write', 'write.lock'))) return 'WAIT write.lock held';
    await stopService(); const c = await runPy([path.join(__dirname, 'train_s3.py'), merged], 's3.log', 50 * 60e3);
    const rep = readJson(path.join(HOME, 's3', 's3-report.json')); if (c !== 0 || !rep) { st.failed = `S3 training failed (exit ${c})`; return st.failed; }
    st.s3 = { at: iso(), validity: rep.validity, adapter: rep.adapter, trainSecs: rep.trainSecs, S2: rep.S2, S3: rep.S3 }; st.s3Sha = rep.adapter.sha;
    if (!rep.validity.PASS) { st.failed = `STOP: S3 implementation validity failed ${JSON.stringify(rep.validity)}`; return st.failed; }
    return `S3 trained; validity ${JSON.stringify(rep.validity)}`;
  }
  if (!st.evalJobs) { const ED = path.join(HOME, 'jobs-eval'); execFileSync(process.execPath, [path.join(__dirname, 'jobs_s5.js'), 'eval'], { cwd: __dirname, env: { ...process.env, SP5_JOBS: ED } });
    const names = fs.readdirSync(ED).filter((f) => /^(newT|oldT)-/.test(f)).sort(); for (const f of names) fs.chmodSync(path.join(ED, f), 0o444);
    st.evalJobs = { at: iso(), n: names.length, sha: Object.fromEntries(names.map((f) => [f, sha(path.join(ED, f))])) }; return `eval jobs written (${names.length}), hashed, read-only`; }
  const ED = path.join(HOME, 'jobs-eval'); const EV = path.join(HOME, 'eval'); const names = Object.keys(st.evalJobs.sha).sort(); st.evalDone = st.evalDone || {};
  const en = nextJob(names, st.evalDone);
  if (en) { if (sha(path.join(ED, en)) !== st.evalJobs.sha[en]) throw new Error(`job file changed: ${en}`);
    const job = readJson(path.join(ED, en)); await startService(); const v = await point(job.arm, st); const t0 = Date.now(); const outF = runJob(ED, en, EV); const eps = lines(outF);
    const bad = provenanceBad(eps, v); if (bad.length) { st.failed = `provenance check failed in ${en}: ${bad.length}`; return st.failed; }
    if (eps.length !== job.episodes.length) { st.failed = `episode count ${eps.length} != ${job.episodes.length} in ${en}`; return st.failed; }
    st.evalDone[en] = { at: iso(), arm: job.arm, patch: v, secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, outSha: sha(outF) };
    return `eval ${en} (${v}) done in ${st.evalDone[en].secs}s [${Object.keys(st.evalDone).length}/${names.length}]`; }
  if (!st.score) { await stopService(); for (const f of names) if (sha(path.join(EV, f.replace('.json', '.jsonl'))) !== st.evalDone[f].outSha) throw new Error(`output changed before scoring: ${f}`);
    const out = execFileSync(process.execPath, [path.join(__dirname, 'score_s5.js'), EV], { cwd: __dirname }).toString(); st.score = iso(); st.verdict = out.trim().split('\n').pop().slice(0, 2000); return st.verdict; }
  st.finished = st.finished || iso(); return null;
}

if (require.main === module) {
  (async () => {
    const held = readJson(LOCK); if (held && alive(held.pid)) { console.log('another run5.js is running'); return; }
    writeJson(LOCK, { pid: process.pid, ts: iso() }); const st = readJson(STATE, { created: iso() });
    try {
      for (let k = 0; k < 120 && !st.failed && !st.finished; k++) { const r = await step(st); writeJson(STATE, st); if (r == null || String(r).startsWith('WAIT')) { if (r) say(r); break; } say(r); }
    } catch (e) { st.errors = (st.errors || 0) + 1; say(`error: ${e.message}`); if (st.errors >= 3) st.failed = `3 errors: ${e.message}`; }
    finally { await stopService(); writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } }
  })();
}
module.exports = { verifyFrozen, patchFor, provenanceBad, nextJob, FROZEN, ARM, startService, stopService, point, runJob, HOME };
