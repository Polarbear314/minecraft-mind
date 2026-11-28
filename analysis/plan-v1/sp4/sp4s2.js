// SP4 Stage 2 runner (PROTOCOL-SP4.md Stage 2): authorisation + freeze check -> TC probes -> S1 collection in TB/TC ->
// obstruction-matters stop check -> C2 (CPU, from C1 + replay) -> S2 (GPU, from S1, write.lock) -> offline gates ->
// new-skill + retention evaluation (S2 vs S1) -> one score. Resumable; state sandbox/sp4/state2.json.  node sp4s2.js
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFileSync, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sp4'); const CODE = path.join(HOME, 'code'); const CORTEX = path.join(CODE, 'agent', 'src', 'cortex');
const PATCHES = path.join(CODE, 'logs', 'layers', 'patches'); const J2 = path.join(HOME, 'jobs2');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3014;
const STATE = path.join(HOME, 'state2.json'); const LOCK = path.join(HOME, 'sp4s2.lock');
const S1_SHA = '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c';
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => { const l = `[sp4s2] ${iso()} ${s}`; console.log(l); fs.appendFileSync(path.join(HOME, 'sp4.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }

let service = null;
async function startService() {
  if (service) return; if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const out = fs.openSync(path.join(HOME, 'service.log'), 'a');
  service = spawn(PY, [path.join(CORTEX, 'layer_service.py'), '--port', String(PORT), '--layers', 'gather'], { cwd: CORTEX, stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  for (let i = 0; i < 180; i++) { await sleep(2000); try { const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json(); if (h.loaded && h.loaded.gather) return; } catch (_) { /* not yet */ } }
  throw new Error('service did not come up');
}
async function stopService() { if (service) { killTree(service.pid); service = null; await sleep(3000); } }
async function point(which, st) { // which: 'S1' | 'S2'
  const file = which === 'S2' ? 'survival-sp4-S2.pt' : 'survival-sp4-S1.pt'; const want = which === 'S2' ? st.s2Sha : S1_SHA;
  if (!want || sha(path.join(PATCHES, file)) !== want) throw new Error(`checkpoint sha mismatch for ${which}`);
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: file, version: which, ts: iso(), by: 'sp4s2', note: `SP4 Stage 2 ${which} (sandbox service only)` });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== which) throw new Error(`patch not verified for ${which}: ${JSON.stringify(h.patches)}`);
  return which;
}
const envRun = (job, out) => { const w = readJson(job).world; if (w !== 'flat') throw new Error('stage-2 jobs are flat-world'); return execFileSync(process.execPath, [path.join(__dirname, 'sp4env.js'), 'run', job, out], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3, env: { ...process.env, SP4_WORLD: w } }).toString(); };
const med = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
function runPy(args, logName, maxMs) {
  return new Promise((res) => { const lf = fs.openSync(path.join(HOME, logName), 'a'); const p = spawn(PY, args, { cwd: __dirname, stdio: ['ignore', lf, lf], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
    const k = setTimeout(() => killTree(p.pid), maxMs); p.on('close', (c) => { clearTimeout(k); res(c); }); });
}

async function step(st) {
  if (!fs.existsSync(path.join(HOME, 'STAGE2-AUTHORIZED.json'))) return 'WAIT Stage 2 not authorised by the Stage-1 branch rule';
  if (!fs.existsSync(path.join(HOME, 'PROTOCOL-STAGE2-FROZEN'))) return 'WAIT Stage 2 protocol not frozen';
  if (!fs.existsSync(path.join(HOME, 'arena-flat-s2.json'))) return 'WAIT stage-2 layouts not prepared';
  if (!fs.existsSync(J2)) { for (const c of ['probe', 'collect']) execFileSync(process.execPath, [path.join(__dirname, 'jobs_s2.js'), c], { cwd: __dirname }); return 'stage-2 probe/collect jobs written'; }
  if (!st.probe) {
    const pj = fs.readdirSync(J2).filter((f) => f.startsWith('probe-')).sort(); fs.mkdirSync(path.join(HOME, 'probe2'), { recursive: true });
    const nxt = pj.find((f) => lines(path.join(HOME, 'probe2', f.replace('.json', '.jsonl'))).length < readJson(path.join(J2, f)).episodes.length);
    if (nxt) { envRun(path.join(J2, nxt), path.join(HOME, 'probe2', nxt.replace('.json', '.jsonl'))); return `probe ${nxt} done`; }
    const free = []; const flagged = [];
    for (const f of pj) for (const e of lines(path.join(HOME, 'probe2', f.replace('.json', '.jsonl')))) for (const s of e.steps) { if (s.act === 'stay' || s.serverMoved == null) continue; const k = ['+x', '-x', '+z', '-z'].indexOf(s.act); (s.raw.blocked[k] ? flagged : free).push(s.serverMoved); }
    st.probe = { freeSteps: free.length, freeMedian: med(free), flaggedSteps: flagged.length, flaggedMedian: med(flagged), valid: free.length > 0 && med(free) >= 1.0 && (!flagged.length || med(flagged) < 0.5), at: iso() };
    if (!st.probe.valid) { st.failed = `STOP: TC motor/observation probe invalid ${JSON.stringify(st.probe)}`; return st.failed; }
    return `TC probe valid ${JSON.stringify(st.probe)}`;
  }
  const collects = fs.readdirSync(J2).filter((f) => f.startsWith('collect-')).sort(); st.collectDone = st.collectDone || {};
  const cn = collects.find((f) => !st.collectDone[f]);
  if (cn) { await startService(); await point('S1', st); const outF = path.join(HOME, 'collect2', cn.replace('.json', '.jsonl')); fs.mkdirSync(path.dirname(outF), { recursive: true });
    const t0 = Date.now(); envRun(path.join(J2, cn), outF);
    const bad = lines(outF).flatMap((e) => e.steps).filter((s) => !Array.isArray(s.qprobs) || s.costs || s.controlFreq);
    if (bad.length) { st.failed = `provenance check failed in ${cn}: ${bad.length}`; return st.failed; }
    st.collectDone[cn] = { at: iso(), secs: Math.round((Date.now() - t0) / 1000), episodes: lines(outF).length }; return `collect ${cn} done (${st.collectDone[cn].episodes} eps, ${st.collectDone[cn].secs}s)`; }
  const merged = path.join(HOME, 'collect2', 'collect-all.jsonl');
  if (!st.blockcheck) { await stopService(); fs.writeFileSync(merged, collects.map((f) => fs.readFileSync(path.join(HOME, 'collect2', f.replace('.json', '.jsonl')), 'utf8').trim()).join('\n') + '\n');
    st.collectSha = sha(merged); st.blockcheck = JSON.parse(execFileSync(PY, [path.join(__dirname, 'blockcheck.py'), merged]).toString().trim());
    if (!st.blockcheck.matters) { st.failed = `STOP: obstruction does not measurably change outcomes ${JSON.stringify(st.blockcheck)}`; return st.failed; }
    return `obstruction matters ${JSON.stringify(st.blockcheck)}`; }
  if (!st.c2) { const c = await runPy([path.join(__dirname, 'train_c2.py'), merged, '--out', path.join(HOME, 'c2')], 'c2.log', 30 * 60e3);
    const rep = readJson(path.join(HOME, 'c2', 'c2-report.json')); if (c !== 0 || !rep) { st.failed = `C2 fit failed (exit ${c})`; return st.failed; }
    st.c2 = { at: iso(), sha: rep.C2sha, mseBest: rep.mseBest, blocked: rep.blockedOnNewVal }; return `C2 fitted ${JSON.stringify(st.c2)}`; }
  if (!st.s2) {
    if (fs.existsSync(path.join(M, 'logs', 'layers', 'write', 'write.lock'))) return 'WAIT write.lock held';
    const c = await runPy([path.join(__dirname, 'train_s2.py'), merged, path.join(HOME, 'c2')], 's2.log', 50 * 60e3);
    const rep = readJson(path.join(HOME, 's2', 's2-report.json')); if (c !== 0 || !rep) { st.failed = `S2 training failed (exit ${c})`; return st.failed; }
    st.s2 = { at: iso(), gates: rep.gates, adapter: rep.adapter, trainSecs: rep.trainSecs }; st.s2Sha = rep.adapter.sha;
    if (!(rep.gates.G1_movedFromS1 && rep.gates.G3_ceNewVal)) { st.failed = `NO-GO: S2 offline gates ${JSON.stringify(rep.gates)}`; return st.failed; }
    return `S2 trained, gates ${JSON.stringify(rep.gates)}`;
  }
  if (!st.evalJobs) { execFileSync(process.execPath, [path.join(__dirname, 'jobs_s2.js'), 'eval'], { cwd: __dirname }); st.evalJobs = iso(); return 'stage-2 eval jobs written'; }
  const evals = fs.readdirSync(J2).filter((f) => /^(newT|oldT)-/.test(f)).sort(); st.evalDone = st.evalDone || {};
  const en = evals.find((f) => !st.evalDone[f]);
  if (en) { const job = readJson(path.join(J2, en)); await startService(); const v = await point(job.arm === 'trained' ? 'S2' : 'S1', st);
    const outF = path.join(HOME, 'eval2', en.replace('.json', '.jsonl')); fs.mkdirSync(path.dirname(outF), { recursive: true });
    const t0 = Date.now(); envRun(path.join(J2, en), outF);
    const bad = lines(outF).flatMap((e) => e.steps).filter((s) => !Array.isArray(s.qprobs) || s.costs || s.controlFreq || s.greedy === null);
    if (bad.length) { st.failed = `provenance check failed in ${en}: ${bad.length}`; return st.failed; }
    st.evalDone[en] = { at: iso(), patch: v, secs: Math.round((Date.now() - t0) / 1000) }; return `eval ${en} (${v}) done in ${st.evalDone[en].secs}s`; }
  if (!st.score) { await stopService(); const out = execFileSync(process.execPath, [path.join(__dirname, 'score_s2.js'), path.join(HOME, 'eval2')], { cwd: __dirname }).toString(); st.score = iso(); st.verdict = out.trim().split('\n').pop().slice(0, 1500); return st.verdict; }
  st.finished = st.finished || iso(); return null;
}

(async () => {
  const held = readJson(LOCK); if (held && alive(held.pid)) { console.log('another sp4s2.js is running'); return; }
  writeJson(LOCK, { pid: process.pid, ts: iso() });
  const st = readJson(STATE, { created: iso() });
  try { for (let k = 0; k < 80 && !st.failed && !st.finished; k++) { const r = await step(st); writeJson(STATE, st); if (r == null || String(r).startsWith('WAIT')) { if (r) say(r); break; } say(r); } }
  catch (e) { st.errors = (st.errors || 0) + 1; say(`error: ${e.message}`); if (st.errors >= 3) st.failed = `3 errors: ${e.message}`; }
  finally { await stopService(); writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } }
})();
