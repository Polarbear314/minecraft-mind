// Survival learns from its own experience (docs/design-three-layers-and-a-teacher.md,
// "Learning from what happened").
//
// Until 2026-11-20 every row Survival's weights were written from said what someone else did
// or thought: the hand-written layers (starter, 27k rows), or Opus (teacher and lessons). None
// said what came of it. Here nobody says what is right. For each moment Survival was asked
// about:
//
//   1. WHAT HAPPENED. What the body did (the hand-written act, or "nothing" when other layers
//      had it), and how life went over the next minute (two at dusk and at night), as one
//      number: dying -10, each health point lost -1, each food point gained +0.5, food picked
//      up +0.25 each (to 8), the night spent closed in +2 (in the open -2), ending starving -2.
//      These say what is good for a living thing, not which act brings it: there is no remedy
//      list here (that is learn/survivalLabels.js, the script arm).
//   2. LIKE MOMENTS. Moments are grouped by what the body could feel: day, dusk or night;
//      health; food bar; food carried; sealed, roofed or open; a hostile within 8 blocks.
//      Back-to-back moments doing the same thing in the same group are one episode (one try).
//   3. WHAT WORKED HERE. Across every day so far, the tries of each act in each group: the
//      mean of what followed, pulled towards the group's mean while there are few (3 tries of
//      weight). An episode's label is the act that did best in its group (or a coarser group
//      while the fine one has fewer than 5 tries of it) when it beat what the body did by 1;
//      else what the body did, if it went fine; else no row (nothing learned yet).
//
// The natural experiments are the body's own variety: the hand-written layers do different
// things in like moments, and it explores (EXPLORE). Rows: logs/layers/write/
// survival-rows-experience-<day>.jsonl (source "experience", relabelled each run from all
// days, as the evidence grows). Clear findings also become notes in the vault's Lessons/
// ("From Experience - ..."), so they reach the layer's question the same day.
// The scoreboard (logs/layers/scoreboard.jsonl): deaths, health lost, hungry share and nights
// closed in, per Minecraft day: whether the bot lives better, whatever any label says.
//
//   node agent/src/learn/experience.js [--logs dir] [--vault path] [--dry]
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WINDOW = 40;
const NIGHT_WINDOW = 80;
const PRIOR = 3; // tries of weight on the group's mean
const MIN_TRIES = 5; // (3 let 4 quiet daytime tries make "place above" the answer when badly hurt)
const MARGIN = 1; // how much better another act must have done (about one health point)
const NOTHING_SAMPLE = 5;
const LESSON_TRIES = 5; // a finding becomes a note with this many tries of both acts
const LESSON_MARGIN = 2;
const ACTING = ['shelter', 'forage', 'survival'];

const phase = (t) => (t.tod == null ? (t.isDay === false ? 'night' : 'day') : t.tod < 11500 || t.tod >= 23000 ? 'day' : t.tod < 13000 ? 'dusk' : 'night');
const isDark = (t) => phase(t) !== 'day';

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (_) { /* partial */ }
  }
  return out;
}

/** How life went after tick i, as one number (see the top), with the parts. null: too little after it. */
function value(ticks, i) {
  const t = ticks[i];
  const span = isDark(t) ? NIGHT_WINDOW : WINDOW;
  const after = [];
  for (let k = i + 1; k <= i + span && k < ticks.length; k++) {
    if (Date.parse(ticks[k].ts) - Date.parse(ticks[k - 1].ts) > 30000) break; // a gap: the bot was off
    after.push(ticks[k]);
  }
  if (after.length < span / 2) return null;
  let lost = 0; let died = false; let end = after[after.length - 1];
  for (let k = 0; k < after.length; k++) {
    const p = k ? after[k - 1] : t; const c = after[k];
    if (p.health != null && c.health != null) {
      if (p.health <= 6 && c.health === 20) { died = true; end = p; break; }
      if (c.health < p.health) lost += p.health - c.health;
    }
  }
  const night = after.filter((c) => phase(c) === 'night');
  const enclosed = night.length >= 10 ? night.filter((c) => c.aff && c.aff.enclosed).length / night.length : null;
  const fed = end.food != null && t.food != null ? end.food - t.food : 0;
  const picked = end.foodCarried != null && t.foodCarried != null ? Math.min(8, Math.max(0, end.foodCarried - t.foodCarried)) : 0;
  const v = (died ? -10 : 0) - lost + 0.5 * Math.max(0, fed) + 0.25 * picked + (enclosed == null ? 0 : 4 * (enclosed - 0.5)) - (end.food != null && end.food <= 3 ? 2 : 0);
  return { v: Math.round(v * 100) / 100, died, lost, fed, picked, enclosed };
}

/** What the body could feel at tick t: the fine group, and a coarser one. */
function groups(t) {
  const health = t.health == null ? '?' : t.health <= 6 ? 'low' : t.health <= 14 ? 'hurt' : 'well';
  const food = t.food == null ? '?' : t.food <= 6 ? 'hungry' : t.food <= 14 ? 'peckish' : 'fed';
  const carry = t.foodCarried > 0 ? 'food' : 'nofood';
  const a = t.aff || {};
  const shelter = a.enclosed ? 'sealed' : a.roof ? 'roofed' : 'open';
  const foe = (t.hostiles || []).some((h) => h.d != null && h.d <= 8) ? 'foe' : 'calm';
  const coarse = [phase(t), food, shelter, carry].join('|');
  return { fine: [coarse, health, foe].join('|'), coarse };
}

const WORDS = {
  day: 'by day', dusk: 'at dusk', night: 'at night', hungry: 'hungry', peckish: 'a little hungry', fed: 'fed',
  sealed: 'closed in on every side', roofed: 'under a roof but open at the sides', open: 'out in the open',
  food: 'carrying food', nofood: 'carrying no food', low: 'badly hurt', hurt: 'hurt', well: 'healthy', foe: 'a hostile near', calm: 'nothing hostile near',
};
const words = (g) => g.split('|').map((x) => WORDS[x] || x).join(', ');

/**
 * episodes({ ticks, questions }) -> one per try: back-to-back Survival questions where the body
 * did the same act in the same fine group. { id, ts, q, first question, chose, fine, coarse, v, i }.
 */
function episodes({ ticks, questions }) {
  const { keyOf } = require('../brain/layers');
  const byQ = new Map(questions.filter((q) => q.layer === 'survival').map((q) => [q.ts, q]));
  const seen = new Set();
  const out = [];
  let cur = null;
  ticks.forEach((t, i) => {
    const sh = t.action && t.action.shadow && t.action.shadow.survival;
    if (!sh || !sh.q || seen.has(sh.q) || !byQ.has(sh.q)) return;
    seen.add(sh.q);
    const q = byQ.get(sh.q);
    const chose = ACTING.includes(t.action.layer) ? keyOf(t.action) : 'nothing';
    if (!q.keys.includes(chose)) return;
    const g = groups(t);
    const o = value(ticks, i);
    if (!o) return;
    if (cur && cur.chose === chose && cur.fine === g.fine && i - cur.last <= 10) { cur.vs.push(o.v); cur.last = i; return; }
    cur = { id: `exp-${t.ts}`, ts: t.ts, i, last: i, q, chose, fine: g.fine, coarse: g.coarse, vs: [o.v], o };
    out.push(cur);
  });
  for (const e of out) { e.v = Math.round((e.vs.reduce((s, x) => s + x, 0) / e.vs.length) * 100) / 100; e.tries = e.vs.length; delete e.vs; delete e.last; }
  return out;
}

/** Per group (fine and coarse) and act: { n, sum }; and per group the mean of all its tries. */
function table(eps) {
  const t = new Map();
  const add = (g, act, v) => {
    if (!t.has(g)) t.set(g, { n: 0, sum: 0, acts: new Map() });
    const G = t.get(g); G.n += 1; G.sum += v;
    const A = G.acts.get(act) || { n: 0, sum: 0 }; A.n += 1; A.sum += v; G.acts.set(act, A);
  };
  for (const e of eps) { add(`F:${e.fine}`, e.chose, e.v); add(`C:${e.coarse}`, e.chose, e.v); }
  return t;
}

/** What an act is expected to bring in this episode's situation: { est, n, mean, where } or null (too few tries). */
function expect(tab, e, act) {
  for (const g of [`F:${e.fine}`, `C:${e.coarse}`]) {
    const G = tab.get(g); const A = G && G.acts.get(act);
    if (A && A.n >= MIN_TRIES) {
      const prior = G.sum / G.n;
      return { est: (A.sum + PRIOR * prior) / (A.n + PRIOR), n: A.n, mean: A.sum / A.n, where: g[0] === 'F' ? 'like moments' : 'broadly like moments' };
    }
  }
  return null;
}

/** label(e, tab) -> { label, why } or null. */
function label(e, tab, quiet = { n: 0 }) {
  const own = expect(tab, e, e.chose);
  const base = own ? own.est : e.v;
  let best = null;
  for (const k of e.q.keys) {
    if (k === e.chose) continue;
    const x = expect(tab, e, k);
    if (x && (!best || x.est > best.x.est)) best = { k, x };
  }
  if (best && best.x.est >= base + MARGIN) {
    return { label: best.k, kind: 'better', why: `in ${best.x.n} ${best.x.where}, "${best.k}" was followed by ${best.x.mean.toFixed(1)} on average; "${e.chose}" (what the body did) by ${own ? own.mean.toFixed(1) : e.v.toFixed(1)}` };
  }
  if (e.v >= 0 && (e.chose !== 'nothing' || quiet.n++ % NOTHING_SAMPLE === 0)) {
    return { label: e.chose, kind: 'fine', why: `the body did "${e.chose}" and it went fine (${e.v.toFixed(1)})` };
  }
  return null;
}

/** experienceRows({ eps, mcDayOf }) -> { rows, tally }. Pure. */
function experienceRows({ eps, mcDayOf = () => null }) {
  const tab = table(eps);
  const rows = [];
  const tally = { episodes: eps.length, better: 0, fine: 0, none: 0 };
  const quiet = { n: 0 };
  for (const e of eps) {
    const l = label(e, tab, quiet);
    if (!l) { tally.none += 1; continue; }
    tally[l.kind] += 1;
    const q = e.q;
    rows.push({ id: e.id, ts: e.ts, day: e.ts.slice(0, 10), mcDay: mcDayOf(e.ts), job: q.job, situation: q.situation, memories: q.memories || [],
      keys: q.keys, acts: q.acts, label: l.label, why: l.why, chose: e.chose, outcome: e.v, source: 'experience' });
  }
  tally.labels = rows.reduce((m, r) => { m[r.label] = (m[r.label] || 0) + 1; return m; }, {});
  return { rows, tally, tab };
}

/** Clear findings (coarse groups): the best act with LESSON_TRIES tries beat the next by LESSON_MARGIN. */
function findings(tab) {
  const out = [];
  for (const [g, G] of tab) {
    if (g[0] !== 'C') continue;
    const acts = [...G.acts].filter(([, A]) => A.n >= LESSON_TRIES).map(([k, A]) => ({ k, n: A.n, mean: A.sum / A.n })).sort((a, b) => b.mean - a.mean);
    if (acts.length < 2 || acts[0].mean < acts[1].mean + LESSON_MARGIN || acts[0].mean < 0) continue;
    out.push({ group: g.slice(2), best: acts[0], others: acts.slice(1, 3) });
  }
  return out;
}

/** Keep each finding as a note in Lessons/ (rewritten each run: the evidence changes). */
function writeFindings(vaultPath, fs_ = findings, tab, now = new Date()) {
  if (!vaultPath || !fs.existsSync(vaultPath)) return 0;
  const fm = require('../vault/frontmatter');
  const { DO, DIR } = require('../vault/lessonStore');
  const dir = path.join(vaultPath, DIR);
  fs.mkdirSync(dir, { recursive: true });
  let n = 0;
  const keep = new Set();
  for (const f of fs_(tab)) {
    const when = words(f.group);
    const title = `From Experience - ${f.group.split('|').map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' ')}`;
    const file = path.join(dir, `${title}.md`);
    keep.add(file);
    const did = (a) => `${DO[a.k] || a.k} was followed by ${a.mean.toFixed(1)} on average over ${a.n} tries`;
    const body = `When ${when}, I should ${DO[f.best.k] || f.best.k}.\n\nFrom my own tries: ${did(f.best)}; ${f.others.map(did).join('; ')}. (Dying counts -10, each health lost -1, food gained +0.5, a night closed in +2.)\n`;
    fs.writeFileSync(file, fm.stringify({ is_a: '[[Lesson]]', layer: 'survival', should: f.best.k, when, source: 'experience', tries: f.best.n,
      weight: 0.85, written_on: now.toISOString(), tags: ['type/lesson', 'layer/survival', 'from/experience'] }, body));
    n += 1;
  }
  // A finding the evidence no longer supports is taken down.
  for (const f of fs.readdirSync(dir)) if (f.startsWith('From Experience - ') && !keep.has(path.join(dir, f))) fs.unlinkSync(path.join(dir, f));
  return n;
}

/** Per Minecraft day: deaths, health lost, share of ticks hungry (food bar 6 or less), nights closed in. */
function scoreboard(ticks, mcDayOf) {
  const days = new Map();
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const d = mcDayOf(t.ts);
    if (d == null) continue;
    if (!days.has(d)) days.set(d, { mcDay: d, ticks: 0, deaths: 0, lost: 0, hungry: 0, night: 0, closedIn: 0 });
    const D = days.get(d); const p = ticks[i - 1];
    D.ticks += 1;
    if (t.food != null && t.food <= 6) D.hungry += 1;
    if (phase(t) === 'night') { D.night += 1; if (t.aff && t.aff.enclosed) D.closedIn += 1; }
    if (p && p.health != null && t.health != null && Date.parse(t.ts) - Date.parse(p.ts) < 30000) {
      if (p.health <= 6 && t.health === 20) D.deaths += 1; else if (t.health < p.health) D.lost += p.health - t.health;
    }
  }
  return [...days.values()].filter((D) => D.ticks >= 200).map((D) => ({ mcDay: D.mcDay, deaths: D.deaths, healthLost: Math.round(D.lost),
    hungryShare: Math.round((100 * D.hungry) / D.ticks) / 100, nightClosedIn: D.night ? Math.round((100 * D.closedIn) / D.night) / 100 : null }));
}

function main() {
  const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
  try { require('dotenv').config({ path: path.join(ROOT, 'agent', '.env') }); } catch (_) { /* no dotenv */ }
  const logs = arg('logs', path.join(ROOT, 'logs'));
  const vault = arg('vault', process.env.VAULT_PATH);
  const dry = process.argv.includes('--dry');
  const days = fs.readdirSync(logs).map((f) => (f.match(/^questions-(\d{4}-\d\d-\d\d)\.jsonl$/) || [])[1]).filter(Boolean).sort();
  const mc = new Map();
  try { const { splitDays, readTicks } = require('../tools/days'); splitDays(readTicks(logs)).forEach((d, k) => { for (const t of d) mc.set(t.ts, k + 1); }); } catch (_) { /* no Minecraft days */ }
  const mcDayOf = (ts) => mc.get(ts) || null;
  const byDay = new Map();
  let all = []; let allTicks = [];
  for (const day of days) {
    const ticks = readJsonl(path.join(logs, `ticks-${day}.jsonl`)).filter((t) => t.action);
    const eps = episodes({ ticks, questions: readJsonl(path.join(logs, `questions-${day}.jsonl`)) });
    byDay.set(day, eps);
    all = all.concat(eps);
    allTicks = allTicks.concat(ticks);
  }
  const { rows, tally, tab } = experienceRows({ eps: all, mcDayOf });
  const board = scoreboard(allTicks, mcDayOf);
  console.log(`[experience] survival: ${JSON.stringify(tally)}`);
  for (const f of findings(tab)) console.log(`[experience] finding: ${words(f.group)} -> ${f.best.k} (${f.best.mean.toFixed(1)} over ${f.best.n}) vs ${f.others.map((a) => `${a.k} ${a.mean.toFixed(1)} over ${a.n}`).join(', ')}`);
  const recent = board.slice(-6);
  console.log(`[experience] scoreboard, last Minecraft days: ${recent.map((d) => `day ${d.mcDay}: ${d.deaths} deaths, ${d.healthLost} health lost, hungry ${Math.round(100 * d.hungryShare)}%`).join('; ')}`);
  if (dry) return;
  const out = path.join(logs, 'layers', 'write');
  fs.mkdirSync(out, { recursive: true });
  for (const day of days) {
    const ids = new Set(byDay.get(day).map((e) => e.id));
    const rs = rows.filter((r) => ids.has(r.id) && r.mcDay);
    if (!rs.length && !fs.existsSync(path.join(out, `survival-rows-experience-${day}.jsonl`))) continue;
    fs.writeFileSync(path.join(out, `survival-rows-experience-${day}.jsonl`), rs.map((r) => JSON.stringify(r)).join('\n') + (rs.length ? '\n' : ''));
  }
  fs.writeFileSync(path.join(logs, 'layers', 'scoreboard.jsonl'), board.map((d) => JSON.stringify(d)).join('\n') + '\n');
  try { console.log(`[experience] ${writeFindings(vault, findings, tab)} finding(s) kept as notes in Lessons/`); } catch (err) { console.log(`[experience] could not keep the findings: ${err.message}`); }
}

if (require.main === module) main();
module.exports = { value, groups, episodes, table, expect, label, experienceRows, findings, writeFindings, scoreboard, words };
