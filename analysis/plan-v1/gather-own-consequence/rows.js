// Gather own-consequence: own-experience ROWS from collected sandbox jobs (PROTOCOL.md section B2). No outcome filter beyond the
// pre-registered exclusions; adverse outcomes are kept. One row = one Gather attempt that the MODEL executed (its own top choice, or
// the programmed EXPLORE second choice, both recorded with the behaviour probability), joined to the exact question it answered.
//   node rows.js <collectDir> <plan.json> <outDir>
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const EXPLORE = 0.2; // live EXPLORE (agent/.env), unchanged in the sandbox
const RESOLVED0 = new Set(['broken_no_drop', 'drop_not_collected', 'pickup_not_collected', 'timeout_no_break', 'failed', 'client_only_break']);
const EXCLUDED = new Set(['preempted', 'ambiguous_drop', 'taken_by_other', 'drop_taken_by_other']);
const rd = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
/** The menu key of the act the body executed (deterministic from the act; for explored answers this is ranked[1], not the argmax). */
function executedKey(a) {
  if (a.type === 'pickup') return 'pickup';
  if (a.type === 'dig' && a.at) return `dig ${a.at}`;
  if (a.type === 'dig' && a.target && a.target.how === 'target') return 'dig log';
  return null;
}
const kindOf = (key) => (key === 'pickup' ? 'pickup' : key === 'dig log' ? 'dig log' : key && key.startsWith('dig ') ? 'dig side' : 'other');
/** r = 1: own acquisition (server-confirmed own drop or targeted item collected by the body) with EVERY collection while Gather held
 *  the body; r = 0: the executed Gather act ended without an owned acquisition (incl. no-drop, timeout, failure, server refusal).
 *  Excluded (counted): pre-empted before an outcome, ambiguous drop, taken by another actor, acquisitions collected while another
 *  layer held the body (ownership ambiguous), hand-written Gather, unjoinable question. */
function labelOf(a) {
  if (a.prov === 'hand') return { excl: 'hand' };
  if (EXCLUDED.has(a.status)) return { excl: a.status };
  if (a.status === 'acquired') return a.acquired.every((i) => i.layer === 'gather') ? { r: 1 } : { excl: 'acquired_under_other_layer' };
  if (RESOLVED0.has(a.status)) return { r: 0 };
  return { excl: `status:${a.status}` };
}
function build(dir, plan) {
  const split = {}; for (const j of plan.jobs) for (const e of j.episodes) split[e.id] = j.split;
  const rows = []; const excl = {}; const jobs = fs.readdirSync(dir).filter((d) => fs.statSync(path.join(dir, d)).isDirectory()).sort();
  for (const j of jobs) {
    const D = path.join(dir, j); const qs = {}; for (const f of fs.readdirSync(D)) if (/^questions-.*\.jsonl$/.test(f) && !/^prev-/.test(f)) for (const q of rd(path.join(D, f))) if (q.layer === 'gather') qs[q.ts] = q;
    for (const f of fs.readdirSync(D).filter((x) => /^gather-attempts-.*\.jsonl$/.test(x))) for (const a of rd(path.join(D, f))) {
      if (!a.episode) { excl.noEpisode = (excl.noEpisode || 0) + 1; continue; }
      const L = labelOf(a); if (L.excl) { excl[L.excl] = (excl[L.excl] || 0) + 1; continue; }
      const q = qs[a.q]; const key = executedKey(a);
      if (!q || !key || !q.keys.includes(key)) { excl.unjoined = (excl.unjoined || 0) + 1; continue; }
      const argmax = q.keys.reduce((b, k) => (q.probs[k] > q.probs[b] ? k : b), q.keys[0]);
      rows.push({ id: a.id, episode: a.episode, split: split[a.episode] || null, job: j, ts: a.t0, q: a.q, layer: 'gather', jobText: q.job, situation: q.situation, memories: q.memories || [],
        keys: q.keys, acts: q.acts, parentProbs: q.probs, patch: q.patch || null, obs: q.obs || null, executed: key, kind: kindOf(key), prov: a.prov, argmax,
        behaviourP: a.prov === 'explored' ? EXPLORE : 1 - EXPLORE, r: L.r, status: a.status, acquired: a.acquired, target: a.target });
    }
  }
  return { rows, excluded: excl };
}
module.exports = { build, labelOf, executedKey, kindOf };
if (require.main === module) {
  const [dir, planFile, out] = process.argv.slice(2); const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
  const { rows, excluded } = build(dir, plan); fs.mkdirSync(out, { recursive: true });
  const meta = { builtAt: new Date().toISOString(), excluded, counts: {} };
  for (const s of ['train', 'dev']) { const rs = rows.filter((r) => r.split === s); const txt = rs.map((r) => JSON.stringify(r)).join('\n') + '\n'; fs.writeFileSync(path.join(out, `rows-${s}.jsonl`), txt);
    meta.counts[s] = { n: rs.length, r1: rs.filter((r) => r.r === 1).length, episodes: new Set(rs.map((r) => r.episode)).size, byKind: rs.reduce((m, r) => { m[r.kind] = m[r.kind] || { n: 0, r1: 0 }; m[r.kind].n += 1; m[r.kind].r1 += r.r; return m; }, {}), byProv: rs.reduce((m, r) => { m[r.prov] = (m[r.prov] || 0) + 1; return m; }, {}), sha: crypto.createHash('sha256').update(txt).digest('hex') }; }
  fs.writeFileSync(path.join(out, 'rows-meta.json'), JSON.stringify(meta, null, 1)); console.log(JSON.stringify(meta, null, 1));
}
