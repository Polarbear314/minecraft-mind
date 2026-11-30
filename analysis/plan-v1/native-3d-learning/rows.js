// Native decision rows and encounter summaries from a job directory (PREFLIGHT.md / PROTOCOL.md).
// A row = one native Survival answer (question log, kind 'native') that the body EXECUTED (a tick whose action is that answer:
// prov.roles.survival.kind 'native', acts, same q). Its outcome = health lost from its first execution to +HORIZON_S (death = loss to 0),
// within the same encounter window. Rows from answers never executed, or executed outside an encounter window, are excluded as invalid
// provenance (counted). Adverse outcomes are never excluded.
const fs = require('fs'); const path = require('path');
const HORIZON_S = 6;
const readJsonl = (dir, re) => fs.readdirSync(dir).filter((f) => re.test(f)).sort().flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean));
const T = (s) => Date.parse(s);
function jobRows(dir) {
  const job = JSON.parse(fs.readFileSync(path.join(dir, 'job.json'), 'utf8'));
  const ticks = readJsonl(dir, /^ticks-.*\.jsonl$/).filter((t) => t.action);
  const qs = readJsonl(dir, /^questions-.*\.jsonl$/).filter((q) => q.kind === 'native');
  const deaths = readJsonl(dir, /^deaths-.*\.jsonl$/).map((d) => T(d.ts));
  const encs = job.results.map((r) => ({ ...r, a: T(r.t0), b: T(r.t1) }));
  const encOf = (t) => encs.find((e) => t >= e.a && t <= e.b) || null;
  const execByQ = new Map();
  for (let i = 0; i < ticks.length; i++) {
    const k = ticks[i]; const a = k.action; const sv = ((a.prov || {}).roles || {}).survival || {};
    if (a.layer === 'survival' && sv.kind === 'native' && sv.acts && sv.q) { if (!execByQ.has(sv.q)) execByQ.set(sv.q, []); execByQ.get(sv.q).push(i); }
  }
  const lossBetween = (t0, t1) => { // health decreases among ticks in (t0, t1]; a death in the window counts the health before it as lost
    let loss = 0; let prev = null;
    for (const k of ticks) { const t = T(k.ts); if (t < t0) { prev = k.health; continue; } if (t > t1) break; if (prev != null && k.health < prev) loss += prev - k.health; prev = k.health; }
    const d = deaths.find((x) => x > t0 && x <= t1); return { loss: Math.round(loss * 100) / 100, died: !!d };
  };
  const rows = []; const invalid = { notExecuted: 0, outsideEncounter: 0 };
  for (const q of qs) {
    const ex = execByQ.get(q.ts); if (!ex) { invalid.notExecuted += 1; continue; }
    const k = ticks[ex[0]]; const t = T(k.ts); const e = encOf(t); if (!e) { invalid.outsideEncounter += 1; continue; }
    const out = lossBetween(t, Math.min(t + HORIZON_S * 1000, e.b));
    const res = k.action.result || {};
    rows.push({ job: job.id, arm: job.arm, view: job.view, enc: e.id, cond: e.cond, q: q.ts, tExec: k.ts, situation: q.situation, raw: q.raw, acts: q.acts, keys: q.keys, probs: q.probs, picked: q.picked, argmax: q.argmax, how: q.how,
      explored: q.explored, behaviorProb: q.behaviorProb, patch: q.patch, uses: ex.length, result: { ok: res.ok, moved: res.moved, dy: res.dy, blocked: !!res.blocked, text: res.did || res.reason || null }, cost: out.loss, died: out.died });
  }
  // encounter summaries (all ticks inside each window)
  const summ = encs.map((e) => {
    const tk = ticks.filter((k) => T(k.ts) >= e.a && T(k.ts) <= e.b);
    const cat = {}; for (const k of tk) { const c = (k.action.prov || {}).cat || 'none'; cat[c] = (cat[c] || 0) + 1; }
    const nat = tk.filter((k) => (((k.action.prov || {}).roles || {}).survival || {}).kind === 'native' && k.action.layer === 'survival');
    const z16 = tk.filter((k) => k.native && k.native.zombie && k.native.zombie.dist <= 16).length;
    const walks = nat.filter((k) => k.action.type === 'nativeStep' && k.action.dir !== 'stay');
    const climbs = nat.filter((k) => k.action.type === 'stepUp');
    const out = lossBetween(e.a, e.b);
    return { id: e.id, cond: e.cond, ticks: tk.length, zombie16: z16, nativeExec: nat.length, cats: cat, flee: tk.filter((k) => k.action.type === 'flee').length,
      walks: walks.length, walksBlocked: walks.filter((k) => (k.action.result || {}).blocked).length, climbs: climbs.length, climbsUp: climbs.filter((k) => /stepped up/.test(((k.action.result || {}).did) || '')).length,
      acts: nat.reduce((m, k) => { const d = k.action.type === 'stepUp' ? 'climb' : k.action.dir; m[d] = (m[d] || 0) + 1; return m; }, {}), damage: out.loss, died: out.died,
      serverMoved: e.track && e.track.length && e.start && e.track[e.track.length - 1].bot ? Math.round(Math.hypot(e.track[e.track.length - 1].bot[0] - e.start[0], e.track[e.track.length - 1].bot[2] - e.start[2]) * 10) / 10 : null,
      serverDy: e.track && e.track.length && e.start && e.track[e.track.length - 1].bot ? Math.round((e.track[e.track.length - 1].bot[1] - e.start[1]) * 10) / 10 : null };
  });
  return { job: job.id, rows, invalid, encounters: summ, errors: job.errors, patchesStart: job.patchesStart, patchesEnd: job.patchesEnd };
}
module.exports = { jobRows, HORIZON_S };
if (require.main === module) { const r = jobRows(process.argv[2]); console.log(JSON.stringify({ rows: r.rows.length, invalid: r.invalid, errors: r.errors, encounters: r.encounters }, null, 0)); }
