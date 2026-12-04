// MC cycle k: own-experience rows + accumulated outcome critic (PROTOCOL.md §4). CPU only; run ONCE per cycle after col{k}.
//   node rows_mc.js <k>
// Sources (all the creature's OWN Survival decisions, each with its served question and measured consequence):
//   - this cycle's collection sandbox/mc-arr/runs/col<k> (parent P_k acting; own-distribution sampling, logged model_sample);
//   - every earlier MC cycle's collection (col1..col<k-1>, their own parents);
//   - FALL's F1 collection sandbox/fall-arr/runs/col (c01-c52 train, c53-c64 dev; F1 argmax; consumed by fa1, reused here only as
//     accumulated own experience of F1, disclosed).
// Row outcome (FALL rule, unchanged): y = harm + 20*death - 0.25*moved over [this tick, next tick); last undecided tick censored.
// Critic: Q(class) = mean y over ALL accumulated TRAIN rows choosing that class (n >= 10, else the train mean); classes from the
// question's own sensed words (rows_fall.classOf). Weight per shown option w = exp(-Q/BETA), BETA = 1.0 (declared).
// Q is an association under the parents' own state distributions; confounded; never a claim about one act.
// Training set: informative rows first (shown options whose Q differ by > 0.25), then a seeded fill, capped at CAP rows.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const MDLS = require('../model-directed-loop/mdl_score.js');
const RF = require('../fall-retention/rows_fall.js'); // classOf / groundOf (frozen FALL code, read only)
const LIN = require('./lineage.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const SPLITS = require('./splits.json');
const R = { KAPPA: 0.25, BETA: 1.0, MIN_ACT: 10, DEATH: 20, CAP: 2400, INFORMATIVE_DQ: 0.25 };
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(a, seed) { const r = rng(seed); const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }

/** One episode's rows; `tag` = the Survival adapter that acted (served patch must match on every Survival question). */
function episode(dir, tag, src) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  if (rec.survival !== tag) throw new Error(`${dir}: acted by ${rec.survival}, expected ${tag}`);
  const end = rec.death ? rec.death.ts : (rec.playEnd || '9'); const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= end;
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = new Map(files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival').map((q) => [q.ts, q]));
  const gt = readLines(path.join(dir, 'gt.jsonl'));
  const ev = []; for (let i = 1; i < gt.length; i++) { const d = (gt[i].dmg || 0) - (gt[i - 1].dmg || 0); if (d > 0) ev.push({ ms: (Date.parse(gt[i - 1].ts) + Date.parse(gt[i].ts)) / 2, hp: d / 10 }); }
  const deathMs = rec.death ? Date.parse(rec.death.ts) : null;
  const F = []; let missingQ = 0; let censored = 0; let badPatch = 0; let other = 0; const how = {};
  for (const q of qs.values()) if (inWin(q.ts) && String(q.patch) !== tag) badPatch += 1;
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
    const y = harm + (died ? R.DEATH : 0) - R.KAPPA * moved; how[p.cat || '?'] = (how[p.cat || '?'] || 0) + 1;
    F.push({ id: `${src}-${rec.seed}-${t.ts}`, src, ep: `${src}:${rec.seed}`, ts: t.ts, actor: tag, pick: p.cat || null, key: p.key, cls: RF.classOf(p.key, q.situation), harm, died, moved: Math.round(moved * 10) / 10, y,
      q: { job: q.job, situation: q.situation, memories: q.memories, keys: q.keys, acts: q.acts } });
  }
  return { seed: rec.seed, status: rec.status, death: !!rec.death, F, missingQ, censored, badPatch, otherTicks: other, ticks: ticks.length, how };
}
function critic(rows) {
  const cell = {}; let sum = 0;
  for (const r of rows) { const c = (cell[r.cls] = cell[r.cls] || { n: 0, sum: 0, harm: 0, deaths: 0, moved: 0, eps: {} }); c.n += 1; c.sum += r.y; c.harm += r.harm; c.deaths += r.died ? 1 : 0; c.moved += r.moved; c.eps[r.ep] = 1; sum += r.y; }
  const base = rows.length ? sum / rows.length : 0; const Q = {};
  for (const [k, c] of Object.entries(cell)) Q[k] = c.n >= R.MIN_ACT ? c.sum / c.n : base;
  return { base, Q, cells: Object.fromEntries(Object.entries(cell).map(([k, c]) => [k, { n: c.n, meanY: c.sum / c.n, meanHarm: c.harm / c.n, deaths: c.deaths, meanMoved: c.moved / c.n, episodes: Object.keys(c.eps).length }])) };
}
const qOf = (C, k, sit) => C.Q[RF.classOf(k, sit)] ?? C.base;
const weightsOf = (r, C) => r.q.keys.map((k) => Math.exp(-qOf(C, k, r.q.situation) / R.BETA));
const spread = (r, C) => { const v = r.q.keys.map((k) => qOf(C, k, r.q.situation)); return Math.max(...v) - Math.min(...v); };

/** Gather the accumulated sources for cycle k: [{ name, runs dir, tag, split(seed) }]. */
function sources(k, state) {
  const out = [{ name: 'fall-col', dir: path.join(M, 'sandbox', 'fall-arr', 'runs', 'col'), tag: 'f1', split: (s) => (SPLITS.fallBuffer.train.includes(s) ? 'train' : SPLITS.fallBuffer.dev.includes(s) ? 'dev' : null) }];
  for (let j = 1; j <= k; j++) {
    const c = state.cycles[j]; if (!c || !c.parent) throw new Error(`cycle ${j} has no recorded parent`);
    out.push({ name: `col${j}`, dir: path.join(M, 'sandbox', 'mc-arr', 'runs', `col${j}`), tag: c.parent, split: (s) => (SPLITS.cycles[j].collect.train.includes(s) ? 'train' : SPLITS.cycles[j].collect.dev.includes(s) ? 'dev' : null) });
  }
  return out;
}
module.exports = { R, episode, critic, weightsOf, spread };
if (require.main === module) {
  const k = Number(process.argv[2]); if (![1, 2, 3].includes(k)) throw new Error('usage: node rows_mc.js <1|2|3>');
  if (!fs.existsSync(path.join(__dirname, 'FROZEN.json'))) throw new Error('FROZEN.json must exist before rows are built');
  const state = JSON.parse(fs.readFileSync(path.join(__dirname, 'STATE.json'), 'utf8'));
  const OUT = path.join(M, 'sandbox', 'mc-arr', 'fit', `c${k}`, 'rows');
  if (fs.existsSync(path.join(OUT, 'rows-report.json'))) { console.log('rows already built (run once)'); process.exit(0); }
  fs.mkdirSync(OUT, { recursive: true });
  const rep = { built: new Date().toISOString(), cycle: k, parent: state.cycles[k].parent, rule: R, sources: [], episodes: [] };
  const acc = { train: [], dev: [] }; const fresh = { train: [], dev: [] };
  for (const S of sources(k, state)) {
    let nOk = 0;
    for (const d of fs.readdirSync(S.dir).sort()) {
      if (!fs.existsSync(path.join(S.dir, d, 'episode.json'))) continue;
      const e = episode(path.join(S.dir, d), S.tag, S.name); const sp = S.split(e.seed);
      rep.episodes.push({ src: S.name, seed: e.seed, split: sp, status: e.status, death: e.death, rows: e.F.length, ticks: e.ticks, otherTicks: e.otherTicks, missingQ: e.missingQ, censored: e.censored, badPatch: e.badPatch, how: e.how });
      if (e.badPatch) throw new Error(`${S.name} ${e.seed}: Survival questions not served by ${S.tag}`);
      if (!sp || e.status !== 'ok') continue; nOk += 1;
      acc[sp].push(...e.F); if (S.name === `col${k}`) fresh[sp].push(...e.F);
    }
    rep.sources.push({ name: S.name, tag: S.tag, okEpisodes: nOk });
  }
  for (const r of [...acc.train, ...acc.dev]) if (!Number.isFinite(r.y) || !r.q.keys.includes(r.key) || r.q.keys.length < 2) throw new Error(`malformed row ${r.id}`);
  const C = critic(acc.train); const Cfresh = critic(fresh.train); const Cdev = critic(fresh.dev);
  // training selection: informative rows (Q spread > INFORMATIVE_DQ) first, then a seeded fill, capped
  const sh = shuffle(acc.train, 1000 + k); const inf = sh.filter((r) => spread(r, C) > R.INFORMATIVE_DQ); const rest = sh.filter((r) => spread(r, C) <= R.INFORMATIVE_DQ);
  const sel = [...inf, ...rest].slice(0, R.CAP);
  const h = crypto.createHash('sha256'); const write = (f, rows) => { const txt = rows.map((r) => JSON.stringify(r)).join('\n') + '\n'; fs.writeFileSync(path.join(OUT, f), txt); h.update(txt); };
  write('train.jsonl', sel.map((r) => ({ ...r, w: weightsOf(r, C) })));
  write('dev.jsonl', fresh.dev.map((r) => ({ ...r, w: weightsOf(r, C) })));
  Object.assign(rep, { critic: C, freshTrainCriticDescriptive: Cfresh, freshDevCriticDescriptive: Cdev,
    counts: { accTrain: acc.train.length, accDev: acc.dev.length, freshTrain: fresh.train.length, freshDev: fresh.dev.length, informative: inf.length, selected: sel.length,
      freshFallChosen: fresh.train.filter((r) => r.cls === 'walk:fall').length, freshSampled: fresh.train.filter((r) => r.pick === 'model_sample').length }, sha: h.digest('hex') });
  fs.writeFileSync(path.join(OUT, 'critic.json'), JSON.stringify(C, null, 1)); fs.writeFileSync(path.join(OUT, 'rows-report.json'), JSON.stringify(rep, null, 1));
  console.log(JSON.stringify({ counts: rep.counts, Q: C.Q, sources: rep.sources, sha: rep.sha }));
}
