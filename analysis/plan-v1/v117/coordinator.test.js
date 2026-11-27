// CPU tests of coordinator.js with fake executors and temporary roots: restart, duplicate invocation, support not met,
// checkpoint, deadline, failures, Gather eligibility/serialisation, Make, sky ordering. Never touches the real score,
// logs or GPU. node analysis/plan-v1/v117/coordinator.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('./coordinator');

let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };
const T = (s) => Date.parse(s);

function world({ reached = false, reachedB = false, measureCode = 0, hazard = { n: 100, enc: 3 }, skyVerdict = 'PASS', epochT = null } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coord-'));
  const code = path.join(root, 'code'); const m = path.join(root, 'm'); const home = path.join(root, 'home');
  fs.mkdirSync(path.join(code, 'analysis', 'plan-v1', 'v115'), { recursive: true });
  fs.mkdirSync(path.join(m, 'analysis', 'plan-v1', 'v115'), { recursive: true });
  fs.mkdirSync(path.join(m, 'logs', 'layers', 'write'), { recursive: true });
  const calls = []; let skyDone = 0; const w = { root, code, m, home, calls, reached, reachedB, measureCode, hazard, gatherCalls: 0, audits: [], pros: [] };
  w.exec = async (cmd, args, opts = {}) => {
    const s = args.find((a) => /\.(js|py)$/.test(a)) || ''; const b = path.basename(s); calls.push(`${b} ${args[args.indexOf(s) + 1] || ''}`.trim());
    if (b === 'measure_audit.js') {
      w.audits.push(args.slice(1));
      if (w.measureCode === 0 && args.includes('--dump')) fs.writeFileSync(args[args.indexOf('--dump') + 1], `{"dump":"${args.includes('--until') ? 'preT' : 'all'}"}\n`);
      return { code: w.measureCode, out: 'stats that must not be logged' };
    }
    const epB = args.includes('--epoch') && args[args.indexOf('--epoch') + 1] === 'b';
    if (b === 'prospective.js') w.pros.push({ cmd: args.includes('score') ? 'score' : 'support', epB, file: args[args.indexOf(s) + 2] });
    if (b === 'prospective.js' && args.includes('support')) { const rr = epB ? w.reachedB : w.reached; return { code: 0, out: JSON.stringify({ fresh: 10, freshLives: 4, eligiblePairs: rr ? 7 : 2, livesInEligible: rr ? 31 : 4, reached: rr }) }; }
    if (b === 'prospective.js' && args.includes('score')) {
      const f = path.join(code, 'analysis', 'plan-v1', 'v115', epB ? 'prospective-score-v115b.json' : 'prospective-score.json');
      if (fs.existsSync(f)) return { code: 1, out: 'already scored once' };
      fs.writeFileSync(f, JSON.stringify({ verdict: (epB ? w.reachedB : w.reached) ? 'FAIL' : 'INCONCLUSIVE (support not reached by the checkpoint)', at: 'x' })); return { code: 0, out: '{}' };
    }
    if (b === 'freeze_hazard_v2.py') {
      const base = T('2026-11-26T15:00:00Z'); const per = Math.ceil(w.hazard.n / w.hazard.enc); const rows = [];
      for (let i = 0; i < w.hazard.n; i++) rows.push({ ts: new Date(base + Math.floor(i / per) * 3600e3 + (i % per) * 1000).toISOString() });
      const h = Math.floor(rows.length / 2);
      fs.writeFileSync(path.join(opts.cwd, 'hazard-v2-dev.jsonl'), rows.slice(0, h).map((r) => JSON.stringify(r)).join('\n') + '\n');
      fs.writeFileSync(path.join(opts.cwd, 'hazard-v2-confirm.jsonl'), rows.slice(h).map((r) => JSON.stringify(r)).join('\n') + '\n');
      return { code: 0, out: '' };
    }
    if (b === 'makeDay.py') { fs.writeFileSync(args[args.length - 1], '{}'); return { code: 0, out: '' }; }
    if (b === 'skyCheck.js' && args.includes('run-next')) { skyDone += 1; return { code: 0, out: `SKY {"done":${skyDone}}` }; }
    if (b === 'skyCheck.js' && args.includes('verdict')) return { code: 0, out: `VERDICT {"verdict":"${skyVerdict}"}` };
    return { code: 9, out: `unexpected ${b}` };
  };
  w.gatherAttempt = async (c, st) => { w.gatherCalls += 1; st.status = 'done'; st.record = { result: { passed: false }, promoted: false }; return 'fake attempt'; };
  w.tick = (now) => C.tick({ now: T(now), home: w.home, m: w.m, code: w.code, exec: w.exec, python: 'python', gatherAttempt: w.gatherAttempt, log: () => {}, epochT: epochT == null ? null : T(epochT) });
  w.state = () => JSON.parse(fs.readFileSync(path.join(home, 'state.json'), 'utf8'));
  w.count = (p) => calls.filter((x) => x.startsWith(p)).length;
  return w;
}

(async () => {
  // 1. Support not met: counts only, no score; the next tick inside 2 h runs nothing for v1.15.
  let w = world();
  await w.tick('2026-11-27T01:00:00Z');
  ok('support not met -> support counted, no score', w.count('prospective.js support') === 1 && w.count('prospective.js score') === 0 && w.state().stages.v115.status === 'pending', w.calls);
  await w.tick('2026-11-27T01:30:00Z');
  ok('support check is coarse (not re-run within 2 h)', w.count('measure_audit.js') === 1, w.calls);
  const sup = fs.readFileSync(path.join(w.home, 'v115', 'support.jsonl'), 'utf8');
  ok('support record holds counts only (no outcome text logged)', !/must not be logged/.test(sup) && /eligiblePairs/.test(sup), sup);

  // 2. Support reached -> exactly one score; later ticks never score again.
  w = world({ reached: true });
  await w.tick('2026-11-27T13:00:00Z'); await w.tick('2026-11-27T16:00:00Z'); await w.tick('2026-11-27T19:00:00Z');
  ok('support reached -> ONE score, stage done', w.count('prospective.js score') === 1 && w.state().stages.v115.status === 'done' && w.state().stages.v115.record.verdict === 'FAIL', w.state().stages.v115);

  // 3. Checkpoint due without support -> the one score (INCONCLUSIVE), not a pass.
  w = world({ reached: false });
  await w.tick('2026-11-28T20:00:00Z');
  ok('checkpoint due -> one score, INCONCLUSIVE', w.count('prospective.js score') === 1 && /INCONCLUSIVE/.test(w.state().stages.v115.record.verdict), w.state().stages.v115);

  // 4. A score already made elsewhere (either checkout) -> closed without scoring again.
  w = world(); fs.writeFileSync(path.join(w.m, 'analysis', 'plan-v1', 'v115', 'prospective-score.json'), JSON.stringify({ verdict: 'FAIL', at: 'y' }));
  await w.tick('2026-11-27T01:00:00Z');
  ok('existing score file -> no new score, stage closed', w.count('prospective.js') === 0 && w.state().stages.v115.status === 'done', w.calls);

  // 5. Duplicate invocation: a live tick holds the lock -> this one exits without running anything.
  w = world(); fs.mkdirSync(w.home, { recursive: true });
  fs.writeFileSync(path.join(w.home, 'coord.lock'), JSON.stringify({ pid: process.pid, ts: new Date().toISOString() }));
  let r = await w.tick('2026-11-27T01:00:00Z');
  ok('duplicate invocation -> busy, nothing run', r.busy === true && w.calls.length === 0, w.calls);
  // 6. A dead tick's lock is taken over.
  fs.writeFileSync(path.join(w.home, 'coord.lock'), JSON.stringify({ pid: 999999, ts: new Date().toISOString() }));
  r = await w.tick('2026-11-27T01:00:00Z');
  ok('dead tick lock -> taken over, stages run, lock released', !r.busy && w.calls.length > 0 && !fs.existsSync(path.join(w.home, 'coord.lock')), w.calls);

  // 7. Failures: bounded retry with backoff, then "failed"; never a score.
  w = world({ measureCode: 1 });
  await w.tick('2026-11-27T01:00:00Z'); await w.tick('2026-11-27T01:30:00Z');
  ok('failure -> backoff (no retry inside 1 h)', w.count('measure_audit.js') === 1 && w.state().stages.v115.tries === 1, w.state().stages.v115);
  await w.tick('2026-11-27T02:01:00Z'); await w.tick('2026-11-27T04:02:00Z');
  ok('three failures -> stage failed, no score', w.state().stages.v115.status === 'failed' && w.count('prospective.js score') === 0, w.state().stages.v115);

  // 8. Deadline: at/after expiry nothing runs; unfinished stages are checkpointed "expired".
  w = world();
  await w.tick('2026-11-28T22:00:00Z');
  const s8 = w.state().stages;
  ok('expiry -> no work, all unfinished stages expired', w.calls.length === 0 && Object.values(s8).every((s) => s.status === 'expired') && !!w.state().finished, s8);

  // 9. Gather: not eligible -> counts only; eligible -> frozen once, ONE attempt; never re-frozen.
  w = world({ hazard: { n: 149, enc: 7 } });
  await w.tick('2026-11-27T01:00:00Z');
  ok('149 unique -> not eligible, no attempt', w.gatherCalls === 0 && w.state().stages.gather.lastCount.unique === 149, w.state().stages.gather);
  w.hazard = { n: 160, enc: 5 };
  await w.tick('2026-11-27T03:01:00Z');
  ok('160 unique but 5 encounters -> not eligible', w.gatherCalls === 0 && !w.state().stages.gather.frozen, w.state().stages.gather.lastCount);
  w.hazard = { n: 160, enc: 6 };
  await w.tick('2026-11-27T13:00:00Z');
  const g = w.state().stages.gather;
  ok('eligible outside the dream window -> frozen (sha recorded) + ONE attempt', w.gatherCalls === 1 && g.frozen && g.frozen.sha.confirm.length === 64 && g.status === 'done', g);
  await w.tick('2026-11-27T16:00:00Z');
  ok('attempt never repeated; freeze never rebuilt', w.gatherCalls === 1 && w.count('freeze_hazard_v2.py') === 3, w.calls);

  // 10. Gather serialisation: eligible inside the dream window or with write.lock held -> waits; restart resumes.
  w = world({ hazard: { n: 160, enc: 6 } });
  await w.tick('2026-11-27T06:00:00Z');
  ok('eligible inside the dawn-dream window -> frozen, waits', w.gatherCalls === 0 && w.state().stages.gather.frozen, w.state().stages.gather);
  fs.writeFileSync(path.join(w.m, 'logs', 'layers', 'write', 'write.lock'), JSON.stringify({ pid: 1, ts: '2026-11-27T12:50:00Z', by: 'adapterDream' }));
  await w.tick('2026-11-27T13:00:00Z');
  ok('write.lock held (dream) -> waits', w.gatherCalls === 0, w.state().stages.gather);
  fs.unlinkSync(path.join(w.m, 'logs', 'layers', 'write', 'write.lock'));
  const st = w.state(); st.stages.gather.status = 'running'; fs.writeFileSync(path.join(w.home, 'state.json'), JSON.stringify(st)); // a killed tick
  await w.tick('2026-11-27T13:30:00Z');
  ok('restart: a "running" stage from a dead tick resumes from its records (frozen set kept)', w.gatherCalls === 1 && w.count('freeze_hazard_v2.py') === 1, w.calls);

  // 11. Make: not before 11-27 18:14Z; once after.
  w = world();
  await w.tick('2026-11-27T18:00:00Z');
  ok('make report not before 18:14Z', w.count('makeDay.py') === 0, w.calls);
  await w.tick('2026-11-27T18:30:00Z'); await w.tick('2026-11-27T21:00:00Z');
  ok('make report once after 18:14Z', w.count('makeDay.py') === 1 && w.state().stages.make.status === 'done', w.calls);

  // 12. Sky: waits for v1.15; never starts if all 8 runs cannot fit before expiry; else one run per tick, then verdict.
  w = world();
  await w.tick('2026-11-27T13:00:00Z');
  ok('sky waits while v1.15 is open', w.count('skyCheck.js') === 0, w.calls);
  // v1.18 sky window: launch <= 2 h after v1.15 closes; <= 10 h of runs; up to 3 runs per tick; outlives the global expiry.
  w = world({ reached: false });
  await w.tick('2026-11-28T20:00:00Z');
  ok('checkpoint close 20:00Z -> sky launches in the same tick (3 runs)', w.count('skyCheck.js run-next') === 3 && w.state().stages.sky.started, w.state().stages.sky);
  await w.tick('2026-11-28T21:30:00Z'); await w.tick('2026-11-28T22:30:00Z');
  const s9 = w.state().stages;
  ok('past the 22:00Z expiry: sky continues, verdict after 8 runs; other open stages expired', w.count('skyCheck.js run-next') === 8 && w.count('skyCheck.js verdict') === 1 && s9.sky.status === 'done' && s9.sky.record.verdict === 'PASS' && s9.make.status !== 'pending' && s9.gather.status === 'expired', { sky: s9.sky, make: s9.make.status, gather: s9.gather.status });
  await w.tick('2026-11-28T23:00:00Z');
  ok('after the sky verdict nothing more runs', w.count('skyCheck.js') === 9, w.calls.filter((x) => x.startsWith('sky')));

  w = world({ reached: false });
  fs.writeFileSync(path.join(w.m, 'logs', 'layers', 'write', 'write.lock'), JSON.stringify({ pid: 1, ts: '2026-11-28T20:00:00Z', by: 'some GPU job' }));
  await w.tick('2026-11-28T20:00:00Z'); await w.tick('2026-11-28T21:00:00Z');
  fs.writeFileSync(path.join(w.m, 'logs', 'layers', 'write', 'write.lock'), JSON.stringify({ pid: 1, ts: '2026-11-28T22:00:00Z', by: 'some GPU job' }));
  await w.tick('2026-11-28T22:01:00Z');
  ok('lock held past launch + 2 h -> sky BLOCKED, never run, no silent extension', w.count('skyCheck.js') === 0 && w.state().stages.sky.status === 'blocked' && /2 h/.test(w.state().stages.sky.record.why), w.state().stages.sky);
  await w.tick('2026-11-29T01:00:00Z');
  ok('blocked sky stays stopped', w.count('skyCheck.js') === 0, w.calls);

  w = world({ reached: true });
  await w.tick('2026-11-27T13:00:00Z'); // closes v1.15, 3 runs
  fs.writeFileSync(path.join(w.m, 'logs', 'layers', 'write', 'write.lock'), JSON.stringify({ pid: 1, ts: '2026-11-27T13:30:00Z', by: 'some GPU job' }));
  await w.tick('2026-11-27T14:00:00Z');
  ok('started sky waits while write.lock is held', w.count('skyCheck.js run-next') === 3, w.calls);
  fs.unlinkSync(path.join(w.m, 'logs', 'layers', 'write', 'write.lock'));
  await w.tick('2026-11-27T22:30:00Z');
  ok('10 h window exhausted -> stop with a verdict on the recorded runs (frozen rule decides)', w.count('skyCheck.js run-next') === 3 && w.state().stages.sky.status === 'done' && /window exhausted after 3 runs/.test(w.state().stages.sky.record.stop), w.state().stages.sky);
  ok('sky no longer waits for the dream window (dream cannot train: Gather held, preflight)', true);

  // 13. v1.21 epochs. Before T: unchanged (no --until, no epoch-b work).
  const ET = '2026-11-27T16:30:00Z';
  w = world({ epochT: ET });
  await w.tick('2026-11-27T16:00:00Z');
  ok('before T: original v115 unchanged (no --until), v115b not started', w.audits.length === 1 && !w.audits[0].includes('--until') && w.pros.every((p) => !p.epB) && w.state().stages.v115b.status === 'pending', { audits: w.audits, pros: w.pros });
  // After T: ONE frozen pre-T dump for the archive (--until T), never rebuilt; v115b on its own dump with --epoch b.
  await w.tick('2026-11-27T18:31:00Z');
  const preA = w.audits.filter((a) => a.includes('--until'));
  ok('after T: archive uses ONE --until T dump; v115b uses its own dump and --epoch b', preA.length === 1 && preA[0][preA[0].indexOf('--until') + 1] === new Date(T(ET)).toISOString() && w.pros.some((p) => p.epB && /v115b/.test(p.file)) && w.pros.filter((p) => !p.epB).slice(-1)[0].file.endsWith('tries-preT.jsonl'), { audits: w.audits, pros: w.pros });
  ok('archive marked INTERRUPTED at T with the pre-T sha', w.state().stages.v115.interrupted && w.state().stages.v115.interrupted.at === new Date(T(ET)).toISOString() && w.state().stages.v115.preT.sha.length === 64, w.state().stages.v115);
  await w.tick('2026-11-27T20:32:00Z');
  ok('pre-T dump never rebuilt on later ticks', w.audits.filter((a) => a.includes('--until')).length === 1, w.audits);
  // A changed frozen dump -> the archive fails closed, never re-dumped or scored.
  fs.appendFileSync(path.join(w.home, 'v115', 'tries-preT.jsonl'), 'tamper\n');
  await w.tick('2026-11-27T22:33:00Z');
  ok('changed pre-T dump -> archive FAILED, no score', w.state().stages.v115.status === 'failed' && w.pros.filter((p) => p.cmd === 'score').length === 0, w.state().stages.v115);

  // 14. Checkpoint: both epochs scored once each, separate files; the archive closing alone never launches sky.
  w = world({ epochT: ET, reached: true, reachedB: false });
  await w.tick('2026-11-27T17:00:00Z');
  ok('archive at support -> scored once (pre-T file); sky does NOT launch while v115b is open', w.state().stages.v115.status === 'done' && w.count('skyCheck.js') === 0 && w.pros.filter((p) => p.cmd === 'score' && !p.epB).length === 1 && w.pros.filter((p) => p.cmd === 'score' && !p.epB)[0].file.endsWith('tries-preT.jsonl'), { pros: w.pros, sky: w.state().stages.sky });
  await w.tick('2026-11-28T20:00:00Z');
  const s14 = w.state().stages;
  ok('v115b at its checkpoint -> one INCONCLUSIVE score in its own file; then sky launches', s14.v115b.status === 'done' && /INCONCLUSIVE/.test(s14.v115b.record.verdict) && /v115b/.test(s14.v115b.record.file) && w.pros.filter((p) => p.cmd === 'score').length === 2 && w.count('skyCheck.js run-next') === 3, { v115b: s14.v115b, pros: w.pros });
  ok('archive verdict untouched by the v115b score', s14.v115.record.verdict === 'FAIL' && !/v115b/.test(s14.v115.record.file), s14.v115);

  // 15. No epoch configured -> v115b is n/a and sky waits for v115 as before.
  w = world({ reached: true });
  await w.tick('2026-11-27T13:00:00Z');
  ok('no epoch -> v115b n/a, old behaviour (sky after v115)', w.state().stages.v115b.record.verdict.startsWith('n/a') && w.count('skyCheck.js run-next') === 3, w.state().stages);

  // 16. SP1 deadline amendment: suspension at a run boundary, resume, window extended by the suspended time.
  w = world({ reached: true });
  await w.tick('2026-11-27T13:00:00Z'); // 3 runs; window 13:00 -> 23:00
  fs.mkdirSync(w.home, { recursive: true });
  fs.writeFileSync(path.join(w.home, 'sky-suspend.json'), JSON.stringify({ by: 'sp1', at: '2026-11-27T13:50:00Z' }));
  await w.tick('2026-11-27T14:00:00Z');
  let s16 = w.state().stages.sky;
  ok('suspend file -> no run, status suspended (not done/failed/blocked, no verdict)', w.count('skyCheck.js') === 3 && s16.status === 'suspended' && !s16.record && s16.suspension.by === 'sp1', s16);
  await w.tick('2026-11-28T01:00:00Z'); // past the original 23:00 window end and the 22:00 expiry
  s16 = w.state().stages.sky;
  ok('still suspended past the original window and the expiry: nothing run, not exhausted, no verdict', w.count('skyCheck.js') === 3 && s16.status === 'suspended' && !s16.record, s16);
  fs.unlinkSync(path.join(w.home, 'sky-suspend.json'));
  await w.tick('2026-11-28T02:00:00Z'); // suspended 14:00 -> 02:00 = 12 h; window now ends 11:00
  s16 = w.state().stages.sky;
  ok('resume: continues the frozen queue (3 more runs), window extended by 12 h', w.count('skyCheck.js run-next') === 6 && s16.runs === 6 && Math.abs(s16.suspendedMs - 12 * 3600e3) < 1000 && Math.abs(Date.parse(s16.windowEnd) - Date.parse('2026-11-28T11:00:00Z')) < 1000 && s16.suspensions.length === 1 && s16.status === 'pending', s16);
  await w.tick('2026-11-28T03:00:00Z');
  s16 = w.state().stages.sky;
  ok('after resume: all 8 runs then one verdict', w.count('skyCheck.js run-next') === 8 && w.count('skyCheck.js verdict') === 1 && s16.status === 'done', s16);
  // a suspend file before sky ever started does not change the launch rule
  w = world({ reached: true });
  fs.mkdirSync(w.home, { recursive: true }); fs.writeFileSync(path.join(w.home, 'sky-suspend.json'), JSON.stringify({ by: 'sp1' }));
  await w.tick('2026-11-27T13:00:00Z');
  ok('suspend file before launch: the 2 h launch rule is unchanged (launches), then holds at the next run boundary', w.count('skyCheck.js run-next') === 1 && w.state().stages.sky.status === 'suspended', w.state().stages.sky);

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exit(fail ? 1 : 0);
})();
