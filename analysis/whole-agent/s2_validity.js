// V2: validity of Survival signal S2 (pre-declared 07:15 UTC 11-24, docs/whole-agent-mission-progress.md).
//   NODE_PATH=<main>/agent/node_modules node s2_validity.js <logs dir> <out json> [--rows <dir>]
// S2: an act is recommended only when its one-sided 90 % lower bound of advantage (Welch) over the body's act is > 0
// in the finest group where both have >= 5 tries (the largest such bound wins); the body's own act is "confirmed" only
// if it beats every other act with >= 5 tries that way. Otherwise no label (abstain). Same episodes, groups and value
// as experience.js. Table from days before the fresh window; fresh = ticks after FRESH (days >= 307, never used).
// --rows <dir>: also write S2 training rows (all days, table from every episode: the label rule as it would be used).
const fs = require('fs');
const path = require('path');
const A = path.resolve(__dirname, '..', '..', 'agent', 'src', 'learn');
const X = require(path.join(A, 'experience.js'));
const logs = process.argv[2]; const outFile = process.argv[3];
const ROWS = process.argv.includes('--rows') ? process.argv[process.argv.indexOf('--rows') + 1] : null;
// --fresh <iso>: the window start (V2 pilot 2026-11-23T23:43; V2-confirm 2026-11-24T07:45, pre-declared 07:16 UTC).
const FRESH = process.argv.includes('--fresh') ? process.argv[process.argv.indexOf('--fresh') + 1] : '2026-11-23T23:43';
const MIN = 5; const Z = 1.2816;
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const vari = (a) => { const m = mean(a); return a.length > 1 ? a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) : 0; };
let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

function tableOf(eps) {
  const t = new Map();
  for (const e of eps) for (const g of [`F:${e.fine}`, `C:${e.coarse}`]) {
    if (!t.has(g)) t.set(g, new Map());
    const G = t.get(g); if (!G.has(e.chose)) G.set(e.chose, []); G.get(e.chose).push(e.v);
  }
  // summarise
  const s = new Map();
  for (const [g, acts] of t) { const m = new Map(); for (const [k, vs] of acts) m.set(k, { n: vs.length, mean: mean(vs), var: vari(vs) }); s.set(g, m); }
  return s;
}
const lb = (a, b) => (a.mean - b.mean) - Z * Math.sqrt(a.var / a.n + b.var / b.n);
/** S2 recommendation for episode e from table tab: { rec, lb, where } or null. */
function recommend(tab, e) {
  let best = null;
  for (const k of e.q.keys) {
    if (k === e.chose) continue;
    for (const g of [`F:${e.fine}`, `C:${e.coarse}`]) {
      const G = tab.get(g); const a = G && G.get(k); const b = G && G.get(e.chose);
      if (a && b && a.n >= MIN && b.n >= MIN) { const l = lb(a, b); if (l > 0 && (!best || l > best.lb)) best = { rec: k, lb: l, where: g }; break; }
    }
  }
  if (best) return best;
  // confirmed: the body's act beats every other act with >= MIN tries, in the finest group where it has >= MIN
  for (const g of [`F:${e.fine}`, `C:${e.coarse}`]) {
    const G = tab.get(g); const b = G && G.get(e.chose);
    if (!b || b.n < MIN) continue;
    const others = e.q.keys.filter((k) => k !== e.chose).map((k) => G.get(k)).filter((a) => a && a.n >= MIN);
    if (!others.length) return null;
    const ls = others.map((a) => lb(b, a));
    return ls.every((l) => l > 0) ? { rec: e.chose, lb: Math.min(...ls), where: g } : null;
  }
  return null;
}
function strat(items, arm, g) {
  const by = new Map();
  for (const it of items) { const k = g(it); if (!by.has(k)) by.set(k, { a: [], b: [] }); by.get(k)[arm(it) ? 'a' : 'b'].push(it.v); }
  let w = 0; let s = 0; let na = 0; let nb = 0; let groups = 0;
  for (const { a, b } of by.values()) if (a.length && b.length) { const n = a.length + b.length; s += n * (mean(a) - mean(b)); w += n; na += a.length; nb += b.length; groups += 1; }
  return w ? { diff: s / w, nA: na, nB: nb, groups } : null;
}
function boot(items, arm, g, B = 1000) {
  const point = strat(items, arm, g); if (!point) return null;
  const blocks = new Map();
  for (const it of items) { if (!blocks.has(it.block)) blocks.set(it.block, []); blocks.get(it.block).push(it); }
  const bl = [...blocks.values()]; const ds = [];
  for (let b = 0; b < B; b++) { const s = []; for (let j = 0; j < bl.length; j++) s.push(...bl[Math.floor(rnd() * bl.length)]); const r = strat(s, arm, g); if (r) ds.push(r.diff); }
  ds.sort((x, y) => x - y);
  return { ...point, diff: +point.diff.toFixed(3), ci95: [+ds[Math.floor(0.025 * ds.length)].toFixed(3), +ds[Math.floor(0.975 * ds.length)].toFixed(3)], blocks: bl.length };
}

const days = fs.readdirSync(logs).map((f) => (f.match(/^ticks-(\d{4}-\d\d-\d\d)\.jsonl$/) || [])[1]).filter(Boolean).sort();
let eps = [];
for (const d of days) {
  const qs = read(path.join(logs, `questions-${d}.jsonl`)); if (!qs.length) continue;
  const ticks = read(path.join(logs, `ticks-${d}.jsonl`)).filter((t) => t.action);
  eps = eps.concat(X.episodes({ ticks, questions: qs }));
}
const past = eps.filter((e) => e.ts < FRESH); const fresh = eps.filter((e) => e.ts >= FRESH);
const out = { generated: new Date().toISOString(), rule: 'S2', fresh: FRESH, episodes: { past: past.length, fresh: fresh.length } };
const evalOn = (target, tab) => target.map((e) => { const r = recommend(tab, e); return r && { block: e.ts.slice(0, 13), v: e.v, followed: r.rec === e.chose, rec: r.rec, group: e.coarse }; }).filter(Boolean);
// primary: fresh window, table from every earlier episode
const prim = evalOn(fresh, tableOf(past));
const p = boot(prim, (h) => h.followed, (h) => h.group);
out.primary = { recommended: prim.length, followed: prim.filter((h) => h.followed).length, result: p,
  enough: prim.length >= 100 && p && p.nA >= 30 && p.nB >= 30, pass: !!(p && prim.length >= 100 && p.nA >= 30 && p.nB >= 30 && p.ci95[0] > 0) };
const per = {}; for (const h of prim) (per[h.rec] = per[h.rec] || []).push(h);
out.primaryByAct = Object.fromEntries(Object.entries(per).map(([k, hs]) => [k, { n: hs.length, followed: hs.filter((h) => h.followed).length, strat: strat(hs, (h) => h.followed, (h) => h.group) }]));
// secondary: rolling old held days (already looked at by the 23:42 audit)
const byDay = {}; for (const e of past) (byDay[e.ts.slice(0, 10)] = byDay[e.ts.slice(0, 10)] || []).push(e);
const sd = Object.keys(byDay).sort(); let sec = [];
for (let k = 1; k < sd.length; k++) sec = sec.concat(evalOn(byDay[sd[k]], tableOf([].concat(...sd.slice(0, k).map((d) => byDay[d])))));
out.secondaryRollingOld = { recommended: sec.length, result: boot(sec, (h) => h.followed, (h) => h.group) };
if (ROWS) {
  // training rows: table from the episodes before FRESH only (held days stay unseen by the labels' table too)
  const tab = tableOf(past); const rows = [];
  for (const e of past) { const r = recommend(tab, e); if (!r) continue; const q = e.q;
    rows.push({ id: e.id, ts: e.ts, day: e.ts.slice(0, 10), job: q.job, situation: q.situation, memories: q.memories || [], keys: q.keys, acts: q.acts,
      label: r.rec, why: `S2: "${r.rec}" beat the alternative by >= ${r.lb.toFixed(2)} (90% lower bound, ${r.where})`, chose: e.chose, outcome: e.v, group: e.coarse, kind: 'S2', source: 'experience-s2' }); }
  fs.mkdirSync(ROWS, { recursive: true });
  fs.writeFileSync(path.join(ROWS, 'survival-rows-s2.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  out.rows = { n: rows.length, labels: rows.reduce((m, r) => { m[r.label] = (m[r.label] || 0) + 1; return m; }, {}) };
}
fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
