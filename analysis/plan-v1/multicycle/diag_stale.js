// MC follow-up D1b (OFFLINE, read-only): is the critic's walk class (rows_fall.classOf over the SERVED QUESTION's situation text) the
// same ground the body saw at the tick the walk actually ran (tick aff.ground, same sensor)? A served answer can be reused/aged
// (prov.ageMs, prov.uses), and the body may have moved since the question was asked.
//   node diag_stale.js [plans...]
// Per Survival model_fresh walk tick (rows_mc.js inclusion rule): qClass = classOf(key, q.situation); tClass = groundClass(tick ground[dir]);
// harm over [tick, next tick) (rows_mc.js rule). Displacement CORRECTED 12-04: a tick's logged pos is written AFTER its act (journal), so
// a tick's DECISION position = the previous tick's logged pos. disp = |decision pos of the acting tick - decision pos of the asking tick|,
// the asking tick ~ the latest tick with ts <= q.ts (q.ts is the ANSWER time; approximate). Descriptive only.
const fs = require('fs'); const path = require('path');
const MDLS = require('../model-directed-loop/mdl_score.js');
const RF = require('../fall-retention/rows_fall.js');
const { groundClass } = require('./mc_arr_score.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const RUNS = path.join(M, 'sandbox', 'mc-arr', 'runs');
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const r1 = (x) => Math.round(x * 10) / 10;
const rows = [];
const plans = process.argv.slice(2).length ? process.argv.slice(2) : ['col1', 'col2', 'col3', 'eval1', 'eval2', 'eval3', 'confirm'];
for (const pl of plans) {
  const d = path.join(RUNS, pl);
  for (const x of fs.readdirSync(d).sort()) {
    const dir = path.join(d, x); if (!fs.existsSync(path.join(dir, 'episode.json'))) continue;
    const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
    const end = rec.death ? rec.death.ts : (rec.playEnd || '9'); const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= end;
    const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
    const all = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event).sort((a, b) => (a.ts < b.ts ? -1 : 1));
    const ticks = all.filter((t) => inWin(t.ts));
    const qs = new Map(files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival').map((q) => [q.ts, q]));
    const gt = readLines(path.join(dir, 'gt.jsonl'));
    const ev = []; for (let i = 1; i < gt.length; i++) { const dd = (gt[i].dmg || 0) - (gt[i - 1].dmg || 0); if (dd > 0) ev.push({ ms: (Date.parse(gt[i - 1].ts) + Date.parse(gt[i].ts)) / 2, hp: dd / 10 }); }
    for (let i = 0; i < ticks.length; i++) {
      const t = ticks[i]; const a = t.action || {}; const p = a.prov || {};
      if (a.learned !== 'survival' || MDLS.catOf(t) !== 'model_fresh' || a.type !== 'walk') continue;
      const q = qs.get(p.q); if (!q) continue; const nx = ticks[i + 1]; if (!nx) continue;
      const dirn = (p.key || '').replace('walk ', '');
      const qClass = RF.classOf(p.key, q.situation).replace('walk:', ''); const tClass = groundClass(t.aff && t.aff.ground && t.aff.ground[dirn]);
      const t0 = Date.parse(t.ts); const t1 = Date.parse(nx.ts); const harm = ev.filter((e) => e.ms >= t0 && e.ms < t1).reduce((s, e) => s + e.hp, 0);
      // the question's own observation: the latest tick at or before q.ts
      let qi = -1; for (let u = 0; u < all.length; u++) { if (all[u].ts <= q.ts) qi = u; else break; }
      const ai = all.indexOf(t); const qDec = qi > 0 ? all[qi - 1].pos : null; const aDec = ai > 0 ? all[ai - 1].pos : null;
      const disp = qDec && aDec ? Math.hypot(aDec.x - qDec.x, aDec.z - qDec.z) + Math.abs(aDec.y - qDec.y) : null;
      rows.push({ plan: pl, arm: rec.survival, qClass, tClass, same: qClass === tClass, ageMs: p.ageMs, uses: p.uses, disp: disp == null ? null : r1(disp), harm });
    }
  }
}
const cell = (f) => { const g = {}; for (const r of rows) { const k = f(r); const c = (g[k] = g[k] || { n: 0, hp: 0 }); c.n += 1; c.hp = r1(c.hp + r.harm); } for (const c of Object.values(g)) c.hpPerWalk = Math.round((c.hp / c.n) * 100) / 100; return g; };
const q = (arr, p) => { const x = arr.filter((v) => v != null).sort((a, b) => a - b); return x.length ? x[Math.min(x.length - 1, Math.floor(p * x.length))] : null; };
const summary = {
  plans, walks: rows.length, totalHarm: r1(rows.reduce((s, r) => s + r.harm, 0)),
  agreement: r1((100 * rows.filter((r) => r.same).length) / (rows.length || 1)),
  byQuestionClass: cell((r) => r.qClass), byTickClass: cell((r) => r.tClass),
  questionLevelByTickClass: cell((r) => (r.qClass === 'level' ? `q=level t=${r.tClass}` : 'q!=level')),
  ageMs: { p50: q(rows.map((r) => r.ageMs), 0.5), p90: q(rows.map((r) => r.ageMs), 0.9) },
  uses: cell((r) => `uses=${r.uses > 2 ? '3+' : r.uses}`),
  dispSinceQuestion: { p50: q(rows.map((r) => r.disp), 0.5), p75: q(rows.map((r) => r.disp), 0.75), p90: q(rows.map((r) => r.disp), 0.9) },
  agreementByDisp: cell((r) => (r.disp == null ? 'na' : r.disp < 0.5 ? `disp<0.5 ${r.same ? 'same' : 'diff'}` : `disp>=0.5 ${r.same ? 'same' : 'diff'}`)),
};
fs.mkdirSync(path.join(__dirname, 'diag'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'diag', 'stale-walks.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
fs.writeFileSync(path.join(__dirname, 'diag', 'stale-summary.json'), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary, null, 1));
