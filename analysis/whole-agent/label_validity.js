// Label-validity audit (read-only, observational). Do the outcome labels point at acts that are
// followed by better outcomes on LATER days than the ones they were built from?
//   NODE_PATH=<main>/agent/node_modules node label_validity.js <logs dir> <out json>
// Survival (experience.js): the past-best act per situation group, built only from earlier days,
//   vs what the body did on the held-out day; outcome = experience.value() (10-min discounted).
// Gather (gatherLabels.js): its 30 s labels vs the same 10-min value and death within 2 min.
// Associations only: who acted is not randomised (except EXPLORE), so these are not causal effects.
const fs = require('fs');
const path = require('path');
const A = path.resolve(__dirname, '..', '..', 'agent', 'src', 'learn');
const X = require(path.join(A, 'experience.js'));
const G = require(path.join(A, 'gatherLabels.js'));
const logs = process.argv[2]; const outFile = process.argv[3];
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const days = fs.readdirSync(logs).map((f) => (f.match(/^ticks-(\d{4}-\d\d-\d\d)\.jsonl$/) || [])[1]).filter(Boolean).sort();
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
// Stratified difference: within each group with both arms, mean(A)-mean(B), weighted by group size.
function strat(items, arm, g) {
  const by = new Map();
  for (const it of items) { const k = g(it); if (!by.has(k)) by.set(k, { a: [], b: [] }); by.get(k)[arm(it) ? 'a' : 'b'].push(it.v); }
  let w = 0; let s = 0; let na = 0; let nb = 0; let groups = 0;
  for (const { a, b } of by.values()) if (a.length && b.length) { const n = a.length + b.length; s += n * (mean(a) - mean(b)); w += n; na += a.length; nb += b.length; groups += 1; }
  return w ? { diff: s / w, nA: na, nB: nb, groups } : null;
}
// Bootstrap by resampling whole days-and-groups blocks would be better; here: by day-hour block.
function boot(items, arm, g, B = 400) {
  const point = strat(items, arm, g); if (!point) return null;
  const blocks = new Map();
  for (const it of items) { const k = it.block; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(it); }
  const bl = [...blocks.values()];
  const ds = [];
  for (let b = 0; b < B; b++) { const s = []; for (let j = 0; j < bl.length; j++) s.push(...bl[Math.floor(rnd() * bl.length)]); const r = strat(s, arm, g); if (r) ds.push(r.diff); }
  ds.sort((x, y) => x - y);
  return { ...point, diff: +point.diff.toFixed(3), ci95: [+ds[Math.floor(0.025 * ds.length)].toFixed(3), +ds[Math.floor(0.975 * ds.length)].toFixed(3)], blocks: bl.length, note: 'block bootstrap over clock hours' };
}
const out = { generated: new Date().toISOString(), survival: {}, gather: {} };
// ---------- Survival ----------
const byDay = {};
for (const d of days) {
  const qs = read(path.join(logs, `questions-${d}.jsonl`)); if (!qs.length) continue;
  const ticks = read(path.join(logs, `ticks-${d}.jsonl`)).filter((t) => t.action);
  byDay[d] = X.episodes({ ticks, questions: qs });
}
const sdays = Object.keys(byDay).filter((d) => byDay[d].length).sort();
const held = [];
for (let k = 1; k < sdays.length; k++) {
  const past = [].concat(...sdays.slice(0, k).map((d) => byDay[d]));
  const tab = X.table(past);
  for (const e of byDay[sdays[k]]) {
    let best = null;
    for (const key of e.q.keys) { const x = X.expect(tab, e, key); if (x && (!best || x.est > best.est)) best = { key, est: x.est }; }
    if (!best) continue;
    const own = X.expect(tab, e, e.chose);
    held.push({ day: sdays[k], block: e.ts.slice(0, 13), v: e.v, followed: e.chose === best.key, rec: best.key, chose: e.chose, group: e.coarse,
      claimedGain: own ? best.est - own.est : null, died: !!(e.o && e.o.died) });
  }
}
out.survival.episodesPerDay = Object.fromEntries(sdays.map((d) => [d, byDay[d].length]));
out.survival.heldOut = held.length;
out.survival.followedVsNot_strat = boot(held, (h) => h.followed, (h) => h.group);
out.survival.followedVsNot_raw = { followed: mean(held.filter((h) => h.followed).map((h) => h.v)), not: mean(held.filter((h) => !h.followed).map((h) => h.v)), nFollowed: held.filter((h) => h.followed).length };
// Where the past said another act beats the body's by >= 1 (what becomes a "better" label): did that hold?
const strong = held.filter((h) => h.followed || (h.claimedGain != null && h.claimedGain >= 1));
out.survival.strongClaims_strat = boot(strong, (h) => h.followed, (h) => h.group);
out.survival.perDay = Object.fromEntries([...new Set(held.map((h) => h.day))].map((d) => [d, strat(held.filter((h) => h.day === d), (h) => h.followed, (h) => h.group)]));
const perRec = {};
for (const h of held) { perRec[h.rec] = perRec[h.rec] || []; perRec[h.rec].push(h); }
out.survival.byRecommendedAct = Object.fromEntries(Object.entries(perRec).map(([k, hs]) => [k, { n: hs.length, followed: hs.filter((h) => h.followed).length, strat: strat(hs, (h) => h.followed, (h) => h.group) }]));
out.survival.deathRate = { followed: mean(held.filter((h) => h.followed).map((h) => +h.died)), not: mean(held.filter((h) => !h.followed).map((h) => +h.died)) };
// ---------- Gather ----------
const gi = [];
for (const d of days) {
  const ticks = read(path.join(logs, `ticks-${d}.jsonl`)).filter((t) => t.action && t.aff && t.tod != null);
  let quiet = 0;
  for (let i = 0; i < ticks.length - 20; i++) {
    const t = ticks[i]; const sh = (t.action.shadow || {}).gather;
    if (!sh || sh.gated) continue;
    const key = G.gatherKey(t.action);
    let lab = null;
    if (key) { const o = G.outcome(ticks, i, true); lab = o === 'bad' ? 'gather-bad' : o === 'good' ? 'gather-good' : o === 'refused' ? 'gather-refused' : 'gather-unclear'; }
    else if (quiet++ % 5 === 0 && G.outcome(ticks, i, false) === 'good') lab = 'quiet-nothing';
    if (!lab) continue;
    const val = X.value(ticks, i); if (!val) continue;
    let died2 = false;
    for (let k = i + 1; k < Math.min(ticks.length, i + 80); k++) { const p = ticks[k - 1]; const c = ticks[k]; if (Date.parse(c.ts) - Date.parse(p.ts) > 30000) break; if (p.health <= 6 && c.health === 20) { died2 = true; break; } }
    gi.push({ day: d, block: t.ts.slice(0, 13), ts: t.ts, v: val.v, lab, learned: t.action.learned === 'gather', key, died2, group: X.groups(t).coarse });
  }
}
const labs = {};
for (const x of gi) { labs[x.lab] = labs[x.lab] || { n: 0, v: [], died2: 0 }; labs[x.lab].n++; labs[x.lab].v.push(x.v); labs[x.lab].died2 += x.died2; }
out.gather.byLabel = Object.fromEntries(Object.entries(labs).map(([k, s]) => [k, { n: s.n, meanValue10min: +mean(s.v).toFixed(3), death2minRate: +(s.died2 / s.n).toFixed(4) }]));
const gathers = gi.filter((x) => x.lab.startsWith('gather') && x.lab !== 'gather-refused');
out.gather.goodVsOtherGather_strat = boot(gathers, (x) => x.lab === 'gather-good', (x) => x.group);
// Not circular: "bad" is defined by harm in 30 s, so compare "good" with "unclear" (no harm, pack did not grow).
out.gather.goodVsUnclearGather_strat = boot(gi.filter((x) => x.lab === 'gather-good' || x.lab === 'gather-unclear'), (x) => x.lab === 'gather-good', (x) => x.group);
out.gather.goodGatherVsQuiet_strat = boot(gi.filter((x) => x.lab === 'gather-good' || x.lab === 'quiet-nothing'), (x) => x.lab === 'gather-good', (x) => x.group);
out.gather.learnedVsHandGather_strat = boot(gathers, (x) => x.learned, (x) => x.group);
const byPhase = {};
for (const x of gi.filter((y) => y.lab === 'gather-good')) { const ph = x.group.split('|')[0]; byPhase[ph] = byPhase[ph] || { n: 0, died2: 0, v: [] }; byPhase[ph].n++; byPhase[ph].died2 += x.died2; byPhase[ph].v.push(x.v); }
out.gather.goodLabelByPhase = Object.fromEntries(Object.entries(byPhase).map(([k, s]) => [k, { n: s.n, death2minRate: +(s.died2 / s.n).toFixed(4), meanValue10min: +mean(s.v).toFixed(3) }]));
out.gather.goodLabelThenDeathWithin2min = gi.filter((x) => x.lab === 'gather-good' && x.died2).map((x) => ({ ts: x.ts, key: x.key, learned: x.learned, group: x.group }));
fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, gather: { ...out.gather, goodLabelThenDeathWithin2min: out.gather.goodLabelThenDeathWithin2min.length } }, null, 1));
