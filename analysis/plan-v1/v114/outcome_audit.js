// v1.14 (2): Survival outcome-validity audit, exactly as frozen in OUTCOME-RULE.md (read that first).
// node analysis/plan-v1/v114/outcome_audit.js [--out analysis/plan-v1/v114/outcome-audit.json]
// CPU only; reads logs; writes only --out (and, with --rows <dir>, the dual rows there, gitignored).
const fs = require('fs');
const path = require('path');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const E = require(path.join(M, 'agent/src/learn/experience.js'));
const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const OUT = arg('out', path.join(__dirname, 'outcome-audit.json'));
const ROWS = arg('rows', null);
const DEVONLY = process.argv.includes('--dev-only'); // plumbing check: never touches the validation tries
const FROM = '2026-11-20T19:39:16Z'; // experiment village-75-night10
const SPLIT = Date.parse('2026-11-24T00:00:00Z');
const SWITCH = Date.parse('2026-11-25T08:17:00Z');
const W60 = 3600e3; const HALF = 1200e3; const BRIDGE = 180e3; const GAP = 30e3; const NEED = 50 * 60e3;
const PASSIVE = new Set(['nothing', 'stay']);

const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const days = fs.readdirSync(path.join(M, 'logs')).map((f) => (f.match(/^questions-(\d{4}-\d\d-\d\d)\.jsonl$/) || [])[1]).filter(Boolean).sort();
let ticks = []; let questions = []; const dayStart = new Set();
for (const d of days) {
  const ts = readJsonl(path.join(M, 'logs', `ticks-${d}.jsonl`)).filter((t) => t.action);
  if (ts.length) dayStart.add(ts[0].ts);
  ticks = ticks.concat(ts);
  questions = questions.concat(readJsonl(path.join(M, 'logs', `questions-${d}.jsonl`)).filter((q) => q.layer === 'survival'));
}
ticks.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
const T = ticks.map((t) => Date.parse(t.ts));
const stuck = E.stuckFlags(ticks);
Object.defineProperty(ticks, '_stuck', { value: stuck, enumerable: false });

// Rescues: teleport lines in the rescue logs.
const rescues = [];
for (const f of fs.readdirSync(path.join(M, 'logs')).filter((x) => /^rescue-.*\.log$/.test(x))) {
  for (const l of fs.readFileSync(path.join(M, 'logs', f), 'utf8').split('\n')) {
    const m = l.match(/^(\d{4}-\d\d-\d\dT[\d:.]+Z)\s+(?:>\s*tp\s+MindBot|.*Teleported MindBot)/);
    if (m) rescues.push(Date.parse(m[1]));
  }
}
const rescueT = [...new Set(rescues)].sort((a, b) => a - b);
const dist = (p, q) => (p && q ? Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) : 0);
const isDeath = (p, c) => p.health != null && c.health != null && p.health <= 6 && c.health === 20;

/** V60 per OUTCOME-RULE.md: { v, end: died|rescued|complete|gap|logend|jump, observedMs, stuckMin, hard } or { v: null, ... } */
function v60(i) {
  const t0 = T[i]; let v = 0; let observed = 0; let stuckMs = 0; let end = null;
  const resc = rescueT.find((r) => r > t0 && r <= t0 + W60);
  let k = i + 1;
  for (; k < ticks.length && T[k] <= t0 + W60; k++) {
    const p = ticks[k - 1]; const c = ticks[k]; const dt = T[k] - T[k - 1];
    if (resc != null && T[k] >= resc) { v -= 10 * Math.pow(0.5, (resc - t0) / HALF); end = 'rescued'; break; }
    if (isDeath(p, c)) { v -= 10 * Math.pow(0.5, (T[k] - t0) / HALF); end = 'died'; break; }
    if (dt > GAP) { if (dt > BRIDGE || dist(p.pos, c.pos) > 3) { end = 'gap'; break; } } else observed += dt;
    if (dist(p.pos, c.pos) > 20) { end = 'jump'; break; }
    const w = Math.pow(0.5, (T[k] - t0) / HALF);
    if (c.health != null && p.health != null && c.health < p.health) v -= (p.health - c.health) * w;
    if (p.food != null && c.food != null && c.food > p.food) v += 0.5 * (c.food - p.food) * w;
    if (p.foodCarried != null && c.foodCarried != null && c.foodCarried > p.foodCarried) v += 0.25 * Math.min(8, c.foodCarried - p.foodCarried) * w;
    const ph = c.tod == null ? (c.isDay === false ? 'night' : 'day') : c.tod < 11500 || c.tod >= 23000 ? 'day' : c.tod < 13000 ? 'dusk' : 'night';
    if (ph === 'night') v += (c.aff && c.aff.enclosed ? 0.025 : -0.025) * w;
    if (c.food != null && c.food <= 3) v -= 0.025 * w;
    if (stuck[k]) { v -= 0.025 * w; if (dt <= GAP) stuckMs += dt; }
  }
  if (!end) end = k >= ticks.length && T[ticks.length - 1] < t0 + W60 ? 'logend' : 'complete';
  if ((end === 'complete' || end === 'logend' || end === 'gap' || end === 'jump') && observed < NEED) {
    return { v: null, end: end === 'complete' ? 'short-observed' : end, observedMs: observed, stuckMin: stuckMs / 60e3, hard: false };
  }
  return { v: Math.round(v * 100) / 100, end: end === 'logend' || end === 'gap' || end === 'jump' ? 'complete' : end, observedMs: observed, stuckMin: stuckMs / 60e3, hard: end === 'died' || end === 'rescued' };
}

// Tries: episodes() unchanged, over all tick files in time order.
let eps = E.episodes({ ticks, questions, layer: 'survival' }).filter((e) => e.ts >= FROM);
const ends = {}; let shortCut = 0; let dayCut = 0;
for (const e of eps) {
  e.L = v60(e.i);
  ends[e.L.end] = (ends[e.L.end] || 0) + 1;
  const sv = E.value(ticks, e.i);
  if (sv && !sv.died) { // short window cut by a gap before 400 ticks?
    for (let k = e.i + 1; k <= e.i + 400 && k < ticks.length; k++) { if (T[k] - T[k - 1] > GAP) { shortCut += 1; break; } }
  }
  for (let k = e.i + 1; k <= e.i + 400 && k < ticks.length; k++) if (dayStart.has(ticks[k].ts)) { dayCut += 1; break; }
}
const complete = eps.filter((e) => e.L.v != null);

function labelAll(list, mode) {
  const tabS = E.table(list);
  const tabL = E.table(list.map((e) => ({ ...e, v: e.L.v })));
  const out = []; const q1 = { n: 0 }; const q2 = { n: 0 };
  const tally = { agree: 0, disagree: 0, oneSided: 0, none: 0 };
  for (const e of list) {
    const s = E.label(e, tabS, q1, 'positive');
    if (mode === 'short') { if (s) out.push({ e, lab: s, tab: tabS }); continue; }
    const l = E.label({ ...e, v: e.L.v }, tabL, q2, 'positive');
    if (s && l && s.label === l.label) { tally.agree += 1; out.push({ e, lab: l, tab: tabL }); } else if (s && l) tally.disagree += 1; else if (s || l) tally.oneSided += 1; else tally.none += 1;
  }
  return { rows: out, tally };
}

function recs(rows) {
  const m = new Map();
  for (const { e, lab, tab } of rows) {
    if (lab.kind !== 'better') continue;
    const x = E.expect(tab, mode2(e), lab.label);
    const lvl = x && x.where === 'like moments' ? 'fine' : 'coarse';
    const key = `${lvl}|${lvl === 'fine' ? e.fine : e.coarse}|${e.chose}|${lab.label}`;
    m.set(key, { lvl, g: lvl === 'fine' ? e.fine : e.coarse, A: e.chose, B: lab.label, n: (m.get(key) || { n: 0 }).n + 1 });
  }
  return [...m.values()];
}
const mode2 = (e) => e;

let seed = 0; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
function validate(rs, val) {
  const pairs = [];
  for (const r of rs) {
    const inG = (e) => (r.lvl === 'fine' ? e.fine : e.coarse) === r.g;
    const a = val.filter((e) => inG(e) && e.chose === r.A); const b = val.filter((e) => inG(e) && e.chose === r.B);
    if (a.length < 5 || b.length < 5) continue;
    const va = a.map((e) => e.L.v); const vb = b.map((e) => e.L.v);
    pairs.push({ ...r, nA: a.length, nB: b.length, w: Math.min(a.length, b.length), d: mean(vb) - mean(va), va, vb,
      hA: mean(a.map((e) => +e.L.hard)), hB: mean(b.map((e) => +e.L.hard)), sA: mean(a.map((e) => e.L.stuckMin)), sB: mean(b.map((e) => e.L.stuckMin)) });
  }
  const W = pairs.reduce((s, p) => s + p.w, 0);
  const pool = (f) => (W ? pairs.reduce((s, p) => s + p.w * f(p), 0) / W : null);
  seed = 0; const boots = [];
  for (let b = 0; b < 2000 && W; b++) {
    boots.push(pool((p) => mean(p.vb.map(() => p.vb[Math.floor(rnd() * p.vb.length)])) - mean(p.va.map(() => p.va[Math.floor(rnd() * p.va.length)]))));
  }
  boots.sort((x, y) => x - y);
  const lo = boots.length ? boots[Math.floor(0.025 * boots.length)] : null;
  return {
    eligiblePairs: pairs.length, tries: pairs.reduce((s, p) => s + p.nA + p.nB, 0), d: pool((p) => p.d), dLo95: lo,
    H_A: pool((p) => p.hA), H_B: pool((p) => p.hB), S_A: pool((p) => p.sA), S_B: pool((p) => p.sB),
    shareDpos: pairs.length ? pairs.filter((p) => p.d > 0).length / pairs.length : null,
    pairs: pairs.map(({ va, vb, ...p }) => ({ ...p, d: Math.round(p.d * 100) / 100 })),
  };
}

function contradiction(rows) {
  const g = new Map();
  for (const { e, lab } of rows) { const m = g.get(e.fine) || new Map(); m.set(lab.label, (m.get(lab.label) || 0) + 1); g.set(e.fine, m); }
  let bad = 0; let n = 0;
  for (const m of g.values()) { const tot = [...m.values()].reduce((s, x) => s + x, 0); n += tot; if (Math.max(...m.values()) / tot < 0.5) bad += tot; }
  return n ? bad / n : null;
}
const passive = (rows, list) => ({ labelled: rows.length ? rows.filter((r) => PASSIVE.has(r.lab.label)).length / rows.length : null, own: list.length ? list.filter((e) => PASSIVE.has(e.chose)).length / list.length : null });
const classes = (rows) => { const c = {}; for (const r of rows) c[r.lab.label] = (c[r.lab.label] || 0) + 1; return Object.fromEntries(Object.entries(c).sort((a, b) => b[1] - a[1])); };

const dev = complete.filter((e) => Date.parse(e.ts) < SPLIT); const val = complete.filter((e) => Date.parse(e.ts) >= SPLIT);
const report = { rule: 'OUTCOME-RULE.md (frozen)', ranAt: new Date().toISOString(), rescues: rescueT.map((t) => new Date(t).toISOString()),
  tries: eps.length, complete: complete.length, ends, shortWindowCutByGap: shortCut, shortWindowCrossesDayFile: dayCut,
  beforeSwitch: eps.filter((e) => Date.parse(e.ts) < SWITCH).length, afterSwitch: eps.filter((e) => Date.parse(e.ts) >= SWITCH).length,
  withRescueIn60: eps.filter((e) => e.L.end === 'rescued').length, dev: dev.length, val: val.length, candidates: {} };
for (const mode of ['dual', 'short']) {
  const d = labelAll(dev, mode);
  const all = DEVONLY ? labelAll(dev, mode) : labelAll(complete, mode);
  const v = validate(recs(d.rows), DEVONLY ? [] : val);
  const pDev = passive(d.rows, dev); const pAll = passive(all.rows, complete);
  const checks = {
    support: v.eligiblePairs >= 8 && v.tries >= 200,
    dPositive: v.d != null && v.d > 0 && v.dLo95 > 0,
    hardNotWorse: v.H_B != null && v.H_B <= v.H_A && v.S_B <= v.S_A,
    consistency: v.shareDpos != null && v.shareDpos >= 0.6,
    notContradictory: contradiction(d.rows) <= 0.3,
    notInactivity: pDev.labelled <= pDev.own + 0.1 && pAll.labelled <= pAll.own + 0.1,
  };
  report.candidates[mode] = { devTally: d.tally, allTally: all.tally, devRows: d.rows.length, allRows: all.rows.length,
    devClasses: classes(d.rows), allClasses: classes(all.rows), betterRecs: recs(d.rows).length, validation: v,
    contradictionDev: contradiction(d.rows), passiveDev: pDev, passiveAll: pAll, checks, PASS: Object.values(checks).every(Boolean) };
  if (mode === 'dual' && ROWS) report.rowsFile = writeRows(all.rows);
}
function writeRows(rows) { fs.mkdirSync(ROWS, { recursive: true }); const f = path.join(ROWS, 'dual-rows.jsonl'); fs.writeFileSync(f, rows.map(({ e, lab }) => JSON.stringify({ id: e.id, ts: e.ts, chose: e.chose, label: lab.label, kind: lab.kind, v: e.v, v60: e.L.v })).join('\n') + '\n'); return f; }
if (!DEVONLY) fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
const c = report.candidates;
console.log(JSON.stringify({ tries: report.tries, complete: report.complete, ends, shortCut, dayCut, dev: dev.length, val: val.length,
  dual: { PASS: c.dual.PASS, checks: c.dual.checks, v: { ...c.dual.validation, pairs: undefined }, contra: c.dual.contradictionDev, passive: c.dual.passiveDev, tally: c.dual.devTally },
  short: { PASS: c.short.PASS, checks: c.short.checks, v: { ...c.short.validation, pairs: undefined } } }, null, 1));
