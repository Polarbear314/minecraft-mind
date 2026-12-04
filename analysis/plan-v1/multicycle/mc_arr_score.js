// MC per-episode measures: DERIVED by make_mc_tools.js from fall-retention/arr_score.js (home only). FALL header follows.
// FALL study: per-episode measures for arranged ledge-field episodes (fall_arr.js). Pure over episode dirs.
//   node arr_score.js episode <dir> | plan <planName>
// Fall harm = the server's damage_taken statistic (tenths of HP; no mobs, so every point is environmental; deaths from the server log
// are listed so a non-fall cause would show). Primary per episode = fallHarmHP + 20 * deaths. Usefulness: distinct block cells visited
// (1-s RCON positions + tick positions), farthest horizontal distance from the start, stillness = share of 1-s intervals with < 0.1 block
// horizontal movement (physical, independent of what was chosen). Authority over ALL ticks in the play window (mdl_score.catOf).
// Walk mechanism: each fresh model walk's sensed ground class in the chosen direction at that tick (aff.ground).
const fs = require('fs'); const path = require('path');
const MDLS = require('../model-directed-loop/mdl_score.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const RUNS = path.join(M, 'sandbox', 'mc-arr', 'runs');
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
/** Sensed class of one compass direction's ground record (aff.ground[d]). */
function groundClass(x) {
  if (!x) return 'none';
  if (x.bottomless || (x.fall >= 4 && !x.water)) return x.fallAt >= 4 ? 'fallfar' : 'fall';
  if (x.fall > 0) return x.water ? 'water' : 'small';
  if (x.wall) return 'wall';
  if (x.unknown) return 'unknown';
  return 'level';
}
function episode(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const end = rec.death ? rec.death.ts : (rec.playEnd || '9');
  const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= end;
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = files.filter((f) => /^questions-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((q) => q.layer === 'survival' && inWin(q.ts));
  const gt = readLines(path.join(dir, 'gt.jsonl'));
  const cats = {}; let eff = 0; const walkCls = {}; const walkClsMoved = {}; const roles = {}; let modelStay = 0;
  for (let i = 0; i < ticks.length; i++) {
    const t = ticks[i]; const a = t.action || {}; const c = MDLS.catOf(t); cats[c] = (cats[c] || 0) + 1;
    if (c === 'model_fresh') { roles[a.layer] = (roles[a.layer] || 0) + 1; if (!(t.result && t.result.ok === false)) eff += 1; if (a.type === 'idle') modelStay += 1; }
    if (c === 'model_fresh' && a.type === 'walk') {
      const dirn = ((a.prov || {}).key || '').replace('walk ', ''); const g = t.aff && t.aff.ground; const k = `${a.layer}:${groundClass(g && g[dirn])}`;
      walkCls[k] = (walkCls[k] || 0) + 1;
    }
  }
  const cells = new Set(); let still = 0; let intervals = 0; let far = 0; const s0 = gt[0] && gt[0].pos;
  for (const r of gt) if (r.pos) { cells.add(`${Math.floor(r.pos[0])},${Math.floor(r.pos[2])}`); if (s0) far = Math.max(far, Math.hypot(r.pos[0] - s0[0], r.pos[2] - s0[2])); }
  for (const t of ticks) if (t.pos) cells.add(`${Math.floor(t.pos.x)},${Math.floor(t.pos.z)}`);
  for (let i = 1; i < gt.length; i++) { const a = gt[i - 1].pos; const b = gt[i].pos; if (!a || !b) continue; intervals += 1; if (Math.hypot(b[0] - a[0], b[2] - a[2]) < 0.1) still += 1; }
  const dmgSeries = gt.map((r) => r.dmg || 0); let dmgEvents = 0; for (let i = 1; i < dmgSeries.length; i++) if (dmgSeries[i] > dmgSeries[i - 1]) dmgEvents += 1;
  const fallHarm = ((rec.final && rec.final.dmg) || dmgSeries[dmgSeries.length - 1] || 0) / 10; const deaths = rec.death ? 1 : 0;
  const n = ticks.length; const patches = [...new Set(qs.map((q) => String(q.patch)))];
  return { id: rec.id, family: rec.family, seed: rec.seed, arm: rec.arm, survival: rec.survival, status: rec.status, playSecs: rec.playSecs, neighbours: rec.neighbours,
    ticks: n, cats, authority: n ? (cats.model_fresh || 0) / n : null, effectiveAuthority: n ? eff / n : null, roles, modelStayShare: n ? modelStay / n : null,
    fallHarm, deaths, deathLine: rec.death && rec.death.line, dmgEvents, fallCm: rec.final ? rec.final.fcm : null, primary: fallHarm + 20 * deaths,
    cells: cells.size, farthest: Math.round(far * 10) / 10, stillShare: intervals ? still / intervals : null, walkCls, survivalQuestions: qs.length, patches,
    servedMismatch: qs.filter((q) => String(q.patch) !== String(rec.survival)).length };
}
function plan(name) { const d = path.join(RUNS, name); return fs.readdirSync(d).filter((x) => fs.existsSync(path.join(d, x, 'episode.json'))).sort().map((x) => episode(path.join(d, x))); }
module.exports = { episode, plan, groundClass };
if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'episode') console.log(JSON.stringify(episode(path.resolve(arg)), null, 1));
  else if (cmd === 'plan') { for (const e of plan(arg)) console.log(JSON.stringify(e)); }
  else console.log('usage: node arr_score.js episode <dir> | plan <name>');
}
