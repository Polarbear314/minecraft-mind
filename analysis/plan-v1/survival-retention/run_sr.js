// SR orchestrator: runs the FROZEN protocol (PROTOCOL.md) end to end, one step at a time, resumable (a done step is never redone).
// Every step and decision goes to STATE.json and sr.log. Runners never replay an attempted episode or probe.
//   node run_sr.js     (STOP file sandbox/sr-arr/STOP-SR halts before the next step; sandbox/sr-arr/STOP halts a runner before its next unit)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawnSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HOME = path.join(M, 'sandbox', 'sr-arr'); const RHOME = path.join(M, 'sandbox', 'sr-ret');
const HERE = __dirname; const STATEF = path.join(HERE, 'STATE.json'); const LOG = path.join(HERE, 'sr.log');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const FZ = JSON.parse(fs.readFileSync(path.join(HERE, 'FROZEN.json'), 'utf8')); const GPU_TOTAL = 360; const GPU_PRE = Number(FZ.gpuMinutesBeforeFreeze || 0);
const iso = () => new Date().toISOString();
const say = (s) => { const l = `[sr] ${iso()} ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const load = () => readJson(STATEF, { steps: {}, started: iso() });
const save = (s) => { s.updated = iso(); fs.writeFileSync(`${STATEF}.tmp`, JSON.stringify(s, null, 1)); fs.renameSync(`${STATEF}.tmp`, STATEF); };
function run(cmd, args, label, env = {}) {
  const t0 = Date.now(); say(`RUN ${label}: ${path.basename(cmd)} ${args.join(' ')}`); fs.mkdirSync(path.join(HERE, 'logs'), { recursive: true });
  const out = fs.openSync(path.join(HERE, 'logs', `${label}.out`), 'a');
  const r = spawnSync(cmd, args, { cwd: HERE, env: { ...process.env, ...env }, stdio: ['ignore', out, out], windowsHide: true });
  fs.closeSync(out); const secs = Math.round((Date.now() - t0) / 1000); say(`END ${label}: exit ${r.status} in ${secs}s`); return { status: r.status, secs };
}
function checkFrozen() {
  for (const [f, h] of Object.entries(FZ.files)) { const raw = fs.readFileSync(path.join(HERE, f)); const a = crypto.createHash('sha256').update(raw).digest('hex'); const b = crypto.createHash('sha256').update(raw.toString('utf8').replace(/\r\n/g, '\n')).digest('hex'); if (a !== h && b !== h) throw new Error(`${f} changed after freeze`); }
}
const ledger = () => (fs.existsSync(path.join(HOME, 'episodes.jsonl')) ? fs.readFileSync(path.join(HOME, 'episodes.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
function runPlan(name) {
  const f = path.join(HERE, 'plans', `${name}.json`); const tpl = readJson(f);
  for (let attempt = 1; attempt <= 2; attempt++) { // the runner skips attempted ids; a 2nd pass only completes ids never attempted (infrastructure stop)
    run(process.execPath, ['sr_arr.js', '--run', f], `plan-${name}`);
    if (ledger().filter((r) => r.plan === name).length >= tpl.episodes.length) break;
    if (fs.existsSync(path.join(HOME, 'STOP')) || fs.existsSync(path.join(HOME, 'STOP-SR'))) break;
  }
  const L = ledger().filter((r) => r.plan === name); return { attempted: L.length, ok: L.filter((r) => r.status === 'ok').length, planned: tpl.episodes.length, failed: L.filter((r) => r.status !== 'ok').map((r) => r.id) };
}
function step(s, key, fn) {
  if (s.steps[key] && s.steps[key].done) return s.steps[key];
  if (fs.existsSync(path.join(HOME, 'STOP-SR'))) { say(`STOP-SR present: halting before ${key}`); s.halted = `STOP-SR before ${key}`; s.pid = null; save(s); process.exit(0); }
  checkFrozen(); s.current = key; save(s); const t0 = iso(); const out = fn(); s.steps[key] = { done: true, start: t0, end: iso(), ...out }; s.current = null; save(s); say(`STEP ${key} done: ${JSON.stringify(out).slice(0, 600)}`); return s.steps[key];
}
function stopStudy(s, why) { s.stopped = why; s.current = null; s.pid = null; save(s); say(`STUDY STOPPED: ${why}`); process.exit(0); }
function fit(k, arm, ptag, tag) {
  const r = run(PY, ['train_sr.py', String(k), arm, ptag, tag], `fit-c${k}-${tag}`);
  const rep = readJson(path.join(HOME, 'fit', `c${k}`, tag, 'fit-report.json'));
  return { exit: r.status, secs: r.secs, integrity: rep && rep.integrity, gpuMinutes: rep && rep.gpuMinutes, gatherIsolation: rep && rep.gatherIsolation, candidateStats: rep && rep.candidateStats, parentStats: rep && rep.parentStats && rep.parentStats.dev, rows: rep && rep.rows, drawn: rep && rep.drawn, registered: !!(readJson(path.join(HERE, 'lineage-sr.json')).tags || {})[tag] };
}
function arena(cand, ref, seed) {
  const env = { MC_CAND: cand, MC_REF: ref, MC_SEED: String(seed) };
  const r = run(process.execPath, ['sr_ret.js', 'run'], `arena-${cand}-vs-${ref}-${seed}`, env);
  const st = readJson(path.join(RHOME, `state-${cand}-vs-${ref}-${seed}.json`), {}); const complete = st.jobs && Object.keys(st.done || {}).length === st.jobs.n;
  let score = null; if (complete) { run(process.execPath, ['sr_ret.js', 'score'], `arena-score-${cand}-vs-${ref}-${seed}`, env); const sc = readJson(path.join(HERE, `RETENTION-SCORE-${cand}-vs-${ref}-${seed}.json`)); score = sc && { verdict: sc.verdict, meanDiff: sc.meanDiff, upper95: sc.upper95, lower95: sc.lower95, damage: { [cand]: sc.arms && sc.arms.trained && sc.arms.trained.meanDamage, [ref]: sc.arms && sc.arms.init && sc.arms.init.meanDamage } }; }
  return { exit: r.status, complete, failed: st.failed || null, score };
}
function main() {
  const s = load(); checkFrozen(); s.pid = process.pid; save(s); say(`orchestrator pid ${process.pid}`); const SP = require('./splits.json');
  const gpuUsed = () => GPU_PRE + Object.values(s.steps).reduce((t, x) => t + (x.gpuMinutes || 0), 0);
  // cycle 5: NEW own experience by the parent c0
  const c = step(s, 'col5', () => runPlan('col5'));
  if (c.ok < 18) stopStudy(s, `col5: only ${c.ok} ok episodes (< 18): NO-GO (technical)`);
  step(s, 'states', () => { const dirs = SP.col5.train.map((x) => path.join(HOME, 'runs', 'col5', `col5-T-${x}-P`)); const r = run(process.execPath, ['states_sr.js', 'd5', 'c0', '20', '4', ...dirs], 'states-d5'); const p = readJson(path.join(HERE, 'plans', 'dream-d5.json')); return { exit: r.status, states: p && p.states.length, withSnapshot: p && p.snapStates }; });
  step(s, 'dream', () => { const r = run(process.execPath, ['sr_arr.js', '--dream', path.join(HERE, 'plans', 'dream-d5.json')], 'dream-d5'); const f = path.join(HOME, 'dreams', 'd5', 'probes.jsonl'); const P = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; return { exit: r.status, probes: P.length, ok: P.filter((p) => p.status === 'ok').length, failed: P.filter((p) => p.status === 'failed').length }; });
  step(s, 'rows', () => { const r = run(process.execPath, ['rows_sr.js'], 'rows-c5'); const rep = readJson(path.join(HOME, 'fit', 'c5', 'rows', 'rows-report.json')); return { exit: r.status, real: rep && rep.real, yieldCells: rep && rep.yieldCells, dream: rep && rep.dream && { rows: rep.dream.rows, byRole: rep.dream.byRole, survivalWood4Rows: rep.dream.survivalWood4Rows, nothingMeasured: rep.dream.survivalWood4NothingMeasured, nothingBetter: rep.dream.nothingBetterThanBestOther, perDream: rep.dream.perDream } }; });
  if (gpuUsed() > GPU_TOTAL - 120) stopStudy(s, `GPU budget: ${gpuUsed()} min used; the fit could exceed ${GPU_TOTAL}`);
  const f = step(s, 'fit-S5', () => fit(5, 'D', 'c0', 's5'));
  if (!f.registered) stopStudy(s, `fit s5 did not register (integrity ${JSON.stringify(f.integrity)}): NO-GO (technical); evalS not run`);
  step(s, 'evalS', () => runPlan('evalS'));
  step(s, 'score', () => { const r = run(process.execPath, ['score_sr.js', 'evalS'], 'score-evalS'); return { exit: r.status, file: 'scores/SCORE-evalS.json' }; });
  step(s, 'arena-s5-vs-mc3', () => arena('s5', 'mc3', FZ.retentionSeeds[0]));
  s.complete = iso(); s.pid = null; save(s); say('SR COMPLETE');
}
try { main(); } catch (e) { const s = load(); s.error = e.message; s.pid = null; save(s); say(`FATAL ${e.stack || e.message}`); process.exit(1); }
