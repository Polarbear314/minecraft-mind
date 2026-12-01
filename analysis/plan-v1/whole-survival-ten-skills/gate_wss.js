// Whole-creature survival: Survival experience rows + the frozen pre-fit gate (PROTOCOL.md §5). Run ONCE on the collect plan.
//   node gate_wss.js rows    -> sandbox/wss/rows/{train,dev}.jsonl (+ anchors) and rows-report.json
//   node gate_wss.js gate    -> GATE.json (refuses to run twice)
// A ROW is one Survival decision executed from a FRESH answer (first use) drawn from its own distribution (prov.cat model_sample)
// on the P body, joined to the exact question the model was asked (questions log, ts = prov.q): job, situation, memories, menu,
// a0's own probabilities. Family F (the target family): 'dig in' on the asked menu and the body not enclosed at the acting tick.
// Outcome: health lost in the next 120 s of the body's own ticks (+20 if a death record falls inside), censored when the window
// passes the play end. Anchor rows: every other Survival question (no 'dig in' on its menu), for the retention anchor and drift check.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/wss';
const ROWS = path.join(HOME, 'rows'); const GATE = path.join(__dirname, 'GATE.json');
const G = { HORIZON_MS: 120000, DEATH: 20, NEED_P: 0.5, NEED_NONARGMAX: 0.5, MIN_F: 100, MIN_DIG: 30, MIN_OTHER: 30, MIN_EPS: 8, SIGNAL: -0.5, EFFICACY: 0.5, DEV_MIN: 5, P_CLIP: 0.05, BOOT: 2000, BOOT_SEED: 20261201 };
const TRAIN = Array.from({ length: 12 }, (_, i) => String(1201101 + i)); const DEV = Array.from({ length: 6 }, (_, i) => String(1201113 + i));
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);

/** Rows of one episode dir. Pure over files. */
function episodeRows(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= (rec.playEnd || '9');
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = new Map(files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival' && inWin(q.ts)).map((q) => [q.ts, q]));
  const deaths = files.filter((f) => /^deaths-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).map((d) => Date.parse(d.ts));
  const end = Date.parse(rec.playEnd);
  const rows = []; const anchors = []; const used = new Set(); let missingQ = 0;
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const p = a.prov || {};
    if (a.learned !== 'survival' || p.cat !== 'model_sample' || p.fresh !== true) continue;
    const q = qs.get(p.q); if (!q) { missingQ += 1; continue; }
    used.add(q.ts);
    if (!q.keys.includes('dig in') || (t.aff && t.aff.enclosed)) continue;
    const t0 = Date.parse(t.ts); if (t0 + G.HORIZON_MS > end) continue; // censored
    let harm = 0;
    for (let j = i + 1; j < ticks.length && Date.parse(ticks[j].ts) <= t0 + G.HORIZON_MS; j++) { const d = (ticks[j - 1].health ?? 20) - (ticks[j].health ?? 20); if (d > 0 && d < 20) harm += d; }
    const died = deaths.some((d) => d > t0 && d <= t0 + G.HORIZON_MS);
    rows.push({ id: `${rec.seed}-${t.ts}`, ep: rec.seed, ts: t.ts, tod: t.tod, key: p.key, p0: q.probs, pChosen: q.probs[p.key], harm: harm + (died ? G.DEATH : 0), died, hostileNear: (t.hostiles || []).length,
      q: { job: q.job, situation: q.situation, memories: q.memories, keys: q.keys, acts: q.acts, probs: q.probs } });
  }
  for (const q of qs.values()) if (!q.keys.includes('dig in')) anchors.push({ id: `${rec.seed}-${q.ts}`, ep: rec.seed, q: { job: q.job, situation: q.situation, memories: q.memories, keys: q.keys, acts: q.acts, probs: q.probs } });
  const digStarts = ticks.filter((t) => t.action && t.action.digIn && t.action.digIn.event === 'start').length;
  const sealed = ticks.filter((t) => t.action && t.action.digIn && t.action.digIn.reason === 'sealed').length;
  return { seed: rec.seed, status: rec.status, rows, anchors, missingQ, digStarts, sealed };
}

/** Self-normalised IPW mean outcome of "chose k" vs "did not choose k", with the logged own-distribution probability (clipped). */
function ipwContrast(rows, k = 'dig in') {
  let a = 0; let wa = 0; let b = 0; let wb = 0;
  for (const r of rows) { const pk = Math.min(1 - G.P_CLIP, Math.max(G.P_CLIP, r.p0[k] ?? 0)); if (r.key === k) { a += r.harm / pk; wa += 1 / pk; } else { b += r.harm / (1 - pk); wb += 1 / (1 - pk); } }
  return wa && wb ? { dig: a / wa, other: b / wb, diff: a / wa - b / wb } : null;
}
function prng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function clusterBoot(rows, fn) {
  const eps = [...new Set(rows.map((r) => r.ep))]; const by = Object.fromEntries(eps.map((e) => [e, rows.filter((r) => r.ep === e)]));
  const r = prng(G.BOOT_SEED); const out = [];
  for (let b = 0; b < G.BOOT; b++) { const s = []; for (let i = 0; i < eps.length; i++) s.push(...by[eps[Math.floor(r() * eps.length)]]); const v = fn(s); if (v != null) out.push(v); }
  out.sort((x, y) => x - y); return { lo90: out[Math.floor(0.05 * out.length)], hi90: out[Math.floor(0.95 * out.length) - 1], n: out.length };
}
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function gate(train, dev, eff) {
  const out = { rule: G };
  const dF = dev; const need = { devRows: dF.length, meanP0DigIn: mean(dF.map((r) => r.p0['dig in'] ?? 0)), shareArgmaxNotDigIn: dF.length ? dF.filter((r) => Object.entries(r.p0).sort((x, y) => y[1] - x[1])[0][0] !== 'dig in').length / dF.length : null };
  need.pass = dF.length > 0 && need.meanP0DigIn < G.NEED_P && need.shareArgmaxNotDigIn >= G.NEED_NONARGMAX;
  const nDig = train.filter((r) => r.key === 'dig in').length; const eps = new Set(train.map((r) => r.ep)).size;
  const support = { rows: train.length, dig: nDig, other: train.length - nDig, episodes: eps }; support.pass = train.length >= G.MIN_F && nDig >= G.MIN_DIG && train.length - nDig >= G.MIN_OTHER && eps >= G.MIN_EPS;
  const c = ipwContrast(train); const naive = { dig: mean(train.filter((r) => r.key === 'dig in').map((r) => r.harm)), other: mean(train.filter((r) => r.key !== 'dig in').map((r) => r.harm)) };
  const boot = c ? clusterBoot(train, (s) => { const x = ipwContrast(s); return x ? x.diff : null; }) : null;
  const signal = { ipw: c, naive, boot }; signal.pass = !!(c && c.diff <= G.SIGNAL && boot && boot.hi90 < 0);
  const efficacy = { ...eff, share: eff.starts ? eff.sealed / eff.starts : null }; efficacy.pass = efficacy.share != null && efficacy.share >= G.EFFICACY;
  const dDig = dev.filter((r) => r.key === 'dig in').length; const dc = ipwContrast(dev);
  const devSign = { dig: dDig, other: dev.length - dDig, ipw: dc }; devSign.pass = dDig >= G.DEV_MIN && dev.length - dDig >= G.DEV_MIN && !!dc && dc.diff < 0;
  Object.assign(out, { need, support, signal, efficacy, devSign });
  out.verdict = !need.pass ? 'NOT NEEDED' : support.pass && signal.pass && efficacy.pass && devSign.pass ? 'GO' : 'NO-GO';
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
  for (const s of ['train', 'dev']) { const txt = split[s].map((r) => JSON.stringify(r)).join('\n') + '\n'; fs.writeFileSync(path.join(ROWS, `${s}.jsonl`), txt); h.update(txt); fs.writeFileSync(path.join(ROWS, `anchors-${s}.jsonl`), anchors[s].map((r) => JSON.stringify(r)).join('\n') + '\n'); }
  Object.assign(rep, { train: split.train.length, dev: split.dev.length, anchorsTrain: anchors.train.length, anchorsDev: anchors.dev.length, efficacy: eff, sha: h.digest('hex') });
  fs.writeFileSync(path.join(ROWS, 'rows-report.json'), JSON.stringify(rep, null, 1)); return rep;
}

module.exports = { G, episodeRows, ipwContrast, clusterBoot, gate };
if (require.main === module) {
  const cmd = process.argv[2];
  if (cmd === 'rows') console.log(JSON.stringify(buildRows(), null, 1));
  else if (cmd === 'gate') {
    if (fs.existsSync(GATE)) { console.log(`GATE.json exists (run once): ${JSON.parse(fs.readFileSync(GATE, 'utf8')).verdict}`); process.exit(0); }
    const rd = (f) => readLines(path.join(ROWS, f)); const rep = JSON.parse(fs.readFileSync(path.join(ROWS, 'rows-report.json'), 'utf8'));
    const g = gate(rd('train.jsonl'), rd('dev.jsonl'), rep.efficacy.train); g.ranAt = new Date().toISOString(); g.rowsSha = rep.sha;
    fs.writeFileSync(GATE, JSON.stringify(g, null, 1)); console.log(JSON.stringify(g, null, 1));
  }
}
