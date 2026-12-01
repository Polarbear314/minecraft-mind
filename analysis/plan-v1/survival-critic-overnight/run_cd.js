// CD runner (PROTOCOL-FROZEN.md): freeze check -> jobs (hashed, read-only) -> 24 diagnostic jobs in ABBA order on DEV
// layout FC (c3-direct vs S1, same served S1 throughout) -> ONE score. Resumable (sandbox/sco/state-cd.json); single
// instance (run_cd.lock with live pid); stops on identity/frozen-code/provenance failure, 3 errors, or the safety stop.
//   node run_cd.js
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFileSync, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sco'); const CORTEX = path.join(HOME, 'code', 'agent', 'src', 'cortex'); const PATCHES = path.join(HOME, 'code', 'logs', 'layers', 'patches');
const JOBS = path.join(HOME, 'jobs-cd'); const OUT = path.join(HOME, 'diag'); const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3018;
const STATE = path.join(HOME, 'state-cd.json'); const LOCK = path.join(HOME, 'run_cd.lock'); const FREEZE = path.join(__dirname, 'PROTOCOL-FROZEN.json');
const S1_SHA = '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c'; const C3_SHA = '2006f1a5dd90cc3943f243cfc7a0f242636d8302b72f060866e697f4fbb0bb7d';
const FROZEN = { S1: [path.join(M, 'sandbox', 'sp4', 'frozen', 'S1-survival-sp3-a1.pt'), S1_SHA], S1served: [path.join(PATCHES, 'survival-sp4-S1.pt'), S1_SHA],
  C3: [path.join(M, 'sandbox', 'sc', 'c3', 'C3.json'), C3_SHA], service: [path.join(CORTEX, 'layer_service.py'), '4eca88fc59a0011b194cf9fe14725fda292aae7a928cea2622b5cdfca1a7383c'] };
const SAFETY_DEATHS = 12; // hard stop: >= 12 deaths in either arm (of 96) ends the run as UNSAFE (reported, not rerun)
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const say = (s) => { const l = `[cd] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'cd.log'), l + '\n'); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function verifyFrozen(frozen = FROZEN, shaFn = sha) { for (const [k, [f, want]] of Object.entries(frozen)) if (shaFn(f) !== want) throw new Error(`immutable input changed: ${k}`); return true; }
function verifyCode(fr = readJson(FREEZE), shaFn = sha) { if (!fr || !fr.code) throw new Error('freeze record missing'); for (const [f, want] of Object.entries(fr.code)) if (shaFn(path.join(__dirname, f)) !== want) throw new Error(`frozen code changed: ${f}`); return true; }

// Provenance. init: S1's own greedy argmax (qprobs, served S1, no costs/critic/explore/control). c3: the executed act is C3's
// argmin of its own logged costs (lowest index on ties), S1 shadow logged, no exploration/control/forcing.
function argmin(c) { let g = 0; for (let k = 1; k < c.length; k++) if (c[k] < c[g] - 1e-9) g = k; return g; }
function provenanceBad(eps, armName, version) {
  return eps.flatMap((e) => e.steps.map((s) => ({ ...s, epForced: e.forced, epArm: e.arm }))).filter((s) => {
    if (s.epArm !== armName || s.epForced || s.explored || s.controlFreq || !Array.isArray(s.qprobs) || s.patch !== version) return true;
    const qg = s.qprobs.indexOf(Math.max(...s.qprobs));
    if (armName === 'init') return !!s.costs || s.criticChosen || s.greedy !== qg || s.a !== qg;
    return !s.criticChosen || !Array.isArray(s.costs) || s.costs.length !== 5 || !s.costs.every(Number.isFinite) || s.a !== argmin(s.costs) || s.s1Greedy !== qg;
  });
}

let service = null;
async function startService() {
  if (service) return; if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const out = fs.openSync(path.join(HOME, 'service-cd.log'), 'a');
  service = spawn(PY, [path.join(CORTEX, 'layer_service.py'), '--port', String(PORT), '--layers', 'gather'], { cwd: CORTEX, stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  for (let i = 0; i < 180; i++) { await sleep(2000); try { const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json(); if (h.loaded && h.loaded.gather) return; } catch (_) { /* not yet */ } }
  throw new Error('service did not come up');
}
async function stopService() { if (service) { killTree(service.pid); service = null; await sleep(3000); } }
async function pointS1() {
  verifyFrozen();
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: 'survival-sp4-S1.pt', version: 'S1', ts: iso(), by: 'survival-critic-overnight', note: 'CD diagnostic: S1 (sandbox/sco service only)' });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== 'S1') throw new Error(`patch not verified: ${JSON.stringify(h.patches)}`);
  return 'S1';
}
const envRun = (job, out) => execFileSync(process.execPath, [path.join(__dirname, 'cdenv.js'), 'run', job, out], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3600e3, env: { ...process.env, SP4_WORLD: 'flat' } }).toString();
function runJob(name) { // interrupted job: partial output kept aside, whole job rerun (predeclared)
  const outF = path.join(OUT, name.replace('.json', '.jsonl')); fs.mkdirSync(OUT, { recursive: true });
  if (fs.existsSync(outF)) fs.renameSync(outF, path.join(HOME, `partial-${Date.now()}-${path.basename(outF)}`));
  envRun(path.join(JOBS, name), outF); return outF;
}

async function step(st) {
  if (!fs.existsSync(FREEZE)) return 'WAIT protocol not frozen';
  verifyFrozen(); verifyCode();
  if (!st.jobs) { execFileSync(process.execPath, [path.join(__dirname, 'jobs_cd.js')], { cwd: __dirname }); const names = fs.readdirSync(JOBS).filter((f) => /^cd-\d{3}-(c3|init)\.json$/.test(f)).sort();
    if (names.length !== 24) throw new Error(`expected 24 jobs, got ${names.length}`); for (const f of names) fs.chmodSync(path.join(JOBS, f), 0o444);
    st.jobs = { at: iso(), sha: Object.fromEntries(names.map((f) => [f, sha(path.join(JOBS, f))])) }; return 'diagnostic jobs written (24), hashed, read-only'; }
  const names = Object.keys(st.jobs.sha).sort(); st.done = st.done || {};
  const n = names.find((f) => !st.done[f]);
  if (n) { if (sha(path.join(JOBS, n)) !== st.jobs.sha[n]) throw new Error(`job file changed: ${n}`);
    const job = readJson(path.join(JOBS, n)); await startService(); const v = await pointS1(); const t0 = Date.now(); const outF = runJob(n); const eps = lines(outF);
    const bad = provenanceBad(eps, job.arm, v); if (bad.length) { st.failed = `provenance check failed in ${n}: ${bad.length}`; return st.failed; }
    if (eps.length !== job.episodes.length) { st.failed = `episode count ${eps.length} != ${job.episodes.length} in ${n}`; return st.failed; }
    st.done[n] = { at: iso(), arm: job.arm, served: v, secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, deaths: eps.filter((e) => e.died).length, meanDamage: eps.reduce((s, e) => s + e.damage, 0) / eps.length, outSha: sha(outF) };
    const deaths = (a) => Object.values(st.done).filter((d) => d.arm === a).reduce((s, d) => s + d.deaths, 0);
    if (deaths('c3') >= SAFETY_DEATHS || deaths('init') >= SAFETY_DEATHS) { st.failed = `SAFETY STOP: deaths c3 ${deaths('c3')} / S1 ${deaths('init')}`; return st.failed; }
    return `${n} (${job.arm}) done in ${st.done[n].secs}s [${Object.keys(st.done).length}/${names.length}]`; }
  if (!st.score) { await stopService(); for (const f of names) if (sha(path.join(OUT, f.replace('.json', '.jsonl'))) !== st.done[f].outSha) throw new Error(`output changed before scoring: ${f}`);
    const out = execFileSync(process.execPath, [path.join(__dirname, 'score_cd.js'), OUT], { cwd: __dirname }).toString(); st.score = iso(); st.verdict = out.trim().split('\n').pop().slice(0, 3000); return st.verdict; }
  st.finished = st.finished || iso(); return null;
}

if (require.main === module) {
  (async () => {
    const held = readJson(LOCK); if (held && alive(held.pid)) { console.log(`another run_cd.js is running (pid ${held.pid})`); return; }
    writeJson(LOCK, { pid: process.pid, ts: iso() }); const st = readJson(STATE, { created: iso() });
    if (st.failed || st.finished) { say(`terminal state (${st.failed || 'finished'}): refusing to run again`); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } return; }
    try {
      for (let k = 0; k < 200 && !st.failed && !st.finished; k++) { const r = await step(st); writeJson(STATE, st); if (r == null || String(r).startsWith('WAIT')) { if (r) say(r); break; } say(r); }
    } catch (e) { st.errors = (st.errors || 0) + 1; say(`error: ${e.message}`); if (st.errors >= 3) st.failed = `3 errors: ${e.message}`; }
    finally { await stopService(); writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } say(`runner exit ${JSON.stringify({ failed: st.failed || null, finished: st.finished || null, errors: st.errors || 0 })}`); }
  })();
}
module.exports = { verifyFrozen, verifyCode, provenanceBad, argmin, FROZEN, HOME };
