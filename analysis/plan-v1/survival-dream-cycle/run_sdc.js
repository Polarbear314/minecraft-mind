// SDC sandbox DREAM CYCLE orchestrator (PROTOCOL.md).  One bounded cycle, deterministic single owner, resumable:
//   frozen check -> captured experience (S1 acting on LA/LB, 30 % logged uniform exploration) -> merge (immutable sha)
//   -> eligible replay / returns + pre-fit support gate (CPU; STOP if not GO) -> ONE fit D1 (GPU, write.lock) + validity
//   -> immutable candidate (sha; served copy verified) -> fresh held-out new-skill + old-skill retention gameplay (D1 vs S1, ABBA)
//   -> ONE score -> sandbox keep/reject decision (idempotent; parent + rollback pointer kept; NEVER live).
// Durable state: sandbox/sdc/state.json; events: sandbox/sdc/events.jsonl; lock: sandbox/sdc/run_sdc.lock (live pid).
// Interrupted job: its partial output is moved aside and the whole job reruns (predeclared).  3 errors -> failed.
//   node run_sdc.js            (one cycle; exits on WAIT / STOP / finish)
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFileSync, execSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = process.env.SDC_HOME || path.join(M, 'sandbox', 'sdc'); const CORTEX = path.join(HOME, 'code', 'agent', 'src', 'cortex'); const PATCHES = path.join(HOME, 'code', 'logs', 'layers', 'patches');
const JOBS = path.join(HOME, 'jobs'); const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3018;
const STATE = path.join(HOME, 'state.json'); const LOCK = path.join(HOME, 'run_sdc.lock'); const FREEZE = path.join(HOME, 'PROTOCOL-SDC-FROZEN.json');
const DREAM = path.join(HOME, 'dream'); const WLOCK = path.join(M, 'logs', 'layers', 'write', 'write.lock');
const S1_SHA = '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c';
const FROZEN = { S1: [path.join(M, 'sandbox', 'sp4', 'frozen', 'S1-survival-sp3-a1.pt'), S1_SHA], S1served: [path.join(M, 'sandbox', 'sdc', 'code', 'logs', 'layers', 'patches', 'survival-sp4-S1.pt'), S1_SHA],
  S1states: [path.join(M, 'sandbox', 'sp4', 'frozen', 'S1-train-states-qcollect.jsonl'), '5de531943f6d36db9f2486e4f07da73df3ec06898b8bcd18408feb73106c8269'],
  service: [path.join(M, 'sandbox', 'sdc', 'code', 'agent', 'src', 'cortex', 'layer_service.py'), '4eca88fc59a0011b194cf9fe14725fda292aae7a928cea2622b5cdfca1a7383c'] };
const iso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = `${f}.tmp`; fs.writeFileSync(tmp, JSON.stringify(x, null, 1)); fs.renameSync(tmp, f); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const say = (s) => { const l = `[sdc] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'sdc.log'), l + '\n'); fs.appendFileSync(path.join(HOME, 'events.jsonl'), JSON.stringify({ ts: iso(), pid: process.pid, msg: String(s).slice(0, 2000) }) + '\n'); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }

function verifyFrozen(frozen = FROZEN, shaFn = sha, fr = readJson(FREEZE)) {
  for (const [k, [f, want0]] of Object.entries(frozen)) { const want = want0 || (fr && fr.inputs && fr.inputs[k]); if (!want) throw new Error(`no frozen sha for ${k}`); if (shaFn(f) !== want) throw new Error(`immutable input changed: ${k}`); }
  return true;
}
function verifyCode(fr = readJson(FREEZE), shaFn = sha) { if (!fr || !fr.code) throw new Error('freeze record missing'); for (const [f, want] of Object.entries(fr.code)) if (shaFn(path.join(__dirname, f)) !== want) throw new Error(`frozen code changed: ${f}`); return true; }
const ARM = { init: ['S1', 'survival-sp4-S1.pt'], trained: ['D1', 'survival-sdc-D1.pt'], collect: ['S1', 'survival-sp4-S1.pt'] };
function patchFor(arm) { const p = ARM[arm]; if (!p) throw new Error(`unknown arm ${arm}`); return p; }
// canonical execution: every step is the served model's own choice (qprobs present, served patch = arm, no critic costs,
// no frequency control, no forced act); collection steps may be logged uniform exploration (explored flag), eval steps may not.
function provenanceBad(eps, version, allowExplore) { return eps.flatMap((e) => e.steps.map((s) => ({ ...s, epForced: e.forced }))).filter((s) => !Array.isArray(s.qprobs) || s.costs || s.controlFreq || s.greedy === null || s.epForced || (version && s.patch !== version) || (!allowExplore && s.explored)); }
function nextJob(names, done) { return names.find((f) => !done[f]); }
// sandbox keep/reject: idempotent; a decision, once written, is never changed; KEEP only on the scorer's KEEP.
function decide(dreamDir, verdict, cand, parent) {
  const f = path.join(dreamDir, 'decision.json'); const prev = readJson(f);
  if (prev) { if (prev.decision !== verdict.decision || prev.candidate.sha !== cand.sha) throw new Error(`decision already recorded differently: ${prev.decision}`); return prev; }
  if (!['KEEP', 'REJECT'].includes(verdict.decision)) throw new Error(`bad decision ${verdict.decision}`);
  const keep = verdict.decision === 'KEEP';
  const d = { decidedAt: iso(), decision: verdict.decision, candidate: cand, parent, scope: 'SANDBOX ONLY - no live pointer, service or promotion is touched',
    newSkill: verdict.newSkill && verdict.newSkill.verdict, retention: verdict.retention && verdict.retention.verdict,
    sandboxSurvivalPointer: keep ? { adapter: cand.file, sha: cand.sha, rollbackTo: parent } : { adapter: parent.file, sha: parent.sha, rejected: cand } };
  writeJson(path.join(dreamDir, 'sandbox-survival-current.json'), { ...d.sandboxSurvivalPointer, ts: d.decidedAt, by: 'survival-dream-cycle' });
  writeJson(f, d); return d;
}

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
  const want = which === 'D1' ? st.d1Sha : S1_SHA; if (!want || sha(path.join(PATCHES, file)) !== want) throw new Error(`checkpoint sha mismatch for ${which}`);
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: file, version: which, ts: iso(), by: 'survival-dream-cycle', note: `SDC ${which} (sandbox service only)` });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== which) throw new Error(`patch not verified for ${which}: ${JSON.stringify(h.patches)}`);
  return which;
}
const envRun = (job, out) => { if (readJson(job).world !== 'flat') throw new Error('SDC jobs are flat-world'); return execFileSync(process.execPath, [path.join(__dirname, 'sdcenv.js'), 'run', job, out], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3, env: { ...process.env, SP4_WORLD: 'flat' } }).toString(); };
function runPy(args, logName, maxMs) {
  return new Promise((res) => { const lf = fs.openSync(path.join(HOME, logName), 'a'); const p = spawn(PY, args, { cwd: __dirname, stdio: ['ignore', lf, lf], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
    const k = setTimeout(() => killTree(p.pid), maxMs); p.on('close', (c) => { clearTimeout(k); res(c); }); });
}
function runJob(dir, name, outDir) {
  const outF = path.join(outDir, name.replace('.json', '.jsonl')); fs.mkdirSync(outDir, { recursive: true });
  if (fs.existsSync(outF)) fs.renameSync(outF, path.join(HOME, `partial-${Date.now()}-${path.basename(outF)}`));
  envRun(path.join(dir, name), outF); return outF;
}

async function step(st) {
  if (!fs.existsSync(FREEZE)) return 'WAIT protocol not frozen';
  verifyFrozen(); verifyCode();
  if (!st.jobs) { execFileSync(process.execPath, [path.join(__dirname, 'jobs_sdc.js'), 'collect'], { cwd: __dirname, env: { ...process.env, SDC_JOBS: JOBS } }); st.jobs = iso(); return 'stage experience: collect jobs written'; }
  const collects = fs.readdirSync(JOBS).filter((f) => f.startsWith('collect-')).sort(); st.collectDone = st.collectDone || {};
  const cn = nextJob(collects, st.collectDone);
  if (cn) { await startService(); const v = await point('collect', st); const t0 = Date.now(); const outF = runJob(JOBS, cn, path.join(HOME, 'collect'));
    const eps = lines(outF); const bad = provenanceBad(eps, v, true);
    if (bad.length) { st.failed = `provenance check failed in ${cn}: ${bad.length}`; return st.failed; }
    if (eps.length !== readJson(path.join(JOBS, cn)).episodes.length) { st.failed = `episode count mismatch in ${cn}`; return st.failed; }
    st.collectDone[cn] = { at: iso(), secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, deaths: eps.filter((e) => e.died).length, outSha: sha(outF) }; return `stage experience: ${cn} done ${JSON.stringify(st.collectDone[cn])}`; }
  const merged = path.join(HOME, 'collect', 'collect-all.jsonl');
  if (!st.collectSha) { await stopService(); fs.writeFileSync(merged, collects.map((f) => fs.readFileSync(path.join(HOME, 'collect', f.replace('.json', '.jsonl')), 'utf8').trim()).join('\n') + '\n');
    const ids = lines(merged).map((e) => e.id); if (new Set(ids).size !== ids.length) { st.failed = 'duplicate episode ids in collection'; return st.failed; }
    st.collectSha = sha(merged); return `stage experience: merged ${ids.length} episodes ${st.collectSha.slice(0, 12)}`; }
  if (sha(merged) !== st.collectSha) throw new Error('collection changed after merge');
  const GATE = path.join(HOME, 'gate');
  if (!st.gate) { const c = await runPy([path.join(__dirname, 'gate_sdc.py'), merged, GATE], 'gate.log', 30 * 60e3); const g = readJson(path.join(GATE, 'gate.json'));
    if (c !== 0 || !g) { st.failed = `gate failed to run (exit ${c})`; return st.failed; }
    st.gate = { at: iso(), GO: g.GO, pass: Object.fromEntries(['G1', 'G2', 'G3', 'G4', 'G5'].map((k) => [k, g[k].pass])), r2: g.G2.devR2, g3: [g.G3.diff, g.G3.ci95], shift: g.G4.train.shift, rows: g.G5.trainRows, rowsSha: g.rowsSha };
    if (!g.GO) { st.failed = `STOP (predeclared): pre-fit support gate not GO ${JSON.stringify(st.gate)} - no fit`; return st.failed; }
    return `stage replay: gate GO ${JSON.stringify(st.gate)}`; }
  if (!st.fit) {
    if (fs.existsSync(WLOCK)) return 'WAIT write.lock held';
    await stopService(); const c = await runPy([path.join(__dirname, 'train_sdc.py'), GATE, path.join(HOME, 'd1'), PATCHES], 'fit.log', 60 * 60e3);
    const rep = readJson(path.join(HOME, 'd1', 'fit-report.json')); if (c !== 0 || !rep || !rep.adapter) { st.failed = `D1 fit failed (exit ${c})`; return st.failed; }
    st.fit = { at: iso(), validity: rep.validity, adapter: rep.adapter, trainSecs: rep.trainSecs, rows: rep.rows, S1: rep.S1, D1: rep.D1 }; st.d1Sha = rep.adapter.sha;
    if (sha(path.join(PATCHES, 'survival-sdc-D1.pt')) !== st.d1Sha || sha(rep.adapter.file) !== st.d1Sha) { st.failed = 'served D1 copy differs from trained D1'; return st.failed; }
    if (!rep.validity.PASS) { st.failed = `STOP: D1 implementation validity failed ${JSON.stringify(rep.validity)}`; return st.failed; }
    return `stage fit: D1 ${st.d1Sha.slice(0, 12)} validity ${JSON.stringify(rep.validity)}`;
  }
  if (!st.evalJobs) { const ED = path.join(HOME, 'jobs-eval'); execFileSync(process.execPath, [path.join(__dirname, 'jobs_sdc.js'), 'eval'], { cwd: __dirname, env: { ...process.env, SDC_JOBS: ED } });
    const names = fs.readdirSync(ED).filter((f) => /^(newT|oldT)-/.test(f)).sort(); for (const f of names) fs.chmodSync(path.join(ED, f), 0o444);
    st.evalJobs = { at: iso(), n: names.length, sha: Object.fromEntries(names.map((f) => [f, sha(path.join(ED, f))])) }; return `stage test: eval jobs written (${names.length}), hashed, read-only`; }
  const ED = path.join(HOME, 'jobs-eval'); const EV = path.join(HOME, 'eval'); const names = Object.keys(st.evalJobs.sha).sort(); st.evalDone = st.evalDone || {};
  const en = nextJob(names, st.evalDone);
  if (en) { if (sha(path.join(ED, en)) !== st.evalJobs.sha[en]) throw new Error(`job file changed: ${en}`);
    if (sha(path.join(PATCHES, 'survival-sdc-D1.pt')) !== st.d1Sha) throw new Error('D1 served copy changed');
    const job = readJson(path.join(ED, en)); await startService(); const v = await point(job.arm, st); const t0 = Date.now(); const outF = runJob(ED, en, EV); const eps = lines(outF);
    const bad = provenanceBad(eps, v, false); if (bad.length) { st.failed = `provenance check failed in ${en}: ${bad.length}`; return st.failed; }
    if (eps.length !== job.episodes.length) { st.failed = `episode count ${eps.length} != ${job.episodes.length} in ${en}`; return st.failed; }
    st.evalDone[en] = { at: iso(), arm: job.arm, patch: v, secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, deaths: eps.filter((e) => e.died).length, outSha: sha(outF) };
    return `stage test: ${en} (${v}) done in ${st.evalDone[en].secs}s [${Object.keys(st.evalDone).length}/${names.length}]`; }
  if (!st.score) { await stopService(); for (const f of names) if (sha(path.join(EV, f.replace('.json', '.jsonl'))) !== st.evalDone[f].outSha) throw new Error(`output changed before scoring: ${f}`);
    const out = execFileSync(process.execPath, [path.join(__dirname, 'score_sdc.js'), EV], { cwd: __dirname }).toString(); st.score = iso(); st.verdict = out.trim().split('\n').pop().slice(0, 3000); return `stage report: ${st.verdict}`; }
  if (!st.decision) { const v = readJson(path.join(HOME, 'verdict-sdc.json'));
    const d = decide(DREAM, v, { name: 'D1', file: path.join(PATCHES, 'survival-sdc-D1.pt'), sha: st.d1Sha }, { name: 'S1', file: FROZEN.S1[0], sha: S1_SHA });
    st.decision = { at: d.decidedAt, decision: d.decision }; return `stage keep/reject: ${d.decision} (sandbox only)`; }
  st.finished = st.finished || iso(); return null;
}

async function main() {
  const held = readJson(LOCK); if (held && alive(held.pid)) { console.log(`another run_sdc.js is running (pid ${held.pid})`); return 'locked'; }
  writeJson(LOCK, { pid: process.pid, ts: iso() }); const st = readJson(STATE, { created: iso() });
  try {
    for (let k = 0; k < 200 && !st.failed && !st.finished; k++) { const r = await step(st); writeJson(STATE, st); if (r == null || String(r).startsWith('WAIT')) { if (r) say(r); break; } say(r); }
  } catch (e) { st.errors = (st.errors || 0) + 1; say(`error: ${e.message}`); if (st.errors >= 3) st.failed = `3 errors: ${e.message}`; }
  finally { await stopService(); writeJson(STATE, st); try { if (readJson(LOCK).pid === process.pid) fs.unlinkSync(LOCK); } catch (_) { /* gone */ } say(`runner exit ${JSON.stringify({ failed: st.failed || null, finished: st.finished || null, errors: st.errors || 0 })}`); }
  return st;
}
if (require.main === module) main();
module.exports = { verifyFrozen, verifyCode, patchFor, provenanceBad, nextJob, decide, FROZEN, ARM, startService, stopService, point, runJob, HOME, JOBS, PATCHES, main, step };
