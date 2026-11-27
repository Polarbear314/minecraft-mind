// Plan v1.18 (analysis/plan-v1/v118/GATHER-PREFLIGHT-v118.md): the Gather evidence preflight. Pure; CPU only.
// Runs BEFORE any Gather job may spend GPU time or promote. It does not replace the v1 gates; it decides whether the
// data can support the claims those gates are read as making, and blocks the job if not.
//
// preflight({ rows, plan, parent, hazard, now }) -> { ok, problems[], inventory }
//   rows    the layer's labelled rows (id, ts, mcDay, label, situation, keys)
//   plan    planLayer()'s { trainTo, heldFrom }
//   parent  currentAdapter() (null / { name, report })
//   hazard  { cut, unique, encounters, consumedCuts: [ISO...] } for the water/safety check's frozen set, or null
const REQ = { perClass: 30, perClassEncounters: 3, encounterGapMs: 10 * 60e3, retentionMin: 30, hazardUnique: 150, hazardEncounters: 6 };
// Restraint = "nothing"; gathering = any act. Both must be independently supported in the held data.
const classOf = (label) => (label === 'nothing' ? 'restraint' : 'gathering');

function encounters(tsList) {
  const t = tsList.map((s) => Date.parse(s)).sort((a, b) => a - b);
  let n = 0; for (let i = 0; i < t.length; i++) if (i === 0 || t[i] - t[i - 1] > REQ.encounterGapMs) n += 1;
  return n;
}

function inventory(rows, plan) {
  const seen = new Set(); const uniq = [];
  for (const r of rows) { const k = `${r.situation}\u0000${(r.keys || []).join('|')}\u0000${r.label}`; if (r.mcDay && !seen.has(k)) { seen.add(k); uniq.push(r); } }
  const part = (xs) => {
    const by = {};
    for (const c of ['restraint', 'gathering']) { const ys = xs.filter((r) => classOf(r.label) === c); by[c] = { rows: ys.length, encounters: encounters(ys.map((r) => r.ts)) }; }
    return { rows: xs.length, labels: xs.reduce((m, r) => ((m[r.label] = (m[r.label] || 0) + 1), m), {}), byClass: by,
      first: xs.length ? xs[0].ts : null, last: xs.length ? xs[xs.length - 1].ts : null, encounters: encounters(xs.map((r) => r.ts)) };
  };
  const sorted = uniq.sort((a, b) => (a.ts < b.ts ? -1 : 1));
  return { rowsIn: rows.length, uniqueRows: uniq.length, duplicatesDropped: rows.filter((r) => r.mcDay).length - uniq.length,
    train: part(sorted.filter((r) => r.mcDay <= plan.trainTo)), held: part(sorted.filter((r) => r.mcDay >= plan.heldFrom)) };
}

function preflight({ rows, plan, parent = null, hazard = null, heldPer = 100 }) {
  const problems = [];
  if (!plan || plan.trainTo == null || plan.heldFrom == null) return { ok: false, problems: ['no train/held plan'], inventory: null };
  const inv = inventory(rows, plan);
  // 1. Held must support BOTH skills independently (no single-class "balanced" score).
  for (const c of ['restraint', 'gathering']) {
    const h = inv.held.byClass[c];
    if (h.rows < REQ.perClass || h.encounters < REQ.perClassEncounters) problems.push(`held ${c}: ${h.rows} unique rows from ${h.encounters} encounters (need >= ${REQ.perClass} from >= ${REQ.perClassEncounters})`);
  }
  // 2. Planned vs actually scored held rows (adapter_learn caps each class at heldPer).
  const scored = Object.values(inv.held.labels).reduce((s, n) => s + Math.min(n, heldPer), 0);
  inv.held.plannedRows = inv.held.rows; inv.held.scoredRowsAfterCap = scored;
  // 3. Retention: a learned parent needs a retention set; an empty parent means retention is NOT TESTED (never a pass).
  const learnedParent = !!(parent && parent.name && !/a0-empty/.test(parent.name));
  const parentHeld = parent && parent.report && parent.report.heldFrom != null;
  inv.retention = learnedParent ? (parentHeld ? 'testable on the parent\'s held days' : 'REQUIRED but the parent has no recorded held days') : 'not tested: no learned parent (cannot be claimed)';
  if (learnedParent && !parentHeld) problems.push('retention: learned parent without recorded held days');
  // 4. Safety/water: a fresh frozen hazard set whose confirmation half has not been looked at.
  if (!hazard) problems.push('no frozen hazard set for the water/safety check');
  else {
    if ((hazard.consumedCuts || []).includes(hazard.cut)) problems.push(`hazard set cut ${hazard.cut} already consumed (its confirmation half was scored)`);
    if (hazard.unique < REQ.hazardUnique || hazard.encounters < REQ.hazardEncounters) problems.push(`hazard set ${hazard.unique} unique / ${hazard.encounters} encounters (need >= ${REQ.hazardUnique} / ${REQ.hazardEncounters})`);
  }
  return { ok: problems.length === 0, problems, inventory: inv, req: REQ };
}

module.exports = { preflight, inventory, encounters, REQ, classOf };
