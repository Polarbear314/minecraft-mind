// Action-consequence probe: ONE score of the main phase (DESIGN.md). Diagnostic interventions only.
//   node acp_score.js            -> results/acp-verdict.json (refuses a second score)
const fs = require('fs'); const path = require('path');
const { prng } = require('../native-3d-learning/n3d');
const RULE = { SUPPORT: 20, H_SHORT: 6, H_LONG: 20, ALPHA: 0.05, ACTION_MIN_REDUCTION: 2.0, EXEC_MIN: 0.5, BOOT: 10000, BOOT_SEED: 777, FLIPS: 100000, FLIP_SEED: 424242, PERMS: 10000, PERM_SEED: 1301, OLD_WINDOW_SHARE: 0.161 };
const ARMS = ['stay', 'walkAway', 'sprintAway', 'sprintPerp', 'attack', 'climb'];
const IN = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/acp/main/trials.jsonl';
function dmg(tr, H) { // health lost in (0, H s]: sum of decreases; a death in the window counts the health before it; nothing after a death
  let prev = tr.h0 != null ? tr.h0 : 20; let loss = 0; const lim = H * 1000; const dT = tr.deathT != null && tr.deathT <= lim ? tr.deathT : null;
  for (const [t, h] of tr.healthEvents) { if (t > lim) break; if (dT != null && t > dT) break; if (h < prev) loss += prev - h; prev = h; }
  if (dT != null && prev > 0) loss += prev; return Math.round(loss * 100) / 100;
}
const firstHit = (tr) => { let prev = tr.h0 != null ? tr.h0 : 20; for (const [t, h] of tr.healthEvents) { if (h < prev) return t / 1000; prev = h; } return null; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };
function flipP(d) { const r = prng(RULE.FLIP_SEED); const m = Math.abs(mean(d)); let ge = 0; for (let k = 0; k < RULE.FLIPS; k++) { let s = 0; for (const x of d) s += r() < 0.5 ? -x : x; if (Math.abs(s / d.length) >= m - 1e-12) ge += 1; } return (ge + 1) / (RULE.FLIPS + 1); }
function bootCI(d) { const r = prng(RULE.BOOT_SEED); const ms = []; for (let k = 0; k < RULE.BOOT; k++) { let s = 0; for (let i = 0; i < d.length; i++) s += d[Math.floor(r() * d.length)]; ms.push(s / d.length); } ms.sort((a, b) => a - b); return [ms[Math.floor(0.025 * RULE.BOOT)], ms[Math.floor(0.975 * RULE.BOOT) - 1]]; }
function holm(ps) { const idx = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]); const rej = Array(ps.length).fill(false); for (let k = 0; k < idx.length; k++) { if (idx[k][0] <= RULE.ALPHA / (idx.length - k)) rej[idx[k][1]] = true; else break; } return rej; }
function omnibus(units, H) { // the old B3(c) statistic (sum n_a (mean_a - mean_unit)^2), arm labels permuted within each start
  const stat = (lab) => { let s = 0; units.forEach((u, ui) => { const v = ARMS.map((a) => dmg(u[a], H)); const m = mean(v); const g = {}; v.forEach((x, i) => { (g[lab[ui][i]] = g[lab[ui][i]] || []).push(x); }); for (const xs of Object.values(g)) s += xs.length * (mean(xs) - m) ** 2; }); return s; };
  const obs = units.map(() => ARMS.slice()); const s0 = stat(obs); const r = prng(RULE.PERM_SEED); let ge = 0;
  for (let k = 0; k < RULE.PERMS; k++) { const lab = obs.map((l) => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }); if (stat(lab) >= s0 - 1e-9) ge += 1; }
  return { stat: Math.round(s0 * 100) / 100, p: (ge + 1) / (RULE.PERMS + 1) };
}
function preDeathMaxDisp(tr) { const pts = tr.track.filter((p) => p.bot && (tr.deathT == null || p.t < tr.deathT)); return pts.length ? Math.max(...pts.map((p) => Math.hypot(p.bot[0] - tr.startPos[0], p.bot[2] - tr.startPos[2]))) : null; }
function score(trials) {
  const by = {}; for (const t of trials) (by[t.start] = by[t.start] || {})[t.arm] = t;
  const units = Object.entries(by).filter(([, u]) => ARMS.every((a) => u[a] && !u[a].errors.length)).map(([id, u]) => ({ id, ...u }));
  const res = { rule: RULE, trials: trials.length, invalidTrials: trials.filter((t) => t.errors.length).length, startsSeen: Object.keys(by).length, completeStarts: units.length, support: units.length >= RULE.SUPPORT };
  res.perArm = Object.fromEntries(ARMS.map((a) => { const ts = units.map((u) => u[a]); const calls = ts.flatMap((t) => t.calls);
    return [a, { n: ts.length, meanDmg6: mean(ts.map((t) => dmg(t, 6))), meanDmg20: mean(ts.map((t) => dmg(t, 20))), deaths20: ts.filter((t) => t.deathT != null && t.deathT <= 20000).length,
      medianFirstHit: (() => { const v = ts.map(firstHit).filter((x) => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; })(), noHit20: ts.filter((t) => firstHit(t) == null || firstHit(t) > 20).length,
      calls: calls.length, callsOk: calls.length ? calls.filter((c) => c.ok).length / calls.length : null, meanMovedPerCall: calls.filter((c) => c.moved != null).length ? mean(calls.filter((c) => c.moved != null).map((c) => c.moved)) : null,
      blockedShare: calls.length ? calls.filter((c) => c.blocked).length / calls.length : null, steppedUp: calls.filter((c) => /stepped up/.test(c.text || '')).length,
      zombieDamageDealtMean: ts.filter((t) => t.zombieH0 != null).length ? mean(ts.filter((t) => t.zombieH0 != null).map((t) => t.zombieH0 - (t.zombieH1 == null ? 0 : t.zombieH1))) : null, zombieKilled: ts.filter((t) => t.zombieH0 != null && t.zombieH1 == null).length,
      execShare: a === 'stay' ? 1 : a === 'attack' ? ts.filter((t) => t.zombieH0 != null && (t.zombieH1 == null || t.zombieH1 < t.zombieH0)).length / ts.length : a === 'climb' ? ts.filter((t) => t.calls.some((c) => /stepped up/.test(c.text || ''))).length / ts.length : (calls.length ? calls.filter((c) => c.ok).length / calls.length : 0),
      trappedShare: ts.length ? ts.filter((t) => { const d = preDeathMaxDisp(t); return d != null && d <= 1; }).length / ts.length : null, byCond: { L: mean(ts.filter((t) => t.cond === 'L').map((t) => dmg(t, 20)) || [NaN]), D: mean(ts.filter((t) => t.cond === 'D').map((t) => dmg(t, 20)) || [NaN]) } }]; }));
  const contrasts = (H) => { const rows = ARMS.slice(1).map((a) => { const d = units.map((u) => dmg(u[a], H) - dmg(u.stay, H)); return { arm: a, n: d.length, meanDiff: mean(d), sdDiff: sd(d), ci95: bootCI(d), p: flipP(d), mde80: 2.8 * sd(d) / Math.sqrt(d.length) }; });
    const rej = holm(rows.map((r) => r.p)); rows.forEach((r, i) => { r.holmSignificant = rej[i]; }); return rows; };
  if (!units.length) { res.verdict = 'INCONCLUSIVE (no complete starts)'; return res; }
  res.primary20 = contrasts(RULE.H_LONG); res.secondary6 = contrasts(RULE.H_SHORT);
  res.omnibus = { h6: omnibus(units, 6), h20: omnibus(units, 20) };
  const eff20 = res.primary20.filter((r) => r.holmSignificant);
  res.effectDetected20 = eff20.length > 0; res.effectDetected6 = res.secondary6.some((r) => r.holmSignificant);
  res.actionable = res.primary20.filter((r) => r.holmSignificant && r.meanDiff <= -RULE.ACTION_MIN_REDUCTION && res.perArm[r.arm].execShare >= RULE.EXEC_MIN).map((r) => r.arm);
  // dilution (declared approximation): in the old observational rows the scored act filled ~16 % of its 6-s window
  res.oldEstimatorDilution = res.secondary6.map((r) => ({ arm: r.arm, sustained6: r.meanDiff, dilutedPredicted: Math.round(r.meanDiff * RULE.OLD_WINDOW_SHARE * 100) / 100 }));
  res.verdict = !res.support ? 'INCONCLUSIVE (support)' : res.actionable.length ? 'ACTIONABLE CAUSAL EFFECT' : res.effectDetected20 ? 'CAUSAL EFFECT DETECTED, NOT ACTIONABLE BY RULE' : 'NO EFFECT DEMONSTRATED AT THIS POWER';
  res.perStart = units.map((u) => ({ id: u.id, cond: u.stay.cond, ...Object.fromEntries(ARMS.map((a) => [a, [dmg(u[a], 6), dmg(u[a], 20), u[a].deathT != null && u[a].deathT <= 20000 ? 1 : 0]])) }));
  return res;
}
module.exports = { score, dmg, firstHit, RULE, ARMS };
if (require.main === module) {
  const out = path.join(__dirname, 'results', 'acp-verdict.json'); const arg = process.argv[2];
  const file = arg || IN; const trials = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const v = score(trials); v.scoredAt = new Date().toISOString(); v.input = file;
  if (!arg) { if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); } fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(v, null, 1)); }
  const { perStart, ...brief } = v; console.log(JSON.stringify(brief, null, 1));
}
