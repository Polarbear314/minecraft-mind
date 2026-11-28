// SP3 runner (PROTOCOL-SP3.md): offline gates -> fresh 3-arm matched gameplay (seed 909, 64 scenarios, 8 blocks x 3 arms)
// -> one score. Resumable; one instance at a time (sandbox/sp3/sp3.lock). Training is train_sp3.py (run before this).
//   node sp3.js
// Isolation: own code copy + patches (sandbox/sp3/code), own service port 3013; the SP2 arena server (same body);
// live service (3010), live patches and the SP1/SP2 copies are never written.
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn, execFileSync, execSync } = require('child_process');
const SP2 = path.join(__dirname, '..', 'sp2');
const { CFG, rng } = require(path.join(SP2, 'sp2env'));

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sp3'); const CODE = path.join(HOME, 'code'); const CORTEX = path.join(CODE, 'agent', 'src', 'cortex');
const PATCHES = path.join(CODE, 'logs', 'layers', 'patches');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3013;
const STATE = path.join(HOME, 'state.json'); const LOCK = path.join(HOME, 'sp3.lock');
const N_SCN = 64; const SEED = 909;
const PERMS = [['init', 'trained', 'ctrl'], ['trained', 'ctrl', 'init'], ['ctrl', 'init', 'trained'], ['init', 'ctrl', 'trained'], ['trained', 'init', 'ctrl'], ['ctrl', 'trained', 'init']];
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => { const l = `[sp3] ${iso()} ${s}`; console.log(l); fs.appendFileSync(path.join(HOME, 'sp3.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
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
async function point(arm) { // init = Qwen a0 (empty adapter); trained and ctrl's latency call = the SP3 candidate
  const file = arm === 'init' ? 'survival-a0-empty.pt' : 'survival-sp3-a1.pt'; const version = arm === 'init' ? 'a0' : 'sp3-a1';
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: file, version, ts: iso(), by: 'sp3', note: `SP3 ${arm} arm (sandbox service only)` });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== version) throw new Error(`patch not verified for ${arm}: ${JSON.stringify(h.patches)}`);
  return version;
}
function scenario(r, id, layout) { const [cx, cz] = CFG.CENTER[layout]; const half = layout === 'A' ? 15 : 18; return { id, layout, start: [cx + Math.floor((r() * 2 - 1) * half), cz + Math.floor((r() * 2 - 1) * half)], bearing: Math.round(r() * 360), dist: Math.round((3.5 + r() * 3.5) * 10) / 10 }; }
const envRun = (job, out) => execFileSync(process.execPath, [path.join(SP2, 'sp2env.js'), 'run', job, out], { cwd: SP2, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3 }).toString();

async function step(st) {
  if (!st.gates) {
    const rep = readJson(path.join(HOME, 'train-report.json'));
    if (!rep || !rep.gates) return 'WAIT no train-report yet';
    st.gates = { ...rep.gates, at: iso() }; st.controlFreq = rep.controlFreq; st.mirror = { a0: rep.a0.mirror, cand: rep.cand.mirror }; st.adapterSha = rep.adapter.sha;
    if (!(rep.gates.G1_weightsMoved && rep.gates.G3_ce)) { st.failed = `NO-GO: offline gate failed ${JSON.stringify(rep.gates)} (no gameplay)`; return st.failed; }
    return `offline gates passed ${JSON.stringify(rep.gates)}; control freq ${JSON.stringify(rep.controlFreq)}`;
  }
  if (!st.jobs) {
    const r = rng(SEED); const sc = [];
    for (let i = 0; i < N_SCN / 2; i++) { const L = i % 2 ? 'B' : 'A'; const s = scenario(r, `s${L}${i}`, L); sc.push(s); sc.push({ ...scenario(r, `s${L}${i}r`, L), bearing: (s.bearing + 180) % 360 }); }
    for (let k = 0; k < 8; k++) {
      const block = sc.filter((_, i) => i % 8 === k);
      PERMS[k % 6].forEach((arm, j) => {
        const policy = { qwen: { port: PORT, view: 'survivala', sample: false, scoring: 'rot' }, eps: 0, seed: SEED };
        if (arm === 'ctrl') { policy.freq = st.controlFreq; policy.freqSeed = SEED; }
        writeJson(path.join(HOME, 'jobs', `eval-${k}${j}-${arm}.json`), { kind: 'eval', arm, policy, episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) });
      });
    }
    st.jobs = iso(); return `jobs written (seed ${SEED}, ${sc.length} scenarios, 24 job files)`;
  }
  const evals = fs.readdirSync(path.join(HOME, 'jobs')).filter((f) => f.startsWith('eval-')).sort();
  st.evalDone = st.evalDone || {};
  const next = evals.find((f) => !st.evalDone[f]);
  if (next) {
    const arm = next.match(/-(init|trained|ctrl)\.json$/)[1];
    await startService(); const v = await point(arm);
    const outF = path.join(HOME, 'eval', next.replace('.json', '.jsonl'));
    const t0 = Date.now(); envRun(path.join(HOME, 'jobs', next), outF);
    // provenance check (after the 18:01Z defect): every step of a Qwen arm carries Qwen's probabilities and no critic
    // costs; every control step is a frequency draw (controlFreq flag, or greedy null: only the freq branch of a Qwen job sets it). Otherwise stop: no scoring on mis-sourced actions.
    const bad = fs.readFileSync(outF, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).flatMap((e) => e.steps)
      .filter((s) => !Array.isArray(s.qprobs) || s.costs || (arm === 'ctrl') !== (s.controlFreq === true || s.greedy === null));
    if (bad.length) { st.failed = `provenance check failed in ${next}: ${bad.length} steps not sourced as the ${arm} arm`; return st.failed; }
    st.evalDone[next] = { at: iso(), patch: v, secs: Math.round((Date.now() - t0) / 1000) }; return `eval ${next} (${v}) done in ${st.evalDone[next].secs}s`;
  }
  if (!st.score) { await stopService(); const out = execFileSync(process.execPath, [path.join(__dirname, 'score_sp3.js'), path.join(HOME, 'eval')], { cwd: __dirname }).toString(); st.score = iso(); st.verdict = out.trim().split('\n').pop().slice(0, 800); return st.verdict; }
  st.finished = st.finished || iso(); return null;
}

(async () => {
  if (!fs.existsSync(path.join(HOME, 'PROTOCOL-FROZEN'))) { console.log('SP3 protocol not frozen'); return; }
  const held = readJson(LOCK); if (held && alive(held.pid)) { console.log('another sp3.js is running'); return; }
  writeJson(LOCK, { pid: process.pid, ts: iso() }); fs.mkdirSync(path.join(HOME, 'eval'), { recursive: true });
  const st = readJson(STATE, { created: iso() });
  try {
    for (let k = 0; k < 40 && !st.failed && !st.finished; k++) { const r = await step(st); writeJson(STATE, st); if (r == null || String(r).startsWith('WAIT')) { if (r) say(r); break; } say(r); }
  } catch (e) { st.errors = (st.errors || 0) + 1; say(`error: ${e.message}`); if (st.errors >= 3) st.failed = `3 errors: ${e.message}`; } finally { await stopService(); writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } }
})();
