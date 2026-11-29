// Development feasibility summary (COMPATIBILITY.md gate A6). Development data only; never evidence for transfer.
//   node feas.js <episodesDir>   (or required by lai.js after the dev plan)
const fs = require('fs');
const path = require('path');
const S = require('../control-authority-v2/ca2_score');
const RULE = { MIN_AVOID_EXEC: 30, MIN_SUPPORT_EXEC_SHARE: 0.25, MIN_STEP_MEDIAN: 1.0, UNKNOWN_MAX: 0.02 };
const readTicks = (dir) => fs.readdirSync(dir).filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
function avoidStats(dir, wantPatch) {
  const t = readTicks(dir); const r = { ticks: t.length, zombie16: 0, zombie10: 0, avoidAsked: 0, avoidExec: 0, avoidExec10: 0, flee10: 0, otherHand10: 0, patchMismatch: 0, stepFree: [], stepBlocked: [], dirs: {} };
  const DIRI = { '+x': 0, '-x': 1, '+z': 2, '-z': 3 };
  for (let i = 0; i < t.length; i++) {
    const k = t[i]; const a = k.action || {}; const sv = ((a.prov || {}).roles || {}).survival || {};
    const z = k.avoid && k.avoid.zombie ? k.avoid.dist : null;
    if (z != null && z <= 16) r.zombie16 += 1;
    if (sv.kind === 'avoid') { r.avoidAsked += 1; const pt = ((a.shadow || {}).survival || {}).patch; if (pt && pt !== wantPatch) r.patchMismatch += 1; }
    const exec = a.type === 'stepDir' && a.layer === 'survival' && sv.kind === 'avoid' && sv.acts;
    if (exec) { r.avoidExec += 1; r.dirs[a.dir] = (r.dirs[a.dir] || 0) + 1;
      const n = t[i + 1]; if (n && k.pos && n.pos && a.dir !== 'stay' && k.avoid) { const d = Math.hypot(n.pos.x - k.pos.x, n.pos.z - k.pos.z); (k.avoid.blocked[DIRI[a.dir]] ? r.stepBlocked : r.stepFree).push(d); } }
    if (z != null && z <= 10) { r.zombie10 += 1; if (exec) r.avoidExec10 += 1; else if (a.type === 'flee') r.flee10 += 1; else if (a.layer !== 'survival') r.otherHand10 += 1; }
  }
  r.supportExecShare = r.zombie10 ? r.avoidExec10 / r.zombie10 : null;
  r.stepFreeMedian = median(r.stepFree); r.stepBlockedMedian = median(r.stepBlocked); r.nStepFree = r.stepFree.length; r.nStepBlocked = r.stepBlocked.length;
  delete r.stepFree; delete r.stepBlocked; return r;
}
function feasibility(EP, plan) {
  const eps = plan.map((e) => {
    const dir = path.join(EP, e.id); const m = S.episodeMeasures(dir); const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8'));
    const want = e.arm === 'M1' ? 'S1' : 'a0';
    return { id: e.id, arm: e.arm, ticks: m.ticks, modelShare: m.modelShare, categories: m.categories, unknownShare: (m.categories.unknown || 0) / m.ticks, deaths: m.deaths,
      serverPreDeath: m.serverPreDeathMaxDisplacement, cells: m.distinctCells, errors: rec.errors, patchesStart: rec.patchesStart, patchesEnd: rec.patchesEnd, avoid: avoidStats(dir, want) };
  });
  const m1 = eps.filter((e) => e.arm === 'M1'); const all = eps;
  const sum = (xs, f) => xs.reduce((s, x) => s + (f(x) || 0), 0);
  const exec = sum(m1, (e) => e.avoid.avoidExec); const z10 = sum(m1, (e) => e.avoid.zombie10); const ex10 = sum(m1, (e) => e.avoid.avoidExec10);
  const free = all.flatMap((e) => (e.avoid.nStepFree ? [e.avoid.stepFreeMedian] : []));
  const gates = {
    served: all.every((e) => e.patchesStart && e.patchesStart.survivals1 === 'S1' && e.patchesStart.survivala === 'a0' && e.patchesEnd && e.patchesEnd.survivals1 === 'S1') && all.every((e) => e.avoid.patchMismatch === 0),
    noErrors: all.every((e) => !e.errors.length),
    unknown: all.every((e) => e.unknownShare <= RULE.UNKNOWN_MAX),
    avoidExecuted: exec >= RULE.MIN_AVOID_EXEC,
    notShadowed: z10 > 0 && ex10 / z10 >= RULE.MIN_SUPPORT_EXEC_SHARE,
    motorMoves: free.length > 0 && median(free) >= RULE.MIN_STEP_MEDIAN,
  };
  gates.VIABLE = Object.values(gates).every(Boolean);
  return { rule: RULE, episodes: eps, gates, summary: { VIABLE: gates.VIABLE, gates, m1AvoidExec: exec, m1Zombie10: z10, m1AvoidExec10: ex10, m1SupportExecShare: z10 ? Math.round((ex10 / z10) * 1000) / 1000 : null,
    modelShares: eps.map((e) => [e.id, Math.round(e.modelShare * 1000) / 1000]), deaths: eps.map((e) => [e.id, e.deaths]) } };
}
module.exports = { feasibility, avoidStats, RULE };
if (require.main === module) { const EP = process.argv[2]; const plan = require('./lai').DEV; console.log(JSON.stringify(feasibility(EP, plan).summary, null, 1)); }
