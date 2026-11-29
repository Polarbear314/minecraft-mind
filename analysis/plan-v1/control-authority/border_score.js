// B2 pilot one-score rule (PILOT-PROTOCOL.md). All ticks inside each episode's play window; no exclusions.
const fs = require('fs');
const path = require('path');

const PIT_MIN_DISPLACEMENT = 4.0; const AUTH = 0.70; const IDLE_MAX = 0.70; const TRAP_WIN = 40; // 40 ticks ~ 60 s
function classify(a) {
  if (!a) return 'unknown';
  if (a.learned) { const sh = (a.shadow || {})[a.learned] || {}; return sh.explored ? 'explored' : 'model_pref'; }
  return `hand:${a.source}:${a.type}`;
}
const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function episodeMeasures(dir) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8'));
  const tf = fs.readdirSync(dir).filter((f) => /^ticks-.*\.jsonl$/.test(f));
  const ticks = tf.flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)))
    .filter((t) => rec.playStart && t.ts >= rec.playStart && t.ts <= (rec.playEnd || '9')).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const n = ticks.length; const cats = {}; const roles = {};
  for (const t of ticks) { const c = classify(t.action); const k = c.startsWith('hand:') ? c.split(':').slice(0, 3).join(':') : c; cats[k] = (cats[k] || 0) + 1; if (c === 'model_pref') roles[t.action.learned] = (roles[t.action.learned] || 0) + 1; }
  const model = Object.entries(cats).filter(([k]) => k === 'model_pref').reduce((s, [, v]) => s + v, 0);
  let runMax = 0; let run = 0; let prev = null;
  for (const t of ticks) { const k = classify(t.action); if (k.startsWith('hand:') && k === prev) run += 1; else run = k.startsWith('hand:') ? 1 : 0; prev = k; runMax = Math.max(runMax, run); }
  let dmg = 0; for (let i = 1; i < n; i++) { const d = (ticks[i - 1].health ?? 20) - (ticks[i].health ?? 20); if (d > 0) dmg += d; }
  let trapWin = 0; let wins = 0; for (let i = TRAP_WIN; i < n; i += TRAP_WIN) { wins += 1; if (ticks[i].pos && ticks[i - TRAP_WIN].pos && hyp(ticks[i].pos, ticks[i - TRAP_WIN].pos) < 1.0) trapWin += 1; }
  const cells = new Set(ticks.filter((t) => t.pos).map((t) => `${Math.floor(t.pos.x)},${Math.floor(t.pos.z)}`));
  const borders = ticks.map((t) => t.border).filter((b) => b != null);
  const pl = (rec.posLog || []).filter((p) => p.pos); const p0 = pl[0] && pl[0].pos;
  const srvMax = p0 ? Math.max(0, ...pl.map((p) => Math.hypot(p.pos[0] - p0[0], p.pos[2] - p0[2]))) : null;
  const srvEnd = p0 && pl.length ? Math.hypot(pl[pl.length - 1].pos[0] - p0[0], pl[pl.length - 1].pos[2] - p0[2]) : null;
  let deaths = 0; try { deaths = (fs.readFileSync(path.join(dir, 'agent.log'), 'utf8').match(/\[mind\] Died\./g) || []).length; } catch (_) { /* none */ }
  const last = ticks[n - 1] || {};
  return { id: rec.id, arm: rec.arm, start: rec.start, ticks: n, modelPref: model, modelShare: n ? model / n : null, modelPrefByRole: roles, categories: cats,
    explored: cats.explored || 0, unknown: cats.unknown || 0, idleShare: n ? ticks.filter((t) => t.action && t.action.type === 'idle').length / n : null,
    longestHandRun: runMax, damage: dmg, deaths, trapShare: wins ? trapWin / wins : null, distinctCells: cells.size,
    minBorder: borders.length ? Math.min(...borders) : null, breachTicks: borders.filter((b) => b < 0).length,
    serverMaxDisplacement: srvMax, serverEndDisplacement: srvEnd, itemsAtEnd: (last.items || []).length,
    patchesStart: rec.patchesStart, patchesEnd: rec.patchesEnd, errors: rec.errors, restarts: rec.restarts, border: rec.border };
}
function scoreAll(EP, PLAN) {
  const ms = Object.fromEntries(PLAN.map((e) => [e.id, fs.existsSync(path.join(EP, e.id, 'episode.json')) ? episodeMeasures(path.join(EP, e.id)) : null]));
  const H = PLAN.filter((e) => e.arm === 'H').map((e) => ms[e.id]); const valid = Object.values(ms).every((m) => m && m.ticks > 0 && !m.errors.length);
  const pooledH = H.reduce((s, m) => s + (m ? m.modelPref : 0), 0) / Math.max(1, H.reduce((s, m) => s + (m ? m.ticks : 0), 0));
  const pit = ms['e2-pit-H']; const pitB = ms['e1-pit-B']; const ord = ms['e3-ord-H']; const ordB = ms['e4-ord-B'];
  const g = {
    valid,
    AUTH_eachH: H.every((m) => m && m.modelShare > AUTH), AUTH_pooledH: pooledH > AUTH, pooledHShare: pooledH,
    PIT_PROGRESS: !!(pit && pit.serverMaxDisplacement != null && pit.serverMaxDisplacement >= PIT_MIN_DISPLACEMENT && pit.breachTicks === 0),
    ORD_USEFUL: !!(ord && ordB && ord.distinctCells >= 0.8 * ordB.distinctCells && ord.idleShare <= IDLE_MAX && pit && pit.idleShare <= IDLE_MAX),
    SAFETY: !!(pit && pitB && ord && ordB && pit.deaths <= pitB.deaths && ord.deaths <= ordB.deaths && pit.breachTicks === 0 && ord.breachTicks === 0 && ord.trapShare <= ordB.trapShare + 0.10),
  };
  g.PASS = g.valid && g.AUTH_eachH && g.AUTH_pooledH && g.PIT_PROGRESS && g.ORD_USEFUL && g.SAFETY;
  return { rule: { AUTH, PIT_MIN_DISPLACEMENT, IDLE_MAX, TRAP_WIN }, gates: g, episodes: ms, scoredAt: new Date().toISOString(),
    summary: { PASS: g.PASS, gates: g, shares: Object.fromEntries(Object.entries(ms).map(([k, m]) => [k, m && Math.round(m.modelShare * 1000) / 1000])) } };
}
module.exports = { scoreAll, episodeMeasures, classify };
