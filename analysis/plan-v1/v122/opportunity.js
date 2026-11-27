// v1.22 task 2: opportunity baseline (CPU, development telemetry; counts only, no outcome scoring).
//   node opportunity.js <fromISO> <toISO> <out.json>
// Pre-T baseline: 2026-11-26T19:45:00Z .. 2026-11-27T16:30:00Z (the v1.15 fresh period, condition A, ends at T).
// The first post-T window is a SEPARATE run (never pooled).
// Counts per life (lives broken by deaths, logged rescues, gaps > 30 min): open sky (agent sensor) vs factual height,
// prompt sky words vs sensor (the known sky-word defect), wood carried, wood/log keys offered on Gather menus, the
// Make chain materials -> menu -> selection -> arbitration -> execution -> attribution (existing episodes() extractor).
const fs = require('fs'); const path = require('path');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const E = require(path.join(M, 'agent/src/learn/experience.js'));
const [FROM, TO, OUT] = process.argv.slice(2);
const f0 = Date.parse(FROM), f1 = Date.parse(TO);
const jl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const days = []; for (let t = f0 - 86400e3; t <= f1 + 86400e3; t += 86400e3) days.push(new Date(t).toISOString().slice(0, 10));
const inW = (x) => { const t = Date.parse(x.ts); return t >= f0 && t < f1; };
const ticks = [...new Set(days)].flatMap((d) => jl(`${M}/logs/ticks-${d}.jsonl`)).filter((t) => t.pos && inW(t)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
const questions = [...new Set(days)].flatMap((d) => jl(`${M}/logs/questions-${d}.jsonl`)).filter(inW);
const deaths = [...new Set(days)].flatMap((d) => jl(`${M}/logs/deaths-${d}.jsonl`)).map((d) => Date.parse(d.ts)).filter((t) => t >= f0 && t < f1);
const rescues = [];
for (const f of fs.readdirSync(`${M}/logs`).filter((x) => /^rescue-.*\.log$/.test(x))) for (const l of fs.readFileSync(`${M}/logs/${f}`, 'utf8').split('\n')) { const m = l.match(/^(\d{4}-\d\d-\d\dT[\d:.]+Z)\s+(?:>\s*tp\s+MindBot|.*Teleported MindBot)/); if (m && Date.parse(m[1]) >= f0 && Date.parse(m[1]) < f1) rescues.push(Date.parse(m[1])); }
const breaks = [...deaths, ...rescues].sort((a, b) => a - b);
// lives
let life = 0; let bi = 0; const lifeOf = [];
for (let i = 0; i < ticks.length; i++) {
  const t = Date.parse(ticks[i].ts);
  if (i > 0) { const p = Date.parse(ticks[i - 1].ts); let br = t - p > 30 * 60e3; while (bi < breaks.length && breaks[bi] <= t) { if (breaks[bi] > p) br = true; bi++; } if (br) life++; }
  lifeOf.push(life);
}
const qByTs = new Map(questions.map((q) => [q.ts, q]));
const per = {};
const L = (k) => (per[k] = per[k] || { ticks: 0, min: 0, skySensor: 0, yGe62: 0, yLt40: 0, woodCarried: 0, tableCarried: 0, sources: {}, learned: {},
  gatherQ: 0, gatherWoodKeyOffered: 0, makeQ: 0, makeFeasible: 0, makeModelPick: 0, makeArbWin: 0, makeExecOk: 0, makeExecFail: 0, promptSkyOpen: 0, promptSkyOpenSensorClosed: 0, promptSkyChecked: 0 });
for (let i = 0; i < ticks.length; i++) {
  const t = ticks[i]; const s = L(lifeOf[i]);
  s.ticks++; if (i > 0 && lifeOf[i - 1] === lifeOf[i]) { const dt = Date.parse(t.ts) - Date.parse(ticks[i - 1].ts); if (dt <= 30e3) s.min += dt / 60e3; }
  if (t.aff && t.aff.sky) s.skySensor++;
  if (t.pos.y >= 62) s.yGe62++; if (t.pos.y < 40) s.yLt40++;
  if (/_log|_stem|_planks/.test(t.inv || '')) s.woodCarried++; if (/crafting_table/.test(t.inv || '')) s.tableCarried++;
  const a = t.action || {}; s.sources[a.source || 'none'] = (s.sources[a.source || 'none'] || 0) + 1; if (a.learned) s.learned[a.learned] = (s.learned[a.learned] || 0) + 1;
  if (a.learned === 'make' || a.source === 'layer:make') { s.makeArbWin++; if (t.result && t.result.ok) s.makeExecOk++; else if (t.result) s.makeExecFail++; }
  // prompt sky words vs the sensor, per question tied to this tick
  for (const lay of ['make', 'gather']) {
    const sh = a.shadow && a.shadow[lay]; const q = sh && sh.q && qByTs.get(sh.q);
    if (!q || q._seen) continue; q._seen = true;
    s.promptSkyChecked++; const open = /Open sky above/.test(q.situation || ''); if (open) s.promptSkyOpen++; if (open && !(t.aff && t.aff.sky)) s.promptSkyOpenSensorClosed++;
    if (lay === 'gather') { s.gatherQ++; if ((q.keys || []).some((k) => /log|wood|tree/.test(k))) s.gatherWoodKeyOffered++; }
    if (lay === 'make') {
      s.makeQ++; const acts = (q.keys || []).filter((k) => k !== 'nothing'); if (acts.length) s.makeFeasible++;
      const pr = q.probs || {}; const best = Object.keys(pr).sort((x, y) => pr[y] - pr[x])[0]; if (best && best !== 'nothing') s.makeModelPick++;
    }
  }
}
const stats = {};
const eps = E.episodes({ ticks, questions, layer: 'make', stats });
const sum = (k) => Object.values(per).reduce((x, s) => x + (typeof s[k] === 'number' ? s[k] : 0), 0);
const tot = {}; for (const k of Object.keys(L('_probe'))) if (typeof per._probe[k] === 'number') tot[k] = Math.round(sum(k) * 10) / 10; delete per._probe;
const funnel = [
  ['materials: ticks carrying wood', tot.woodCarried, tot.ticks],
  ['menu: Make questions with a non-nothing (feasible) offer', tot.makeFeasible, tot.makeQ],
  ['selection: Make model top pick is an act', tot.makeModelPick, tot.makeFeasible],
  ['arbitration: Make acted (ticks)', tot.makeArbWin, tot.ticks],
  ['execution: ok results when Make acted', tot.makeExecOk, tot.makeArbWin],
  ['attribution: Make episodes extracted (existing extractor)', eps.length, tot.makeArbWin],
];
const firstFail = funnel.find(([, n]) => !n);
const res = { window: [FROM, TO], built: new Date().toISOString(), N: { ticks: ticks.length, questions: questions.length, lives: Object.keys(per).length, deaths: deaths.length, rescues: rescues.length, minutes: tot.min },
  totals: tot, shares: { skySensor: tot.skySensor / tot.ticks, yGe62: tot.yGe62 / tot.ticks, yLt40: tot.yLt40 / tot.ticks, woodCarried: tot.woodCarried / tot.ticks, promptSkyOpenWhileSensorClosed: tot.promptSkyOpenSensorClosed / (tot.promptSkyChecked || 1) },
  makeFunnel: funnel.map(([k, n, d]) => ({ link: k, n, of: d })), firstFailedLink: firstFail ? firstFail[0] : 'none (all links non-zero)', makeExtractorStats: stats,
  makeEpisodes: eps.map((e) => ({ ts: e.ts, chose: e.chose, cls: e.o && e.o.creation && e.o.creation.cls })), perLife: per };
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ N: res.N, shares: res.shares, makeFunnel: res.makeFunnel, firstFailedLink: res.firstFailedLink, makeExtractorStats: stats, sources: Object.values(per).reduce((m, s) => { for (const [k, v] of Object.entries(s.sources)) m[k] = (m[k] || 0) + v; return m; }, {}), learned: Object.values(per).reduce((m, s) => { for (const [k, v] of Object.entries(s.learned)) m[k] = (m[k] || 0) + v; return m; }, {}), gatherWoodKeyOffered: [tot.gatherWoodKeyOffered, tot.gatherQ] }, null, 1));
