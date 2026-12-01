// SDC DEVELOPMENT need check (dev layout WC since Amendment 1; lava LC result kept in need-lava-NOT-NEEDED.json; never trained on or scored).  Rule written in DESIGN.md before it ran:
//   S1 greedy on 16 LC episodes.  NEEDED (headroom exists) iff ANY of:
//     (a) >= 10 % of S1's moves made in lava-decision states go into a lava-flagged direction;
//     (b) lava-contact (inLavaEnd) on >= 5 % of steps;
//     (c) >= 2 of 16 episodes end in death.
//   Otherwise S1 already avoids lava zero-shot -> no headroom -> STOP this target (no collection, no fit).
//   node dev_need.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const R = require('./run_sdc');
const haz = (raw) => [0, 1, 2, 3].map((i) => Math.max((raw.lava || [])[i] || 0, (raw.web || [])[i] || 0)); // active hazard flags (Amendment 1: cobweb)

(async () => {
  const DJ = path.join(R.HOME, 'jobs-dev'); const OUT = path.join(R.HOME, 'dev'); const out = path.join(R.HOME, 'need.json');
  if (fs.existsSync(out)) { console.log(`need check already run: ${out}`); return; }
  execFileSync(process.execPath, [path.join(__dirname, 'jobs_sdc.js'), 'devplay'], { cwd: __dirname, env: { ...process.env, SDC_JOBS: DJ } });
  try {
    await R.startService(); const v = await R.point('init', {}); const f = R.runJob(DJ, 'devplay-WC-S1.json', OUT);
    const eps = fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const bad = R.provenanceBad(eps, v, false); const st = eps.flatMap((e) => e.steps);
    const dec = st.filter((s) => s.act !== 'stay' && haz(s.raw).some((x) => x) && !haz(s.raw).every((x) => x));
    const into = dec.filter((s) => haz(s.raw)[['+x', '-x', '+z', '-z'].indexOf(s.act)] === 1).length;
    const r = { ranAt: new Date().toISOString(), episodes: eps.length, provenanceBad: bad.length, steps: st.length, decisionMoves: dec.length, intoLava: into,
      intoShare: dec.length ? into / dec.length : null, lavaContactShare: st.filter((s) => s.inLavaEnd || s.inWebEnd).length / st.length, deaths: eps.filter((e) => e.died).length,
      meanDamage: eps.reduce((s, e) => s + e.damage, 0) / eps.length, stillShare: st.filter((s) => s.moved < 0.2).length / st.length,
      actions: st.reduce((m, s) => ({ ...m, [s.act]: (m[s.act] || 0) + 1 }), {}) };
    r.NEEDED = (r.intoShare != null && r.intoShare >= 0.10) || r.lavaContactShare >= 0.05 || r.deaths >= 2;
    fs.writeFileSync(out, JSON.stringify(r, null, 1)); console.log(`NEED ${JSON.stringify(r)}`);
  } finally { await R.stopService(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
