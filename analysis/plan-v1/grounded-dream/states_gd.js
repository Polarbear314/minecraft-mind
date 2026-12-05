// GD: dream-state selection from the creature's OWN collection episodes (CPU; deterministic from the data and a fixed seed).
// A state = one real decision tick at which BOTH Survival and Gather questions were about the same body position (qpos within 0.5) and
// Survival's answer was fresh at that tick. Kept: the episode scenario (family, seed, region), qpos, each role's menu keys (Gather's
// 'nothing' is not probed: it is "let Survival act"), what each role actually chose, the question texts (for fidelity checks).
//   node states_gd.js <dreamName> <parentTag> <nWood> <nOther> <runDir1> [runDir2 ...]   -> plans/dream-<dreamName>.json
const fs = require('fs'); const path = require('path');
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const near = (a, b) => a && b && Math.hypot(a.x - b.x, a.z - b.z) <= 0.5 && Math.abs(a.y - b.y) <= 0.5;
function statesOf(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); if (rec.status !== 'ok') return [];
  const L = path.join(dir, 'logs'); const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const end = rec.death ? rec.death.ts : rec.playEnd; const inWin = (ts) => ts >= rec.playStart && ts <= end;
  const qs = new Map(files.filter((f) => /^questions-/.test(f)).flatMap((f) => readLines(path.join(L, f))).map((q) => [`${q.layer}|${q.ts}`, q]));
  const ticks = files.filter((f) => /^ticks-/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const out = [];
  for (const t of ticks) {
    const roles = ((t.action || {}).prov || {}).roles || {}; const rs = roles.survival; const rg = roles.gather;
    if (!rs || !rg || rs.status !== 'answered' || rg.status !== 'answered' || rs.uses !== 1) continue;
    const qS = qs.get(`survival|${rs.q}`); const qG = qs.get(`gather|${rg.q}`);
    if (!qS || !qG || !qS.qpos || !near(qS.qpos, qG.qpos)) continue;
    const fs1 = rs.acts ? rs.pick : rs.yieldWhy === 'nothing' ? 'nothing' : null; const fg = rg.acts && (t.action || {}).layer === 'gather' ? rg.pick : null;
    out.push({ sid: `${rec.id}@${t.ts}`, ep: { id: rec.id, family: rec.family, seed: rec.seed }, region: rec.region, tick: t.ts, qpos: qS.qpos,
      keys: { survival: qS.keys, gather: qG.keys.filter((k) => k !== 'nothing') }, factual: { survival: fs1, gather: fg }, wood: qG.keys.includes('dig log'),
      q: { survival: { ts: qS.ts, job: qS.job, situation: qS.situation, memories: qS.memories || [], keys: qS.keys, acts: qS.acts, probs: qS.probs }, gather: { ts: qG.ts, job: qG.job, situation: qG.situation, memories: qG.memories || [], keys: qG.keys, acts: qG.acts, probs: qG.probs } } });
  }
  return out;
}
function select(all, nWood, nOther, seed = 4242, perEp = 2) {
  const r = rng(seed); const sh = (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const take = (pool, n) => { const per = {}; const out = []; for (const s of sh(pool)) { if (out.length >= n) break; if ((per[s.ep.id] || 0) >= perEp) continue; per[s.ep.id] = (per[s.ep.id] || 0) + 1; out.push(s); } return out; };
  const w = take(all.filter((s) => s.wood), nWood); const o = take(all.filter((s) => !s.wood), nOther);
  return { states: [...w, ...o], eligible: { wood: all.filter((s) => s.wood).length, other: all.filter((s) => !s.wood).length } };
}
module.exports = { statesOf, select };
if (require.main === module) {
  const [name, parent, nW, nO, ...dirs] = process.argv.slice(2);
  const eps = dirs.flatMap((d) => (fs.existsSync(path.join(d, 'episode.json')) ? [d] : fs.readdirSync(d).map((x) => path.join(d, x)).filter((x) => fs.existsSync(path.join(x, 'episode.json')))));
  const all = eps.flatMap(statesOf); const { states, eligible } = select(all, Number(nW), Number(nO));
  const plan = { name, parent, H_MS: 10000, eligible, episodes: eps.length, states };
  fs.mkdirSync(path.join(__dirname, 'plans'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'plans', `dream-${name}.json`), JSON.stringify(plan, null, 1));
  console.log(JSON.stringify({ name, episodes: eps.length, eligible, selected: states.length, wood: states.filter((s) => s.wood).length, probes: states.reduce((a, s) => a + s.keys.survival.length + s.keys.gather.length, 0) }));
}
