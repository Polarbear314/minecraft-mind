// v1.15 step 1: CPU measurement audit on EXISTING data (all of it is development evidence now, including the
// v1.14 validation that was inspected). The v1.14 files are not modified. Reads logs; writes only --out.
// node analysis/plan-v1/v115/measure_audit.js [--until ISO] [--out file]
//
// Operational definitions (declared here, disclosed in the checkpoint):
// - Window: 60 min of wall time after a try, observed ticks only; a gap > 30 s is NOT stitched (observation stops
//   there; the window is "cut"), death / logged rescue / unexplained jump > 20 blocks end it. Death and rescue are
//   outcomes (counted), not resets that erase what came before.
// - Alive observed time: sum of tick intervals <= 30 s inside the window before it ended.
// - Immobile (old, v1.14): stuckFlags (by day, alive, within 2 blocks in x/z for 5 min).
// - Stationary spell (new, any phase): consecutive observed ticks with the body inside a 3-block horizontal box
//   anchored at the spell's first tick; broken by a gap > 30 s, death, rescue or jump. Vertical movement (a shaft)
//   does not break it: digging straight down is not leaving.
// - Night shelter: spell minutes at night with the body enclosed (roof + 4 walls).
// - Sustained trap (independent guard): a stationary spell >= 15 min that contains >= 5 min of daytime (it did not
//   leave when the light came; a Minecraft day here has about 10 min of daylight) or that ends in a logged rescue.
// - Food collapse: food <= 3 at any observed tick of the window. Productive: food picked up, food eaten, horizontal
//   distance walked (sum of tick-to-tick moves <= 20 blocks).
// - Unit of uncertainty: a LIFE (ticks between deaths / rescues / gaps > 30 min). Bootstrap resamples lives.
const fs = require('fs');
const path = require('path');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const E = require(path.join(M, 'agent/src/learn/experience.js'));
const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const UNTIL = Date.parse(arg('until', new Date().toISOString()));
const OUT = arg('out', path.join(__dirname, 'measure-audit.json'));
const FROM = '2026-11-20T19:39:16Z';
const SPLIT = Date.parse('2026-11-24T00:00:00Z'); // the v1.14 split, reproduced
const DAWNFIX = Date.parse('2026-11-26T18:14:12Z');
const W60 = 3600e3; const HALF = 1200e3; const GAP = 30e3;

const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const days = fs.readdirSync(path.join(M, 'logs')).map((f) => (f.match(/^questions-(\d{4}-\d\d-\d\d)\.jsonl$/) || [])[1]).filter(Boolean).sort();
let ticks = []; let questions = [];
for (const d of days) {
  ticks = ticks.concat(readJsonl(path.join(M, 'logs', `ticks-${d}.jsonl`)).filter((t) => t.action && Date.parse(t.ts) <= UNTIL));
  questions = questions.concat(readJsonl(path.join(M, 'logs', `questions-${d}.jsonl`)).filter((q) => q.layer === 'survival' && Date.parse(q.ts) <= UNTIL));
}
ticks.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
const N = ticks.length; const T = ticks.map((t) => Date.parse(t.ts));
const stuck = E.stuckFlags(ticks);
Object.defineProperty(ticks, '_stuck', { value: stuck, enumerable: false });
const rescueT = [];
for (const f of fs.readdirSync(path.join(M, 'logs')).filter((x) => /^rescue-.*\.log$/.test(x))) {
  for (const l of fs.readFileSync(path.join(M, 'logs', f), 'utf8').split('\n')) {
    const m = l.match(/^(\d{4}-\d\d-\d\dT[\d:.]+Z)\s+(?:>\s*tp\s+MindBot|.*Teleported MindBot)/);
    if (m && Date.parse(m[1]) <= UNTIL) rescueT.push(Date.parse(m[1]));
  }
}
const rescues = [...new Set(rescueT)].sort((a, b) => a - b);
const hd = (p, q) => (p && q ? Math.hypot(p.x - q.x, p.z - q.z) : 0);
const d3 = (p, q) => (p && q ? Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) : 0);
const isDeath = (p, c) => p.health != null && c.health != null && p.health <= 6 && c.health === 20;
const phase = (c) => (c.tod == null ? (c.isDay === false ? 'night' : 'day') : c.tod < 11500 || c.tod >= 23000 ? 'day' : c.tod < 13000 ? 'dusk' : 'night');
const enclosed = (c) => !!(c.aff && (c.aff.enclosed || (c.aff.roof && c.aff.walls === 4)));

// Per tick: break reasons, life id, rescue between ticks, stationary spell start.
const brk = new Array(N).fill(null); const life = new Int32Array(N); let L = 0; let ri = 0;
for (let k = 1; k < N; k++) {
  const p = ticks[k - 1]; const c = ticks[k]; const dt = T[k] - T[k - 1];
  while (ri < rescues.length && rescues[ri] <= T[k - 1]) ri++;
  if (ri < rescues.length && rescues[ri] <= T[k]) brk[k] = 'rescued';
  else if (isDeath(p, c)) brk[k] = 'died';
  else if (dt > GAP) brk[k] = 'gap';
  else if (d3(p.pos, c.pos) > 20) brk[k] = 'jump';
  if (brk[k] === 'rescued' || brk[k] === 'died' || dt > 30 * 60e3) L += 1;
  life[k] = L;
}
const spellStart = new Int32Array(N); const dayMs = new Float64Array(N); // cumulative observed daytime
for (let k = 0; k < N; k++) {
  const c = ticks[k]; const dt = k ? T[k] - T[k - 1] : 0;
  dayMs[k] = (k ? dayMs[k - 1] : 0) + (k && !brk[k] && phase(c) === 'day' ? dt : 0);
  if (k === 0 || brk[k] || !c.pos || !ticks[spellStart[k - 1]].pos || hd(ticks[spellStart[k - 1]].pos, c.pos) > 3) spellStart[k] = k; else spellStart[k] = spellStart[k - 1];
}

function measure(i) {
  const t0 = T[i]; let v = 0; let obs = 0; let stuckMs = 0; let end = 'complete'; let foodCollapse = false;
  let picked = 0; let ate = 0; let walked = 0; let longest = 0; let nightShelterMs = 0; let trap = false;
  let k = i + 1;
  for (; k < N && T[k] <= t0 + W60; k++) {
    const p = ticks[k - 1]; const c = ticks[k]; const dt = T[k] - T[k - 1];
    if (brk[k]) {
      if (brk[k] === 'rescued') { v -= 10 * Math.pow(0.5, (T[k] - t0) / HALF); trap = true; } // a logged rescue = the watcher found it unable to leave
      if (brk[k] === 'died') v -= 10 * Math.pow(0.5, (T[k] - t0) / HALF);
      end = brk[k]; break;
    }
    obs += dt; const w = Math.pow(0.5, (T[k] - t0) / HALF);
    if (c.health != null && p.health != null && c.health < p.health) v -= (p.health - c.health) * w;
    if (p.food != null && c.food != null && c.food > p.food) { v += 0.5 * (c.food - p.food) * w; ate += c.food - p.food; }
    if (p.foodCarried != null && c.foodCarried != null && c.foodCarried > p.foodCarried) { const g = Math.min(8, c.foodCarried - p.foodCarried); v += 0.25 * g * w; picked += g; }
    if (phase(c) === 'night') v += (enclosed(c) ? 0.025 : -0.025) * w;
    if (c.food != null && c.food <= 3) { v -= 0.025 * w; foodCollapse = true; }
    if (stuck[k]) { v -= 0.025 * w; stuckMs += dt; }
    walked += hd(p.pos, c.pos);
    const s0 = Math.max(spellStart[k], i); const len = T[k] - T[s0];
    if (len > longest) longest = len;
    if (s0 !== k && phase(c) === 'night' && enclosed(c)) nightShelterMs += dt;
    if (len >= 15 * 60e3 && dayMs[k] - dayMs[s0] >= 5 * 60e3) trap = true;
  }
  if (k >= N && end === 'complete' && T[N - 1] < t0 + W60) end = 'logend';
  const hard = end === 'died' || end === 'rescued';
  const usable = hard || obs >= 50 * 60e3; // the v1.14 completeness rule (kept for comparability)
  return { v: usable ? Math.round(v * 100) / 100 : null, end, hard, died: end === 'died', rescued: end === 'rescued', obsMin: obs / 60e3,
    stuckMin: stuckMs / 60e3, stuckFrac: obs > 0 ? stuckMs / obs : null, longestMin: longest / 60e3, trap, nightShelterMin: nightShelterMs / 60e3,
    foodCollapse, picked, ate, walked };
}

let eps = E.episodes({ ticks, questions, layer: 'survival' }).filter((e) => e.ts >= FROM);
for (const e of eps) { e.L = measure(e.i); e.life = life[e.i]; e.t = T[e.i]; }
const usable = eps.filter((e) => e.L.v != null);

// Recommendations as in v1.14 (dual labeller, development tables), reproduced.
function labelAll(list) {
  const tabS = E.table(list); const tabL = E.table(list.map((e) => ({ ...e, v: e.L.v })));
  const out = []; const q1 = { n: 0 }; const q2 = { n: 0 };
  for (const e of list) {
    const s = E.label(e, tabS, q1, 'positive'); const l = E.label({ ...e, v: e.L.v }, tabL, q2, 'positive');
    if (s && l && s.label === l.label) out.push({ e, lab: l, tab: tabL });
  }
  return out;
}
function recs(rows) {
  const m = new Map();
  for (const { e, lab, tab } of rows) {
    if (lab.kind !== 'better') continue;
    const x = E.expect(tab, e, lab.label); const lvl = x && x.where === 'like moments' ? 'fine' : 'coarse';
    const g = lvl === 'fine' ? e.fine : e.coarse; m.set(`${lvl}|${g}|${e.chose}|${lab.label}`, { lvl, g, A: e.chose, B: lab.label });
  }
  return [...m.values()];
}
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const METRICS = { v60: (e) => e.L.v, hard: (e) => +e.L.hard, died: (e) => +e.L.died, rescued: (e) => +e.L.rescued, obsMin: (e) => e.L.obsMin,
  stuckMin: (e) => e.L.stuckMin, stuckFrac: (e) => e.L.stuckFrac, longestMin: (e) => e.L.longestMin, trap: (e) => +e.L.trap,
  nightShelterMin: (e) => e.L.nightShelterMin, foodCollapse: (e) => +e.L.foodCollapse, picked: (e) => e.L.picked, ate: (e) => e.L.ate, walked: (e) => e.L.walked };
function pairs(rs, val) {
  const out = [];
  for (const r of rs) {
    const inG = (e) => (r.lvl === 'fine' ? e.fine : e.coarse) === r.g;
    const a = val.filter((e) => inG(e) && e.chose === r.A); const b = val.filter((e) => inG(e) && e.chose === r.B);
    if (a.length < 5 || b.length < 5) continue;
    const lives = new Set([...a, ...b].map((e) => e.life));
    out.push({ ...r, a, b, nA: a.length, nB: b.length, livesA: new Set(a.map((e) => e.life)).size, livesB: new Set(b.map((e) => e.life)).size, lives: lives.size });
  }
  return out;
}
// Pooled B-minus-A per metric (weight min(nA,nB) as in v1.14) with a LIFE-cluster bootstrap (2000, seed 0).
function pooled(ps, nb = 2000) {
  const allLives = [...new Set(ps.flatMap((p) => [...p.a, ...p.b].map((e) => e.life)))];
  const stat = (wt) => {
    const res = {};
    for (const [name, f] of Object.entries(METRICS)) {
      let W = 0; let S = 0; let SA = 0; let SB = 0;
      for (const p of ps) {
        let wa = 0; let sa = 0; let wb = 0; let sb = 0;
        for (const e of p.a) { const x = f(e); const m = wt(e.life); if (x != null && m) { wa += m; sa += m * x; } }
        for (const e of p.b) { const x = f(e); const m = wt(e.life); if (x != null && m) { wb += m; sb += m * x; } }
        if (!wa || !wb) continue;
        const w = Math.min(p.nA, p.nB); W += w; S += w * (sb / wb - sa / wa); SA += w * sa / wa; SB += w * sb / wb;
      }
      res[name] = W ? { A: SA / W, B: SB / W, d: S / W } : null;
    }
    return res;
  };
  const point = stat(() => 1);
  let seed = 0; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const draws = Object.fromEntries(Object.keys(METRICS).map((k) => [k, []]));
  for (let b = 0; b < nb; b++) {
    const cnt = new Map(); for (let j = 0; j < allLives.length; j++) { const l = allLives[Math.floor(rnd() * allLives.length)]; cnt.set(l, (cnt.get(l) || 0) + 1); }
    const s = stat((l) => cnt.get(l) || 0);
    for (const k of Object.keys(METRICS)) if (s[k]) draws[k].push(s[k].d);
  }
  const ci = {};
  for (const k of Object.keys(METRICS)) { const a = draws[k].sort((x, y) => x - y); ci[k] = a.length ? [a[Math.floor(0.025 * a.length)], a[Math.floor(0.975 * a.length) - 1]] : null; }
  return { lives: allLives.length, point, ci };
}
const r2 = (x) => (x == null ? null : Math.round(x * 1000) / 1000);
const summarize = (ps) => ps.map((p) => ({ pair: `${p.lvl} ${p.g} | ${p.A} -> ${p.B}`, nA: p.nA, nB: p.nB, lives: p.lives,
  ...Object.fromEntries(['v60', 'hard', 'stuckMin', 'stuckFrac', 'longestMin', 'trap', 'nightShelterMin', 'foodCollapse', 'picked', 'walked'].map((k) => [k, [r2(mean(p.a.map(METRICS[k]).filter((x) => x != null))), r2(mean(p.b.map(METRICS[k]).filter((x) => x != null)))]])) }));

const dev = usable.filter((e) => e.t < SPLIT); const later = usable.filter((e) => e.t >= SPLIT);
const rs = recs(labelAll(dev));
const ps = pairs(rs, later);
const legacy = later.filter((e) => e.t < DAWNFIX); const post = later.filter((e) => e.t >= DAWNFIX);
const psRescueFree = pairs(rs, later.filter((e) => !e.L.rescued));
const ends = {}; for (const e of eps) ends[e.L.end] = (ends[e.L.end] || 0) + 1;
const report = {
  ranAt: new Date().toISOString(), until: new Date(UNTIL).toISOString(), tries: eps.length, usable: usable.length, ends,
  lives: new Set(eps.map((e) => e.life)).size, rescues: rescues.length, days: [...new Set(eps.map((e) => e.ts.slice(0, 10)))],
  reproduceV114: { recs: rs.length, eligiblePairs: ps.length, tries: ps.reduce((s, p) => s + p.nA + p.nB, 0) },
  pooled: pooled(ps), pairs: summarize(ps),
  sensitivityNoRescueTries: { eligiblePairs: psRescueFree.length, pooled: pooled(psRescueFree, 500).point },
  postDawnFix: { tries: post.length, eligiblePairs: pairs(rs, post).length }, legacyLater: { tries: legacy.length },
  overall: Object.fromEntries(['trap', 'hard', 'foodCollapse'].map((k) => [k, r2(mean(usable.map(METRICS[k])))])),
  trapByAct: Object.fromEntries([...new Set(usable.map((e) => e.chose))].map((a) => { const x = usable.filter((e) => e.chose === a); return [a, { n: x.length, trap: r2(mean(x.map(METRICS.trap))), hard: r2(mean(x.map(METRICS.hard))), stuckFrac: r2(mean(x.map(METRICS.stuckFrac).filter((y) => y != null))) }]; })),
};
fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ...report, pairs: undefined, trapByAct: undefined }, null, 1));
// --dump <file>: one line per try (ts, chose, groups, menu keys, measured window, life) for dev_check / validation.
if (arg('dump')) {
  fs.mkdirSync(path.dirname(arg('dump')), { recursive: true });
  fs.writeFileSync(arg('dump'), eps.map((e) => JSON.stringify({ ts: e.ts, t: e.t, chose: e.chose, fine: e.fine, coarse: e.coarse, keys: e.q.keys, life: e.life, L: e.L })).join('\n') + '\n');
}
