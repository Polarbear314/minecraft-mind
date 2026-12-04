// MC orchestrator: runs the FROZEN protocol (PROTOCOL.md) end to end, one step at a time, resumable. Every step and decision is
// written to STATE.json (durable status) and mc.log; every step runs at most as declared (collection/eval/retention runners resume and
// never replay an attempted episode or job). Decisions use ONLY the predeclared rule in decide().
//   node run_mc.js            (STOP file sandbox/mc-arr/STOP-MC halts before the next step)
const fs = require('fs'); const path = require('path'); const { spawnSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HERE = __dirname; const STATEF = path.join(HERE, 'STATE.json'); const LOG = path.join(HERE, 'mc.log');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const SPLITS = require('./splits.json');
const iso = () => new Date().toISOString();
const say = (s) => { const l = `[mc] ${iso()} ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const load = () => readJson(STATEF);
const save = (s) => { fs.writeFileSync(`${STATEF}.tmp`, JSON.stringify(s, null, 1)); fs.renameSync(`${STATEF}.tmp`, STATEF); };
function run(cmd, args, env = {}, label = '') {
  const t0 = Date.now(); say(`RUN ${label || ''} ${path.basename(cmd)} ${args.join(' ')} ${Object.keys(env).length ? JSON.stringify(env) : ''}`);
  const out = fs.openSync(path.join(HERE, 'logs', `${label || 'step'}.out`), 'a');
  const r = spawnSync(cmd, args, { cwd: HERE, env: { ...process.env, ...env }, stdio: ['ignore', out, out], windowsHide: true });
  fs.closeSync(out); const secs = Math.round((Date.now() - t0) / 1000); say(`END ${label} exit ${r.status} in ${secs}s`);
  return { status: r.status, secs };
}
const ledger = () => (fs.existsSync(path.join(M, 'sandbox', 'mc-arr', 'episodes.jsonl')) ? fs.readFileSync(path.join(M, 'sandbox', 'mc-arr', 'episodes.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
function runPlan(name, arms) {
  const tpl = readJson(path.join(HERE, 'plans', `${name}.json`)); const f = path.join(HERE, 'plans', `run-${name}.json`);
  const want = { ...tpl, arms }; const have = readJson(f);
  if (have && JSON.stringify(have.arms) !== JSON.stringify(arms)) throw new Error(`run-${name} exists with other arms`);
  if (!have) fs.writeFileSync(f, JSON.stringify(want, null, 1));
  for (let attempt = 1; attempt <= 2; attempt++) { // the runner skips attempted ids; a second pass only completes ids never attempted (infrastructure stop)
    run(process.execPath, ['mc_arr.js', '--run', f], {}, `plan-${name}`);
    const L = ledger().filter((r) => r.plan === name); if (L.length >= tpl.episodes.length) break;
  }
  const L = ledger().filter((r) => r.plan === name); return { attempted: L.length, ok: L.filter((r) => r.status === 'ok').length, failed: L.filter((r) => r.status !== 'ok').map((r) => ({ id: r.id, errors: r.errors })) };
}
function retention(cand, ref, seed) {
  const env = { MC_CAND: cand, MC_REF: ref, MC_SEED: String(seed) }; const out = path.join(HERE, `RETENTION-SCORE-${cand}-vs-${ref}-${seed}.json`);
  if (!fs.existsSync(out)) {
    for (let attempt = 1; attempt <= 2; attempt++) { run(process.execPath, ['mc_ret.js', 'run'], env, `ret-${cand}-${ref}`); const st = readJson(path.join(M, 'sandbox', 'mc-ret', `state-${cand}-vs-${ref}-${seed}.json`), {}); if (st.jobs && Object.keys(st.done || {}).length === st.jobs.n) break; if (st.failed) break; }
    run(process.execPath, ['mc_ret.js', 'score'], env, `ret-score-${cand}-${ref}`);
  }
  return readJson(out);
}
/** Predeclared decision after cycle k (PROTOCOL.md §8). */
function decide(ev, ret) {
  const sev = [];
  if (ev.primary.ci95 && ev.primary.ci95[0] > 0) sev.push('r1: eval fall harm WORSE (CI lower > 0)');
  if (ev.armTotals.D.deaths - ev.armTotals.P.deaths >= 3) sev.push(`r2: eval deaths D ${ev.armTotals.D.deaths} vs P ${ev.armTotals.P.deaths}`);
  if (!(ev.guards.hazardCellsRatio >= 0.6) || !(ev.guards.controlCellsRatio >= 0.6)) sev.push(`r3: immobility (cells ratio hazard ${ev.guards.hazardCellsRatio}, control ${ev.guards.controlCellsRatio})`);
  if (!(ev.guards.authorityD > 0.70)) sev.push(`r4: decision authority ${ev.guards.authorityD} <= .70`);
  if (!ret) sev.push('r5: retention missing');
  else { if (ret.verdict === 'NOT RETAINED') sev.push('r5: retention NOT RETAINED'); if (ret.arms.trained.deaths - ret.arms.init.deaths >= 3) sev.push(`r5: arena deaths ${ret.arms.trained.deaths} vs ${ret.arms.init.deaths}`); }
  return { severe: sev.length > 0, reasons: sev };
}
function stop(st, why) { st.status = `STOPPED: ${why}`; st.stoppedAt = iso(); save(st); say(st.status); process.exit(0); }
function halted() { return fs.existsSync(path.join(M, 'sandbox', 'mc-arr', 'STOP-MC')); }

function main() {
  fs.mkdirSync(path.join(HERE, 'logs'), { recursive: true });
  if (!fs.existsSync(path.join(HERE, 'FROZEN.json'))) throw new Error('FROZEN.json missing');
  let st = load(); if (!st) throw new Error('STATE.json missing (written by freeze_mc.js)');
  if (/^(STOPPED|COMPLETE)/.test(st.status || '')) { say(`state is ${st.status}; nothing to do`); return; }
  st.status = 'RUNNING'; save(st);
  let reverts = 0;
  for (const k of [1, 2, 3]) {
    const c = st.cycles[k] = st.cycles[k] || {}; if (!c.parent) { c.parent = k === 1 ? 'f1' : st.nextParent; save(st); }
    if (c.decision) { reverts = c.decision.severe ? reverts + 1 : 0; continue; }
    say(`=== cycle ${k}: parent ${c.parent}`);
    if (halted()) stop(st, 'STOP-MC file');
    if (!c.collect) { const r = runPlan(`col${k}`, { P: c.parent }); c.collect = { ...r, at: iso() }; save(st); if (r.ok < 40) stop(st, `cycle ${k} collection technically infeasible (${r.ok} ok episodes < 40)`); }
    if (!c.rows) { const r = run(process.execPath, ['rows_mc.js', String(k)], {}, `rows-${k}`); const rep = readJson(path.join(M, 'sandbox', 'mc-arr', 'fit', `c${k}`, 'rows', 'rows-report.json')); if (r.status !== 0 || !rep) stop(st, `cycle ${k} rows failed`); c.rows = { counts: rep.counts, Q: rep.critic.Q, sha: rep.sha }; save(st); if (rep.counts.freshTrain < 300) stop(st, `cycle ${k}: absent real experience (${rep.counts.freshTrain} new train rows < 300)`); }
    if (halted()) stop(st, 'STOP-MC file');
    if (!c.fit) { const r = run(PY, ['-u', 'train_mc.py', String(k)], { PYTHONUNBUFFERED: '1', HF_HUB_DISABLE_PROGRESS_BARS: '1' }, `fit-${k}`); const rep = readJson(path.join(M, 'sandbox', 'mc-arr', 'fit', `c${k}`, 'fit-report.json')); c.fit = rep ? { integrity: rep.integrity, adapter: rep.adapter, gpuMinutes: rep.gpuMinutes, parentStats: rep.parentStats, candidateStats: rep.candidateStats } : { failed: true, exit: r.status }; save(st); if (!rep || !rep.integrity.PASS) stop(st, `cycle ${k} fit integrity failure (no retry)`); }
    if (halted()) stop(st, 'STOP-MC file');
    const D = `mc${k}`;
    if (!c.eval) { const r = runPlan(`eval${k}`, { P: c.parent, D }); const s = require('./score_cycle.js').score(`eval${k}`); c.eval = { run: r, verdict: s.verdict, primary: { mean: s.primary.mean, ci95: s.primary.ci95, p2: s.primary.p2, n: s.primary.n }, guards: s.guards, deaths: { D: s.armTotals.D.deaths, P: s.armTotals.P.deaths } }; save(st); if (/INCONCLUSIVE \(technical/.test(s.verdict)) stop(st, `cycle ${k} eval technically inconclusive`); }
    if (halted()) stop(st, 'STOP-MC file');
    if (!c.ret) { const ret = retention(D, 's1', SPLITS.arena[`c${k}`]); c.ret = ret ? { verdict: ret.verdict, meanDiff: ret.meanDiff, upper95: ret.upper95, lower95: ret.lower95, clusters: ret.clusters, deaths: { D: ret.arms.trained.deaths, S1: ret.arms.init.deaths } } : { failed: true }; save(st); }
    const ev = readJson(path.join(HERE, 'scores', `EVAL-SCORE-eval${k}.json`)); const ret = readJson(path.join(HERE, `RETENTION-SCORE-${D}-vs-s1-${SPLITS.arena[`c${k}`]}.json`));
    if (!ret) stop(st, `cycle ${k} retention technically failed`);
    const d = decide(ev, ret); c.decision = { ...d, action: d.severe ? 'REVERT' : 'ACCEPT', at: iso() };
    if (d.severe) { reverts += 1; st.nextParent = c.parent; } else { reverts = 0; st.nextParent = D; st.lastAccepted = D; }
    save(st); say(`cycle ${k} decision: ${c.decision.action} ${d.reasons.join('; ')}`);
    if (reverts >= 2) { st.earlyEnd = `two consecutive severe regressions (cycle ${k - 1}, ${k})`; save(st); break; }
  }
  // ---- final stages on the last accepted descendant
  const F = st.lastAccepted; st.final = st.final || { descendant: F || null }; save(st);
  if (!F) stop(st, 'no accepted descendant; final stages not run');
  if (!st.final.confirm) { const r = runPlan('confirm', { P: 'f1', D: F }); const s = require('./score_cycle.js').score('confirm'); st.final.confirm = { run: r, verdict: s.verdict, primary: { mean: s.primary.mean, ci95: s.primary.ci95, p2: s.primary.p2, n: s.primary.n }, guards: s.guards, deaths: { D: s.armTotals.D.deaths, P: s.armTotals.P.deaths } }; save(st); }
  if (halted()) stop(st, 'STOP-MC file');
  if (!st.final.retF1) { const ret = retention(F, 'f1', SPLITS.arena.finalVsF1); st.final.retF1 = ret ? { verdict: ret.verdict, meanDiff: ret.meanDiff, upper95: ret.upper95, deaths: { D: ret.arms.trained.deaths, F1: ret.arms.init.deaths } } : { failed: true }; save(st); }
  if (halted()) stop(st, 'STOP-MC file');
  if (!st.final.nat) {
    const env = { MC_FINAL: F }; run(process.execPath, ['mc_nat.js', '--run', path.join(HERE, 'plans', 'nat.json')], env, 'nat');
    run(process.execPath, ['mc_score.js', 'verdict', 'nat', 'C', 'F'], env, 'nat-score');
    const g = readJson(path.join(HERE, 'GAMEPLAY-SCORE-nat.json')); st.final.nat = g ? { scored: true, file: 'GAMEPLAY-SCORE-nat.json' } : { failed: true }; save(st);
  }
  st.status = 'COMPLETE'; st.completedAt = iso(); save(st); say('MC COMPLETE');
}
if (require.main === module) { try { main(); } catch (e) { say(`FATAL ${e.stack || e.message}`); const st = load(); if (st) { st.status = `STOPPED: fatal ${e.message}`; save(st); } process.exit(1); } }
module.exports = { decide };
