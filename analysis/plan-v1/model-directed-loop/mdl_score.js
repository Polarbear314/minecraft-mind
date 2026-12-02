// Model-directed loop scorer: all-tick attribution + useful/safe outcomes per episode (DESIGN.md §4). Pure over episode dirs.
//   node mdl_score.js episode <dir>          -> one episode's summary (smoke / pilot inspection)
//   node mdl_score.js plan <planName>        -> every episode of a plan in sandbox/mdl/runs/<plan>
// Attribution categories over EVERY journal tick in the play window (denominator = all of them):
//   model_fresh   : executed act chosen by a role model's own weights from a FRESH answer (first use): model_argmax / model_valid_argmax / model_sample
//   model_reused  : the same answer executed again (a held / repeated tick; NOT counted as a new model decision)
//   tie / explored / held_option / hand_emergency / hand_survive / hand_wander_fallback / hand_other / idle_no_model_act / unknown
// Authority = model_fresh / all ticks. model_idle = model_fresh ticks whose act was 'stay' (idle), reported separately.
const fs = require('fs'); const path = require('path');
const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/mdl';
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const MODEL = new Set(['model_argmax', 'model_valid_argmax', 'model_sample']);
const DEATH = /\]: MindBot (was |drowned|died|fell|burned|blew up|starved|suffocated|hit the ground|went up in flames|walked into|tried to swim|froze|withered|experienced kinetic)/;
const NIGHT = [13000, 23000];

function catOf(t) {
  const a = t.action || {}; const p = a.prov;
  if (!p || !p.cat) return 'unknown';
  if (MODEL.has(p.cat)) {
    if (!a.learned || a.learned !== a.layer) return 'unknown'; // a model category must be the executing role's own learned act
    return p.fresh === true ? 'model_fresh' : 'model_reused';
  }
  return p.cat;
}
const invCount = (s) => { const m = {}; for (const part of String(s || '').split(',')) { const r = part.trim().match(/^(.+) x(\d+)$/); if (r) m[r[1]] = (m[r[1]] || 0) + Number(r[2]); } return m; };

function episode(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= (rec.playEnd || '9');
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const all = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  // journal EVENT lines (e.g. {event:'death'}) are not decision ticks: counted apart, never in the denominator
  const events = all.filter((t) => t.event); const ticks = all.filter((t) => !t.event);
  const cats = {}; const roles = {}; const acts = {}; const cells = new Set(); let harm = 0; let modelIdle = 0; let night = 0; let enc = 0; let fails = 0;
  let walks = 0; let walkMoved = 0; let prev = null; const gained = {}; let eats = 0; let crafts = 0; let placed = 0; let logsBroken = 0; let attacks = 0; let missingQ = 0;
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const c = catOf(t);
    cats[c] = (cats[c] || 0) + 1;
    if (c === 'model_fresh') { roles[a.layer] = (roles[a.layer] || 0) + 1; if (a.type === 'idle') modelIdle += 1; }
    const k = `${a.layer}:${a.type}${a.dir ? ' ' + a.dir : a.at ? ' ' + a.at : ''}`; acts[k] = (acts[k] || 0) + 1;
    if (t.pos) cells.add(`${Math.floor(t.pos.x)},${Math.floor(t.pos.z)}`);
    if (prev && prev.health != null && t.health != null) { const d = prev.health - t.health; if (d > 0 && d < 20) harm += d; }
    if (t.tod >= NIGHT[0] && t.tod <= NIGHT[1]) { night += 1; if (t.aff && t.aff.enclosed) enc += 1; }
    if (t.result && t.result.ok === false) fails += 1;
    const did = (t.result && t.result.did) || '';
    if (/^ate /.test(did)) eats += 1; if (/^made /.test(did)) crafts += 1; if (/^set .* down/.test(did)) placed += 1; if (/^swung at/.test(did) && a.target && a.target.hostile !== false && (a.hostile || /zombie|skeleton|spider|creeper/.test(did))) attacks += 1;
    if (/^breaking the .*(log|stem)/.test(did)) logsBroken += 1;
    if (a.type === 'walk' && t.pos) { walks += 1; const nx = ticks[i + 1]; if (nx && nx.pos && Math.hypot(nx.pos.x - t.pos.x, nx.pos.z - t.pos.z) >= 1) walkMoved += 1; }
    prev = t;
  }
  const first = ticks.find((t) => t.inv != null); const last = [...ticks].reverse().find((t) => t.inv != null);
  if (first && last) { const a = invCount(first.inv); const b = invCount(last.inv); for (const [n, c] of Object.entries(b)) if (c > (a[n] || 0)) gained[n] = c - (a[n] || 0); }
  // deaths: the server's own death lines inside the play window (server log time is local wall clock; window by line order between markers)
  let deaths = 0;
  const sl = path.join(dir, 'server.log');
  if (fs.existsSync(sl) && rec.playStart) {
    const day = rec.playStart.slice(0, 10); const off = new Date().getTimezoneOffset() * 60000;
    for (const line of fs.readFileSync(sl, 'utf8').split('\n')) {
      const m = line.match(/^\[(\d\d):(\d\d):(\d\d)\]/); if (!m || !DEATH.test(line)) continue;
      let ts = Date.parse(`${day}T${m[1]}:${m[2]}:${m[3]}Z`) + off; { const ps = Date.parse(rec.playStart); while (ts < ps - 12 * 3600000) ts += 86400000; while (ts > ps + 12 * 3600000) ts -= 86400000; } /* amendment 1: nearest day to playStart (UTC-midnight rollover) */
      if (ts >= Date.parse(rec.playStart) && ts <= Date.parse(rec.playEnd || '2100-01-01')) deaths += 1;
    }
  }
  const qs = files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f)));
  const qts = new Set(qs.map((q) => q.ts));
  for (const t of ticks) { const p = (t.action || {}).prov; if (p && MODEL.has(p.cat) && p.fresh === true && !qts.has(p.q)) missingQ += 1; }
  const N = ticks.length; const share = (x) => (N ? Math.round((x / N) * 10000) / 10000 : null);
  return { journalDeathEvents: events.filter((e) => e.event === 'death').length, id: rec.id, seed: rec.seed, arm: rec.arm, status: rec.status, survival: rec.survival, ticks: N, authority: share(cats.model_fresh || 0), cats,
    shares: Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, share(v)])), modelIdleShare: share(modelIdle), rolesFresh: roles,
    harm: Math.round(harm * 10) / 10, deaths, primary: Math.round((harm + 20 * deaths) * 10) / 10, nightTicks: night, nightEnclosedShare: night ? Math.round((enc / night) * 1000) / 1000 : null,
    cells: cells.size, walks, walkMovedShare: walks ? Math.round((walkMoved / walks) * 1000) / 1000 : null, actFailShare: share(fails), eats, crafts, placed, logsBroken, attacks, gained, missingQ,
    topActs: Object.entries(acts).sort((x, y) => y[1] - x[1]).slice(0, 12) };
}
function plan(name) {
  const R = path.join(HOME, 'runs', name);
  return fs.readdirSync(R).filter((d) => fs.existsSync(path.join(R, d, 'episode.json'))).sort().map((d) => episode(path.join(R, d)));
}
/** Harm stop: plan.harmStop = { arm, ref, max }: in completed seed pairs, deaths(arm) - deaths(ref) >= max. */
function harmStop(p) {
  const h = p.harmStop || {}; const arm = h.arm || 'D'; const ref = h.ref || 'A'; const max = h.max || 5;
  const eps = plan(p.name).filter((e) => e.status === 'ok'); const by = {};
  for (const e of eps) (by[e.seed] = by[e.seed] || {})[e.arm] = e;
  let dR = 0; let dX = 0; for (const s of Object.values(by)) if (s[ref] && s[arm]) { dR += s[ref].deaths; dX += s[arm].deaths; }
  return { stop: dX - dR >= max, why: `${arm} deaths ${dX} vs ${ref} ${dR} in completed pairs (stop at +${max})` };
}
module.exports = { episode, plan, harmStop, catOf, invCount };
if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'episode') console.log(JSON.stringify(episode(arg), null, 1));
  else if (cmd === 'plan') console.log(JSON.stringify(plan(arg), null, 1));
}
