// Survival learns from its own experience (docs/design-three-layers-and-a-teacher.md,
// "Learning from what happened").
//
// Until 2026-11-20 every row Survival's weights were written from said what someone else did
// or thought: the hand-written layers (starter, 27k rows), or Opus (teacher and lessons). None
// said what came of it. Here nobody says what is right. For each moment Survival was asked
// about:
//
//   1. WHAT HAPPENED. What the body did (the hand-written act, or "nothing" when other layers
//      had it), and how life went after it, as one number: dying -10, each health point lost
//      -1, each food point gained +0.5, food picked up +0.25 each, a night closed in +2 (in the
//      open -2), time spent starving -2 a night's length. What follows soon counts most, and
//      what follows later still counts (half every ~3 minutes, up to ~10): see value().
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
const HORIZON = 400; // ticks looked ahead (~10 minutes)
const HALF_LIFE = 120; // ticks (~3 minutes): what follows this far ahead counts half
const DECAY = Math.pow(0.5, 1 / HALF_LIFE);
const MIN_AFTER = 40; // ticks that must follow a moment to judge it (unless it died first)
const PRIOR = 3; // tries of weight on the group's mean
const MIN_TRIES = 5; // (3 let 4 quiet daytime tries make "place above" the answer when badly hurt)
const MARGIN = 1; // how much better another act must have done (about one health point)
// Plan v1 3b (2026-11-25): "nothing" tries where another layer had the body and it went fine are kept in full
// (was 1 in 5). A layer can only learn to yield if yielding is labelled.
const NOTHING_SAMPLE = 1;
// Plan v1 3a (2026-11-25): by day, time spent stuck (alive, x and z each within STUCK_SPAN blocks over the last
// STUCK_SECS) counts against a try as hunger does (-0.025 a tick). Traps cost hours and were invisible to value().
const STUCK_SECS = 300;
const STUCK_SPAN = 2;
const STUCK_COST = 0.025;
const LESSON_TRIES = 5; // a finding becomes a note with this many tries of both acts
const LESSON_MARGIN = 2;
const ACTING = ['shelter', 'forage', 'survival'];
// --layer make (mission plan, 11-25): the same own-outcome labels for Creation. Its tries are what Make did (or
// "nothing" when another layer had the body), judged by the same value() of how life went after; like moments are
// grouped by what bears on making things (time of day, wood and a table carried, hunger). Default: survival.
const ACTING_BY = { survival: ACTING, make: ['make'] };
// Make's tries count from when its menu became the body's recipe book (deployed 2026-11-25T01:55:28Z); before,
// its choices were Claude-written "plan step"s, which no longer exist and teach the new menu nothing.
const FROM_BY = { make: '2026-11-25T01:55:28Z' };
// Plan v1.7: Make is judged by its Creation outcome (creationOutcome); --make-signal survival = the v1.5 behaviour.
// v1.12 (2026-11-26): an alternative act is a "better" target only if what followed it in like moments was positive
// (observed mean > 0), not merely less bad than what the body did (e.g. "dig below" -9.9 vs "nothing" -11.2).
// --better-rule margin = the old rule (rollback/comparison). Make's Creation rows (v1.7) are not affected.
const BETTER_RULE = (process.argv.includes('--better-rule') ? process.argv[process.argv.indexOf('--better-rule') + 1] : 'positive');
const MAKE_SIGNAL = (process.argv.includes('--make-signal') ? process.argv[process.argv.indexOf('--make-signal') + 1] : 'creation');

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

/**
 * How life went after tick i, as one number, with the parts; null when too little follows it.
 * Each tick after it adds what happened on it (dying -10 and the try ends there, each health
 * point lost -1, food eaten +0.5 a point, food picked up +0.25 each, a night tick closed in
 * +0.025 and in the open -0.025, a tick starving -0.025), weighed down the further it lies
 * ahead (halving every HALF_LIFE ticks, up to HORIZON). So a death ten minutes on still blames
 * the dusk that went without food, a little; the next minute's harm blames it most.
 * (Until 2026-11-20 evening: a flat look one minute ahead, two at dusk and at night. Hunger,
 * the bot's main trouble, comes too slowly for that to see.)
 */
/** stuckFlags(ticks) -> Uint8Array: 1 where the body, by day and alive, had stayed within STUCK_SPAN for STUCK_SECS. */
function stuckFlags(ticks) {
  const out = new Uint8Array(ticks.length);
  let lo = 0;
  for (let i = 0; i < ticks.length; i++) {
    const c = ticks[i];
    if (i > 0) {
      const p = ticks[i - 1];
      const gap = Date.parse(c.ts) - Date.parse(p.ts) > 30000;
      const died = p.health != null && c.health != null && p.health <= 6 && c.health === 20;
      if (gap || died) lo = i; // the window restarts after a gap or a respawn
    }
    const now = Date.parse(c.ts);
    while (lo < i && now - Date.parse(ticks[lo].ts) > STUCK_SECS * 1000) lo += 1;
    if (phase(c) !== 'day' || !c.pos || lo === i || now - Date.parse(ticks[lo].ts) < STUCK_SECS * 1000 - 30000) continue;
    let x0 = Infinity; let x1 = -Infinity; let z0 = Infinity; let z1 = -Infinity; let ok = true;
    for (let k = lo; k <= i; k++) {
      const q = ticks[k].pos;
      if (!q) { ok = false; break; }
      if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.z < z0) z0 = q.z; if (q.z > z1) z1 = q.z;
      if (x1 - x0 >= STUCK_SPAN || z1 - z0 >= STUCK_SPAN) { ok = false; break; }
    }
    if (ok) out[i] = 1;
  }
  return out;
}

function value(ticks, i) {
  const t = ticks[i];
  if (!ticks._stuck) Object.defineProperty(ticks, '_stuck', { value: stuckFlags(ticks), enumerable: false });
  const stuck = ticks._stuck;
  let v = 0; let lost = 0; let died = false; let fed = 0; let picked = 0; let n = 0; let w = 1;
  let night = 0; let closed = 0; let stuckTicks = 0;
  for (let k = i + 1; k <= i + HORIZON && k < ticks.length; k++) {
    const p = ticks[k - 1]; const c = ticks[k];
    if (Date.parse(c.ts) - Date.parse(p.ts) > 30000) break; // a gap: the bot was off
    w *= DECAY; n += 1;
    if (p.health != null && c.health != null) {
      if (p.health <= 6 && c.health === 20) { died = true; v -= 10 * w; break; } // dead: the try ends
      if (c.health < p.health) { lost += p.health - c.health; v -= (p.health - c.health) * w; }
    }
    if (p.food != null && c.food != null && c.food > p.food) { fed += c.food - p.food; v += 0.5 * (c.food - p.food) * w; }
    if (p.foodCarried != null && c.foodCarried != null && c.foodCarried > p.foodCarried) {
      const g = Math.min(8, c.foodCarried - p.foodCarried); picked += g; v += 0.25 * g * w;
    }
    if (phase(c) === 'night') { night += 1; const enc = !!(c.aff && c.aff.enclosed); if (enc) closed += 1; v += (enc ? 0.025 : -0.025) * w; }
    if (c.food != null && c.food <= 3) v -= 0.025 * w;
    if (stuck[k]) { v -= STUCK_COST * w; stuckTicks += 1; }
  }
  if (!died && n < MIN_AFTER) return null;
  return { v: Math.round(v * 100) / 100, died, lost, fed, picked, stuck: stuckTicks, enclosed: night >= 10 ? closed / night : null };
}

/**
 * Plan v1.7: Make's Creation outcome for the act at tick i (human-designed definition, disclosed in the plan):
 * judged from the act's own result text and the inventory trace, not from hunger or later unrelated survival.
 *   failed act -1 | crafted (and its count rose) 0 | crafted and later used (count fell, not by a death) +1 |
 *   placed 0 (what a placed block did later is not logged) | a death within 2 min -1 (safety cost; also for "nothing")
 *   lost (death before any use) and unknown (the log ends first): censored -> null (not labelled).
 *   A third craft of the same item within 10 min without a use in between counts 0 (no count inflation).
 * Returns { v, cls, item } or null (censored). "nothing" tries: 0, or -1 if a death follows within 2 min.
 */
const CREATE_HORIZON = 400; const CREATE_HARM = 80; // ticks (~10 min, ~2 min)
const invCount = (t, item) => { const m = String(t.inv || '').match(new RegExp(`(?:^|, )${item} x([0-9]+)`)); return m ? Number(m[1]) : 0; };
const isDeath = (p, c) => p.health != null && c.health != null && p.health <= 6 && c.health === 20;
function creationOutcome(ticks, i, chose, recent = null) {
  const t = ticks[i];
  let deathAt = null;
  for (let k = i + 1; k < Math.min(ticks.length, i + 1 + CREATE_HORIZON); k++) if (isDeath(ticks[k - 1], ticks[k]) || ticks[k].health === 0) { deathAt = k; break; }
  const harm = deathAt != null && deathAt - i <= CREATE_HARM ? -1 : 0;
  if (chose === 'nothing') return { v: harm, cls: harm ? 'nothing, died soon' : 'nothing' };
  const r = t.result || {};
  if (r.ok === false) return { v: -1 + harm, cls: 'failed', reason: r.reason };
  const did = String(r.did || '');
  const made = did.match(/^made an? (.+)$/); const set = did.match(/^set (.+?) down/);
  const norm = (x) => x.trim().replace(/ /g, '_');
  if (set) {
    // v1.8 prospective logging: a placed crafting table counts as used when a later craft needed a table at exactly
    // the spot it was set down (result.usedTable). Other placed blocks: utility not observable -> 0.
    const pl = r.placed;
    if (pl && pl.item === 'crafting_table') {
      for (let k = i + 1; k < Math.min(ticks.length, i + 1 + CREATE_HORIZON); k++) {
        if (deathAt != null && k >= deathAt) return null; // death before any use: censored
        const u = ticks[k].result && ticks[k].result.usedTable;
        if (u && u.x === pl.x && u.y === pl.y && u.z === pl.z) return { v: 1 + harm, cls: 'placed table, used', item: pl.item, usedAfter: k - i };
      }
      if (i + CREATE_HORIZON >= ticks.length) return null;
      return { v: harm, cls: 'placed table, unused', item: pl.item };
    }
    return { v: harm, cls: 'placed', item: norm(set[1]) };
  }
  if (!made) return { v: null, cls: 'unknown result', did };
  const item = norm(made[1]);
  const before = invCount(t, item);
  let rose = null;
  for (let k = i + 1; k < Math.min(ticks.length, i + 6); k++) if (invCount(ticks[k], item) > before) { rose = k; break; }
  if (rose == null) return { v: -1 + harm, cls: 'crafted, nothing gained', item };
  if (recent) { const key = item; const prev = (recent.get(key) || []).filter((j) => i - j <= CREATE_HORIZON); prev.push(i); recent.set(key, prev); if (prev.length >= 3) return { v: harm, cls: 'repeat craft', item }; }
  let peak = invCount(ticks[rose], item);
  for (let k = rose + 1; k < Math.min(ticks.length, i + 1 + CREATE_HORIZON); k++) {
    if (deathAt != null && k >= deathAt) return null; // lost to a death before any use: censored
    const n = invCount(ticks[k], item);
    if (n < peak) return { v: 1 + harm, cls: 'crafted, used', item, usedAfter: k - i };
    peak = Math.max(peak, n);
  }
  if (i + CREATE_HORIZON >= ticks.length) return null; // the log ends first: unknown, censored
  return { v: harm, cls: 'crafted, kept unused', item };
}

/** What the body could feel at tick t: the fine group, and a coarser one. */
function groups(t, layer = 'survival') {
  if (layer === 'make') {
    const inv = String(t.inv || '');
    const wood = /_log|_stem|_planks/.test(inv) ? 'wood' : 'nowood';
    const table = /crafting_table/.test(inv) ? 'table' : 'notable';
    const food = t.food == null ? '?' : t.food <= 6 ? 'hungry' : t.food <= 14 ? 'peckish' : 'fed';
    const coarse = [phase(t), wood].join('|');
    return { fine: [coarse, table, food].join('|'), coarse };
  }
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
  food: 'carrying food', nofood: 'carrying no food', wood: 'carrying wood', nowood: 'carrying no wood', table: 'carrying a crafting table', notable: 'no crafting table carried', low: 'badly hurt', hurt: 'hurt', well: 'healthy', foe: 'a hostile near', calm: 'nothing hostile near',
};
const words = (g) => g.split('|').map((x) => WORDS[x] || x).join(', ');

/**
 * executedKey(t, layer, q, keyOf, acting) -> { key, why }: which of the layer's menu keys the body actually did at
 * tick t (key null = this tick is not a usable try). Plan v1.5 (2026-11-25): for Make, the tick log keeps the
 * model's pick (action.shadow.make) but not the act's item, so keyOf(action) gives "place ahead" / "craft " and
 * never Make's menu key ("place table", "craft oak_button"); every Make act was dropped. When Make's model acted
 * (action.learned === 'make'), the executed key is the pick actFor() executed: its first choice, or its second
 * when it explored (from the question's own probabilities). It is used only if the executed act's type matches
 * the key (craft -> craft, place -> place); a failed act stays a try (its outcome is what followed). Other
 * layers, and hand-written Make acts, keep keyOf (unchanged).
 */
function executedKey(t, layer, q, keyOf, acting) {
  const a = t.action || {};
  if (!acting.includes(a.layer)) return { key: 'nothing', why: 'another layer had the body' };
  if (layer !== 'make') return { key: keyOf(a), why: 'acted (keyOf)' };
  const sh = (a.shadow || {}).make;
  if (a.learned !== 'make' || !sh) return { key: keyOf(a), why: 'make acted by hand (keyOf)' };
  // The question must be the one this act answered, not a stale standing answer (Make is asked every 5 ticks).
  if (!q || (t.ts && sh.q && Date.parse(t.ts) - Date.parse(sh.q) > 60000)) return { key: null, why: 'stale or missing question' };
  let key = sh.pick;
  if (sh.explored) {
    const ranked = q && q.probs ? Object.entries(q.probs).sort((x, y) => y[1] - x[1]) : [];
    key = ranked[1] ? ranked[1][0] : null;
    if (!key) return { key: null, why: 'explored, but the question has no second choice' };
  }
  if (!key || key === 'nothing') return { key: null, why: 'make acted, but its pick was nothing' };
  const want = key.startsWith('craft ') ? 'craft' : key.startsWith('place ') ? 'place' : null;
  if (want && a.type !== want) return { key: null, why: 'executed act does not match the pick' };
  return { key, why: t.result && t.result.ok === false ? 'make acted (model pick), act failed' : 'make acted (model pick)' };
}

/**
 * episodes({ ticks, questions }) -> one per try: back-to-back Survival questions where the body
 * did the same act in the same fine group. { id, ts, q, first question, chose, fine, coarse, v, i }.
 */
function episodes({ ticks, questions, layer = 'survival', stats = null, makeSignal = MAKE_SIGNAL }) {
  const recent = new Map();
  const { keyOf } = require('../brain/layers');
  const acting = ACTING_BY[layer] || ACTING;
  const byQ = new Map(questions.filter((q) => q.layer === layer).map((q) => [q.ts, q]));
  const seen = new Set();
  const out = [];
  let cur = null;
  ticks.forEach((t, i) => {
    const sh = t.action && t.action.shadow && t.action.shadow[layer];
    if (!sh || !sh.q || seen.has(sh.q) || !byQ.has(sh.q)) return;
    seen.add(sh.q);
    const q = byQ.get(sh.q);
    const ex = executedKey(t, layer, q, keyOf, acting);
    if (stats) stats[ex.why] = (stats[ex.why] || 0) + 1;
    const chose = ex.key;
    if (!chose || !q.keys.includes(chose)) { if (stats && chose) stats['key not on the question menu'] = (stats['key not on the question menu'] || 0) + 1; return; }
    const g = groups(t, layer);
    let o;
    if (layer === 'make' && makeSignal === 'creation') {
      const c = creationOutcome(ticks, i, chose, recent);
      if (stats) { const k = `creation: ${c ? c.cls : 'censored (death before use, or log ends)'}`; stats[k] = (stats[k] || 0) + 1; }
      if (!c || c.v == null) return;
      o = { v: c.v, died: false, creation: c };
    } else o = value(ticks, i);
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
function label(e, tab, quiet = { n: 0 }, betterRule = BETTER_RULE) {
  const creation = !!(e.o && e.o.creation);
  const own = expect(tab, e, e.chose);
  const base = own ? own.est : e.v;
  let best = null;
  for (const k of e.q.keys) {
    if (k === e.chose) continue;
    const x = expect(tab, e, k);
    if (x && (!best || x.est > best.x.est)) best = { k, x };
  }
  if (best && best.x.est >= base + MARGIN && (creation || betterRule !== 'positive' || best.x.mean > 0)) {
    return { label: best.k, kind: 'better', why: `in ${best.x.n} ${best.x.where}, "${best.k}" was followed by ${best.x.mean.toFixed(1)} on average; "${e.chose}" (what the body did) by ${own ? own.mean.toFixed(1) : e.v.toFixed(1)}` };
  }
  // v1.7: under Make's Creation outcome only a positive outcome (a crafted thing that was used) is "fine";
  // a 0 (crafted but unused, placed, or a quiet "nothing") is not proof of useful creation.
  if ((creation ? e.v > 0 : e.v >= 0) && (e.chose !== 'nothing' || quiet.n++ % NOTHING_SAMPLE === 0)) {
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
      keys: q.keys, acts: q.acts, label: l.label, why: l.why, chose: e.chose, outcome: e.v, group: e.coarse, kind: l.kind, source: 'experience' });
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

/**
 * The fixed tests (logs/layers/write/survival-tests.json), made once and then left alone, so
 * every write is measured on the same situations (scores on the changing held-out days jumped
 * 0.31 -> 0.57 -> 0.31). Each is a kind of moment where the body's own tries showed another act
 * did better than what it did: up to TEST_PER moments of it, from different days, with that
 * act as the answer. The situations with the most such moments, and the dusk or night one with
 * the most, whatever its rank. The write keeps these moments out of teaching.
 */
const TEST_SITUATIONS = 6;
const TEST_PER = 8;
function makeTests(rows, now = new Date()) {
  const by = new Map();
  for (const r of rows) if (r.kind === 'better' && r.group) { if (!by.has(r.group)) by.set(r.group, []); by.get(r.group).push(r); }
  const groups = [...by].filter(([, xs]) => xs.length >= 4).sort((a, b) => b[1].length - a[1].length);
  const pick = groups.slice(0, TEST_SITUATIONS);
  const dark = groups.find(([g]) => !g.startsWith('day|'));
  if (dark && !pick.includes(dark)) pick[pick.length - 1] = dark;
  const spreadOver = (xs) => { const step = Math.max(1, xs.length / TEST_PER); return Array.from({ length: Math.min(TEST_PER, xs.length) }, (_, k) => xs[Math.floor(k * step)]); };
  return { made: now.toISOString(), note: 'Fixed: delete this file to make new tests from the evidence then.',
    situations: pick.map(([g, xs]) => ({ group: g, words: words(g), rows: spreadOver(xs.sort((a, b) => (a.ts < b.ts ? -1 : 1))) })) };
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

/** The running experiment (brain-map.json nature.experiment), or null. */
function readExperiment() {
  try {
    const e = (JSON.parse(fs.readFileSync(path.join(ROOT, 'agent', 'brain-map.json'), 'utf8')).nature || {}).experiment;
    return e && e.from ? { name: e.name || 'experiment', from: e.from } : null;
  } catch (_) { return null; }
}

function main() {
  const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
  try { require('dotenv').config({ path: path.join(ROOT, 'agent', '.env') }); } catch (_) { /* no dotenv */ }
  const logs = arg('logs', path.join(ROOT, 'logs'));
  const vault = arg('vault', process.env.VAULT_PATH);
  const dry = process.argv.includes('--dry');
  const LAYER = arg('layer', 'survival');
  // --out: where the rows go (plan v1 nightly dream: its own folder, so the live writer's rows are never touched).
  // --rows-only: rows (and the marker) only: no scoreboard, fixed tests or Lessons notes.
  const OUT = arg('out', path.join(logs, 'layers', 'write'));
  const rowsOnly = process.argv.includes('--rows-only');
  const surv = LAYER === 'survival';
  const days = fs.readdirSync(logs).map((f) => (f.match(/^questions-(\d{4}-\d\d-\d\d)\.jsonl$/) || [])[1]).filter(Boolean).sort();
  const mc = new Map();
  try { const { splitDays, readTicks } = require('../tools/days'); splitDays(readTicks(logs)).forEach((d, k) => { for (const t of d) mc.set(t.ts, k + 1); }); } catch (_) { /* no Minecraft days */ }
  const mcDayOf = (ts) => mc.get(ts) || null;
  const byDay = new Map();
  let all = []; let allTicks = []; const attribution = {};
  // An experiment (brain-map.json nature.experiment { name, from }): only tries since it began are
  // compared. Tries in another world (a bigger one, one without the animals) say little about this
  // one. The scoreboard keeps every day, so before and after can be set side by side.
  for (const day of days) {
    const ticks = readJsonl(path.join(logs, `ticks-${day}.jsonl`)).filter((t) => t.action);
    const eps = episodes({ ticks, questions: readJsonl(path.join(logs, `questions-${day}.jsonl`)), layer: LAYER, stats: attribution });
    byDay.set(day, eps);
    all = all.concat(eps);
    allTicks = allTicks.concat(ticks);
  }
  const exp = readExperiment();
  if (exp) all = all.filter((e) => e.ts >= exp.from);
  if (FROM_BY[LAYER]) all = all.filter((e) => e.ts >= FROM_BY[LAYER]);
  const { rows, tally, tab } = experienceRows({ eps: all, mcDayOf });
  if (exp) console.log(`[experience] experiment "${exp.name}" since ${exp.from}: ${all.length} tries so far`);
  const board = scoreboard(allTicks, mcDayOf);
  console.log(`[experience] ${LAYER}: ${JSON.stringify(tally)}`);
  console.log(`[experience] ${LAYER} attribution (question-ticks, all days): ${JSON.stringify(attribution)}`);
  for (const f of findings(tab)) console.log(`[experience] finding: ${words(f.group)} -> ${f.best.k} (${f.best.mean.toFixed(1)} over ${f.best.n}) vs ${f.others.map((a) => `${a.k} ${a.mean.toFixed(1)} over ${a.n}`).join(', ')}`);
  const recent = board.slice(-6);
  console.log(`[experience] scoreboard, last Minecraft days: ${recent.map((d) => `day ${d.mcDay}: ${d.deaths} deaths, ${d.healthLost} health lost, hungry ${Math.round(100 * d.hungryShare)}%`).join('; ')}`);
  if (dry) return;
  if (!surv || rowsOnly) { // Make (and any other layer): its rows and marker only; findings notes, scoreboard and fixed tests stay Survival's
    const out = OUT;
    fs.mkdirSync(out, { recursive: true });
    for (const day of days) {
      const ids = new Set(byDay.get(day).map((e) => e.id));
      const rs = rows.filter((r) => ids.has(r.id) && r.mcDay);
      if (!rs.length && !fs.existsSync(path.join(out, `${LAYER}-rows-experience-${day}.jsonl`))) continue;
      fs.writeFileSync(path.join(out, `${LAYER}-rows-experience-${day}.jsonl`), rs.map((r) => JSON.stringify(r)).join('\n') + (rs.length ? '\n' : ''));
    }
    fs.writeFileSync(path.join(out, `${LAYER}-experience.json`), JSON.stringify({ experiment: exp ? exp.name : null, from: exp ? exp.from : null, tries: all.length, rows: rows.length, ts: new Date().toISOString() }));
    return;
  }
  const out = path.join(logs, 'layers', 'write');
  fs.mkdirSync(out, { recursive: true });
  for (const day of days) {
    const ids = new Set(byDay.get(day).map((e) => e.id));
    const rs = rows.filter((r) => ids.has(r.id) && r.mcDay);
    if (!rs.length && !fs.existsSync(path.join(out, `survival-rows-experience-${day}.jsonl`))) continue;
    fs.writeFileSync(path.join(out, `survival-rows-experience-${day}.jsonl`), rs.map((r) => JSON.stringify(r)).join('\n') + (rs.length ? '\n' : ''));
  }
  // The marker the write reads: which experiment its experience rows belong to.
  fs.writeFileSync(path.join(out, 'survival-experience.json'), JSON.stringify({ experiment: exp ? exp.name : null, from: exp ? exp.from : null,
    fromMcDay: exp ? (allTicks.find((t) => t.ts >= exp.from) ? mcDayOf(allTicks.find((t) => t.ts >= exp.from).ts) : null) : null, tries: all.length, rows: rows.length, ts: new Date().toISOString() }));
  // Fixed tests belong to one experiment: another's are set aside (kept), and new ones are made once
  // the new world has shown at least three situations where another act did better.
  const testFile = path.join(out, 'survival-tests.json');
  let tests = null; try { tests = JSON.parse(fs.readFileSync(testFile, 'utf8')); } catch (_) { /* none yet */ }
  if (tests && exp && tests.experiment !== exp.name) {
    fs.renameSync(testFile, path.join(out, `survival-tests-${tests.experiment || 'before'}.json`));
    console.log(`[experience] the fixed tests from ${tests.experiment || 'before the experiment'} set aside`);
    tests = null;
  }
  if (!tests) {
    const made = { experiment: exp ? exp.name : null, ...makeTests(rows.filter((r) => r.mcDay)) };
    if (made.situations.length >= 3) {
      fs.writeFileSync(testFile, JSON.stringify(made, null, 1));
      console.log(`[experience] fixed tests made: ${made.situations.map((x) => `${x.words} (${x.rows.length})`).join('; ')}`);
    } else console.log(`[experience] no fixed tests yet (${made.situations.length} situation(s) with enough evidence; need 3)`);
  }
  fs.writeFileSync(path.join(logs, 'layers', 'scoreboard.jsonl'), board.map((d) => JSON.stringify(d)).join('\n') + '\n');
  try { console.log(`[experience] ${writeFindings(vault, findings, tab)} finding(s) kept as notes in Lessons/`); } catch (err) { console.log(`[experience] could not keep the findings: ${err.message}`); }
}

if (require.main === module) main();
module.exports = { executedKey, creationOutcome, makeTests, value, stuckFlags, groups, episodes, table, expect, label, experienceRows, findings, writeFindings, scoreboard, words };
