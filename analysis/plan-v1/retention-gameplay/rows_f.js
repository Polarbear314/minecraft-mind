// RG Stage C rows + own-consequence critic (PROTOCOL.md §12). CPU only, run ONCE after F-FROZEN.json (design) exists.  node rows_f.js
// Source: D's OWN Stage A episodes (sandbox/rg/runs/d1/d1-<seed>-D: D acting, argmax, atomic body) - on-policy for parent D.
// Writes sandbox/rg/f1/rows/{train,dev}.jsonl (F rows + critic weights), anchors-{train,dev}.jsonl (non-T Survival questions),
// replay-{train,dev}.jsonl (S1 arena questions), critic.json, rows-report.json.
// Differences from experience-update/rows_exu.js (declared in §12): source episodes; decisions = MDL catOf 'model_fresh' Survival (argmax);
// outcome y = 1-tick health drop ONLY - a window containing a server death is EXCLUDED (counted), never attributed to the choice;
// critic = UNWEIGHTED class means (argmax behaviour: no sampling propensity exists, so no IPW).
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const MDL = require('../model-directed-loop/gate_mdl.js'); const MDLS = require('../model-directed-loop/mdl_score.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const RUNS = path.join(M, 'sandbox', 'rg', 'runs', 'd1'); const OUT = path.join(M, 'sandbox', 'rg', 'f1', 'rows');
const S1STATES = path.join(M, 'sandbox', 'sp4', 'frozen', 'S1-train-states-qcollect.jsonl');
const R = { BETA: 0.5, MIN_ACT: 10 };
const TRAIN = Array.from({ length: 8 }, (_, i) => String(1201341 + i)); const DEV = ['1201349', '1201350'];
const QJOB = 'I am the part of MindBot that keeps its body safe from harm.';
const QACTS = ['stay where I am', 'walk east (+x) for half a second', 'walk west (-x) for half a second', 'walk south (+z) for half a second', 'walk north (-z) for half a second'];
const QKEYS = ['stay', '+x', '-x', '+z', '-z'];
const DEATH_RE = /\]: MindBot (was |drowned|died|fell|burned|blew up|starved|suffocated|hit the ground|went up in flames|walked into|tried to swim|froze|withered|experienced kinetic)/;
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
function deathTimes(dir, rec) { // MDL Amendment-1 dating, as rows_exu.js
  const sl = path.join(dir, 'server.log'); if (!fs.existsSync(sl) || !rec.playStart) return [];
  const day = rec.playStart.slice(0, 10); const off = new Date().getTimezoneOffset() * 60000; const ps = Date.parse(rec.playStart); const out = [];
  for (const line of fs.readFileSync(sl, 'utf8').split('\n')) {
    const m = line.match(/^\[(\d\d):(\d\d):(\d\d)\]/); if (!m || !DEATH_RE.test(line)) continue;
    let ts = Date.parse(`${day}T${m[1]}:${m[2]}:${m[3]}Z`) + off; while (ts < ps - 12 * 3600000) ts += 86400000; while (ts > ps + 12 * 3600000) ts -= 86400000; out.push(ts);
  }
  return out;
}
const harmStep = (a, b) => { const d = (a.health ?? 20) - (b.health ?? 20); return d > 0 && d < 20 ? d : 0; };
function episode(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  if (rec.arm !== 'D') throw new Error(`${dir} is not a D episode`);
  const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= (rec.playEnd || '9');
  const files = fs.readdirSync(L);
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = new Map(files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival' && inWin(q.ts)).map((q) => [q.ts, q]));
  const deaths = deathTimes(dir, rec); const F = []; const A = []; let missingQ = 0; let censored = 0; let deathWindows = 0; let badPatch = 0;
  const qrec = (q) => ({ job: q.job, situation: q.situation, memories: q.memories, keys: q.keys, acts: q.acts, probs: q.probs });
  for (const q of qs.values()) if (String(q.patch) !== 'd1') badPatch += 1;
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const p = a.prov || {};
    if (a.learned !== 'survival' || MDLS.catOf(t) !== 'model_fresh') continue;
    const q = qs.get(p.q); if (!q) { missingQ += 1; continue; }
    if (MDL.stateOf(q.situation, t.tod) !== 'T') continue;
    const nx = ticks[i + 1]; if (!nx) { censored += 1; continue; }
    const t0 = Date.parse(t.ts); const t1 = Date.parse(nx.ts);
    if (deaths.some((d) => d > t0 && d <= t1)) { deathWindows += 1; continue; }
    F.push({ id: `${rec.seed}-${t.ts}`, ep: rec.seed, ts: t.ts, key: p.key, cls: MDL.classOf(p.key, 'T', q.situation), y: harmStep(t, nx), dtMs: t1 - t0, q: qrec(q) });
  }
  let k = 0;
  for (const q of [...qs.values()].sort((x, y) => (x.ts < y.ts ? -1 : 1))) { while (k + 1 < ticks.length && ticks[k + 1].ts <= q.ts) k += 1; const tod = ticks[k] ? ticks[k].tod : null; const s = MDL.stateOf(q.situation, tod); if (s !== 'T') A.push({ id: `${rec.seed}-${q.ts}`, ep: rec.seed, s, q: qrec(q) }); }
  return { seed: rec.seed, status: rec.status, F, A, missingQ, censored, deathWindows, badPatch };
}
function critic(rows) {
  const cell = {}; let sum = 0;
  for (const r of rows) { const c = (cell[r.cls] = cell[r.cls] || { n: 0, sum: 0, eps: {} }); c.n += 1; c.sum += r.y; c.eps[r.ep] = 1; sum += r.y; }
  const base = rows.length ? sum / rows.length : 0;
  const Q = {}; for (const [k, c] of Object.entries(cell)) Q[k] = c.n >= R.MIN_ACT ? c.sum / c.n : base;
  return { base, Q, cells: Object.fromEntries(Object.entries(cell).map(([k, c]) => [k, { n: c.n, mean: c.sum / c.n, episodes: Object.keys(c.eps).length }])) };
}
const weightsOf = (r, C) => r.q.keys.map((a) => Math.exp(-(C.Q[MDL.classOf(a, 'T', r.q.situation)] ?? C.base) / R.BETA));
function replay() {
  const eps = readLines(S1STATES); const out = { train: [], dev: [] };
  eps.forEach((e, i) => { for (const s of e.steps || []) if (s.situation) (i < 100 ? out.train : out.dev).push({ id: `${e.id}-${s.t}`, ep: e.id, q: { job: QJOB, situation: s.situation, memories: [], keys: QKEYS, acts: QACTS } }); });
  return out;
}
if (require.main === module) {
  if (!fs.existsSync(path.join(__dirname, 'F-FROZEN.json'))) throw new Error('F-FROZEN.json (design) must exist before rows are built');
  if (fs.existsSync(path.join(OUT, 'rows-report.json'))) { console.log('rows already built (run once)'); process.exit(0); }
  fs.mkdirSync(OUT, { recursive: true });
  const rep = { built: new Date().toISOString(), rule: R, source: RUNS, episodes: [] }; const split = { train: { F: [], A: [] }, dev: { F: [], A: [] } };
  for (const d of fs.readdirSync(RUNS).sort()) {
    if (!/-D$/.test(d) || !fs.existsSync(path.join(RUNS, d, 'episode.json'))) continue;
    const e = episode(path.join(RUNS, d)); const s = TRAIN.includes(e.seed) ? 'train' : DEV.includes(e.seed) ? 'dev' : null;
    rep.episodes.push({ seed: e.seed, split: s, status: e.status, F: e.F.length, anchors: e.A.length, missingQ: e.missingQ, censored: e.censored, deathWindowsExcluded: e.deathWindows, badPatch: e.badPatch });
    if (e.badPatch) throw new Error(`episode ${e.seed} has Survival questions not served by d1`);
    if (!s || e.status !== 'ok') continue; split[s].F.push(...e.F); split[s].A.push(...e.A);
  }
  for (const s of ['train', 'dev']) for (const r of split[s].F) if (!Number.isFinite(r.y) || r.y < 0 || !r.q.keys.includes(r.key) || r.q.keys.length < 2) throw new Error(`malformed F row ${r.id}`);
  const C = critic(split.train.F); const Cdev = critic(split.dev.F); const rp = replay(); const h = crypto.createHash('sha256');
  const write = (f, rows) => { const txt = rows.map((r) => JSON.stringify(r)).join('\n') + '\n'; fs.writeFileSync(path.join(OUT, f), txt); h.update(txt); };
  for (const s of ['train', 'dev']) { write(`${s}.jsonl`, split[s].F.map((r) => ({ ...r, w: weightsOf(r, C) }))); write(`anchors-${s}.jsonl`, split[s].A); write(`replay-${s}.jsonl`, rp[s]); }
  Object.assign(rep, { critic: C, devCriticDescriptive: Cdev, counts: { Ftrain: split.train.F.length, Fdev: split.dev.F.length, Atrain: split.train.A.length, Adev: split.dev.A.length, replayTrain: rp.train.length, replayDev: rp.dev.length }, sha: h.digest('hex') });
  fs.writeFileSync(path.join(OUT, 'critic.json'), JSON.stringify(C, null, 1)); fs.writeFileSync(path.join(OUT, 'rows-report.json'), JSON.stringify(rep, null, 1));
  console.log(JSON.stringify({ counts: rep.counts, critic: C, devCritic: Cdev, sha: rep.sha, episodes: rep.episodes }, null, 1));
}
