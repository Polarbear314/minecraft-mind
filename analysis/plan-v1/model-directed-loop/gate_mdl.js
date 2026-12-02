// Model-directed loop: Survival experience rows, own-outcome critic Q(class, state), soft targets and the pre-fit gate (PROTOCOL.md §5).
// Derived from whole-survival gate_wss.js. Run ONCE on the collect plan.
//   node gate_mdl.js rows    -> sandbox/mdl/rows/{train,dev,anchors-train,anchors-dev}.jsonl + rows-report.json
//   node gate_mdl.js gate    -> GATE.json + rows/{train,dev}-targets.jsonl (refuses to run twice)
// A ROW: one Survival decision executed from a FRESH answer drawn from its own distribution (prov.cat model_sample, fresh) on the AP
// body, joined to the exact question asked (questions log, ts = prov.q): job, situation, memories, menu, the parent's own probabilities.
// STATE (from the question's own words, i.e. what the model was told): T = a hostile <= 8 blocks; else N = tod 12500-23500 (dusk/night);
// else D (day, no threat). F rows = states T and N. Anchors = every Survival question in state D (self-distillation, retention of day play).
// ACTION CLASS (for the critic only): in T, a walk is 'walk away' (>= 135 deg from the nearest hostile's bearing), 'walk toward' (<= 45)
// or 'walk side'; in N a walk is 'walk'; dig/place on a side -> 'dig side' / 'place side'; everything else its menu key.
// OUTCOME: health lost over the next 60 s of the body's own ticks + 20 per death (server death line) inside; censored past play end.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/mdl';
const ROWS = path.join(HOME, 'rows'); const GATE = path.join(__dirname, 'GATE.json');
const G = { THREAT: 8, NIGHT: [12500, 23500], HORIZON_MS: 60000, DEATH: 20, BETA: 2.0, MIN_ACT: 10, P_CLIP: 0.05, MIN_F: 150, MIN_EPS: 6, HEADROOM_TV: 0.05, SIGNAL: -0.3, PASSIVE: 0.10, BOOT: 2000, BOOT_SEED: 20261201 };
const TRAIN = Array.from({ length: 9 }, (_, i) => String(1201321 + i)); const DEV = Array.from({ length: 3 }, (_, i) => String(1201330 + i));
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const BEAR = { north: 0, 'north-east': 45, east: 90, 'south-east': 135, south: 180, 'south-west': 225, west: 270, 'north-west': 315 };
const DEATH = require('./mdl_score').DEATH_RE || /\]: MindBot (was |drowned|died|fell|burned|blew up|starved|suffocated|hit the ground|went up in flames|walked into|tried to swim|froze|withered|experienced kinetic)/;

/** The nearest hostile as the model was told it: { d, bearing } or null. */
function threatOf(situation) {
  const m = String(situation || '').match(/Hostile where: [a-z ]+? (\d+) blocks (?:to the ([a-z-]+)|right here)/);
  return m ? { d: Number(m[1]), bearing: m[2] || 'here' } : null;
}
function stateOf(situation, tod) {
  const th = threatOf(situation);
  if (th && th.d <= G.THREAT) return 'T';
  if (tod != null && tod >= G.NIGHT[0] && tod <= G.NIGHT[1]) return 'N';
  return 'D';
}
function classOf(key, s, situation) {
  const w = String(key).match(/^walk (north|south|east|west)$/);
  if (w) {
    if (s !== 'T') return 'walk';
    const th = threatOf(situation); if (!th || !(th.bearing in BEAR)) return 'walk side';
    const diff = Math.abs(((BEAR[w[1]] - BEAR[th.bearing]) % 360 + 540) % 360 - 180);
    return diff >= 135 ? 'walk away' : diff <= 45 ? 'walk toward' : 'walk side';
  }
  if (/^dig (ahead|behind|left|right)$/.test(key)) return 'dig side';
  if (/^place (ahead|behind|left|right)$/.test(key)) return 'place side';
  return key;
}

function deathTimes(dir, rec) {
  const sl = path.join(dir, 'server.log'); if (!fs.existsSync(sl) || !rec.playStart) return [];
  const day = rec.playStart.slice(0, 10); const off = new Date().getTimezoneOffset() * 60000; const out = [];
  for (const line of fs.readFileSync(sl, 'utf8').split('\n')) {
    const m = line.match(/^\[(\d\d):(\d\d):(\d\d)\]/); if (!m || !DEATH.test(line)) continue;
    let ts = Date.parse(`${day}T${m[1]}:${m[2]}:${m[3]}Z`) + off; { const ps = Date.parse(rec.playStart); while (ts < ps - 12 * 3600000) ts += 86400000; while (ts > ps + 12 * 3600000) ts -= 86400000; } /* amendment 1: nearest day to playStart (UTC-midnight rollover) */ out.push(ts);
  }
  return out;
}

function episodeRows(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= (rec.playEnd || '9');
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = new Map(files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival' && inWin(q.ts)).map((q) => [q.ts, q]));
  const deaths = deathTimes(dir, rec); const end = Date.parse(rec.playEnd);
  const rows = []; const anchors = []; let missingQ = 0;
  const qrec = (q) => ({ job: q.job, situation: q.situation, memories: q.memories, keys: q.keys, acts: q.acts, probs: q.probs });
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const p = a.prov || {};
    if (a.learned !== 'survival' || p.cat !== 'model_sample' || p.fresh !== true) continue;
    const q = qs.get(p.q); if (!q) { missingQ += 1; continue; }
    const s = stateOf(q.situation, t.tod); if (s === 'D') continue;
    const t0 = Date.parse(t.ts); if (t0 + G.HORIZON_MS > end) continue; // censored
    let harm = 0;
    for (let j = i + 1; j < ticks.length && Date.parse(ticks[j].ts) <= t0 + G.HORIZON_MS; j++) { const d = (ticks[j - 1].health ?? 20) - (ticks[j].health ?? 20); if (d > 0 && d < 20) harm += d; }
    const died = deaths.some((d) => d > t0 && d <= t0 + G.HORIZON_MS);
    rows.push({ id: `${rec.seed}-${t.ts}`, ep: rec.seed, ts: t.ts, tod: t.tod, s, key: p.key, cls: classOf(p.key, s, q.situation), p0: q.probs, harm: harm + (died ? G.DEATH : 0), died, q: qrec(q) });
  }
  let k = 0;
  for (const q of [...qs.values()].sort((a, b) => (a.ts < b.ts ? -1 : 1))) { while (k + 1 < ticks.length && ticks[k + 1].ts <= q.ts) k += 1; const tod = ticks[k] ? ticks[k].tod : null; if (stateOf(q.situation, tod) === 'D') anchors.push({ id: `${rec.seed}-${q.ts}`, ep: rec.seed, tod, q: qrec(q) }); }
  return { seed: rec.seed, status: rec.status, rows, anchors, missingQ };
}

const clipP = (p) => Math.min(1 - G.P_CLIP, Math.max(G.P_CLIP, p || 0));
/** Own-outcome critic: self-normalised IPW mean 60-s harm per (class, state); cells with < MIN_ACT chosen rows -> that state's mean.
 *  The propensity of a class-level choice is the logged probability of the exact key chosen. */
function critic(rows) {
  const cell = {}; const st = {};
  for (const r of rows) { const w = 1 / clipP(r.p0[r.key]); const c = (cell[`${r.s}|${r.cls}`] = cell[`${r.s}|${r.cls}`] || { n: 0, num: 0, den: 0 }); c.n += 1; c.num += w * r.harm; c.den += w; const m = (st[r.s] = st[r.s] || { n: 0, sum: 0 }); m.n += 1; m.sum += r.harm; }
  const base = Object.fromEntries(Object.entries(st).map(([s, m]) => [s, m.sum / m.n]));
  const Q = {}; for (const [k, c] of Object.entries(cell)) Q[k] = c.n >= G.MIN_ACT ? c.num / c.den : base[k.split('|')[0]];
  return { Q, base, cells: Object.fromEntries(Object.entries(cell).map(([k, c]) => [k, c.n])) };
}
const qOf = (r, a, C) => { const b = C.base[r.s] ?? 0; const v = C.Q[`${r.s}|${classOf(a, r.s, r.q.situation)}`]; return v ?? b; };
function weightsOf(r, C) { return r.q.keys.map((a) => Math.exp(-qOf(r, a, C) / G.BETA)); }
function targetOf(r, C) { const w = weightsOf(r, C).map((x, i) => Math.max(1e-6, r.q.probs[r.q.keys[i]] || 0) * x); const z = w.reduce((x, y) => x + y, 0); return w.map((x) => x / z); }
const tv = (p, q) => 0.5 * p.reduce((s, x, i) => s + Math.abs(x - q[i]), 0);
function offPolicy(rows, C) {
  let num = 0; let den = 0; let on = 0;
  for (const r of rows) { const t = targetOf(r, C); const i = r.q.keys.indexOf(r.key); const w = (i >= 0 ? t[i] : 0) / clipP(r.p0[r.key]); num += w * r.harm; den += w; on += r.harm; }
  return rows.length && den ? { vT: num / den, vP: on / rows.length, diff: num / den - on / rows.length } : null;
}
function prng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function clusterBoot(rows, fn) {
  const eps = [...new Set(rows.map((r) => r.ep))]; const by = Object.fromEntries(eps.map((e) => [e, rows.filter((r) => r.ep === e)]));
  const r = prng(G.BOOT_SEED); const out = [];
  for (let b = 0; b < G.BOOT; b++) { const s = []; for (let i = 0; i < eps.length; i++) s.push(...by[eps[Math.floor(r() * eps.length)]]); const v = fn(s); if (v != null) out.push(v); }
  out.sort((x, y) => x - y); return out.length ? { lo90: out[Math.floor(0.05 * out.length)], hi90: out[Math.ceil(0.95 * out.length) - 1], n: out.length, episodes: eps.length } : null;
}
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
/** Passivity: mean (target - parent) mass on 'stay' + 'nothing' over rows. */
function passiveShift(rows, C) { return mean(rows.map((r) => { const t = targetOf(r, C); return r.q.keys.reduce((s, a, i) => s + (['stay', 'nothing'].includes(a) ? t[i] - (r.q.probs[a] || 0) : 0), 0); })); }

function gate(train, dev) {
  const out = { rule: G };
  const C = critic(train); out.critic = C;
  const eps = new Set(train.map((r) => r.ep)).size;
  const contrast = ['T', 'N'].some((s) => Object.entries(C.cells).filter(([k, n]) => k.startsWith(`${s}|`) && n >= G.MIN_ACT).length >= 2);
  out.support = { rows: train.length, byState: { T: train.filter((r) => r.s === 'T').length, N: train.filter((r) => r.s === 'N').length }, episodes: eps, contrastCell: contrast };
  out.support.pass = train.length >= G.MIN_F && eps >= G.MIN_EPS && contrast;
  out.headroom = { devRows: dev.length, meanTV: mean(dev.map((r) => tv(r.q.keys.map((a) => r.q.probs[a] || 0), targetOf(r, C)))) }; out.headroom.pass = out.headroom.meanTV != null && out.headroom.meanTV >= G.HEADROOM_TV;
  const dv = offPolicy(dev, C); const bt = dv ? clusterBoot(dev, (s) => { const x = offPolicy(s, C); return x ? x.diff : null; }) : null;
  out.signal = { dev: dv, devBoot: bt, trainInSample: offPolicy(train, C) }; out.signal.pass = !!(dv && dv.diff <= G.SIGNAL && bt && bt.hi90 < 0);
  out.passivity = { devShift: passiveShift(dev, C), trainShift: passiveShift(train, C) }; out.passivity.pass = out.passivity.devShift != null && out.passivity.devShift <= G.PASSIVE;
  out.verdict = !out.headroom.pass ? 'NOT NEEDED' : out.support.pass && out.signal.pass && out.passivity.pass ? 'GO' : 'NO-GO';
  return out;
}

function buildRows() {
  const R = path.join(HOME, 'runs', 'collect'); fs.mkdirSync(ROWS, { recursive: true });
  const rep = { built: new Date().toISOString(), episodes: [] }; const split = { train: [], dev: [] }; const anchors = { train: [], dev: [] };
  for (const d of fs.readdirSync(R).sort()) {
    if (!fs.existsSync(path.join(R, d, 'episode.json'))) continue;
    const e = episodeRows(path.join(R, d)); const s = TRAIN.includes(e.seed) ? 'train' : DEV.includes(e.seed) ? 'dev' : null;
    rep.episodes.push({ dir: d, seed: e.seed, split: s, status: e.status, rows: e.rows.length, T: e.rows.filter((r) => r.s === 'T').length, N: e.rows.filter((r) => r.s === 'N').length, anchors: e.anchors.length, missingQ: e.missingQ });
    if (!s || e.status !== 'ok') continue; // failed episodes keep their ledger entry but give no rows (declared before collection)
    split[s].push(...e.rows); anchors[s].push(...e.anchors);
  }
  const h = crypto.createHash('sha256');
  for (const s of ['train', 'dev']) { const txt = split[s].map((r) => JSON.stringify(r)).join('\n') + '\n'; fs.writeFileSync(path.join(ROWS, `${s}.jsonl`), txt); h.update(txt); const at = anchors[s].map((r) => JSON.stringify(r)).join('\n') + '\n'; fs.writeFileSync(path.join(ROWS, `anchors-${s}.jsonl`), at); h.update(at); }
  Object.assign(rep, { train: split.train.length, dev: split.dev.length, anchorsTrain: anchors.train.length, anchorsDev: anchors.dev.length, sha: h.digest('hex') });
  fs.writeFileSync(path.join(ROWS, 'rows-report.json'), JSON.stringify(rep, null, 1)); return rep;
}

module.exports = { G, threatOf, stateOf, classOf, episodeRows, critic, targetOf, weightsOf, offPolicy, clusterBoot, passiveShift, gate };
if (require.main === module) {
  const cmd = process.argv[2];
  if (cmd === 'rows') console.log(JSON.stringify(buildRows(), null, 1));
  else if (cmd === 'gate') {
    if (fs.existsSync(GATE)) { console.log(`GATE.json exists (run once): ${JSON.parse(fs.readFileSync(GATE, 'utf8')).verdict}`); process.exit(0); }
    const rd = (f) => readLines(path.join(ROWS, f)); const rep = JSON.parse(fs.readFileSync(path.join(ROWS, 'rows-report.json'), 'utf8'));
    const train = rd('train.jsonl'); const dev = rd('dev.jsonl'); const g = gate(train, dev); g.ranAt = new Date().toISOString(); g.rowsSha = rep.sha;
    for (const [f, rs] of [['train-targets.jsonl', train], ['dev-targets.jsonl', dev]]) fs.writeFileSync(path.join(ROWS, f), rs.map((r) => JSON.stringify({ id: r.id, keys: r.q.keys, target: targetOf(r, g.critic), w: weightsOf(r, g.critic) })).join('\n') + '\n');
    fs.writeFileSync(GATE, JSON.stringify(g, null, 1)); console.log(JSON.stringify({ ...g, critic: { Q: g.critic.Q, cells: g.critic.cells } }, null, 1));
  }
}
