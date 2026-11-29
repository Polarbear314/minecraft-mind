// SP4E: EXPLORATORY FIXED-CANDIDATE gameplay evaluation of the existing S2 vs its parent S1 (eligibility amendment after
// the offline G3 NO-GO; brief mindbot-fixed-S2-gameplay-retention-authorization-20261128.md; PROTOCOL-SP4E.md).
// Reuses, unchanged: jobs_s2.js `eval` definitions (seeds 6161/6262, ABBA blocks of 8), sp4env.js flat-world execution,
// score_s2.js one-score rule. Does NOT touch sandbox/sp4/state2.json (its NO-GO flag stays). No training.
//   node sp4e/run_e.js        (resumable; state sandbox/sp4e/state.json)
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFileSync, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const S4 = path.join(M, 'sandbox', 'sp4'); const HOME = path.join(M, 'sandbox', 'sp4e');
const SP4 = path.join(__dirname, '..', 'sp4');
const CORTEX = path.join(S4, 'code', 'agent', 'src', 'cortex'); const PATCHES = path.join(S4, 'code', 'logs', 'layers', 'patches');
const JOBS = path.join(HOME, 'jobs'); const EVAL = path.join(HOME, 'eval');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3014;
const STATE = path.join(HOME, 'state.json'); const LOCK = path.join(HOME, 'run_e.lock');
const FROZEN = { // immutable inputs, verified before every job
  S1: [path.join(S4, 'frozen', 'S1-survival-sp3-a1.pt'), '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c'],
  S2: [path.join(S4, 's2', 'survival-sp4-S2.pt'), '424e332d04d62756042b509938230ebf7553182cba0518ce8099a705066f9bb6'],
  S1served: [path.join(PATCHES, 'survival-sp4-S1.pt'), '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c'],
  S2served: [path.join(PATCHES, 'survival-sp4-S2.pt'), '424e332d04d62756042b509938230ebf7553182cba0518ce8099a705066f9bb6'],
};
const ARM_PATCH = { init: ['S1', 'survival-sp4-S1.pt'], trained: ['S2', 'survival-sp4-S2.pt'] };
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const say = (s) => { const l = `[sp4e] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'sp4e.log'), l + '\n'); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }

function verifyFrozen(frozen = FROZEN, shaFn = sha) {
  for (const [k, [f, want]] of Object.entries(frozen)) if (shaFn(f) !== want) throw new Error(`immutable input changed: ${k}`);
  return true;
}
function patchFor(arm) { const p = ARM_PATCH[arm]; if (!p) throw new Error(`unknown arm ${arm}`); return p; }
// canonical execution: every step chosen by the served Qwen rot read-out; no critic costs, no frequency control, no forced act
function provenanceBad(eps, version) {
  return eps.flatMap((e) => e.steps.map((s) => ({ ...s, epForced: e.forced }))).filter((s) => !Array.isArray(s.qprobs) || s.costs || s.controlFreq || s.greedy === null || s.epForced || (version && s.patch !== version));
}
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
async function point(arm) {
  const [which, file] = patchFor(arm); verifyFrozen();
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: file, version: which, ts: iso(), by: 'sp4e', note: `SP4E ${which} (sandbox service only)` });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== which) throw new Error(`patch not verified for ${which}: ${JSON.stringify(h.patches)}`);
  return which;
}
const envRun = (job, out) => { const w = readJson(job).world; if (w !== 'flat') throw new Error('eval jobs are flat-world'); return execFileSync(process.execPath, [path.join(SP4, 'sp4env.js'), 'run', job, out], { cwd: SP4, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3, env: { ...process.env, SP4_WORLD: w } }).toString(); };

async function step(st) {
  if (!fs.existsSync(path.join(HOME, 'PROTOCOL-SP4E-FROZEN'))) return 'WAIT protocol not frozen';
  if (fs.existsSync(path.join(M, 'logs', 'layers', 'write', 'write.lock'))) return 'WAIT write.lock held';
  verifyFrozen();
  if (!st.jobs) {
    execFileSync(process.execPath, [path.join(SP4, 'jobs_s2.js'), 'eval'], { cwd: SP4, env: { ...process.env, SP4_JOBS2: JOBS } });
    const names = fs.readdirSync(JOBS).filter((f) => /^(newT|oldT)-/.test(f)).sort();
    st.jobs = { at: iso(), n: names.length, sha: Object.fromEntries(names.map((f) => [f, sha(path.join(JOBS, f))])) };
    for (const f of names) fs.chmodSync(path.join(JOBS, f), 0o444);
    return `eval jobs written (${names.length}), hashed, read-only`;
  }
  const names = Object.keys(st.jobs.sha).sort(); st.done = st.done || {};
  const en = nextJob(names, st.done);
  if (en) {
    if (sha(path.join(JOBS, en)) !== st.jobs.sha[en]) throw new Error(`job file changed: ${en}`);
    const job = readJson(path.join(JOBS, en)); const outF = path.join(EVAL, en.replace('.json', '.jsonl'));
    if (fs.existsSync(outF)) { // interrupted job: partial output kept aside, whole job rerun (predeclared handling)
      fs.renameSync(outF, path.join(HOME, `partial-${Date.now()}-${path.basename(outF)}`)); st.restarts = (st.restarts || 0) + 1;
    }
    await startService(); const v = await point(job.arm); fs.mkdirSync(EVAL, { recursive: true });
    const t0 = Date.now(); envRun(path.join(JOBS, en), outF); const eps = lines(outF);
    const bad = provenanceBad(eps, v);
    if (bad.length) { st.failed = `provenance check failed in ${en}: ${bad.length}`; return st.failed; }
    if (eps.length !== job.episodes.length) { st.failed = `episode count ${eps.length} != ${job.episodes.length} in ${en}`; return st.failed; }
    st.done[en] = { at: iso(), arm: job.arm, patch: v, secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, outSha: sha(outF) };
    return `eval ${en} (${v}) done in ${st.done[en].secs}s [${Object.keys(st.done).length}/${names.length}]`;
  }
  if (!st.score) {
    await stopService();
    for (const f of names) if (sha(path.join(EVAL, f.replace('.json', '.jsonl'))) !== st.done[f].outSha) throw new Error(`output changed before scoring: ${f}`);
    const out = execFileSync(process.execPath, [path.join(SP4, 'score_s2.js'), EVAL], { cwd: SP4 }).toString();
    st.score = iso(); st.verdict = out.trim().split('\n').pop().slice(0, 2000); return st.verdict;
  }
  st.finished = st.finished || iso(); return null;
}

if (require.main === module) {
  (async () => {
    const held = readJson(LOCK); if (held && alive(held.pid)) { console.log('another run_e.js is running'); return; }
    writeJson(LOCK, { pid: process.pid, ts: iso() });
    const st = readJson(STATE, { created: iso() });
    try {
      for (let k = 0; k < 80 && !st.failed && !st.finished; k++) {
        const r = await step(st); writeJson(STATE, st);
        if (r == null || String(r).startsWith('WAIT')) { if (r) say(r); break; }
        say(r);
      }
    } catch (e) { st.errors = (st.errors || 0) + 1; say(`error: ${e.message}`); if (st.errors >= 3) st.failed = `3 errors: ${e.message}`; }
    finally { await stopService(); writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } }
  })();
}
module.exports = { verifyFrozen, patchFor, provenanceBad, nextJob, FROZEN, ARM_PATCH };
