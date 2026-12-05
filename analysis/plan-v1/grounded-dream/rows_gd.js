// GD: training rows for one cycle (PROTOCOL.md §5). CPU only, deterministic.   node rows_gd.js <cycle>
// Inputs (all the creature's OWN, from STATE.json for this cycle): the collection episodes of every cycle so far (accumulated own experience;
// train/dev by splits.json) and, for the dream arm, every dream run so far (probes.jsonl + the dream plan's states).
// REAL rows: a tick at which a role's own FRESH answer (uses 1) was its own sampled choice AND had a consequence:
//   Survival: it acted (pick) or chose 'nothing' (yielded the tick to the others);
//   Gather:   its act executed this tick (Survival had yielded), or it chose 'nothing' while Survival also yielded.
//   Outcome over [t, t + H) from the server's ground truth (gt.jsonl): y = harm + 20*death - KAPPA*moved - WOOD*logsMined.
// CRITIC (both arms): Q(role, class) = mean y over all accumulated TRAIN real rows of that role and class (n >= MIN, else the role mean);
//   class = rows_fall.classOf(key, situation) (walk:<sensed ground>, dig side, dig log, nothing, stay, ...). Association, confounded.
// DREAM rows (dream arm only): per (state, role), every probed option with status ok AND exact state fidelity (the forced tick's sensed ground
//   words and menu keys equal the original question's) gets its MEASURED y_probe; other shown options get Q(class). Targets:
//   target(option) = p_parent(option) * exp(-value(option) / BETA), computed in train_gd.py with the parent loaded.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const RF = require('../fall-retention/rows_fall.js');
const MDLS = require('../model-directed-loop/mdl_score.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const R = { H_MS: 10000, KAPPA: 0.1, WOOD: 3, DEATH: 20, MIN: 10, BETA: 2.0 };
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const gw = (s) => (String(s || '').match(/Ground around me: [^.]*\./) || [''])[0];
const sameKeys = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());

function outcome(gt, t0ms, deathMs) {
  const t1 = t0ms + R.H_MS; const w = gt.filter((g) => { const m = Date.parse(g.ts); return m >= t0ms - 600 && m <= t1; });
  if (w.length < 2) return null;
  const a = w[0]; const b = w[w.length - 1];
  const harm = Math.max(0, ((b.dmg || 0) - (a.dmg || 0)) / 10); const died = deathMs != null && deathMs >= t0ms && deathMs < t1;
  const moved = a.pos && b.pos ? Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]) : 0; const mined = Math.max(0, (b.logm || 0) - (a.logm || 0));
  const censored = !died && Date.parse(b.ts) < t1 - 1000; // the window runs past the episode's end
  return { harm, died, moved: Math.round(moved * 10) / 10, mined, censored, y: harm + (died ? R.DEATH : 0) - R.KAPPA * moved - R.WOOD * mined };
}
function realRows(dir, split) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); if (rec.status !== 'ok') return { rows: [], skipped: 'status' };
  const L = path.join(dir, 'logs'); const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const end = rec.death ? rec.death.ts : rec.playEnd; const inWin = (ts) => ts >= rec.playStart && ts <= end;
  const qs = new Map(files.filter((f) => /^questions-/.test(f)).flatMap((f) => readLines(path.join(L, f))).map((q) => [`${q.layer}|${q.ts}`, q]));
  const ticks = files.filter((f) => /^ticks-/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const gt = readLines(path.join(dir, 'gt.jsonl')); const deathMs = rec.death ? Date.parse(rec.death.ts) : null;
  const rows = []; const cnt = { censored: 0, missingQ: 0, badPatch: 0 };
  for (const t of ticks) {
    const a = t.action || {}; const roles = (a.prov || {}).roles || {}; const rs = roles.survival || {}; const rg = roles.gather || {};
    const sYield = rs.status === 'answered' && !rs.acts && rs.yieldWhy === 'nothing';
    const cands = [];
    if (rs.status === 'answered' && rs.uses === 1 && (rs.acts ? a.layer === 'survival' && MDLS.catOf(t) === 'model_fresh' : sYield)) cands.push(['survival', rs, rs.acts ? rs.pick : 'nothing']);
    if (rg.status === 'answered' && rg.uses === 1 && (rg.acts ? a.layer === 'gather' && MDLS.catOf(t) === 'model_fresh' : sYield && rg.yieldWhy === 'nothing')) cands.push(['gather', rg, rg.acts ? rg.pick : 'nothing']);
    for (const [role, r, key] of cands) {
      const q = qs.get(`${role}|${r.q}`); if (!q) { cnt.missingQ += 1; continue; }
      if (String(q.patch) !== String(rec.survival)) { cnt.badPatch += 1; continue; }
      const o = outcome(gt, Date.parse(t.ts), deathMs); if (!o || o.censored) { cnt.censored += 1; continue; }
      rows.push({ id: `real|${rec.id}|${role}|${t.ts}`, kind: 'real', split, role, ep: rec.id, ts: t.ts, actor: rec.survival, key, how: r.how || 'yield', cls: RF.classOf(key, q.situation), ...o,
        q: { job: q.job, situation: q.situation, memories: q.memories, keys: q.keys, acts: q.acts } });
    }
  }
  return { rows, cnt, ticks: ticks.length };
}
function critic(rows) {
  const cell = {}; const roleSum = {};
  for (const r of rows) { const k = `${r.role}|${r.cls}`; const c = (cell[k] = cell[k] || { n: 0, sum: 0, harm: 0, mined: 0, deaths: 0 }); c.n += 1; c.sum += r.y; c.harm += r.harm; c.mined += r.mined; c.deaths += r.died ? 1 : 0; const s = (roleSum[r.role] = roleSum[r.role] || { n: 0, sum: 0 }); s.n += 1; s.sum += r.y; }
  const base = Object.fromEntries(Object.entries(roleSum).map(([k, s]) => [k, s.sum / s.n])); const Q = {};
  for (const [k, c] of Object.entries(cell)) Q[k] = c.n >= R.MIN ? c.sum / c.n : base[k.split('|')[0]];
  return { base, Q, cells: Object.fromEntries(Object.entries(cell).map(([k, c]) => [k, { n: c.n, meanY: +(c.sum / c.n).toFixed(3), meanHarm: +(c.harm / c.n).toFixed(3), meanMined: +(c.mined / c.n).toFixed(3), deaths: c.deaths }])) };
}
const qOf = (C, role, key, sit) => { const k = `${role}|${RF.classOf(key, sit)}`; return C.Q[k] ?? C.base[role] ?? 0; };
function dreamRows(dreamDirs, C) {
  const out = []; const fid = { probes: 0, ok: 0, matched: 0, missing: 0, failed: 0, factual: 0 };
  for (const { planFile, probesFile } of dreamDirs) {
    const plan = JSON.parse(fs.readFileSync(planFile, 'utf8')); const st = Object.fromEntries(plan.states.map((s) => [s.sid, s]));
    const P = readLines(probesFile); const by = {};
    for (const p of P) {
      fid.probes += 1; if (p.status === 'failed') { fid.failed += 1; continue; } if (p.status === 'missing') { fid.missing += 1; continue; }
      fid.ok += 1; const s = st[p.sid]; if (!s) continue; const q0 = s.q[p.layer]; if (!q0.acts || !q0.job) throw new Error(`state ${p.sid} lacks the question's acts/job`);
      const match = p.ack && gw(p.ack.ground) === gw(q0.situation) && sameKeys(p.ack.keys, q0.keys); if (!match) continue;
      fid.matched += 1; if (p.factual) fid.factual += 1;
      const y = p.harm + (p.died ? R.DEATH : 0) - R.KAPPA * (p.moved || 0) - R.WOOD * (p.mined || 0);
      const k = `${p.sid}|${p.layer}`; (by[k] = by[k] || { s, layer: p.layer, vals: {} }).vals[p.key] = { y, harm: p.harm, died: p.died, moved: p.moved, mined: p.mined };
    }
    for (const [k, g] of Object.entries(by)) {
      const q0 = g.s.q[g.layer]; const measured = Object.keys(g.vals).length; if (measured < 2) continue; // a single measured option says nothing about the choice
      const value = q0.keys.map((key) => (g.vals[key] ? g.vals[key].y : qOf(C, g.layer, key, q0.situation)));
      out.push({ id: `dream|${plan.name}|${k}`, kind: 'dream', role: g.layer, ep: g.s.ep.id, dream: plan.name, measured, shown: q0.keys.length, value, vals: g.vals,
        q: { job: q0.job, situation: q0.situation, memories: q0.memories || [], keys: q0.keys, acts: q0.acts } });
    }
  }
  return { rows: out, fidelity: fid };
}
module.exports = { realRows, critic, dreamRows, outcome, R };
if (require.main === module) {
  const k = Number(process.argv[2]); const HERE = __dirname; const state = JSON.parse(fs.readFileSync(path.join(HERE, 'STATE.json'), 'utf8')); const SPL = require('./splits.json');
  const OUT = path.join(M, 'sandbox', 'gd-arr', 'fit', `c${k}`, 'rows'); fs.mkdirSync(OUT, { recursive: true });
  if (fs.existsSync(path.join(OUT, 'rows-report.json'))) throw new Error('rows for this cycle already built (one build per cycle)');
  const RUNS = path.join(M, 'sandbox', 'gd-arr', 'runs'); const real = { train: [], dev: [] }; const counts = {};
  for (let c = 1; c <= k; c++) {
    const plan = `col${c}`; const sp = SPL[`col${c}`];
    for (const [split, ids] of Object.entries(sp)) for (const seed of ids) {
      const dir = path.join(RUNS, plan, `${plan}-T-${seed}-P`); if (!fs.existsSync(path.join(dir, 'episode.json'))) { counts[`${plan}:${split}:absent`] = (counts[`${plan}:${split}:absent`] || 0) + 1; continue; }
      const r = realRows(dir, split); real[split].push(...r.rows); counts[`${plan}:${split}:episodes`] = (counts[`${plan}:${split}:episodes`] || 0) + 1;
      for (const [kk, v] of Object.entries(r.cnt || {})) counts[`${plan}:${kk}`] = (counts[`${plan}:${kk}`] || 0) + v;
    }
  }
  const C = critic(real.train);
  for (const r of [...real.train, ...real.dev]) r.value = r.q.keys.map((key) => qOf(C, r.role, key, r.q.situation)); // per shown option (critic)
  const dreams = []; for (let c = 1; c <= k; c++) { const pf = path.join(HERE, 'plans', `dream-d${c}.json`); const pr = path.join(M, 'sandbox', 'gd-arr', 'dreams', `d${c}`, 'probes.jsonl'); if (fs.existsSync(pf) && fs.existsSync(pr)) dreams.push({ planFile: pf, probesFile: pr }); }
  const D = dreamRows(dreams, C);
  const w = (f, rows) => fs.writeFileSync(path.join(OUT, f), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
  w('real-train.jsonl', real.train); w('real-dev.jsonl', real.dev); w('dream.jsonl', D.rows);
  const byRole = (rows) => rows.reduce((m, r) => { m[r.role] = (m[r.role] || 0) + 1; return m; }, {});
  const rep = { cycle: k, rule: R, counts, real: { train: real.train.length, dev: real.dev.length, trainByRole: byRole(real.train), devByRole: byRole(real.dev) }, critic: C, dream: { rows: D.rows.length, byRole: byRole(D.rows), fidelity: D.fidelity, plans: dreams.map((d) => path.basename(d.planFile)) },
    sha: crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, 'real-train.jsonl'))).update(fs.readFileSync(path.join(OUT, 'dream.jsonl'))).digest('hex') };
  fs.writeFileSync(path.join(OUT, 'rows-report.json'), JSON.stringify(rep, null, 1)); console.log(JSON.stringify({ real: rep.real, dream: rep.dream }));
}
