// GD orchestrator: runs the FROZEN protocol (PROTOCOL.md) end to end, one step at a time, resumable. Every step and decision is written to
// STATE.json and gd.log. Runners never replay an attempted episode or probe. Decisions use ONLY the predeclared rule in continueAfter1().
//   node run_gd.js        (STOP file sandbox/gd-arr/STOP-GD halts before the next step; sandbox/gd-arr/STOP halts a runner before its next unit)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawnSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HOME = path.join(M, 'sandbox', 'gd-arr');
const HERE = __dirname; const STATEF = path.join(HERE, 'STATE.json'); const LOG = path.join(HERE, 'gd.log');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const SPL = require('./splits.json');
const iso = () => new Date().toISOString();
const say = (s) => { const l = `[gd] ${iso()} ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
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
  for (const [f, h] of Object.entries(F.files)) { const raw = fs.readFileSync(path.join(HERE, f)); const a = crypto.createHash('sha256').update(raw).digest('hex'); const b = crypto.createHash('sha256').update(raw.toString('utf8').replace(/\r\n/g, '\n')).digest('hex'); if (a !== h && b !== h) throw new Error(`${f} changed after FROZEN`); }
  return F;
}
const ledger = () => (fs.existsSync(path.join(HOME, 'episodes.jsonl')) ? fs.readFileSync(path.join(HOME, 'episodes.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
function runPlan(name, arms) {
  const tpl = readJson(path.join(HERE, 'plans', `${name}.json`)); const f = path.join(HERE, 'plans', `run-${name}.json`);
  const have = readJson(f); if (have && JSON.stringify(have.arms) !== JSON.stringify(arms)) throw new Error(`run-${name} exists with other arms`);
  if (!have) fs.writeFileSync(f, JSON.stringify({ ...tpl, arms }, null, 1));
  for (let attempt = 1; attempt <= 2; attempt++) { // the runner skips attempted ids; a 2nd pass only completes ids never attempted (infrastructure stop)
    run(process.execPath, ['gd_arr.js', '--run', f], `plan-${name}`);
    if (ledger().filter((r) => r.plan === name).length >= tpl.episodes.length) break;
    if (fs.existsSync(path.join(HOME, 'STOP')) || fs.existsSync(path.join(HOME, 'STOP-GD'))) break;
  }
  const L = ledger().filter((r) => r.plan === name); return { attempted: L.length, ok: L.filter((r) => r.status === 'ok').length, planned: tpl.episodes.length, failed: L.filter((r) => r.status !== 'ok').map((r) => r.id) };
}
function step(s, key, fn) {
  if (s.steps[key] && s.steps[key].done) return s.steps[key];
  if (fs.existsSync(path.join(HOME, 'STOP-GD'))) { say(`STOP-GD present: halting before ${key}`); s.halted = `STOP-GD before ${key}`; save(s); process.exit(0); }
  checkFrozen(); s.current = key; save(s); const t0 = iso(); const out = fn(); s.steps[key] = { done: true, start: t0, end: iso(), ...out }; s.current = null; save(s); say(`STEP ${key} done: ${JSON.stringify(out).slice(0, 300)}`); return s.steps[key];
}
function stopStudy(s, why) { s.stopped = why; s.current = null; save(s); say(`STUDY STOPPED: ${why}`); process.exit(0); }
const dirsOf = (plan, seeds) => seeds.map((x) => path.join(HOME, 'runs', plan, `${plan}-T-${x}-P`));
function fit(s, k, arm, ptag, tag) {
  const r = run(PY, ['train_gd.py', String(k), arm, ptag, tag], `fit-c${k}-${tag}`);
  const rep = readJson(path.join(HOME, 'fit', `c${k}`, tag, 'fit-report.json'));
  return { exit: r.status, secs: r.secs, integrity: rep && rep.integrity, gpuMinutes: rep && rep.gpuMinutes, registered: !!(readJson(path.join(HERE, 'lineage-gd.json')).tags || {})[tag] };
}
/** The predeclared rule (PROTOCOL.md section 9): cycle 2 continues the DREAM lineage unless d1 shows a severe regression vs p0. */
function continueAfter1(score) {
  const c = score.comparisons.find((x) => x.X === 'D' && x.Y === 'B'); const A = score.perArm;
  const why = [];
  if (/WORSE/.test(c.primary.verdict)) why.push('primary WORSE');
  if (A.D.TV.deaths >= A.B.TV.deaths + 3) why.push('>= 3 more deaths (T+V)');
  if (c.retentionZ.verdict === 'NOT RETAINED') why.push('zombie retention NOT RETAINED');
  if (!(A.D.authority > 0.70)) why.push('authority <= .70');
  return { cont: why.length === 0, why };
}
function main() {
  const s = load(); checkFrozen(); s.pid = process.pid; save(s); say(`orchestrator pid ${process.pid}`);
  // ---------------- cycle 1 ----------------
  step(s, 'c1-collect', () => runPlan('col1', { P: 'p0' }));
  step(s, 'c1-states', () => { const r = run(process.execPath, ['states_gd.js', 'd1', 'p0', '22', '10', ...dirsOf('col1', SPL.col1.train)], 'states-d1'); return { exit: r.status, plan: readJson(path.join(HERE, 'plans', 'dream-d1.json'), {}).states?.length }; });
  step(s, 'c1-dream', () => { const r = run(process.execPath, ['gd_arr.js', '--dream', path.join(HERE, 'plans', 'dream-d1.json')], 'dream-d1'); const P = fs.readFileSync(path.join(HOME, 'dreams', 'd1', 'probes.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); return { exit: r.status, probes: P.length, ok: P.filter((p) => p.status === 'ok').length }; });
  step(s, 'c1-rows', () => { const r = run(process.execPath, ['rows_gd.js', '1'], 'rows-c1'); const rep = readJson(path.join(HOME, 'fit', 'c1', 'rows', 'rows-report.json')); return { exit: r.status, real: rep && rep.real, dream: rep && rep.dream && { rows: rep.dream.rows, fidelity: rep.dream.fidelity } }; });
  const fR = step(s, 'c1-fit-R', () => fit(s, 1, 'R', 'p0', 'r1'));
  const fD = step(s, 'c1-fit-D', () => fit(s, 1, 'D', 'p0', 'd1'));
  if (!fD.registered) stopStudy(s, 'dream fit d1 not registered (integrity/data stop): no gameplay for the dream arm');
  const arms1 = fR.registered ? { B: 'p0', R: 'r1', D: 'd1' } : null;
  if (!arms1) stopStudy(s, 'replay fit r1 not registered: the equal-compute control is missing');
  step(s, 'c1-eval', () => runPlan('eval1', arms1));
  const sc1 = step(s, 'c1-score', () => { const r = run(process.execPath, ['score_gd.js', 'eval1', 'D-B', 'D-R', 'R-B'], 'score-eval1'); return { exit: r.status, file: 'scores/SCORE-eval1.json' }; });
  const score1 = readJson(path.join(HERE, sc1.file)); const dec = step(s, 'c1-decision', () => continueAfter1(score1));
  if (!dec.cont) stopStudy(s, `cycle 2 not run (predeclared severe-regression rule): ${dec.why.join('; ')}`);
  // ---------------- cycle 2 (the dream lineage: NEW own experience of d1) ----------------
  step(s, 'c2-collect', () => runPlan('col2', { P: 'd1' }));
  step(s, 'c2-states', () => { const r = run(process.execPath, ['states_gd.js', 'd2', 'd1', '16', '8', ...dirsOf('col2', SPL.col2.train)], 'states-d2'); return { exit: r.status, plan: readJson(path.join(HERE, 'plans', 'dream-d2.json'), {}).states?.length }; });
  step(s, 'c2-dream', () => { const r = run(process.execPath, ['gd_arr.js', '--dream', path.join(HERE, 'plans', 'dream-d2.json')], 'dream-d2'); const P = fs.readFileSync(path.join(HOME, 'dreams', 'd2', 'probes.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); return { exit: r.status, probes: P.length, ok: P.filter((p) => p.status === 'ok').length }; });
  step(s, 'c2-rows', () => { const r = run(process.execPath, ['rows_gd.js', '2'], 'rows-c2'); const rep = readJson(path.join(HOME, 'fit', 'c2', 'rows', 'rows-report.json')); return { exit: r.status, real: rep && rep.real, dream: rep && rep.dream && { rows: rep.dream.rows, fidelity: rep.dream.fidelity } }; });
  const fD2 = step(s, 'c2-fit-D', () => fit(s, 2, 'D', 'd1', 'd2'));
  if (!fD2.registered) stopStudy(s, 'dream fit d2 not registered');
  step(s, 'c2-eval', () => runPlan('eval2', { B: 'p0', D1: 'd1', D2: 'd2' }));
  step(s, 'c2-score', () => { const r = run(process.execPath, ['score_gd.js', 'eval2', 'D2-D1', 'D2-B', 'D1-B'], 'score-eval2'); return { exit: r.status, file: 'scores/SCORE-eval2.json' }; });
  s.complete = iso(); s.pid = null; save(s); say('GD COMPLETE');
}
try { main(); } catch (e) { const s = load(); s.error = e.message; s.pid = null; save(s); say(`FATAL ${e.stack || e.message}`); process.exit(1); }
