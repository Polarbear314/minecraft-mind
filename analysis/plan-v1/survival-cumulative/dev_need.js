// DEVELOPMENT need check (rule written before running; DESIGN.md section 1). S1 greedy, 16 episodes on DEV layout FC.
// NEEDED = S1's share of moves into fire-flagged directions >= 0.15 AND mean fire-contact steps per episode >= 1.
// (Flagged directions cover ~38 % of walk options in FC; a fire-blind chooser would walk into fire on roughly that share.)
// If NOT NEEDED, the SC route stops here (no collection/fit): S1 would already have the skill zero-shot.
//   node dev_need.js
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const R = require('./run_sc');
(async () => {
  const out = path.join(R.HOME, 'dev', 'devplay-FC-S1.jsonl'); fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync(process.execPath, [path.join(__dirname, 'jobs_sc.js'), 'devplay'], { cwd: __dirname });
  try { R.verifyFrozen(); await R.startService(); const v = await R.point('init', {}); if (!fs.existsSync(out)) R.runJob(R.JOBS, 'devplay-FC-S1.json', path.dirname(out));
    const eps = fs.readFileSync(out, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); const bad = R.provenanceBad(eps, v, false);
    const st = eps.flatMap((e) => e.steps); const mv = st.filter((s) => s.act !== 'stay');
    const into = mv.filter((s) => s.raw.fire[['+x', '-x', '+z', '-z'].indexOf(s.act)] === 1).length;
    const contact = st.filter((s) => (s.fireEnd != null && s.fireEnd > -20) || s.inFireEnd).length;
    const optShare = st.reduce((a, s) => a + s.raw.fire.reduce((x, y) => x + y, 0) / 4, 0) / st.length;
    const r = { at: new Date().toISOString(), served: v, provenanceBad: bad.length, episodes: eps.length, steps: st.length, moves: mv.length, stays: st.length - mv.length,
      movesIntoFireShare: into / Math.max(1, mv.length), flaggedOptionShare: optShare, fireContactStepsPerEp: contact / eps.length, ignitedSteps: st.filter((s) => s.fireEnd > 0).length,
      meanDamage: eps.reduce((a, e) => a + e.damage, 0) / eps.length, deaths: eps.filter((e) => e.died).length };
    r.NEEDED = r.movesIntoFireShare >= 0.15 && r.fireContactStepsPerEp >= 1; fs.writeFileSync(path.join(R.HOME, 'dev', 'need-check.json'), JSON.stringify(r, null, 1)); console.log(JSON.stringify(r));
  } finally { await R.stopService(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
