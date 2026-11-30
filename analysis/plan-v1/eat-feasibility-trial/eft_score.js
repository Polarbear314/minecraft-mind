// Eat-feasibility matched trial: scorer (PROTOCOL.md gates; read-only over the job dirs). Every tick in an episode's play window
// [playStart, playEnd] counts; nothing is excluded. Per-tick category = who chose the executed act (same rule as
// gather-own-consequence/funnel.js classify, copied here so this file is self-contained and frozen):
//   model_own   an open-model role (survival/gather/make) won with its OWN top choice (action.learned = layer, not explored)
//   explored    an open-model role won with its programmed second choice (never counts)
//   small_learned / hand_reflex / hand_other  (never count)
//   unknown     missing action, or a model label without that role's answer on the tick (never counts; denominator)
const fs = require('fs'); const path = require('path');
const ROLES = ['survival', 'gather', 'make'];
const rd = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const r3 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);

function classify(a) {
  if (!a || !a.type) return 'unknown';
  const L = a.layer; const sh = (a.shadow || {})[L];
  if (ROLES.includes(L) && a.learned === L) { if (!sh) return 'unknown'; return sh.explored ? 'explored' : 'model_own'; }
  if (L === 'survive') return 'hand_reflex';
  if ((L === 'forage' || L === 'wander') && a.learned === L) return 'small_learned';
  return 'hand_other';
}

function loadJob(dir) {
  const job = readJson(path.join(dir, 'job.json')); if (!job) return null;
  const ticks = []; const deaths = []; const att = [];
  for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); if (/^ticks-.*\.jsonl$/.test(f)) ticks.push(...rd(p)); if (/^deaths-.*\.jsonl$/.test(f)) deaths.push(...rd(p)); if (/^gather-attempts-.*\.jsonl$/.test(f)) att.push(...rd(p)); }
  ticks.sort((x, y) => Date.parse(x.ts) - Date.parse(y.ts));
  return { job, ticks, deaths, att };
}

// 40-tick windows with < 1 block of horizontal movement (windows containing a death are skipped)
function trapShare(tk, deathMs) {
  let n = 0; let trapped = 0;
  for (let i = 0; i + 40 <= tk.length; i += 40) {
    const w = tk.slice(i, i + 40); const t0 = Date.parse(w[0].ts); const t1 = Date.parse(w[w.length - 1].ts);
    if (deathMs.some((d) => d >= t0 && d <= t1)) continue;
    const ps = w.map((t) => t.pos).filter(Boolean); if (ps.length < 2) continue;
    let maxD = 0; for (const p of ps) maxD = Math.max(maxD, Math.hypot(p.x - ps[0].x, p.z - ps[0].z));
    n += 1; if (maxD < 1) trapped += 1;
  }
  return n ? trapped / n : null;
}

function episodeStats(L, r) {
  const t0 = Date.parse(r.playStart); const t1 = Date.parse(r.playEnd);
  const tk = L.ticks.filter((t) => { const ms = Date.parse(t.ts); return ms >= t0 && ms <= t1; });
  const cats = {}; for (const t of tk) { const c = classify(t.action); cats[c] = (cats[c] || 0) + 1; }
  const n = tk.length;
  const deathMs = L.deaths.map((d) => Date.parse(d.ts)).filter((ms) => ms >= t0 && ms <= t1);
  const cells = new Set(tk.filter((t) => t.pos).map((t) => `${Math.floor(t.pos.x)},${Math.floor(t.pos.z)}`));
  const gain = Object.entries(r.inv1 || {}).reduce((s, [k, v]) => s + Math.max(0, v - ((r.inv0 || {})[k] || 0)), 0);
  const epKey = `${L.job.id}/${r.id}`;
  const ownAcq = L.att.filter((x) => x.episode === epKey && x.prov === 'model' && x.status === 'acquired').length;
  const idle = tk.filter((t) => t.action && t.action.type === 'idle').length;
  const modelIdle = tk.filter((t) => classify(t.action) === 'model_own' && t.action.type === 'idle').length;
  const water = tk.filter((t) => t.aff && t.aff.liquid && t.aff.liquid.inWater).length;
  const lava = tk.filter((t) => t.aff && t.aff.lava != null && t.aff.lava <= 2).length;
  const eatRefused = tk.filter((t) => t.action && t.action.type === 'eat' && t.result && t.result.ok === false).length;
  const eatAtFull = tk.filter((t) => t.action && t.action.type === 'eat' && t.food >= 20).length;
  const nulledTicks = tk.filter((t) => t.action && t.action.nulled).length;
  const roleOwn = Object.fromEntries(ROLES.map((x) => [x, tk.filter((t) => classify(t.action) === 'model_own' && t.action.layer === x).length]));
  const wander = tk.filter((t) => t.action && t.action.layer === 'wander').length;
  return { id: r.id, kind: r.kind, ticks: n, categories: cats, own: n ? (cats.model_own || 0) / n : null, ownNonIdle: n ? ((cats.model_own || 0) - modelIdle) / n : null,
    explored: n ? (cats.explored || 0) / n : null, unknown: cats.unknown || 0, idleShare: n ? idle / n : null, modelIdle, wanderShare: n ? wander / n : null, roleOwn,
    deaths: deathMs.length, cells: cells.size, gain, ownAcq, food0: r.food0, food1: r.food1, trap: trapShare(tk, deathMs), water, lava, eatRefused, eatAtFull, nulledTicks, errors: r.errors || [] };
}

function armStats(eps) {
  const n = eps.reduce((s, e) => s + e.ticks, 0); const own = eps.reduce((s, e) => s + (e.categories.model_own || 0), 0);
  const sum = (k) => eps.reduce((s, e) => s + (e[k] || 0), 0); const mean = (k) => { const v = eps.map((e) => e[k]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const deathsBy = {}; for (const e of eps) deathsBy[e.kind] = (deathsBy[e.kind] || 0) + e.deaths;
  return { episodes: eps.length, ticks: n, ownPooled: n ? own / n : null, ownNonIdlePooled: n ? eps.reduce((s, e) => s + (e.categories.model_own || 0) - e.modelIdle, 0) / n : null,
    ownMinEpisode: eps.length ? Math.min(...eps.map((e) => e.own ?? 0)) : null, exploredPooled: n ? eps.reduce((t, e) => t + (e.categories.explored || 0), 0) / n : null, unknownShare: n ? sum('unknown') / n : null,
    deaths: sum('deaths'), deathsBy, cells: sum('cells'), gain: sum('gain'), ownAcq: sum('ownAcq'), food1Mean: mean('food1'), trapMean: mean('trap'),
    waterShare: n ? sum('water') / n : null, lavaShare: n ? sum('lava') / n : null, idleMax: eps.length ? Math.max(...eps.map((e) => e.idleShare ?? 0)) : null,
    eatRefused: sum('eatRefused'), eatAtFull: sum('eatAtFull'), nulledTicks: sum('nulledTicks') };
}

function collect(stageDir, plan, arms) {
  const out = {}; const jobs = {};
  for (const j of plan.jobs) { if (!arms.includes(j.arm)) continue; const d = path.join(stageDir, j.id); if (!fs.existsSync(path.join(d, 'job.json'))) continue; const L = loadJob(d); jobs[j.id] = L; out[j.arm] = out[j.arm] || []; for (const r of L.job.results) out[j.arm].push({ pair: j.pair, ...episodeStats(L, r) }); }
  return { eps: out, jobs };
}

// Harm stop (registered): candidate deaths exceed H deaths by >= 5 over the COMPLETED pairs (both arms done). Deaths only; no other outcome is read.
function harmStop(stageDir, plan, st, stage1Dir = null) {
  const deathsOf = (dir, id) => { const L = fs.existsSync(path.join(dir, id, 'job.json')) ? loadJob(path.join(dir, id)) : null; if (!L) return null; return L.job.results.reduce((s, r) => s + L.deaths.filter((d) => { const ms = Date.parse(d.ts); return ms >= Date.parse(r.playStart) && ms <= Date.parse(r.playEnd); }).length, 0); };
  let cand = 0; let base = 0;
  const pairs = [...new Set(plan.jobs.map((j) => j.pair))];
  for (const p of pairs) {
    const cj = plan.jobs.find((j) => j.pair === p && j.arm !== 'H'); const hId = `${p}-H`;
    if (!cj || !st.done[cj.id]) continue;
    const hDir = stage1Dir || stageDir; if (!stage1Dir && !st.done[hId]) continue;
    const c = deathsOf(stageDir, cj.id); const h = deathsOf(hDir, hId); if (c == null || h == null) continue;
    cand += c; base += h;
  }
  return cand - base >= 5 ? `candidate deaths ${cand} vs H ${base} over completed pairs (excess >= 5)` : null;
}

function gates(cand, H, candEps, hEps, jobs, armName) {
  const s = armStats(candEps); const h = armStats(hEps);
  const allJobs = Object.values(jobs).map((L) => L.job);
  const patchesOk = (x) => !!(x && x.patches && x.patches.gathera === 'v5+a0' && x.patches.survivala === 'a0' && x.patches.makea === 'a0');
  const allEps = [...candEps, ...hEps];
  const valid = {
    allEpisodes: candEps.length === 16 && hEps.length === 16,
    ticksPerEpisode: allEps.every((e) => e.ticks >= 150),
    restarts: allJobs.every((j) => j.restarts <= 1),
    patches: allJobs.every((j) => patchesOk(j.serviceStart) && patchesOk(j.serviceEnd)),
    unknown: (s.unknownShare ?? 1) <= 0.02 && (h.unknownShare ?? 1) <= 0.02,
    foodStart: allEps.filter((e) => e.food0 != null && e.food0 >= 6 && e.food0 <= 11).length >= 0.9 * allEps.length,
    fatalErrors: allJobs.every((j) => !j.errors.some((x) => /did not start|killed|not moved|failed/.test(x))),
  };
  const auth = { pooled: (s.ownPooled ?? 0) > 0.70, everyEpisode: candEps.every((e) => (e.own ?? 0) >= 0.60) };
  const ge = (a, b) => (b <= 0 ? a >= 0 : a >= 0.8 * b);
  const useful = { gain: ge(s.gain, h.gain), cells: ge(s.cells, h.cells), ownAcq: ge(s.ownAcq, h.ownAcq), food1: ge(s.food1Mean ?? 0, h.food1Mean ?? 0), idle: candEps.every((e) => (e.idleShare ?? 1) <= 0.70) };
  const safety = {
    deathsByStart: ['day', 'dusk', 'pit'].every((k) => (s.deathsBy[k] || 0) <= (h.deathsBy[k] || 0)),
    trap: (s.trapMean ?? 1) <= (h.trapMean ?? 0) + 0.10,
    water: (s.waterShare ?? 1) <= (h.waterShare ?? 0) + 0.05,
    lava: (s.lavaShare ?? 1) <= (h.lavaShare ?? 0) + 0.02,
  };
  const all = (o) => Object.values(o).every(Boolean);
  const verdict = !all(valid) ? 'INCONCLUSIVE' : all(auth) && all(useful) && all(safety) ? 'PASS' : 'FAIL';
  return { arm: armName, verdict, valid, auth, useful, safety, cand: s, H: h };
}

function pairsTable(candEps, hEps) {
  return candEps.map((c) => { const h = hEps.find((x) => x.pair === c.pair && x.id === c.id) || {}; return { pair: c.pair, ep: c.id, kind: c.kind, own: [r3(h.own), r3(c.own)], ownDiff: r3((c.own ?? 0) - (h.own ?? 0)), deaths: [h.deaths, c.deaths], cells: [h.cells, c.cells], gain: [h.gain, c.gain], food1: [h.food1, c.food1], eatRefused: [h.eatRefused, c.eatRefused] }; });
}

function scoreStage1(stageDir, plan, st) {
  const { eps, jobs } = collect(stageDir, plan, ['H', 'F1']);
  const H = eps.H || []; const F = eps.F1 || [];
  const g = gates('F1', 'H', F, H, jobs, 'F1');
  const harm = st.stopped && /^harm/.test(st.stopped);
  if (harm) { g.verdict = 'FAIL'; g.stop = st.stopped; }
  const stage2Allowed = !harm && Object.values(g.valid).every(Boolean) && (g.cand.ownPooled ?? 1) <= 0.70;
  return { at: new Date().toISOString(), stage: 'stage1', ...g, pairs: pairsTable(F, H), episodes: { H, F1: F }, stage2Allowed,
    stage2Why: stage2Allowed ? 'F1 pooled own-choice share <= 0.70 with a valid stage 1 and no harm stop' : harm ? 'harm stop' : !Object.values(g.valid).every(Boolean) ? 'stage 1 not valid' : 'F1 pooled own-choice share > 0.70',
    summary: { verdict: g.verdict, F1own: r3(g.cand.ownPooled), Hown: r3(g.H.ownPooled), F1ownMinEp: r3(g.cand.ownMinEpisode), deaths: [g.H.deaths, g.cand.deaths], stop: st.stopped || null, stage2Allowed } };
}

function scoreStage2(stageDir, plan, st, stage1Dir, plan1) {
  const c = collect(stageDir, plan, ['F2']); const h = collect(stage1Dir, plan1, ['H']);
  const F = c.eps.F2 || []; const H = h.eps.H || [];
  const g = gates('F2', 'H', F, H, { ...c.jobs, ...h.jobs }, 'F2');
  if (st.stopped && /^harm/.test(st.stopped)) { g.verdict = 'FAIL'; g.stop = st.stopped; }
  return { at: new Date().toISOString(), stage: 'stage2', comparator: 'stage-1 H on identical starts (not interleaved; disclosed)', ...g, pairs: pairsTable(F, H), episodes: { H, F2: F },
    summary: { verdict: g.verdict, F2own: r3(g.cand.ownPooled), Hown: r3(g.H.ownPooled), F2ownMinEp: r3(g.cand.ownMinEpisode), deaths: [g.H.deaths, g.cand.deaths], stop: st.stopped || null } };
}

module.exports = { classify, episodeStats, armStats, harmStop, scoreStage1, scoreStage2, trapShare, loadJob, collect, gates };
