// SP4 Stage 1 runner (PROTOCOL-SP4.md): probe validity gate -> jobs -> 3-arm evaluation on R (flat) and O (nat) -> one
// score. Resumable; one instance (sandbox/sp4/sp4.lock); state in sandbox/sp4/state.json.  node sp4.js
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFileSync, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sp4'); const CODE = path.join(HOME, 'code'); const CORTEX = path.join(CODE, 'agent', 'src', 'cortex');
const PATCHES = path.join(CODE, 'logs', 'layers', 'patches');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3014;
const STATE = path.join(HOME, 'state.json'); const LOCK = path.join(HOME, 'sp4.lock');
const SHA = { 'survival-sp4-S1.pt': '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c', 'survival-a0-empty.pt': '7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a' };
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => { const l = `[sp4] ${iso()} ${s}`; console.log(l); fs.appendFileSync(path.join(HOME, 'sp4.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }

let service = null;
async function startService() {
  if (service) return;
  if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const out = fs.openSync(path.join(HOME, 'service.log'), 'a');
  service = spawn(PY, [path.join(CORTEX, 'layer_service.py'), '--port', String(PORT), '--layers', 'gather'], { cwd: CORTEX, stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  for (let i = 0; i < 180; i++) { await sleep(2000); try { const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json(); if (h.loaded && h.loaded.gather) return; } catch (_) { /* not yet */ } }
  throw new Error('service did not come up');
}
async function stopService() { if (service) { killTree(service.pid); service = null; await sleep(3000); } }
async function point(arm) { // init = a0; trained and ctrl's latency call = S1
  const file = arm === 'init' ? 'survival-a0-empty.pt' : 'survival-sp4-S1.pt'; const version = arm === 'init' ? 'a0' : 'S1';
  if (sha(path.join(PATCHES, file)) !== SHA[file]) throw new Error(`checkpoint sha mismatch for ${file}`);
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: file, version, ts: iso(), by: 'sp4', note: `SP4 ${arm} arm (sandbox service only)` });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== version) throw new Error(`patch not verified for ${arm}: ${JSON.stringify(h.patches)}`);
  return version;
}
const envRun = (job, out, world) => { if (world !== 'flat' && world !== 'nat') throw new Error(`job world must be flat|nat, got ${world}`); return execFileSync(process.execPath, [path.join(__dirname, 'sp4env.js'), 'run', job, out], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3, env: { ...process.env, SP4_WORLD: world } }).toString(); };

function probeReport() {
  const out = {}; const dir = path.join(HOME, 'probe');
  for (const W of ['N', 'RB']) {
    const free = []; const flagged = []; let stay = [];
    for (const f of fs.readdirSync(dir).filter((x) => x.startsWith(`probe-${W}-`))) for (const e of lines(path.join(dir, f))) for (const s of e.steps) {
      if (s.serverMoved == null) continue;
      if (s.act === 'stay') { stay.push(s.serverMoved); continue; }
      const k = ['+x', '-x', '+z', '-z'].indexOf(s.act); (s.raw.blocked[k] ? flagged : free).push(s.serverMoved);
    }
    const med = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
    out[W] = { freeSteps: free.length, freeMedian: med(free), flaggedSteps: flagged.length, flaggedMedian: med(flagged), stayMedian: med(stay),
      valid: free.length > 0 && med(free) >= 1.0 && (flagged.length === 0 || med(flagged) < 0.5) };
  }
  return out;
}

async function step(st) {
  if (!st.probe) {
    const pj = fs.readdirSync(path.join(HOME, 'jobs')).filter((f) => f.startsWith('probe-')).sort();
    const pnext = pj.find((f) => lines(path.join(HOME, 'probe', f.replace('.json', '.jsonl'))).length < readJson(path.join(HOME, 'jobs', f)).episodes.length);
    if (pnext) { const job = readJson(path.join(HOME, 'jobs', pnext)); fs.mkdirSync(path.join(HOME, 'probe'), { recursive: true }); const t0 = Date.now();
      envRun(path.join(HOME, 'jobs', pnext), path.join(HOME, 'probe', pnext.replace('.json', '.jsonl')), job.world);
      return `probe ${pnext} (${job.world}) done in ${Math.round((Date.now() - t0) / 1000)}s`; }
    const pr = probeReport(); writeJson(path.join(HOME, 'probe-report.json'), pr); st.probe = { ...pr, at: iso() };
    return `probe validity: N ${JSON.stringify(pr.N)} | RB ${JSON.stringify(pr.RB)}`;
  }
  if (!fs.existsSync(path.join(HOME, 'PROTOCOL-STAGE1-FROZEN'))) return 'WAIT Stage 1 protocol not frozen';
  if (!st.jobs) { execFileSync(process.execPath, [path.join(__dirname, 'jobs_sp4.js'), 'eval'], { cwd: __dirname }); st.jobs = iso(); return 'Stage 1 eval jobs written (R seed 1111, O seed 2222)'; }
  const evals = fs.readdirSync(path.join(HOME, 'jobs')).filter((f) => /^eval[RO]-/.test(f)).filter((f) => st.probe.N.valid || !/^evalO-/.test(f)).sort();
  if (!st.probe.N.valid && !st.oSkipped) { st.oSkipped = `O not run: natural-terrain motor/observation probe invalid ${JSON.stringify(st.probe.N)}`; say(st.oSkipped); }
  st.evalDone = st.evalDone || {};
  const next = evals.find((f) => !st.evalDone[f]);
  if (next) {
    const job = readJson(path.join(HOME, 'jobs', next)); const arm = job.arm;
    await startService(); const v = await point(arm);
    const outF = path.join(HOME, 'eval', next.replace('.json', '.jsonl'));
    const t0 = Date.now(); envRun(path.join(HOME, 'jobs', next), outF, job.world);
    const bad = lines(outF).flatMap((e) => e.steps).filter((s) => !Array.isArray(s.qprobs) || s.costs || (arm === 'ctrl') !== (s.controlFreq === true || s.greedy === null));
    if (bad.length) { st.failed = `provenance check failed in ${next}: ${bad.length} steps`; return st.failed; }
    st.evalDone[next] = { at: iso(), patch: v, secs: Math.round((Date.now() - t0) / 1000), episodes: lines(outF).length }; return `eval ${next} (${v}, ${job.world}) done in ${st.evalDone[next].secs}s`;
  }
  if (!st.score) { await stopService(); const out = execFileSync(process.execPath, [path.join(__dirname, 'score_sp4.js'), path.join(HOME, 'eval')], { cwd: __dirname }).toString(); st.score = iso(); st.verdict = out.trim().split('\n').pop().slice(0, 1500); return st.verdict; }
  st.finished = st.finished || iso(); return null;
}

(async () => {
  const held = readJson(LOCK); if (held && alive(held.pid)) { console.log('another sp4.js is running'); return; }
  writeJson(LOCK, { pid: process.pid, ts: iso() }); fs.mkdirSync(path.join(HOME, 'eval'), { recursive: true });
  const st = readJson(STATE, { created: iso() });
  try {
    for (let k = 0; k < 60 && !st.failed && !st.finished; k++) { const r = await step(st); writeJson(STATE, st); if (r == null || String(r).startsWith('WAIT')) { if (r) say(r); break; } say(r); }
  } catch (e) { st.errors = (st.errors || 0) + 1; say(`error: ${e.message}`); if (st.errors >= 3) st.failed = `3 errors: ${e.message}`; } finally { await stopService(); writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } }
})();
