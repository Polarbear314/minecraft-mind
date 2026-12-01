// Whole-creature survival: Survival experience rows, the own-outcome critic Q(a, enclosed), soft targets and the frozen pre-fit gate
// (PROTOCOL.md §5). Run ONCE on the collect plan.
//   node gate_wss.js rows    -> sandbox/wss/rows/{train,dev,anchors-train,anchors-dev}.jsonl + rows-report.json
//   node gate_wss.js gate    -> GATE.json + rows/train-targets.jsonl (refuses to run twice)
// A ROW is one Survival decision executed from a FRESH answer (first use) drawn from its own distribution (prov.cat model_sample) on
// the P body, joined to the exact question the model was asked (questions log, ts = prov.q): job, situation, memories, menu and a0's
// own probabilities. Family F (DEV d7 broadened it before the freeze: getting in AND staying in): decisions acted at tod 12000-23500
// (dusk and night). State s = whether the body was enclosed at the acting tick. Outcome: health lost in the next 120 s of the body's
// own ticks (+20 for a death record inside), censored when the window passes the play end. Anchors: every Survival question asked
// outside dusk/night (day), for the retention anchor and drift check.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/wss';
const ROWS = path.join(HOME, 'rows'); const GATE = path.join(__dirname, 'GATE.json');
const G = { TOD: [12000, 23500], HORIZON_MS: 120000, DEATH: 20, BETA: 2.0, MIN_ACT: 10, P_CLIP: 0.05, MIN_F: 150, MIN_EPS: 8, HEADROOM_TV: 0.05, SIGNAL: -0.3, EFFICACY: 0.5, BOOT: 2000, BOOT_SEED: 20261201 };
const TRAIN = Array.from({ length: 12 }, (_, i) => String(1201101 + i)); const DEV = Array.from({ length: 6 }, (_, i) => String(1201113 + i));
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const inFam = (tod) => tod != null && tod >= G.TOD[0] && tod <= G.TOD[1];

/** Rows of one episode dir. Pure over files. */
function episodeRows(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= (rec.playEnd || '9');
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = new Map(files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival' && inWin(q.ts)).map((q) => [q.ts, q]));
  const deaths = files.filter((f) => /^deaths-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).map((d) => Date.parse(d.ts));
  const end = Date.parse(rec.playEnd);
  const rows = []; const anchors = []; let missingQ = 0;
  const qrec = (q) => ({ job: q.job, situation: q.situation, memories: q.memories, keys: q.keys, acts: q.acts, probs: q.probs });
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const p = a.prov || {};
    if (a.learned !== 'survival' || p.cat !== 'model_sample' || p.fresh !== true || !inFam(t.tod)) continue;
    const q = qs.get(p.q); if (!q) { missingQ += 1; continue; }
    const t0 = Date.parse(t.ts); if (t0 + G.HORIZON_MS > end) continue; // censored
    let harm = 0;
    for (let j = i + 1; j < ticks.length && Date.parse(ticks[j].ts) <= t0 + G.HORIZON_MS; j++) { const d = (ticks[j - 1].health ?? 20) - (ticks[j].health ?? 20); if (d > 0 && d < 20) harm += d; }
    const died = deaths.some((d) => d > t0 && d <= t0 + G.HORIZON_MS);
    rows.push({ id: `${rec.seed}-${t.ts}`, ep: rec.seed, ts: t.ts, tod: t.tod, s: t.aff && t.aff.enclosed ? 1 : 0, key: p.key, p0: q.probs, harm: harm + (died ? G.DEATH : 0), died, q: qrec(q) });
  }
  let k = 0; // the tod of a question = the last tick at or before it
  for (const q of [...qs.values()].sort((a, b) => (a.ts < b.ts ? -1 : 1))) { while (k + 1 < ticks.length && ticks[k + 1].ts <= q.ts) k += 1; const tod = ticks[k] ? ticks[k].tod : null; if (tod != null && !inFam(tod)) anchors.push({ id: `${rec.seed}-${q.ts}`, ep: rec.seed, tod, q: qrec(q) }); }
  const relOf = require('./wss_score').releasesOf;
  return { seed: rec.seed, status: rec.status, rows, anchors, missingQ, digStarts: ticks.filter((t) => t.action && t.action.digIn && t.action.digIn.event === 'start').length, sealed: ticks.filter((t) => t.action && relOf(t.action.digIn).includes('sealed')).length };
}

const clipP = (p) => Math.min(1 - G.P_CLIP, Math.max(G.P_CLIP, p || 0));
/** Own-outcome critic: self-normalised IPW mean 120-s harm per (act, enclosed); cells with < MIN_ACT chosen rows -> that state's mean. */
function critic(rows) {
  const cell = {}; const st = {};
  for (const r of rows) { const w = 1 / clipP(r.p0[r.key]); const c = (cell[`${r.s}|${r.key}`] = cell[`${r.s}|${r.key}`] || { n: 0, num: 0, den: 0 }); c.n += 1; c.num += w * r.harm; c.den += w; const m = (st[r.s] = st[r.s] || { n: 0, sum: 0 }); m.n += 1; m.sum += r.harm; }
  const base = Object.fromEntries(Object.entries(st).map(([s, m]) => [s, m.sum / m.n]));
  const Q = {}; for (const [k, c] of Object.entries(cell)) Q[k] = c.n >= G.MIN_ACT ? c.num / c.den : base[k.split('|')[0]];
  return { Q, base, cells: Object.fromEntries(Object.entries(cell).map(([k, c]) => [k, c.n])) };
}
/** Soft target for one row: t(a) ∝ p0(a)·exp(-Q(a, s)/BETA), over the asked menu. */
function targetOf(r, C) {
  const b = C.base[r.s] ?? 0; const w = r.q.keys.map((a) => Math.max(1e-6, r.q.probs[a] || 0) * Math.exp(-(C.Q[`${r.s}|${a}`] ?? b) / G.BETA));
  const z = w.reduce((x, y) => x + y, 0); return w.map((x) => x / z);
}
/** The own-outcome reweighting factors exp(-Q(a, s)/BETA) over the asked menu (the trainer multiplies a0's order-averaged probs). */
function weightsOf(r, C) { const b = C.base[r.s] ?? 0; return r.q.keys.map((a) => Math.exp(-(C.Q[`${r.s}|${a}`] ?? b) / G.BETA)); }
const tv = (p, q) => 0.5 * p.reduce((s, x, i) => s + Math.abs(x - q[i]), 0);
/** Off-policy (self-normalised importance weights t/p0) mean harm under the targets vs the logged (a0) mean harm, on rows. */
function offPolicy(rows, C) {
  let num = 0; let den = 0; let on = 0;
  for (const r of rows) { const t = targetOf(r, C); const i = r.q.keys.indexOf(r.key); const w = (i >= 0 ? t[i] : 0) / clipP(r.p0[r.key]); num += w * r.harm; den += w; on += r.harm; }
  return rows.length && den ? { vT: num / den, vA0: on / rows.length, diff: num / den - on / rows.length } : null;
}
function prng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function clusterBoot(rows, fn) {
  const eps = [...new Set(rows.map((r) => r.ep))]; const by = Object.fromEntries(eps.map((e) => [e, rows.filter((r) => r.ep === e)]));
  const r = prng(G.BOOT_SEED); const out = [];
  for (let b = 0; b < G.BOOT; b++) { const s = []; for (let i = 0; i < eps.length; i++) s.push(...by[eps[Math.floor(r() * eps.length)]]); const v = fn(s); if (v != null) out.push(v); }
  out.sort((x, y) => x - y); return out.length ? { lo90: out[Math.floor(0.05 * out.length)], hi90: out[Math.ceil(0.95 * out.length) - 1], n: out.length, episodes: eps.length } : null;
}
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function gate(train, dev, eff) {
  const out = { rule: G };
  const C = critic(train); out.critic = C;
  const eps = new Set(train.map((r) => r.ep)).size;
  const contrast = [0, 1].some((s) => Object.entries(C.cells).filter(([k, n]) => k.startsWith(`${s}|`) && n >= G.MIN_ACT).length >= 2);
  out.support = { rows: train.length, episodes: eps, contrastCell: contrast }; out.support.pass = train.length >= G.MIN_F && eps >= G.MIN_EPS && contrast;
  out.headroom = { devRows: dev.length, meanTV: mean(dev.map((r) => tv(r.q.keys.map((a) => r.q.probs[a] || 0), targetOf(r, C)))) }; out.headroom.pass = out.headroom.meanTV != null && out.headroom.meanTV >= G.HEADROOM_TV;
  const dv = offPolicy(dev, C); const bt = dv ? clusterBoot(dev, (s) => { const x = offPolicy(s, C); return x ? x.diff : null; }) : null;
  out.signal = { dev: dv, devBoot: bt, trainInSample: offPolicy(train, C) }; out.signal.pass = !!(dv && dv.diff <= G.SIGNAL && bt && bt.hi90 < 0);
  out.efficacy = { ...eff, share: eff.starts ? eff.sealed / eff.starts : null }; out.efficacy.pass = out.efficacy.share != null && out.efficacy.share >= G.EFFICACY;
  out.verdict = !out.headroom.pass ? 'NOT NEEDED' : out.support.pass && out.signal.pass && out.efficacy.pass ? 'GO' : 'NO-GO';
  return out;
}

function buildRows() {
  const R = path.join(HOME, 'runs', 'collect'); fs.mkdirSync(ROWS, { recursive: true });
  const rep = { built: new Date().toISOString(), episodes: [] }; const split = { train: [], dev: [] }; const anchors = { train: [], dev: [] }; const eff = { train: { starts: 0, sealed: 0 }, dev: { starts: 0, sealed: 0 } };
  for (const d of fs.readdirSync(R).sort()) {
    if (!fs.existsSync(path.join(R, d, 'episode.json'))) continue;
    const e = episodeRows(path.join(R, d)); const s = TRAIN.includes(e.seed) ? 'train' : DEV.includes(e.seed) ? 'dev' : null;
    rep.episodes.push({ dir: d, seed: e.seed, split: s, status: e.status, rows: e.rows.length, anchors: e.anchors.length, missingQ: e.missingQ, digStarts: e.digStarts, sealed: e.sealed });
    if (!s || e.status !== 'ok') continue; // failed episodes keep their ledger entry but give no rows (declared before collection)
    split[s].push(...e.rows); anchors[s].push(...e.anchors); eff[s].starts += e.digStarts; eff[s].sealed += e.sealed;
  }
  const h = crypto.createHash('sha256');
  for (const s of ['train', 'dev']) { const txt = split[s].map((r) => JSON.stringify(r)).join('\n') + '\n'; fs.writeFileSync(path.join(ROWS, `${s}.jsonl`), txt); h.update(txt); const at = anchors[s].map((r) => JSON.stringify(r)).join('\n') + '\n'; fs.writeFileSync(path.join(ROWS, `anchors-${s}.jsonl`), at); h.update(at); }
  Object.assign(rep, { train: split.train.length, dev: split.dev.length, anchorsTrain: anchors.train.length, anchorsDev: anchors.dev.length, efficacy: eff, sha: h.digest('hex') });
  fs.writeFileSync(path.join(ROWS, 'rows-report.json'), JSON.stringify(rep, null, 1)); return rep;
}

module.exports = { G, episodeRows, critic, targetOf, weightsOf, offPolicy, clusterBoot, gate };
if (require.main === module) {
  const cmd = process.argv[2];
  if (cmd === 'rows') console.log(JSON.stringify(buildRows(), null, 1));
  else if (cmd === 'gate') {
    if (fs.existsSync(GATE)) { console.log(`GATE.json exists (run once): ${JSON.parse(fs.readFileSync(GATE, 'utf8')).verdict}`); process.exit(0); }
    const rd = (f) => readLines(path.join(ROWS, f)); const rep = JSON.parse(fs.readFileSync(path.join(ROWS, 'rows-report.json'), 'utf8'));
    const train = rd('train.jsonl'); const g = gate(train, rd('dev.jsonl'), rep.efficacy.train); g.ranAt = new Date().toISOString(); g.rowsSha = rep.sha;
    for (const [f, rs] of [['train-targets.jsonl', train], ['dev-targets.jsonl', rd('dev.jsonl')]]) fs.writeFileSync(path.join(ROWS, f), rs.map((r) => JSON.stringify({ id: r.id, keys: r.q.keys, target: targetOf(r, g.critic), w: weightsOf(r, g.critic) })).join('\n') + '\n');
    fs.writeFileSync(GATE, JSON.stringify(g, null, 1)); console.log(JSON.stringify({ ...g, critic: { Q: g.critic.Q, cells: g.critic.cells } }, null, 1));
  }
}
