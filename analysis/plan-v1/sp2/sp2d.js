// SP2 Stage D (conditional): ONE Qwen Survival adapter from Qwen a0's own SP2 experience, outcome-relative rows,
// fresh matched evaluation (Qwen a0 vs Qwen candidate) on the same neutral body. Frozen in PROTOCOL-SP2D.md.
//   node sp2d.js   resumable: setup -> collect -> label -> train -> eval (4 ABBA blocks) -> score
// Isolation: own code copy + patches (sandbox/sp2/code), own service port 3012, write.lock for the GPU job; the live
// service (3010), live patches and the SP1 copy are never written.
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn, execFileSync, execSync } = require('child_process');
const { CFG, rng } = require('./sp2env');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sp2'); const D = path.join(HOME, 'd');
const CODE = path.join(HOME, 'code'); const AGENT = path.join(CODE, 'agent'); const CORTEX = path.join(AGENT, 'src', 'cortex');
const PATCHES = path.join(CODE, 'logs', 'layers', 'patches'); const SP1P = path.join(M, 'sandbox', 'sp1', 'code', 'logs', 'layers', 'patches');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3012; const HERE = __dirname;
const STATE = path.join(D, 'state.json'); const LOCK = path.join(D, 'sp2d.lock'); const WLOCK = path.join(M, 'logs', 'layers', 'write', 'write.lock');
const N_COLLECT = 120; const COLLECT_EPS = 0.3; const N_EVAL_SCN = 32; const TRAIN_MAX_MS = 45 * 60e3;
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (s) => { const l = `[sp2d] ${iso()} ${s}`; console.log(l); fs.mkdirSync(D, { recursive: true }); fs.appendFileSync(path.join(HOME, 'sp2.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { if (skip(e.name)) continue; const s = path.join(src, e.name); const d = path.join(dst, e.name); if (e.isDirectory()) copyDir(s, d, skip); else fs.copyFileSync(s, d); } }

let service = null;
async function startService() {
  if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const out = fs.openSync(path.join(D, 'service.log'), 'a');
  service = spawn(PY, [path.join(CORTEX, 'layer_service.py'), '--port', String(PORT), '--layers', 'gather'], { cwd: CORTEX, stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  for (let i = 0; i < 180; i++) { await sleep(2000); try { const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json(); if (h.loaded && h.loaded.gather) return h; } catch (_) { /* not yet */ } }
  throw new Error('service did not come up');
}
async function stopService() { if (service) { killTree(service.pid); service = null; await sleep(3000); } }
async function point(arm) { // arm: 'init' = Qwen a0 (parent), 'trained' = the ONE candidate
  const file = arm === 'trained' ? 'survival-sp2d-a1.pt' : 'survival-a0-empty.pt'; const version = arm === 'trained' ? 'sp2d-a1' : 'a0';
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: file, version, ts: iso(), by: 'sp2d', note: `SP2 Stage D ${arm} arm (sandbox service only)` });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== version) throw new Error(`patch not verified for ${arm}: ${JSON.stringify(h.patches)}`);
  return version;
}
function scenario(r, id, layout) { const [cx, cz] = CFG.CENTER[layout]; const half = layout === 'A' ? 15 : 18; return { id, layout, start: [cx + Math.floor((r() * 2 - 1) * half), cz + Math.floor((r() * 2 - 1) * half)], bearing: Math.round(r() * 360), dist: Math.round((3.5 + r() * 3.5) * 10) / 10 }; }
const envRun = (job, out) => execFileSync(process.execPath, [path.join(HERE, 'sp2env.js'), 'run', job, out], { cwd: HERE, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3 }).toString();

async function step(st) {
  if (!st.setup) {
    if (!fs.existsSync(path.join(CORTEX, 'layer_service.py'))) copyDir(path.join(M, 'sandbox', 'sp1', 'code', 'agent', 'src'), path.join(AGENT, 'src'), (n) => n === '__pycache__' || n === 'node_modules');
    fs.mkdirSync(PATCHES, { recursive: true });
    for (const f of fs.readdirSync(SP1P)) if (/^(gathera|makea)-current\.json$|^gather-v5\.pt$|^gather-a0-empty\.pt$|^make-a0-empty\.pt$|^survival-a0-empty\.pt$/.test(f)) fs.copyFileSync(path.join(SP1P, f), path.join(PATCHES, f));
    writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: 'survival-a0-empty.pt', version: 'a0', ts: iso(), by: 'sp2d' });
    const r1 = rng(505); const r2 = rng(707);
    writeJson(path.join(D, 'jobs', 'qcollect.json'), { kind: 'collect', arm: 'qwen-a0', policy: { qwen: { port: PORT, view: 'survivala', sample: true }, eps: COLLECT_EPS, seed: 505 }, episodes: Array.from({ length: N_COLLECT }, (_, i) => scenario(r1, `q${String(i).padStart(3, '0')}`, i % 2 ? 'B' : 'A')) });
    const sc = []; for (let i = 0; i < N_EVAL_SCN / 2; i++) { const L = i % 2 ? 'B' : 'A'; const s = scenario(r2, `d${L}${i}`, L); sc.push(s); sc.push({ ...scenario(r2, `d${L}${i}r`, L), bearing: (s.bearing + 180) % 360 }); }
    [0, 1, 2, 3].forEach((k) => { const block = sc.filter((_, i) => i % 4 === k); (k % 2 === 0 ? ['init', 'trained'] : ['trained', 'init']).forEach((arm, j) => writeJson(path.join(D, 'jobs', `qeval-${k}${j}-${arm}.json`), { kind: 'eval', arm, policy: { qwen: { port: PORT, view: 'survivala', sample: false }, eps: 0, seed: 707 }, episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) })); });
    st.setup = iso(); return 'setup done (code copy, own patches, jobs seeds 505/707)';
  }
  if (!st.collect) { await startService(); await point('init'); envRun(path.join(D, 'jobs', 'qcollect.json'), path.join(D, 'qcollect.jsonl')); await stopService(); st.collect = iso(); return 'Qwen a0 collection done'; }
  if (!st.label) { const out = execFileSync(PY, [path.join(HERE, 'label_qwen.py'), path.join(D, 'qcollect.jsonl'), path.join(D, 'rows')], { cwd: HERE }).toString(); st.labelReport = JSON.parse(out.trim().split('\n').pop()); st.label = iso(); return `labels: ${st.labelReport.kept} rows ${JSON.stringify(st.labelReport.keptByAct)}`; }
  if (!st.train) {
    const held = readJson(WLOCK); if (held && Date.now() - Date.parse(held.ts) < 3 * 3600e3 && held.by !== 'sp2') return 'WAIT write.lock held';
    const rep = st.labelReport; const mine = () => JSON.stringify({ pid: process.pid, ts: iso(), by: 'sp2' });
    fs.writeFileSync(WLOCK, mine()); const beat = setInterval(() => { try { fs.writeFileSync(WLOCK, mine()); } catch (_) { /* fine */ } }, 600e3);
    const args = [path.join(CORTEX, 'adapter_learn.py'), '--layer', 'survival', '--rows', path.join(D, 'rows'), '--rows-prefix', 'survival-rows-sp2d-', '--train-to', String(rep.heldFromMcDay - 1), '--held-from', String(rep.heldFromMcDay),
      '--version', '1', '--out', path.join(D, 'adapters'), '--steps', '300', '--sample', 'proportional', '--gates', 'v1'];
    fs.mkdirSync(path.join(D, 'adapters'), { recursive: true });
    const t0 = Date.now(); let code;
    try {
      code = await new Promise((res) => { const p = spawn(PY, args, { cwd: CORTEX, stdio: ['ignore', fs.openSync(path.join(D, 'adapters', 'train.log'), 'a'), fs.openSync(path.join(D, 'adapters', 'train.log'), 'a')], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
        const kill = setTimeout(() => killTree(p.pid), TRAIN_MAX_MS); p.on('close', (c) => { clearTimeout(kill); res(c); }); });
    } finally { clearInterval(beat); try { const h = readJson(WLOCK); if (h && h.by === 'sp2') fs.unlinkSync(WLOCK); } catch (_) { /* gone */ } }
    const pt = path.join(D, 'adapters', 'survival-a1.pt');
    if (!fs.existsSync(pt)) { st.trainError = `adapter_learn exit ${code} after ${Math.round((Date.now() - t0) / 60e3)} min, no adapter`; st.failed = st.trainError; return st.trainError; }
    fs.copyFileSync(pt, path.join(PATCHES, 'survival-sp2d-a1.pt'));
    st.trainResult = readJson(path.join(D, 'adapters', 'survival-a1.json')); st.train = iso();
    return `candidate trained in ${Math.round((Date.now() - t0) / 60e3)} min; offline gates ${JSON.stringify((st.trainResult || {}).gates)}`;
  }
  const evals = fs.readdirSync(path.join(D, 'jobs')).filter((f) => f.startsWith('qeval-')).sort();
  st.evalDone = st.evalDone || {};
  const next = evals.find((f) => !st.evalDone[f]);
  if (next) { const arm = /trained/.test(next) ? 'trained' : 'init'; await startService(); const v = await point(arm); envRun(path.join(D, 'jobs', next), path.join(D, 'eval', next.replace('.json', '.jsonl'))); await stopService(); st.evalDone[next] = { at: iso(), patch: v }; return `eval ${next} (${v}) done`; }
  if (!st.score) { const out = execFileSync(process.execPath, [path.join(HERE, 'score.js'), path.join(D, 'eval')], { cwd: HERE }).toString(); st.score = iso(); st.verdict = out.trim().split('\n').pop().slice(0, 600); return st.verdict; }
  st.finished = st.finished || iso(); return null;
}

(async () => {
  if (!fs.existsSync(path.join(HOME, 'PROTOCOL-D-FROZEN'))) { console.log('Stage D protocol not frozen'); return; }
  const held = readJson(LOCK); if (held && alive(held.pid)) return;
  writeJson(LOCK, { pid: process.pid, ts: iso() }); fs.mkdirSync(path.join(D, 'eval'), { recursive: true });
  const st = readJson(STATE, { created: iso() });
  try {
    for (let k = 0; k < 20 && !st.failed && !st.finished; k++) { const r = await step(st); writeJson(STATE, st); if (r == null || String(r).startsWith('WAIT')) break; say(r); }
  } catch (e) { st.errors = (st.errors || 0) + 1; say(`error: ${e.message}`); if (st.errors >= 3) st.failed = `3 errors: ${e.message}`; } finally { await stopService(); writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } }
})();
