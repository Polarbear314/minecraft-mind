// SP5 diagnosis, step 2 (DEVELOPMENT play, <= 20 sandbox minutes; brief section 1): does S2 (greedy rot read-out) fall short
// of its own teacher C2 choosing directly (argmin of predicted cost) in the states each reaches by its own play?
// Fresh DEVELOPMENT scenarios (seed 6464) in the TRAINING layouts TB/TC; never the held-out test layouts; never scored as proof.
// Same body/start/assistance; no movement rule.  node sp5/diag_play.js   -> sandbox/sp5/diagplay/*.jsonl + diag-play.json
const fs = require('fs');
const path = require('path');
const R = require('./run5');
const { CFG, rng, obstacleCells } = require('./sp5env');

const HOME = R.HOME; const DJ = path.join(HOME, 'diagjobs'); const OUT = path.join(HOME, 'diagplay');
const C2 = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp4/c2/C2.json';
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
function scen() {
  const r = rng(6464); const cs = { TB: new Set(obstacleCells('TB').map((c) => c.join())), TC: new Set(obstacleCells('TC').map((c) => c.join())) }; const out = [];
  for (let i = 0; i < 32; i++) { const L = i % 2 ? 'TC' : 'TB'; const [cx, cz] = CFG.CENTER[L]; let sx; let sz; let k = 0;
    do { sx = cx + Math.floor((r() * 2 - 1) * 18); sz = cz + Math.floor((r() * 2 - 1) * 18); k += 1; } while (cs[L].has(`${sx},${sz}`) && k < 100);
    out.push({ id: `d${String(i).padStart(2, '0')}`, layout: L, start: [sx, sz], bearing: Math.round(r() * 360), dist: Math.round((3.5 + r() * 3.5) * 10) / 10 }); }
  return out;
}
function writeJobs() {
  fs.mkdirSync(DJ, { recursive: true }); const s = scen();
  for (let k = 0; k < 4; k++) {
    const block = s.slice(k * 8, k * 8 + 8);
    const arms = k % 2 === 0 ? ['S2', 'C2'] : ['C2', 'S2'];
    arms.forEach((arm, j) => { const f = path.join(DJ, `dev-${k}${j}-${arm}.json`); if (fs.existsSync(f)) return;
      const policy = arm === 'S2' ? { qwen: { port: 3014, view: 'survivala', sample: false, scoring: 'rot' }, eps: 0, seed: 6464 } : { weights: C2, eps: 0, seed: 6464 };
      fs.writeFileSync(f, JSON.stringify({ kind: 'eval', world: 'flat', arm, policy, episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) }, null, 1)); });
  }
}
(async () => {
  writeJobs(); const st = { created: new Date().toISOString(), done: {} };
  const SF = path.join(HOME, 'diag-play-state.json'); if (fs.existsSync(SF)) Object.assign(st, JSON.parse(fs.readFileSync(SF, 'utf8')));
  try {
    for (const f of fs.readdirSync(DJ).sort()) {
      if (st.done[f]) continue; const job = JSON.parse(fs.readFileSync(path.join(DJ, f), 'utf8')); const t0 = Date.now();
      if (job.arm === 'S2') { await R.startService(); await R.point('init', { s3Sha: null }); }
      const outF = R.runJob(DJ, f, OUT); const eps = lines(outF);
      const bad = job.arm === 'S2' ? R.provenanceBad(eps, 'S2').length : eps.flatMap((e) => e.steps).filter((s) => !Array.isArray(s.costs) || s.qprobs).length;
      st.done[f] = { secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, provenanceBad: bad }; fs.writeFileSync(SF, JSON.stringify(st, null, 1));
      console.log(`[diag-play] ${new Date().toISOString()} ${f} ${JSON.stringify(st.done[f])}`);
    }
  } finally { await R.stopService(); }
  const eps = fs.readdirSync(OUT).flatMap((f) => lines(path.join(OUT, f))); const sum = {};
  for (const arm of ['S2', 'C2']) {
    const E = eps.filter((e) => e.arm === arm); const steps = E.flatMap((e) => e.steps); const moves = steps.filter((s) => s.act !== 'stay');
    sum[arm] = { episodes: E.length, meanDamage: E.reduce((a, e) => a + e.damage, 0) / E.length, deaths: E.filter((e) => e.died).length,
      stillShare: steps.filter((s) => s.moved < 0.2).length / steps.length,
      flaggedChosenShare: moves.filter((s) => s.raw.blocked[['+x', '-x', '+z', '-z'].indexOf(s.act)]).length / moves.length,
      byLayout: Object.fromEntries(['TB', 'TC'].map((L) => { const x = E.filter((e) => e.layout === L); return [L, x.reduce((a, e) => a + e.damage, 0) / x.length]; })) };
  }
  const by = {}; for (const e of eps) (by[e.id.replace(/-(S2|C2)$/, '')] = by[e.id.replace(/-(S2|C2)$/, '')] || {})[e.arm] = e.damage;
  const d = Object.values(by).filter((p) => p.S2 != null && p.C2 != null).map((p) => p.S2 - p.C2); const m = d.reduce((a, x) => a + x, 0) / d.length;
  const sd = Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / (d.length - 1));
  sum.paired_S2_minus_C2 = { n: d.length, mean: m, ci95approx: [m - 1.96 * sd / Math.sqrt(d.length), m + 1.96 * sd / Math.sqrt(d.length)], note: 'development diagnostic; scenarios are independent (no twins)' };
  fs.writeFileSync(path.join(HOME, 'diag-play.json'), JSON.stringify(sum, null, 1)); console.log(`[diag-play] SUMMARY ${JSON.stringify(sum)}`);
})().catch((e) => { console.log(`[diag-play] error ${e.stack}`); process.exitCode = 1; });
