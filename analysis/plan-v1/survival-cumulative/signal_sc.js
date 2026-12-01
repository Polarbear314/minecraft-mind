// SC signal-validity gate (PROTOCOL.md), run ONCE on the DEV collection episodes (C3's validation episodes) BEFORE any
// policy fit.  Randomised support only: moves chosen by the logged uniform exploration (explored = true), so the act is
// independent of the state given the exploration draw.  Outcome = real damage over the step and the next 3 steps
// (the C1/C3 4-step horizon).  Contrast = moves INTO a fire-flagged direction vs moves into a free direction.
// VALID = >= 20 flagged and >= 20 free explored moves, and the episode-cluster bootstrap 95 % CI of
// (mean flagged - mean free) has lower bound > 0 (10,000 resamples, seed 515).
// Also reported (not gating): the same on all executed moves; fire-contact rate (fireEnd > -20 or inFireEnd) per group.
//   node signal_sc.js <collect-all.jsonl> <c3-report.json> <out.json>
const fs = require('fs');
const { rng } = require('./scenv');

const H = 4; const MIN = 20; const B = 10000; const SEED = 515;
function moves(eps, onlyExplored) {
  const out = [];
  for (const e of eps) e.steps.forEach((s, t) => {
    if (s.act === 'stay' || (onlyExplored && !s.explored) || !s.raw || !s.raw.fire) return;
    const k = ['+x', '-x', '+z', '-z'].indexOf(s.act);
    const cost = e.steps.slice(t, t + H).reduce((a, x) => a + x.dmg, 0);
    out.push({ ep: e.id, flagged: s.raw.fire[k] === 1, cost, contact: (s.fireEnd != null && s.fireEnd > -20) || !!s.inFireEnd });
  });
  return out;
}
function contrast(ms) {
  const f = ms.filter((m) => m.flagged); const u = ms.filter((m) => !m.flagged);
  const mean = (a, k = 'cost') => (a.length ? a.reduce((s, x) => s + x[k], 0) / a.length : null);
  const diff = f.length && u.length ? mean(f) - mean(u) : null;
  const eps = [...new Set(ms.map((m) => m.ep))]; const by = Object.fromEntries(eps.map((e) => [e, ms.filter((m) => m.ep === e)]));
  const r = rng(SEED); const ds = [];
  for (let b = 0; b < B; b++) { const pick = []; for (let i = 0; i < eps.length; i++) pick.push(...by[eps[Math.floor(r() * eps.length)]]); const pf = pick.filter((m) => m.flagged); const pu = pick.filter((m) => !m.flagged); if (pf.length && pu.length) ds.push(mean(pf) - mean(pu)); }
  ds.sort((a, b2) => a - b2);
  return { nFlagged: f.length, nFree: u.length, episodes: eps.length, meanFlagged: mean(f), meanFree: mean(u), diff, ci95: ds.length ? [ds[Math.floor(0.025 * ds.length)], ds[Math.floor(0.975 * ds.length)]] : null,
    contactFlagged: f.length ? f.filter((m) => m.contact).length / f.length : null, contactFree: u.length ? u.filter((m) => m.contact).length / u.length : null };
}
function gate(eps, devIds) {
  const dev = eps.filter((e) => devIds.has(e.id));
  const ex = contrast(moves(dev, true)); const all = contrast(moves(dev, false));
  const valid = ex.nFlagged >= MIN && ex.nFree >= MIN && ex.ci95 != null && ex.ci95[0] > 0;
  return { rule: { H, MIN, B, SEED, unit: 'dev episode cluster', support: 'explored (uniform) moves only' }, devEpisodes: dev.length, explored: ex, allExecutedDescriptive: all, VALID: valid };
}
if (require.main === module) {
  const [colF, repF, outF] = process.argv.slice(2);
  if (fs.existsSync(outF)) { console.log(`already run once: ${outF}`); process.exit(0); }
  const eps = fs.readFileSync(colF, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const v = gate(eps, new Set(JSON.parse(fs.readFileSync(repF, 'utf8')).valEpisodesNew)); v.at = new Date().toISOString();
  fs.writeFileSync(outF, JSON.stringify(v, null, 1)); console.log(`SIGNAL ${JSON.stringify({ VALID: v.VALID, explored: v.explored })}`);
}
module.exports = { gate, contrast, moves };
