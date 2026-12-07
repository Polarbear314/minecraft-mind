// SO orchestrator: runs the FROZEN protocol (PROTOCOL.md) end to end, one step at a time, resumable (a done step is never redone).
// Every step and gate decision goes to STATE.json and so.log. Runners never replay an attempted episode.
//   node run_so.js     (sandbox/so-arr/STOP-SO halts before the next step; sandbox/so-arr/STOP halts the runner before its next episode)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { spawnSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HOME = path.join(M, 'sandbox', 'so-arr');
const HERE = __dirname; const STATEF = path.join(HERE, 'STATE.json'); const LOG = path.join(HERE, 'so.log');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const FZ = JSON.parse(fs.readFileSync(path.join(HERE, 'FROZEN.json'), 'utf8')); const GPU_TOTAL = 360;
const iso = () => new Date().toISOString();
const say = (s) => { const l = `[so] ${iso()} ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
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
  for (const [f, h] of Object.entries(FZ.files)) { const raw = fs.readFileSync(path.join(HERE, f)); const a = crypto.createHash('sha256').update(raw).digest('hex'); const b = crypto.createHash('sha256').update(raw.toString('utf8').replace(/\r\n/g, '\n')).digest('hex'); if (a !== h && b !== h) throw new Error(`${f} changed after FROZEN`); }
}
const ledger = () => (fs.existsSync(path.join(HOME, 'episodes.jsonl')) ? fs.readFileSync(path.join(HOME, 'episodes.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
function runPlan(name) {
  const f = path.join(HERE, 'plans', `${name}.json`); const tpl = readJson(f);
  for (let attempt = 1; attempt <= 2; attempt++) { // the runner skips attempted ids; a 2nd pass only completes ids never attempted (infrastructure stop)
    run(process.execPath, ['so_arr.js', '--run', f], `plan-${name}`);
    if (ledger().filter((r) => r.plan === name).length >= tpl.episodes.length) break;
    if (fs.existsSync(path.join(HOME, 'STOP')) || fs.existsSync(path.join(HOME, 'STOP-SO'))) break;
  }
  const L = ledger().filter((r) => r.plan === name); return { attempted: L.length, ok: L.filter((r) => r.status === 'ok').length, planned: tpl.episodes.length, failed: L.filter((r) => r.status !== 'ok').map((r) => r.id) };
}
function step(s, key, fn) {
  if (s.steps[key] && s.steps[key].done) return s.steps[key];
  if (fs.existsSync(path.join(HOME, 'STOP-SO'))) { say(`STOP-SO present: halting before ${key}`); s.halted = `STOP-SO before ${key}`; s.pid = null; save(s); process.exit(0); }
  checkFrozen(); s.current = key; save(s); const t0 = iso(); const out = fn(); s.steps[key] = { done: true, start: t0, end: iso(), ...out }; s.current = null; save(s); say(`STEP ${key} done: ${JSON.stringify(out).slice(0, 700)}`); return s.steps[key];
}
function stopStudy(s, why) { s.stopped = why; s.current = null; s.pid = null; save(s); say(`STUDY STOPPED: ${why}`); process.exit(0); }
const score = (plan) => { const r = run(process.execPath, ['score_so.js', plan], `score-${plan}`); const sc = readJson(path.join(HERE, 'scores', `SCORE-${plan}.json`)); return { exit: r.status, result: sc && sc.result, authority: sc && Object.fromEntries(Object.entries(sc.perArm).map(([k, v]) => [k, { authority: v.authority, effective: v.effective, le70: v.perEpisodeAuthorityLE70 }])) }; };
function main() {
  const s = load(); checkFrozen(); s.pid = process.pid; save(s); say(`orchestrator pid ${process.pid}`);
  // Stage 1: the earlier skill (P0 vs A0, Z + Z1)
  step(s, 's1', () => runPlan('s1'));
  const S1 = step(s, 'score-s1', () => score('s1'));
  // Stage 2: own fall experience -> ONE Survival-only fit -> fresh fall + zombie evaluation
  const c = step(s, 'col', () => runPlan('col'));
  if (c.ok < 15) stopStudy(s, `col: only ${c.ok} ok episodes (< 15): NO-GO (technical)`);
  const R = step(s, 'rows', () => { const r = run(process.execPath, ['rows_so.js'], 'rows-c6'); const rep = readJson(path.join(HOME, 'fit', 'c6', 'rows', 'rows-report.json')); return { exit: r.status, real: rep && rep.real }; });
  if (!R.real || R.real.train < 60) stopStudy(s, `rows: ${R.real ? R.real.train : 0} train rows (< 60): NO-GO (technical), no fit`);
  const F = step(s, 'fit-s6', () => { const r = run(PY, ['train_so.py', '6', 'R', 'p0', 's6'], 'fit-c6-s6'); const rep = readJson(path.join(HOME, 'fit', 'c6', 's6', 'fit-report.json')); const lin = readJson(path.join(HERE, 'lineage-so.json'));
    return { exit: r.status, secs: r.secs, integrity: rep && rep.integrity, gpuMinutes: rep && rep.gpuMinutes, parentDev: rep && rep.parentStats, candidate: rep && rep.candidateStats, registered: !!(lin && lin.tags.s6) }; });
  if (!F.registered) stopStudy(s, `fit s6 did not register (integrity ${JSON.stringify(F.integrity)}): NO-GO (technical); e2 and s3 not run`);
  step(s, 'e2', () => runPlan('e2'));
  const E2 = step(s, 'score-e2', () => score('e2'));
  // Stage 3 gate (technical validity of the earlier stages; PROTOCOL section 7)
  const r1 = S1.result || {}; const r2 = E2.result || {}; const A = E2.authority || {};
  const gate = { s1Discriminates: /^DISCRIMINATES/.test(r1.verdict || ''), fitRegistered: F.registered, fallPairs: (r2.fall || {}).n >= 16, zombiePairs: (r2.zombie || {}).n >= 12, authorityS6: (A.S6 || {}).authority > 0.70 };
  gate.open = Object.values(gate).every(Boolean); s.stage3Gate = gate; save(s); say(`Stage 3 gate: ${JSON.stringify(gate)}`);
  if (!gate.open) stopStudy(s, `Stage 3 not run: earlier stages not technically valid (${JSON.stringify(gate)})`);
  step(s, 's3', () => runPlan('s3'));
  step(s, 'score-s3', () => score('s3'));
  s.complete = iso(); s.pid = null; save(s); say('SO COMPLETE');
}
try { main(); } catch (e) { const s = load(); s.error = e.message; s.pid = null; save(s); say(`FATAL ${e.stack || e.message}`); process.exit(1); }
