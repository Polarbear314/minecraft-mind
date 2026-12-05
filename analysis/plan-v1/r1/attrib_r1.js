// R1 post-score DESCRIPTIVE attribution (does not change any verdict): fall damage per acting decision (rows_mc window [tick, next)).
const fs = require('fs'); const path = require('path'); const MDLS = require('../model-directed-loop/mdl_score.js'); const AS = require('../multicycle/mc_arr_score.js');
const RUNS = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/r1-arr/runs/r1';
const rl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const out = {};
for (const d of fs.readdirSync(RUNS)) {
  const dir = path.join(RUNS, d); if (!fs.existsSync(path.join(dir, 'episode.json'))) continue; const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); if (rec.status !== 'ok') continue;
  const L = path.join(dir, 'logs'); const ticks = fs.readdirSync(L).filter((f) => /^ticks-/.test(f)).flatMap((f) => rl(path.join(L, f))).filter((t) => !t.event && t.ts >= rec.playStart && t.ts <= (rec.playEnd || '9')).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const gt = rl(path.join(dir, 'gt.jsonl')); const ev = []; for (let i = 1; i < gt.length; i++) { const x = (gt[i].dmg || 0) - (gt[i - 1].dmg || 0); if (x > 0) ev.push({ ms: (Date.parse(gt[i - 1].ts) + Date.parse(gt[i].ts)) / 2, hp: x / 10 }); }
  const A = (out[rec.arm] = out[rec.arm] || {});
  for (const e of ev) {
    let ti = -1; for (let j = 0; j < ticks.length; j++) { if (Date.parse(ticks[j].ts) <= e.ms) ti = j; else break; }
    let k = 'before-first-tick';
    if (ti >= 0) { const t = ticks[ti]; const a = t.action || {}; const c = MDLS.catOf(t); const dirn = a.type === 'walk' ? ((a.prov || {}).key || '').replace('walk ', '') || a.dir : null;
      k = `${a.layer}:${a.type}${a.type === 'walk' ? `(${AS.groundClass(t.aff && t.aff.ground && t.aff.ground[dirn])})` : ''}/${c}`; }
    A[k] = Math.round(((A[k] || 0) + e.hp) * 10) / 10;
  }
}
for (const [a, x] of Object.entries(out)) console.log(a, JSON.stringify(Object.fromEntries(Object.entries(x).sort((p, q) => q[1] - p[1]))));
