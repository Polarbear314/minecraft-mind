// PR orchestrator: runs the FROZEN protocol (PROTOCOL.md) end to end, one step at a time, resumable (a done step is never redone).
// Every step and decision goes to STATE.json and pr.log. Runners never replay an attempted episode or probe.
//   node run_pr.js     (STOP file sandbox/pr-arr/STOP-PR halts before the next step; sandbox/pr-arr/STOP halts a runner before its next unit)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawnSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HOME = path.join(M, 'sandbox', 'pr-arr');
const HERE = __dirname; const STATEF = path.join(HERE, 'STATE.json'); const LOG = path.join(HERE, 'pr.log');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const GPU_TOTAL = 360; const GPU_SMOKE = Number((JSON.parse(fs.readFileSync(path.join(HERE, 'FROZEN.json'), 'utf8')).gpuMinutesBeforeFreeze) || 0);
const iso = () => new Date().toISOString();
const say = (s) => { const l = `[pr] ${iso()} ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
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
  const F = readJson(path.join(HERE, 'FROZEN.json')); if (!F) throw new Error('not frozen');
  for (const [f, h] of Object.entries(F.files)) { const raw = fs.readFileSync(path.join(HERE, f)); const a = crypto.createHash('sha256').update(raw).digest('hex'); const b = crypto.createHash('sha256').update(raw.toString('utf8').replace(/\r\n/g, '\n')).digest('hex'); if (a !== h && b !== h) throw new Error(`${f} changed after freeze`); }
  return F;
}
const ledger = () => (fs.existsSync(path.join(HOME, 'episodes.jsonl')) ? fs.readFileSync(path.join(HOME, 'episodes.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
function runPlan(name) {
  const f = path.join(HERE, 'plans', `${name}.json`); const tpl = readJson(f);
  for (let attempt = 1; attempt <= 2; attempt++) { // the runner skips attempted ids; a 2nd pass only completes ids never attempted (infrastructure stop)
    run(process.execPath, ['pr_arr.js', '--run', f], `plan-${name}`);
    if (ledger().filter((r) => r.plan === name).length >= tpl.episodes.length) break;
    if (fs.existsSync(path.join(HOME, 'STOP')) || fs.existsSync(path.join(HOME, 'STOP-PR'))) break;
  }
  const L = ledger().filter((r) => r.plan === name); return { attempted: L.length, ok: L.filter((r) => r.status === 'ok').length, planned: tpl.episodes.length, failed: L.filter((r) => r.status !== 'ok').map((r) => r.id) };
}
function step(s, key, fn) {
  if (s.steps[key] && s.steps[key].done) return s.steps[key];
  if (fs.existsSync(path.join(HOME, 'STOP-PR'))) { say(`STOP-PR present: halting before ${key}`); s.halted = `STOP-PR before ${key}`; s.pid = null; save(s); process.exit(0); }
  checkFrozen(); s.current = key; save(s); const t0 = iso(); const out = fn(); s.steps[key] = { done: true, start: t0, end: iso(), ...out }; s.current = null; save(s); say(`STEP ${key} done: ${JSON.stringify(out).slice(0, 500)}`); return s.steps[key];
}
function stopStudy(s, why) { s.stopped = why; s.current = null; s.pid = null; save(s); say(`STUDY STOPPED: ${why}`); process.exit(0); }
function fit(k, arm, ptag, tag) {
  const r = run(PY, ['train_pr.py', String(k), arm, ptag, tag], `fit-c${k}-${tag}`);
  const rep = readJson(path.join(HOME, 'fit', `c${k}`, tag, 'fit-report.json'));
  return { exit: r.status, secs: r.secs, integrity: rep && rep.integrity, gpuMinutes: rep && rep.gpuMinutes, survivalIsolation: rep && rep.survivalIsolation, candidateStats: rep && rep.candidateStats, parentStats: rep && rep.parentStats && rep.parentStats.dev, drawn: rep && rep.drawn, registered: !!(readJson(path.join(HERE, 'lineage-pr.json')).tags || {})[tag] };
}
function main() {
  const s = load(); checkFrozen(); s.pid = process.pid; save(s); say(`orchestrator pid ${process.pid}`); const SP = require('./splits.json');
  const gpuUsed = () => GPU_SMOKE + Object.values(s.steps).reduce((t, x) => t + (x.gpuMinutes || 0), 0);
  // cycle 4: NEW own experience by the composite c0
  step(s, 'col4', () => runPlan('col4'));
  step(s, 'states', () => { const dirs = SP.col4.train.map((x) => path.join(HOME, 'runs', 'col4', `col4-T-${x}-P`)); const r = run(process.execPath, ['states_pr.js', 'd4', 'c0', '16', '8', ...dirs], 'states-d4'); const p = readJson(path.join(HERE, 'plans', 'dream-d4.json')); return { exit: r.status, states: p && p.states.length, withSnapshot: p && p.snapStates }; });
  step(s, 'dream', () => { const r = run(process.execPath, ['pr_arr.js', '--dream', path.join(HERE, 'plans', 'dream-d4.json')], 'dream-d4'); const f = path.join(HOME, 'dreams', 'd4', 'probes.jsonl'); const P = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; return { exit: r.status, probes: P.length, ok: P.filter((p) => p.status === 'ok').length, failed: P.filter((p) => p.status === 'failed').length }; });
  step(s, 'rows', () => { const r = run(process.execPath, ['rows_pr.js'], 'rows-c4'); const rep = readJson(path.join(HOME, 'fit', 'c4', 'rows', 'rows-report.json')); return { exit: r.status, real: rep && rep.real, dream: rep && rep.dream && { rows: rep.dream.rows, byRole: rep.dream.byRole, perDream: rep.dream.perDream } }; });
  const fR = step(s, 'fit-CR', () => fit(4, 'R', 'c0', 'cr'));
  if (gpuUsed() > GPU_TOTAL - 120) stopStudy(s, `GPU budget: ${gpuUsed()} min used; a second fit could exceed ${GPU_TOTAL}`);
  const fD = step(s, 'fit-C1', () => fit(4, 'D', 'c0', 'c1'));
  // evalP: arms whose fit did not register are removed from the plan (predeclared), and their comparisons are NOT RUN
  step(s, 'evalP', () => {
    const f = path.join(HERE, 'plans', 'evalP.json'); const p = readJson(f); const drop = []; if (!fR.registered) drop.push('CR'); if (!fD.registered) drop.push('C1');
    if (drop.length && !p.dropped) { p.dropped = drop; p.episodes = p.episodes.filter((e) => !drop.includes(e.arm)); drop.forEach((a) => delete p.arms[a]); fs.writeFileSync(f, JSON.stringify(p, null, 1)); say(`evalP: arms ${drop.join(', ')} dropped (fit not registered)`); }
    return { dropped: drop, ...runPlan('evalP') };
  });
  step(s, 'score', () => { const r = run(process.execPath, ['score_pr.js', 'evalP'], 'score-evalP'); return { exit: r.status, file: 'scores/SCORE-evalP.json' }; });
  s.complete = iso(); s.pid = null; save(s); say('PR COMPLETE');
}
try { main(); } catch (e) { const s = load(); s.error = e.message; s.pid = null; save(s); say(`FATAL ${e.stack || e.message}`); process.exit(1); }
