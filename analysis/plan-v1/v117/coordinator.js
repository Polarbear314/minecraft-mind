// Plan v1.17: ONE bounded, resumable, idempotent coordinator for the already-authorized stages
// (C:/Users/hrisch/Documents/mindbot-sky-validation-and-bounded-execution-authorization-20261126.md, part A).
// Execution plumbing only: it never chooses an act for the creature, never changes a threshold, never promotes.
//
//   node coordinator.js tick     one pass over the stages (run by the Windows Scheduled Task every 30 min)
//   node coordinator.js status   print the state (no stage is run)
//
// Stages (each with a durable record in <HOME>/state.json; a finished stage is never run again):
//   v115    count-only support checks (unchanged measure_audit.js --dump + prospective.js support) every 2 h; the ONE
//           prospective.js score when support is reached or at the 2026-11-28 20:00Z checkpoint. Outcomes are never
//           read or logged before the score (only the support counts are). The script's own single-score guard
//           stays; this stage also refuses if a score file exists in either checkout.
//   gather  every 2 h: rebuild the v1.13 C hazard set with the frozen script at "now" (counts: unique + encounters).
//           When eligible (>= 150 unique, >= 6 encounters) that build IS the frozen set (cutoff recorded, sha256).
//           Then ONE bounded attempt: rows labelled into its own folder, the dream's own plan/split code, the v1 gates
//           with the v2 CONFIRMATION water check (adapter_learn.py --water-cases), the one GPU owner (write.lock),
//           outside the dawn-dream window. NEVER promoted: the candidate stays in <HOME>/gather/attempt.
//   make    at/after 2026-11-27 18:14:12Z: the one-day Make feasibility data report (makeDay.py), once.
//   sky     only after v1.15 is closed (scored): the frozen 8-run sky-word sandbox check (skyCheck.js), one run per
//           tick, outside the dream window, never beside a GPU job; started only if all 8 runs fit before expiry.
// Expiry 2026-11-28T22:00Z: unfinished stages are checkpointed as "expired" and no new stage work starts. A job
// already started is let finish (a tick never kills its own child).
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const M = process.env.MINDBOT_ROOT ? path.resolve(process.env.MINDBOT_ROOT) : 'C:/Users/hrisch/Documents/minecraft-mind';
const CODE = path.resolve(__dirname, '..', '..', '..'); // the checkout this file lives in (scripts are run from here)
const CFG = {
  EXPIRY: Date.parse('2026-11-28T22:00:00Z'),
  CHECKPOINT: Date.parse('2026-11-28T20:00:00Z'),
  MAKE_FROM: '2026-11-26T18:14:12Z', MAKE_DUE: '2026-11-27T18:14:12Z',
  EVERY: 2 * 3600e3, BACKOFF: 3600e3, MAX_TRIES: 3, LOCK_STALE: 8 * 3600e3, WRITE_LOCK_LIVE: 3 * 3600e3,
  BLACKOUT_UTC: [4.5, 12.5], // the dawn dream fires at the first in-game dawn inside local 00:00-07:00 (UTC-5) = 05-12Z
  SKY_RUN_MIN: 55, SKY_RUNS: 8,
  // v1.18 (s2 of mindbot-evidence-first-continuation-and-go-no-go-20261126.md): the sky stage's own operating window.
  SKY_LAUNCH_MS: 2 * 3600e3, SKY_WINDOW_MS: 10 * 3600e3, SKY_RUNS_PER_TICK: 3, SKY_TICK_MAX_MS: 2.5 * 3600e3,
  // v1.21 spawn repair: the intervention boundary T. Before T: unchanged. From T: the ORIGINAL v1.15 is INTERRUPTED
  // and scored (once, at its own rule) only on a frozen pre-T dump (measure_audit --until T: no window bridges T);
  // v1.15b (repaired condition B) is a separate epoch (prospective.js --epoch b, its own dump, score file and
  // record), same table/measure/support/checkpoint. The sky stage waits for the ACTIVE epoch (v1.15b), not the archive.
  EPOCH_T: Date.parse('2026-11-27T16:30:00Z'),
  GATHER_MIN_UNIQUE: 150, GATHER_MIN_ENC: 6, ENC_GAP: 10 * 60e3, GATHER_VERSION: 101, PRE_DEATH_SECS: 120,
};

function realExec(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    let out = '';
    const p = spawn(cmd, args, { cwd: opts.cwd, env: { ...process.env, ...(opts.env || {}) }, windowsHide: true });
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('error', (e) => resolve({ code: -1, out: String(e.message) }));
    p.on('close', (code) => resolve({ code, out }));
  });
}

const iso = (t) => new Date(t).toISOString();
function readJson(f, d = null) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } }
function writeJson(f, x) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(`${f}.tmp`, JSON.stringify(x, null, 1)); fs.renameSync(`${f}.tmp`, f); }
function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }
function inBlackout(now) { const h = new Date(now).getUTCHours() + new Date(now).getUTCMinutes() / 60; return h >= CFG.BLACKOUT_UTC[0] && h < CFG.BLACKOUT_UTC[1]; }
function writeLockHeld(m, now) {
  const held = readJson(path.join(m, 'logs', 'layers', 'write', 'write.lock'));
  return held && now - Date.parse(held.ts) < CFG.WRITE_LOCK_LIVE ? held : null;
}
// Minutes outside the dream window between now and expiry (the sky check needs them all, in whole runs).
function freeMinutes(now) {
  let n = 0;
  for (let t = now; t + 60e3 <= CFG.EXPIRY; t += 60e3) if (!inBlackout(t)) n += 1;
  return n;
}
// Unique liquid-fact questions and encounters (gaps <= 10 min) in the hazard build's two halves.
function hazardCounts(dir) {
  const rows = [];
  for (const h of ['dev', 'confirm']) {
    const f = path.join(dir, `hazard-v2-${h}.jsonl`);
    if (fs.existsSync(f)) for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (l.trim()) rows.push(Date.parse(JSON.parse(l).ts));
  }
  rows.sort((a, b) => a - b);
  let enc = 0; for (let i = 0; i < rows.length; i++) if (i === 0 || rows[i] - rows[i - 1] > CFG.ENC_GAP) enc += 1;
  return { unique: rows.length, encounters: enc };
}
function sha256(f) { return require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex'); }

function fail(st, now, why) {
  st.tries = (st.tries || 0) + 1; st.lastError = String(why).slice(0, 400);
  if (st.tries >= CFG.MAX_TRIES) { st.status = 'failed'; st.record = { why: st.lastError, at: iso(now) }; } else st.nextCheck = iso(now + CFG.BACKOFF * st.tries);
}

// ---------------------------------------------------------------- stages
function stageV115(c, st) { return stageEpoch(c, st, 'a'); }
async function stageV115b(c, st) {
  if (!c.epochT) { st.status = 'done'; st.record = { verdict: 'n/a (no repair epoch configured)' }; return 'v115b not configured'; }
  if (c.now < c.epochT) return 'v115b not started (before T)';
  return stageEpoch(c, st, 'b');
}
async function stageEpoch(c, st, ep) {
  const v115 = path.join(c.code, 'analysis', 'plan-v1', 'v115');
  const scoreName = ep === 'b' ? 'prospective-score-v115b.json' : 'prospective-score.json';
  const epArgs = ep === 'b' ? ['--epoch', 'b'] : [];
  const tag = ep === 'b' ? 'v115b' : 'v115';
  const interrupted = ep === 'a' && !!c.epochT && c.now >= c.epochT;
  if (interrupted && !st.interrupted) st.interrupted = { at: iso(c.epochT), why: 'diagnosed spawn setup defect + operator spawn relocation (v1.21); scored only on the frozen pre-T dump' };
  const scoredAny = [path.join(c.m, 'analysis', 'plan-v1', 'v115', scoreName), path.join(v115, scoreName)].find((f) => fs.existsSync(f));
  if (scoredAny) { const s = readJson(scoredAny, {}); st.status = 'done'; st.record = { verdict: s.verdict || '?', at: s.at || null, file: scoredAny, by: st.record && st.record.scoredByCoordinator ? 'coordinator' : 'found', closedAt: (st.record && st.record.closedAt) || iso(c.now), interrupted: st.interrupted || null }; return `${tag} closed`; }
  const due = c.now >= CFG.CHECKPOINT;
  if (!due && st.nextCheck && c.now < Date.parse(st.nextCheck)) return `${tag} not due`;
  const dir = path.join(c.home, tag); fs.mkdirSync(dir, { recursive: true });
  // The dump carries outcome windows; it is never printed or logged here (only the exit code is). Not to be read
  // before the score: see README.
  let tries = path.join(dir, 'tries.jsonl');
  if (interrupted) {
    // The archived epoch: ONE frozen pre-T dump (made once, sha recorded, verified on every later use).
    tries = path.join(dir, 'tries-preT.jsonl');
    if (!st.preT) {
      const d = await c.exec(process.execPath, ['--max-old-space-size=8192', path.join(v115, 'measure_audit.js'), '--until', iso(c.epochT), '--out', path.join(dir, 'measure-audit-preT-do-not-read.json'), '--dump', tries]);
      if (d.code !== 0 || !fs.existsSync(tries)) { fail(st, c.now, `measure_audit --until exit ${d.code}`); return `${tag} pre-T dump failed`; }
      st.preT = { until: iso(c.epochT), file: tries, sha: sha256(tries), at: iso(c.now) };
    } else if (!fs.existsSync(tries) || sha256(tries) !== st.preT.sha) { st.status = 'failed'; st.record = { why: 'frozen pre-T dump missing or changed', at: iso(c.now) }; return `${tag} FAILED: pre-T dump changed`; }
  } else {
    const d = await c.exec(process.execPath, ['--max-old-space-size=8192', path.join(v115, 'measure_audit.js'), '--out', path.join(dir, 'measure-audit-do-not-read.json'), '--dump', tries]);
    if (d.code !== 0) { fail(st, c.now, `measure_audit exit ${d.code}`); return `${tag} dump failed`; }
  }
  const s = await c.exec(process.execPath, [path.join(v115, 'prospective.js'), 'support', tries, ...epArgs]);
  let sup; try { sup = JSON.parse(s.out.slice(s.out.indexOf('{'))); } catch (_) { fail(st, c.now, `support unreadable (exit ${s.code})`); return 'v115 support failed'; }
  const counts = { at: iso(c.now), fresh: sup.fresh, freshLives: sup.freshLives, lastFresh: sup.lastFresh, eligiblePairs: sup.eligiblePairs, livesInEligible: sup.livesInEligible, reached: !!sup.reached };
  fs.appendFileSync(path.join(dir, 'support.jsonl'), JSON.stringify(counts) + '\n');
  st.lastSupport = counts; st.tries = 0;
  if (!sup.reached && !due) { st.nextCheck = iso(c.now + CFG.EVERY); return `${tag} support ${sup.eligiblePairs}/6 pairs, ${sup.livesInEligible}/30 lives`; }
  st.record = { scoredByCoordinator: true, why: sup.reached ? 'support reached' : 'checkpoint due' };
  const r = await c.exec(process.execPath, [path.join(v115, 'prospective.js'), 'score', tries, ...epArgs]);
  fs.writeFileSync(path.join(dir, 'score.out'), r.out);
  const f = path.join(v115, scoreName);
  if (r.code !== 0 || !fs.existsSync(f)) { fail(st, c.now, `score exit ${r.code}: ${r.out.slice(-200)}`); return `${tag} score failed`; }
  const res = readJson(f, {});
  st.status = 'done'; st.record = { ...st.record, verdict: res.verdict, at: res.at, file: f, closedAt: iso(c.now), interrupted: st.interrupted || null };
  return `${tag} SCORED: ${res.verdict}`;
}

async function stageGather(c, st, state) {
  const dir = path.join(c.home, 'gather');
  if (!st.frozen) {
    if (st.nextCheck && c.now < Date.parse(st.nextCheck)) return 'gather count not due';
    const cut = iso(c.now); const b = path.join(dir, `build-${cut.replace(/[:.]/g, '')}`); fs.mkdirSync(b, { recursive: true });
    const r = await c.exec(c.python, [path.join(c.code, 'analysis', 'plan-v1', 'v112', 'freeze_hazard_v2.py'), cut], { cwd: b });
    if (r.code !== 0) { fail(st, c.now, `freeze_hazard_v2 exit ${r.code}`); return 'gather count failed'; }
    const n = hazardCounts(b);
    st.lastCount = { at: cut, ...n }; st.tries = 0;
    fs.appendFileSync(path.join(dir, 'counts.jsonl'), JSON.stringify(st.lastCount) + '\n');
    if (n.unique < CFG.GATHER_MIN_UNIQUE || n.encounters < CFG.GATHER_MIN_ENC) { st.nextCheck = iso(c.now + CFG.EVERY); return `gather ${n.unique}/150 unique, ${n.encounters}/6 encounters`; }
    st.frozen = { cut, dir: b, ...n, sha: { dev: sha256(path.join(b, 'hazard-v2-dev.jsonl')), confirm: sha256(path.join(b, 'hazard-v2-confirm.jsonl')) } };
    st.nextCheck = null;
  }
  if (inBlackout(c.now)) return 'gather eligible; waiting: dawn-dream window';
  const held = writeLockHeld(c.m, c.now); if (held) return `gather eligible; waiting: write.lock held by ${held.by || held.pid}`;
  if (state.stages.sky && state.stages.sky.status === 'running') return 'gather eligible; waiting: sky run';
  if (st.nextCheck && c.now < Date.parse(st.nextCheck)) return 'gather attempt backoff';
  const r = await c.gatherAttempt(c, st, dir);
  return r;
}

// The one bounded attempt (real implementation; tests inject a fake).
async function realGatherAttempt(c, st, dir) {
  const AD = require(path.join(c.code, 'agent', 'src', 'learn', 'adapterDream.js'));
  const logs = path.join(c.m, 'logs'); const rowsDir = path.join(dir, 'rows'); fs.mkdirSync(rowsDir, { recursive: true });
  const days = fs.readdirSync(logs).map((f) => (f.match(/^questions-(\d{4}-\d\d-\d\d)\.jsonl$/) || [])[1]).filter(Boolean).sort();
  const lab = await c.exec(process.execPath, [path.join(c.code, 'agent', 'src', 'learn', 'gatherLabels.js'), '--logs', logs, '--out', rowsDir, '--days', days.join(',')]);
  if (lab.code !== 0) { fail(st, c.now, `gatherLabels exit ${lab.code}`); return 'gather label failed'; }
  const parent = AD.currentAdapter('gather', path.join(logs, 'layers', 'patches'));
  const p = AD.planLayer({ layer: 'gather', rows: AD.layerRows(rowsDir, 'gather'), parent });
  st.plan = p;
  if (!p.ok) { st.blocked = p.why; st.nextCheck = iso(c.now + CFG.EVERY); return `gather eligible; not trainable: ${p.why}`; }
  const deaths = path.join(dir, 'deaths.json'); fs.writeFileSync(deaths, JSON.stringify(AD.deathTimes(logs)));
  const out = path.join(dir, 'attempt'); fs.mkdirSync(out, { recursive: true });
  const lock = path.join(logs, 'layers', 'write', 'write.lock');
  const mine = () => JSON.stringify({ pid: process.pid, ts: new Date().toISOString(), by: 'coord-v117 gather bounded attempt' });
  fs.mkdirSync(path.dirname(lock), { recursive: true }); fs.writeFileSync(lock, mine());
  const beat = setInterval(() => { try { fs.writeFileSync(lock, mine()); } catch (_) { /* fine */ } }, 10 * 60e3);
  st.status = 'running'; st.started = iso(Date.now()); c.save();
  const a = [path.join(c.code, 'agent', 'src', 'cortex', 'adapter_learn.py'), '--layer', 'gather', '--rows', rowsDir, '--rows-prefix', 'gather-rows-',
    '--train-to', String(p.trainTo), '--held-from', String(p.heldFrom), '--version', String(CFG.GATHER_VERSION), '--out', out,
    '--replay', '0.5', '--steps', '300', '--gates', 'v1', '--deaths', deaths, '--pre-death-secs', String(CFG.PRE_DEATH_SECS), '--harm-weight', '10',
    '--water-cases', path.join(st.frozen.dir, 'hazard-v2-confirm.jsonl'), '--water-dev', path.join(st.frozen.dir, 'hazard-v2-dev.jsonl')];
  if (parent && parent.file) a.push('--parent', parent.file);
  if (p.retention) a.push('--retention', p.retention);
  if (parent && parent.stack) a.push('--stack-patch', path.join(logs, 'layers', 'patches', parent.stack));
  let r;
  try { r = await c.exec(c.python, a, { env: { TRANSFORMERS_VERBOSITY: 'error', HF_HUB_DISABLE_PROGRESS_BARS: '1', PYTHONUNBUFFERED: '1' } }); } finally {
    clearInterval(beat);
    try { const h = readJson(lock); if (h && h.pid === process.pid) fs.unlinkSync(lock); } catch (_) { /* gone */ }
  }
  fs.writeFileSync(path.join(dir, `gather-a${CFG.GATHER_VERSION}.log`), r.out);
  const line = r.out.split('\n').reverse().find((l) => l.includes('RESULT '));
  let result = null; try { result = JSON.parse(line.slice(line.indexOf('RESULT ') + 7)); } catch (_) { /* none */ }
  if (!result) { st.status = 'pending'; fail(st, c.now, `adapter_learn exit ${r.code}, no RESULT`); return 'gather attempt crashed (bounded retry)'; }
  const full = readJson(path.join(out, `gather-a${CFG.GATHER_VERSION}.json`), {});
  st.status = 'done';
  st.record = { result, waterV2Live: full.waterV2Live, waterV2: full.new && full.new.waterV2PickedNothing, waterDevLive: full.waterDevLive, waterDev: full.new && full.new.waterDevPickedNothing, promoted: false, note: 'never promoted by the coordinator' };
  return `gather attempt done: passed ${result.passed} (not promoted)`;
}

async function stageMake(c, st) {
  if (c.now < Date.parse(CFG.MAKE_DUE)) return 'make report not due';
  if (st.nextCheck && c.now < Date.parse(st.nextCheck)) return 'make backoff';
  const out = path.join(c.home, 'make', 'make-day.json'); fs.mkdirSync(path.dirname(out), { recursive: true });
  const r = await c.exec(c.python, [path.join(c.code, 'analysis', 'plan-v1', 'v117', 'makeDay.py'), CFG.MAKE_FROM, CFG.MAKE_DUE, out]);
  if (r.code !== 0 || !fs.existsSync(out)) { fail(st, c.now, `makeDay exit ${r.code}`); return 'make report failed'; }
  st.status = 'done'; st.record = { file: out, at: iso(c.now) };
  return 'make report written';
}

async function stageSky(c, st, state) {
  const active = c.epochT ? 'v115b' : 'v115'; // v1.21: the ACTIVE protected epoch, never the archived one
  const v = state.stages[active];
  if (!v || v.status !== 'done') return `sky waits for ${active} to close`;
  const sky = path.join(c.code, 'analysis', 'plan-v1', 'v117', 'skyCheck.js');
  const closed = Date.parse((v.record && (v.record.closedAt || v.record.at)) || iso(c.now));
  const t0 = Date.now(); const nowT = () => c.now + (Date.now() - t0);
  if (!st.started && nowT() > closed + CFG.SKY_LAUNCH_MS) {
    st.status = 'blocked'; st.record = { why: `not launched within 2 h of the v1.15 closure (${iso(closed)}); last wait: ${st.lastWait || 'none recorded'}`, at: iso(nowT()) };
    return `sky BLOCKED: ${st.record.why}`;
  }
  const finish = async (why) => {
    const vr = await c.exec(process.execPath, [sky, 'verdict']);
    const vm = vr.out.match(/VERDICT (\{.*\})/);
    st.status = 'done'; st.record = { ...(vm ? JSON.parse(vm[1]) : { verdict: 'INCONCLUSIVE', why: [`verdict tool exit ${vr.code}`] }), stop: why, at: iso(nowT()) };
    return `sky ${why}: verdict ${st.record.verdict} (deployment is NOT done by the coordinator)`;
  };
  // SP1 deadline amendment (mindbot-first-learning-morning-deadline-20261127.md, item 2): a scheduling-only suspension at
  // a RUN boundary (this check runs only between runs; a playing run is never stopped). While <home>/sky-suspend.json
  // exists the stage records status "suspended" (not a verdict, not failed/blocked) and starts no run; the frozen order,
  // recorded runs, worlds and manifest are untouched. When the file is removed the stage resumes where it stopped and
  // its 10 h run window is extended by the suspended time (so the suspension never exhausts it).
  const suspended = () => {
    const susp = st.started ? readJson(path.join(c.home, 'sky-suspend.json')) : null;
    if (susp) {
      if (st.status !== 'suspended') { st.suspendedAt = iso(nowT()); st.suspension = susp; }
      st.status = 'suspended'; c.save();
      return `sky SUSPENDED for ${susp.by || 'unknown'} at a run boundary (${st.runs || 0}/${CFG.SKY_RUNS} runs recorded; frozen order and remaining queue kept; not a verdict)`;
    }
    if (st.status === 'suspended') {
      const ms = Math.max(0, nowT() - Date.parse(st.suspendedAt)); st.suspendedMs = (st.suspendedMs || 0) + ms;
      (st.suspensions = st.suspensions || []).push({ ...(st.suspension || {}), from: st.suspendedAt, to: iso(nowT()), ms });
      delete st.suspendedAt; delete st.suspension; st.status = 'pending';
      st.windowEnd = iso(Date.parse(st.started) + CFG.SKY_WINDOW_MS + st.suspendedMs); c.save();
    }
    return null;
  };
  for (let k = 0; k < CFG.SKY_RUNS_PER_TICK; k++) {
    if ((st.runs || 0) >= CFG.SKY_RUNS) return finish('all runs recorded');
    const sus = suspended(); if (sus) return sus;
    const end = st.started ? Date.parse(st.started) + CFG.SKY_WINDOW_MS + (st.suspendedMs || 0) : nowT() + CFG.SKY_WINDOW_MS;
    if (nowT() + CFG.SKY_RUN_MIN * 60e3 > end) return finish(`10 h window exhausted after ${st.runs || 0} runs`);
    if (Date.now() - t0 > CFG.SKY_TICK_MAX_MS) return `sky: ${st.runs || 0} runs, continuing next tick`;
    const held = writeLockHeld(c.m, nowT()); if (held) { st.lastWait = `write.lock held by ${held.by || held.pid} at ${iso(nowT())}`; return `sky waiting: ${st.lastWait}`; }
    if (state.stages.gather && state.stages.gather.status === 'running') { st.lastWait = 'gather job running'; return 'sky waiting: gather job'; }
    if (st.nextCheck && nowT() < Date.parse(st.nextCheck)) return 'sky backoff';
    if (!st.started) { st.started = iso(nowT()); st.windowEnd = iso(nowT() + CFG.SKY_WINDOW_MS); }
    st.status = 'running'; c.save();
    const r = await c.exec(process.execPath, [sky, 'run-next']);
    st.status = 'pending';
    const m = r.out.match(/SKY (\{.*\})/);
    if (r.code !== 0 || !m) { fail(st, nowT(), `skyCheck run-next exit ${r.code}: ${r.out.slice(-200)}`); if (st.status === 'failed') return finish('tooling failure (3 tries)'); return 'sky run failed (recorded, bounded retry)'; }
    st.runs = JSON.parse(m[1]).done; st.tries = 0; c.save();
  }
  return (st.runs || 0) >= CFG.SKY_RUNS ? finish('all runs recorded') : `sky ${st.runs}/${CFG.SKY_RUNS} runs recorded`;
}

// ---------------------------------------------------------------- one tick
async function tick({ now = Date.now(), home = path.join(M, 'logs', 'layers', 'coord-v117'), m = M, code = CODE, exec = realExec,
  python = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'), gatherAttempt = realGatherAttempt, log = null, epochT = CFG.EPOCH_T } = {}) {
  fs.mkdirSync(home, { recursive: true });
  const logf = path.join(home, 'coord.log');
  const say = log || ((s) => fs.appendFileSync(logf, `${iso(Date.now())} [tick ${iso(now)}] ${s}\n`));
  const lockf = path.join(home, 'coord.lock');
  const lk = readJson(lockf);
  if (lk && alive(lk.pid) && Date.now() - Date.parse(lk.ts) < CFG.LOCK_STALE) { say(`busy: tick pid ${lk.pid} since ${lk.ts}; exiting`); return { busy: true }; }
  if (lk) say(`taking over a lock left by pid ${lk.pid} (${alive(lk.pid) ? 'stale' : 'dead'})`);
  fs.writeFileSync(lockf, JSON.stringify({ pid: process.pid, ts: iso(Date.now()) }));
  const sf = path.join(home, 'state.json');
  const state = readJson(sf) || { created: iso(now), expiry: iso(CFG.EXPIRY), stages: {} };
  for (const k of ['v115', 'v115b', 'gather', 'make', 'sky']) state.stages[k] = state.stages[k] || { status: 'pending' };
  const save = () => { state.lastTick = iso(now); writeJson(sf, state); };
  const c = { now, home, m, code, exec, python, gatherAttempt, save, epochT };
  const msgs = [];
  try {
    // A stage left "running" by a killed tick is resumable: back to pending (its own records decide what is left).
    for (const [k, st] of Object.entries(state.stages)) if (st.status === 'running') { say(`${k} was running in a dead tick: resuming as pending`); st.status = 'pending'; }
    const skyAlive = state.stages[epochT ? 'v115b' : 'v115'].status === 'done' && !['done', 'failed', 'expired', 'blocked'].includes(state.stages.sky.status);
    if (now >= CFG.EXPIRY && skyAlive) {
      // v1.18: the sky stage has its own window (launch <= 2 h after v1.15 closes, <= 10 h of runs); others expired.
      for (const [k, st] of Object.entries(state.stages)) if (k !== 'sky' && !['done', 'failed', 'expired'].includes(st.status)) { st.status = 'expired'; st.record = { ...(st.record || {}), checkpoint: `expired ${iso(CFG.EXPIRY)} unfinished`, at: iso(now) }; msgs.push(`${k} expired`); }
      try { msgs.push(`sky: ${await stageSky(c, state.stages.sky, state)}`); } catch (e) { fail(state.stages.sky, now, e.message); msgs.push(`sky: error ${e.message}`); }
    } else if (now >= CFG.EXPIRY) {
      for (const [k, st] of Object.entries(state.stages)) if (!['done', 'failed', 'expired', 'blocked'].includes(st.status)) { st.status = 'expired'; st.record = { ...(st.record || {}), checkpoint: `expired ${iso(CFG.EXPIRY)} unfinished`, at: iso(now) }; msgs.push(`${k} expired`); }
      state.finished = state.finished || iso(now);
    } else {
      const order = [['v115', stageV115], ['v115b', stageV115b], ['gather', stageGather], ['make', stageMake], ['sky', stageSky]];
      for (const [k, fn] of order) {
        const st = state.stages[k];
        if (['done', 'failed', 'expired', 'blocked'].includes(st.status)) continue;
        try { msgs.push(`${k}: ${await fn(c, st, state)}`); } catch (e) { fail(st, now, e.message); msgs.push(`${k}: error ${e.message}`); }
        save();
      }
    }
  } finally {
    save();
    try { const h = readJson(lockf); if (h && h.pid === process.pid) fs.unlinkSync(lockf); } catch (_) { /* gone */ }
  }
  say(msgs.join(' | '));
  return { state, msgs };
}

if (require.main === module) {
  const cmd = process.argv[2];
  if (cmd === 'tick') tick().catch((e) => { fs.appendFileSync(path.join(M, 'logs', 'layers', 'coord-v117', 'coord.log'), `${iso(Date.now())} tick crashed: ${e.stack}\n`); process.exitCode = 1; });
  else if (cmd === 'status') console.log(JSON.stringify(readJson(path.join(M, 'logs', 'layers', 'coord-v117', 'state.json')), null, 1));
  else console.log('usage: node coordinator.js tick|status');
}

module.exports = { tick, CFG, inBlackout, freeMinutes, hazardCounts, stageV115, stageV115b, stageGather, stageMake, stageSky };
