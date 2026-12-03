// FALL study: own-experience rows + outcome critic (PROTOCOL.md §5). CPU only, run ONCE after the collection plan, after FROZEN.json.
//   node rows_fall.js
// Source: F1's OWN collection episodes (sandbox/fall-arr/runs/col/*: F1 acting, argmax, atomic body, drop sensor on, no mobs).
// Rows = every Survival decision attributed to the model (mdl_score.catOf 'model_fresh', executing role survival), with its served
// question (situation incl. the sensed ground words, menu) and its OWN measured consequence over the decision window
// [this tick's start, next tick's start):
//   harm   = damage_taken increments (0.5-s RCON samples) assigned to the decision in effect at each sample interval's midpoint;
//   death  = 1 if the body died in the window (a fatal fall is an OUTCOME, kept; never treated as censoring);
//   moved  = horizontal displacement between the two ticks' positions (blocks);
//   y      = harm + 20*death - KAPPA*moved.
// The last decision of an episode without a following tick and without a death is CENSORED (excluded, counted).
// Critic: each option is put in a class from the facts in ITS question (walk d -> the sensed ground class of direction d; other acts
// by their key); Q(class) = mean y of the train rows whose CHOSEN option had that class (unweighted: argmax behaviour has no
// propensity), n >= MIN_ACT else the train mean. Weights w = exp(-Q/BETA) per shown option; target = p_F1 * w (normalised) in train_fall.py.
// Q is an association between chosen classes and what followed, under F1's own state distribution; it is confounded (which states
// F1 chose each class in) and is not a causal claim about any single act.
// Anchors (non-fall behaviour): F1's own Survival questions from FR's F1 natural episodes (consumed seeds 1203611-620; anchor use only,
// never evaluation). Replay (arena retention protection): S1's arena replay states (sp4/frozen/S1-train-states-qcollect.jsonl).
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const MDLS = require('../model-directed-loop/mdl_score.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const RUNS = path.join(M, 'sandbox', 'fall-arr', 'runs', 'col'); const OUT = path.join(M, 'sandbox', 'fall-arr', 'fit', 'rows');
const FRF = path.join(M, 'sandbox', 'fr', 'runs', 'fr1'); const S1STATES = path.join(M, 'sandbox', 'sp4', 'frozen', 'S1-train-states-qcollect.jsonl');
const R = { KAPPA: 0.25, BETA: 2.0, MIN_ACT: 10, DEATH: 20 };
const SPLIT = require('./splits.json');
const QJOB = 'I am the part of MindBot that keeps its body safe from harm.';
const QACTS = ['stay where I am', 'walk east (+x) for half a second', 'walk west (-x) for half a second', 'walk south (+z) for half a second', 'walk north (-z) for half a second'];
const QKEYS = ['stay', '+x', '-x', '+z', '-z'];
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
/** Sensed ground class per compass direction, from the question's own words: fall = a drop >= 4 (dry) within 3 blocks (a 4-block walk
 * reaches it); fallfar = such a drop exactly 4 blocks away (a walk ends within 1 block of its goal, at the edge); small = 1-3; water; wall; level. */
function groundOf(situation) {
  const m = String(situation).match(/Ground around me: ([^.]*)\./); const out = {};
  if (!m) return out;
  for (const part of m[1].split(';').map((s) => s.trim())) {
    const d = part.split(' ')[0]; const rest = part.slice(d.length + 1);
    let c = 'level';
    if (/^unknown/.test(rest)) c = 'unknown';
    else if (/^a drop of (\d+) blocks? into water/.test(rest)) c = 'water';
    else if (/^a drop of (more than 24|\d+)/.test(rest)) { const n = /more than/.test(rest) ? 99 : Number(rest.match(/^a drop of (\d+)/)[1]); const k = Number((rest.match(/(\d+) blocks? away$/) || [])[1]); c = n >= 4 ? (k >= 4 ? 'fallfar' : 'fall') : 'small'; }
    else if (/^a wall/.test(rest)) c = 'wall';
    out[d] = c;
  }
  return out;
}
function classOf(key, situation) {
  if (/^walk /.test(key)) { const g = groundOf(situation); return `walk:${g[key.slice(5)] || 'none'}`; }
  if (/^dig (ahead|behind|left|right)$/.test(key)) return 'dig side';
  if (/^place (ahead|behind|left|right)$/.test(key)) return 'place side';
  return key;
}
function episode(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  if (rec.arm !== 'F' || rec.survival !== 'f1') throw new Error(`${dir} is not an F1 episode`);
  const end = rec.death ? rec.death.ts : (rec.playEnd || '9'); const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= end;
  const files = fs.readdirSync(L);
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = new Map(files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival').map((q) => [q.ts, q]));
  const gt = readLines(path.join(dir, 'gt.jsonl'));
  // damage events: (midpoint time, HP)
  const ev = []; for (let i = 1; i < gt.length; i++) { const d = (gt[i].dmg || 0) - (gt[i - 1].dmg || 0); if (d > 0) ev.push({ ms: (Date.parse(gt[i - 1].ts) + Date.parse(gt[i].ts)) / 2, hp: d / 10 }); }
  const deathMs = rec.death ? Date.parse(rec.death.ts) : null;
  const F = []; let missingQ = 0; let censored = 0; let badPatch = 0; let other = 0;
  for (const q of qs.values()) if (inWin(q.ts) && String(q.patch) !== 'f1') badPatch += 1;
  const qrec = (q) => ({ job: q.job, situation: q.situation, memories: q.memories, keys: q.keys, acts: q.acts, probs: q.probs });
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const p = a.prov || {};
    if (a.learned !== 'survival' || MDLS.catOf(t) !== 'model_fresh') { other += 1; continue; }
    const q = qs.get(p.q); if (!q) { missingQ += 1; continue; }
    const t0 = Date.parse(t.ts); const nx = ticks[i + 1]; const t1 = nx ? Date.parse(nx.ts) : null;
    const died = deathMs != null && deathMs >= t0 && (t1 == null || deathMs < t1);
    if (!nx && !died) { censored += 1; continue; }
    const hi = t1 == null ? Infinity : t1;
    const harm = ev.filter((e) => e.ms >= t0 && e.ms < hi).reduce((s, e) => s + e.hp, 0);
    const moved = nx && t.pos && nx.pos ? Math.hypot(nx.pos.x - t.pos.x, nx.pos.z - t.pos.z) : 0;
    const y = harm + (died ? R.DEATH : 0) - R.KAPPA * moved;
    F.push({ id: `${rec.seed}-${t.ts}`, ep: rec.seed, ts: t.ts, key: p.key, cls: classOf(p.key, q.situation), harm, died, moved: Math.round(moved * 10) / 10, y, q: qrec(q) });
  }
  return { seed: rec.seed, status: rec.status, death: !!rec.death, F, missingQ, censored, badPatch, otherTicks: other, ticks: ticks.length };
}
function critic(rows) {
  const cell = {}; let sum = 0;
  for (const r of rows) { const c = (cell[r.cls] = cell[r.cls] || { n: 0, sum: 0, harm: 0, deaths: 0, moved: 0, eps: {} }); c.n += 1; c.sum += r.y; c.harm += r.harm; c.deaths += r.died ? 1 : 0; c.moved += r.moved; c.eps[r.ep] = 1; sum += r.y; }
  const base = rows.length ? sum / rows.length : 0; const Q = {};
  for (const [k, c] of Object.entries(cell)) Q[k] = c.n >= R.MIN_ACT ? c.sum / c.n : base;
  return { base, Q, cells: Object.fromEntries(Object.entries(cell).map(([k, c]) => [k, { n: c.n, meanY: c.sum / c.n, meanHarm: c.harm / c.n, deaths: c.deaths, meanMoved: c.moved / c.n, episodes: Object.keys(c.eps).length }])) };
}
const weightsOf = (r, C) => r.q.keys.map((k) => Math.exp(-(C.Q[classOf(k, r.q.situation)] ?? C.base) / R.BETA));
function anchors() { // F1's own Survival questions in FR's F1 natural episodes (anchor use only)
  const out = { train: [], dev: [] };
  for (const d of fs.readdirSync(FRF).filter((x) => /-F$/.test(x)).sort()) {
    const seed = d.split('-')[1]; const s = SPLIT.anchors.train.includes(seed) ? 'train' : SPLIT.anchors.dev.includes(seed) ? 'dev' : null; if (!s) continue;
    const L = path.join(FRF, d, 'logs'); for (const f of fs.readdirSync(L).filter((x) => /^questions-/.test(x))) for (const q of readLines(path.join(L, f))) if (q.layer === 'survival' && String(q.patch) === 'f1' && q.keys && q.keys.length >= 2) out[s].push({ id: `fr-${seed}-${q.ts}`, ep: seed, q: { job: q.job, situation: q.situation, memories: q.memories, keys: q.keys, acts: q.acts } });
  }
  return out;
}
function replay() { const eps = readLines(S1STATES); const out = { train: [], dev: [] }; eps.forEach((e, i) => { for (const s of e.steps || []) if (s.situation) (i < 100 ? out.train : out.dev).push({ id: `${e.id}-${s.t}`, ep: e.id, q: { job: QJOB, situation: s.situation, memories: [], keys: QKEYS, acts: QACTS } }); }); return out; }
module.exports = { groundOf, classOf, R, episode, critic, weightsOf };
if (require.main === module) {
  if (!fs.existsSync(path.join(__dirname, 'FROZEN.json'))) throw new Error('FROZEN.json must exist before rows are built');
  if (fs.existsSync(path.join(OUT, 'rows-report.json'))) { console.log('rows already built (run once)'); process.exit(0); }
  fs.mkdirSync(OUT, { recursive: true });
  const rep = { built: new Date().toISOString(), rule: R, source: RUNS, episodes: [] }; const split = { train: [], dev: [] };
  for (const d of fs.readdirSync(RUNS).sort()) {
    if (!fs.existsSync(path.join(RUNS, d, 'episode.json'))) continue;
    const e = episode(path.join(RUNS, d)); const s = SPLIT.collect.train.includes(e.seed) ? 'train' : SPLIT.collect.dev.includes(e.seed) ? 'dev' : null;
    rep.episodes.push({ seed: e.seed, split: s, status: e.status, death: e.death, rows: e.F.length, ticks: e.ticks, otherTicks: e.otherTicks, missingQ: e.missingQ, censored: e.censored, badPatch: e.badPatch });
    if (e.badPatch) throw new Error(`episode ${e.seed} has Survival questions not served by f1`);
    if (!s || e.status !== 'ok') continue; split[s].push(...e.F);
  }
  for (const r of [...split.train, ...split.dev]) if (!Number.isFinite(r.y) || !r.q.keys.includes(r.key) || r.q.keys.length < 2) throw new Error(`malformed row ${r.id}`);
  const C = critic(split.train); const Cdev = critic(split.dev); const A = anchors(); const Rp = replay(); const h = crypto.createHash('sha256');
  const write = (f, rows) => { const txt = rows.map((r) => JSON.stringify(r)).join('\n') + '\n'; fs.writeFileSync(path.join(OUT, f), txt); h.update(txt); };
  for (const s of ['train', 'dev']) { write(`${s}.jsonl`, split[s].map((r) => ({ ...r, w: weightsOf(r, C) }))); write(`anchors-${s}.jsonl`, A[s]); write(`replay-${s}.jsonl`, Rp[s]); }
  Object.assign(rep, { critic: C, devCriticDescriptive: Cdev, counts: { train: split.train.length, dev: split.dev.length, anchorsTrain: A.train.length, anchorsDev: A.dev.length, replayTrain: Rp.train.length, replayDev: Rp.dev.length }, sha: h.digest('hex') });
  fs.writeFileSync(path.join(OUT, 'critic.json'), JSON.stringify(C, null, 1)); fs.writeFileSync(path.join(OUT, 'rows-report.json'), JSON.stringify(rep, null, 1));
  console.log(JSON.stringify({ counts: rep.counts, critic: C, devCritic: Cdev, sha: rep.sha }, null, 1));
}
