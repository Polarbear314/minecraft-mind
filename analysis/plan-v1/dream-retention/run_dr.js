// DR orchestrator: runs the FROZEN protocol (PROTOCOL.md section 4) end to end, one step at a time, resumable. Every step and decision is
// written to STATE.json and dr.log. Runners never replay an attempted episode or probe. Decisions use ONLY the predeclared rule below.
//   node run_dr.js        (STOP file sandbox/dr-arr/STOP-DR halts before the next step; sandbox/dr-arr/STOP halts a runner before its next unit)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawnSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HOME = path.join(M, 'sandbox', 'dr-arr'); const RHOME = path.join(M, 'sandbox', 'dr-ret');
const HERE = __dirname; const STATEF = path.join(HERE, 'STATE.json'); const LOG = path.join(HERE, 'dr.log');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const iso = () => new Date().toISOString();
const say = (s) => { const l = `[dr] ${iso()} ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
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
  const tpl = readJson(path.join(HERE, 'plans', `${name}.json`)); const f = path.join(HERE, 'plans', `${name}.json`);
  for (let attempt = 1; attempt <= 2; attempt++) { // the runner skips attempted ids; a 2nd pass only completes ids never attempted (infrastructure stop)
    run(process.execPath, ['dr_arr.js', '--run', f], `plan-${name}`);
    if (ledger().filter((r) => r.plan === name).length >= tpl.episodes.length) break;
    if (fs.existsSync(path.join(HOME, 'STOP')) || fs.existsSync(path.join(HOME, 'STOP-DR'))) break;
  }
  const L = ledger().filter((r) => r.plan === name); return { attempted: L.length, ok: L.filter((r) => r.status === 'ok').length, planned: tpl.episodes.length, failed: L.filter((r) => r.status !== 'ok').map((r) => r.id) };
}
function step(s, key, fn) {
  if (s.steps[key] && s.steps[key].done) return s.steps[key];
  if (fs.existsSync(path.join(HOME, 'STOP-DR'))) { say(`STOP-DR present: halting before ${key}`); s.halted = `STOP-DR before ${key}`; save(s); process.exit(0); }
  checkFrozen(); s.current = key; save(s); const t0 = iso(); const out = fn(); s.steps[key] = { done: true, start: t0, end: iso(), ...out }; s.current = null; save(s); say(`STEP ${key} done: ${JSON.stringify(out).slice(0, 400)}`); return s.steps[key];
}
function stopStudy(s, why) { s.stopped = why; s.current = null; save(s); say(`STUDY STOPPED: ${why}`); process.exit(0); }
function arena(cand, ref, seed) {
  const env = { MC_CAND: cand, MC_REF: ref, MC_SEED: String(seed) };
  const r = run(process.execPath, ['dr_ret.js', 'run'], `arena-${cand}-vs-${ref}-${seed}`, env);
  const st = readJson(path.join(RHOME, `state-${cand}-vs-${ref}-${seed}.json`), {}); const complete = st.jobs && Object.keys(st.done || {}).length === st.jobs.n;
  let score = null; if (complete) { run(process.execPath, ['dr_ret.js', 'score'], `arena-score-${cand}-vs-${ref}-${seed}`, env); const sc = readJson(path.join(HERE, `RETENTION-SCORE-${cand}-vs-${ref}-${seed}.json`)); score = sc && { verdict: sc.verdict, meanDiff: sc.meanDiff, upper95: sc.upper95, lower95: sc.lower95, damage: { [cand]: sc.arms.trained.meanDamage, [ref]: sc.arms.init.meanDamage } }; }
  return { exit: r.status, complete, failed: st.failed || null, score };
}
function fit(k, arm, ptag, tag) {
  const r = run(PY, ['train_dr.py', String(k), arm, ptag, tag], `fit-c${k}-${tag}`);
  const rep = readJson(path.join(HOME, 'fit', `c${k}`, tag, 'fit-report.json'));
  return { exit: r.status, secs: r.secs, integrity: rep && rep.integrity, gpuMinutes: rep && rep.gpuMinutes, candidateStats: rep && rep.candidateStats, registered: !!(readJson(path.join(HERE, 'lineage-dr.json')).tags || {})[tag] };
}
/** Predeclared (PROTOCOL 4c): cycle 3 continues from d2 unless evalA shows a severe regression of d2 vs p0; then from p0. */
function parentAfterA(sc) {
  const w = sc.wood.find((c) => c.X === 'D2' && c.Y === 'B'); const z = sc.zombie.find((c) => c.X === 'D2' && c.Y === 'B'); const A = sc.perArm; const why = [];
  if (/WORSE/.test(w.primary.verdict)) why.push('wood WORSE'); if (A.D2.TV.deaths >= A.B.TV.deaths + 3) why.push('>= 3 more T+V deaths');
  if (z && z.verdict === 'NOT RETAINED') why.push('zombie NOT RETAINED'); if (!(A.D2.authority > 0.70)) why.push('authority <= .70');
  return { parent: why.length ? 'p0' : 'd2', why };
}
function main() {
  const s = load(); const F = checkFrozen(); s.pid = process.pid; save(s); say(`orchestrator pid ${process.pid}`); const SP = require('./splits.json'); const ZF = SP.zFamily;
  step(s, 'A-eval', () => runPlan('evalA'));
  const scA = step(s, 'A-score', () => { const r = run(process.execPath, ['score_dr.js', 'evalA', 'D2-D1,D2-B', 'Z:D2-B,Z:D2-S,Z:D1-B,Z:B-A'], 'score-evalA', { DR_FAM_Z: ZF }); return { exit: r.status, file: 'scores/SCORE-evalA.json' }; });
  step(s, 'A-arena-d2-s1', () => arena('d2', 's1', SP.arena['d2-vs-s1']));
  step(s, 'A-arena-d2-mc3', () => arena('d2', 'mc3', SP.arena['d2-vs-mc3']));
  const dec = step(s, 'A-decision', () => parentAfterA(readJson(path.join(HERE, scA.file))));
  const par = dec.parent;
  // ---------------- cycle 3 (NEW own experience on the repaired body) ----------------
  step(s, 'c3-collect', () => { const p = readJson(path.join(HERE, 'plans', 'col3.json')); if (p.arms.P !== par) { p.arms.P = par; fs.writeFileSync(path.join(HERE, 'plans', 'col3.json'), JSON.stringify(p, null, 1)); } return runPlan('col3'); });
  step(s, 'c3-states', () => { const dirs = SP.col3.train.map((x) => path.join(HOME, 'runs', 'col3', `col3-T-${x}-P`)); const r = run(process.execPath, ['states_dr.js', 'd3', par, '16', '8', ...dirs], 'states-d3'); const p = readJson(path.join(HERE, 'plans', 'dream-d3.json'), {}); return { exit: r.status, states: (p.states || []).length, withSnapshot: p.snapStates }; });
  step(s, 'c3-dream', () => { const r = run(process.execPath, ['dr_arr.js', '--dream', path.join(HERE, 'plans', 'dream-d3.json')], 'dream-d3'); const P = fs.existsSync(path.join(HOME, 'dreams', 'd3', 'probes.jsonl')) ? fs.readFileSync(path.join(HOME, 'dreams', 'd3', 'probes.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; return { exit: r.status, probes: P.length, ok: P.filter((p) => p.status === 'ok').length, failed: P.filter((p) => p.status === 'failed').length }; });
  step(s, 'c3-rows', () => { const r = run(process.execPath, ['rows_dr.js'], 'rows-c3'); const rep = readJson(path.join(HOME, 'fit', 'c3', 'rows', 'rows-report.json')); return { exit: r.status, real: rep && rep.real, dream: rep && rep.dream && { rows: rep.dream.rows, perDream: rep.dream.perDream } }; });
  const gpuUsed = () => Object.values(s.steps).reduce((t, x) => t + (x.gpuMinutes || 0), 0);
  const fR = step(s, 'c3-fit-R', () => fit(3, 'R', par, 'r3'));
  if (gpuUsed() > 240) stopStudy(s, 'GPU budget: a second fit could exceed 360 GPU-min');
  const fD = step(s, 'c3-fit-D', () => fit(3, 'D', par, 'd3'));
  if (!fD.registered) stopStudy(s, 'dream fit d3 not registered (integrity/data stop): no gameplay for the dream arm');
  if (!fR.registered) stopStudy(s, 'replay fit r3 not registered: the equal-compute control is missing');
  step(s, 'B-eval', () => { const p = readJson(path.join(HERE, 'plans', 'evalB.json')); if (p.arms.D2 !== par) { p.arms.D2 = par; fs.writeFileSync(path.join(HERE, 'plans', 'evalB.json'), JSON.stringify(p, null, 1)); } return runPlan('evalB'); });
  step(s, 'B-score', () => { const r = run(process.execPath, ['score_dr.js', 'evalB', 'D3-D2,D3-R3,R3-D2', 'Z:D3-D2,Z:R3-D2'], 'score-evalB', { DR_FAM_Z: ZF }); return { exit: r.status, file: 'scores/SCORE-evalB.json' }; });
  step(s, 'B-arena-d3-s1', () => arena('d3', 's1', SP.arena['d3-vs-s1']));
  step(s, 'B-arena-d3-d2', () => arena('d3', par, SP.arena['d3-vs-d2']));
  s.complete = iso(); s.pid = null; save(s); say('DR COMPLETE');
}
try { main(); } catch (e) { const s = load(); s.error = e.message; s.pid = null; save(s); say(`FATAL ${e.stack || e.message}`); process.exit(1); }
