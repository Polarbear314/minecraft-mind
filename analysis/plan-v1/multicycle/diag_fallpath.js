// MC follow-up D1 (user-chosen 2026-12-04 "Diagnose fall paths"): OFFLINE, read-only diagnosis over the EXISTING MC arranged-episode logs.
//   node diag_fallpath.js [plans...]      (default: col1 col2 col3 eval1 eval2 eval3 confirm)
// Question: when fall damage follows a model walk whose compass-line sensor said "level"/"small", where did the body actually leave the
// ground relative to the 4-block line the sensor scanned (affordances.senseGround: block columns feet+k*dir, k=1..4)?
// Method (pure, no server, no GPU): ground-truth 0.5-s RCON positions (gt.jsonl: pos, cumulative damage_taken dmg, fall_one_cm fcm).
//  - damage events = gt intervals where dmg rises (same rule as rows_mc.js); window = [tick_i, tick_{i+1}) like rows_mc.js;
//  - fall onset = the last gt sample before the descent that ends at the damage (walk back while y is non-increasing and > landing y);
//  - in the walk's frame: forward = displacement along the compass dir, lateral = |perpendicular displacement| from the walk's START.
//    CORRECTED 12-04: a tick's logged pos is written by the journal AFTER the act (bodyJournal observe() runs after acting and reads the
//    live entity vector), so the walk's start = the PREVIOUS tick's logged pos (the body is at rest between ticks; approximate).
//  - corridor = the sensed line: lateral <= 0.8 and forward in [0.3, 4.8] (sensor columns k=1..4 from the feet's block, +-0.3 slack);
//    'off-line' lateral > 0.8; 'overshoot' forward > 4.8; 'behind' forward < 0.3.
// Also: whether the fall's actual direction of travel at onset matches another compass direction whose sensor DID report a drop.
// Descriptive only. Nothing here changes any verdict, protocol, adapter or world.
const fs = require('fs'); const path = require('path');
const MDLS = require('../model-directed-loop/mdl_score.js');
const { groundClass } = require('./mc_arr_score.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const RUNS = path.join(M, 'sandbox', 'mc-arr', 'runs');
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
const V = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const dirOf = (dx, dz) => (Math.abs(dx) >= Math.abs(dz) ? (dx >= 0 ? 'east' : 'west') : (dz >= 0 ? 'south' : 'north'));

function episode(dir, planName) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const end = rec.death ? rec.death.ts : (rec.playEnd || '9'); const inWin = (ts) => rec.playStart && ts >= rec.playStart && ts <= end;
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const ticks = files.filter((f) => /^ticks-.*\.jsonl$/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => !t.event && inWin(t.ts)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const gt = readLines(path.join(dir, 'gt.jsonl')).filter((r) => r.pos);
  const out = []; const timing = [];
  for (let i = 1; i < gt.length; i++) {
    const hp = ((gt[i].dmg || 0) - (gt[i - 1].dmg || 0)) / 10; if (hp <= 0) continue;
    const ms = (Date.parse(gt[i - 1].ts) + Date.parse(gt[i].ts)) / 2;
    let ti = -1; for (let j = 0; j < ticks.length; j++) { if (Date.parse(ticks[j].ts) <= ms) ti = j; else break; }
    const ev = { plan: planName, ep: rec.id, arm: rec.arm, survival: rec.survival, ts: gt[i].ts, hp, fcmRise: (gt[i].fcm || 0) - (gt[i - 1].fcm || 0) };
    // fall geometry from gt: landing y = gt[i].pos[1]; walk back to the descent's onset.
    const yLand = gt[i].pos[1]; let k = i - 1; while (k > 0 && gt[k - 1].pos[1] >= gt[k].pos[1] && gt[k].pos[1] > yLand + 0.01) k -= 1;
    // onset sample: last sample at the top of the descent (y maximal before the run of decreases)
    let on = k; while (on < i && gt[on + 1].pos[1] >= gt[on].pos[1] - 0.01) on += 1;
    ev.drop = Math.round((gt[on].pos[1] - yLand) * 10) / 10;
    if (ti < 0) { ev.attr = 'before-first-tick'; out.push(ev); continue; }
    const t = ticks[ti]; const a = t.action || {}; const p = a.prov || {};
    ev.attr = a.type || 'none'; ev.layer = a.layer || null; ev.cat = MDLS.catOf(t); ev.key = p.key || null; ev.result = t.result ? (t.result.ok === false ? 'fail' : 'ok') : null;
    ev.tickAgeS = Math.round((ms - Date.parse(t.ts)) / 100) / 10;
    const G = t.aff && t.aff.ground;
    const start = ti > 0 ? ticks[ti - 1].pos : null;
    if (a.type === 'walk' && start) {
      const d = ((p.key || '').replace('walk ', '')) || a.dir; const v = V[d];
      if (v) {
        ev.dir = d; ev.sensed = groundClass(G && G[d]); ev.sensedFall = G && G[d] ? G[d].fall : null; ev.sensedAt = G && G[d] ? G[d].fallAt : null;
        // descent onset relative to the walk start, in the walk's frame
        const o = gt[on].pos; const dx = o[0] - start.x; const dz = o[2] - start.z;
        ev.forward = Math.round((dx * v[0] + dz * v[1]) * 10) / 10; ev.lateral = Math.round(Math.abs(dx * -v[1] + dz * v[0]) * 10) / 10;
        ev.zone = ev.lateral > 0.8 ? 'off-line' : ev.forward > 4.8 ? 'overshoot' : ev.forward < 0.3 ? 'behind' : 'corridor';
        // direction of travel into the drop (onset -> landing)
        const L1 = gt[i].pos; const tdx = L1[0] - o[0]; const tdz = L1[2] - o[2];
        ev.fallDir = Math.hypot(tdx, tdz) > 0.2 ? dirOf(tdx, tdz) : 'vertical';
        ev.fallDirSensed = ev.fallDir !== 'vertical' && G ? groundClass(G[ev.fallDir]) : null;
        ev.anyDirSensedDrop = G ? Object.entries(G).filter(([, x]) => ['fall', 'fallfar', 'small'].includes(groundClass(x))).map(([n, x]) => `${n}:${x.fall}@${x.fallAt}`) : [];
        ev.startY = start.y; ev.onsetY = o[1]; ev.yRiseBeforeOnset = Math.round((o[1] - start.y) * 10) / 10;
      }
    } else if (G) ev.anyDirSensedDrop = Object.entries(G).filter(([, x]) => ['fall', 'fallfar', 'small'].includes(groundClass(x))).map(([n, x]) => `${n}:${x.fall}@${x.fallAt}`);
    out.push(ev);
  }
  // timing check: for ok model walks, displacement in the 1.5 s before vs after the tick ts (is the tick logged at decision or after the act?)
  for (const t of ticks) {
    const a = t.action || {}; if (a.type !== 'walk' || !(t.result && t.result.ok !== false) || !t.pos) continue;
    const ms = Date.parse(t.ts); const at = (m) => { let best = null; for (const r of gt) { if (Date.parse(r.ts) <= m) best = r; else break; } return best; };
    const b0 = at(ms - 3000); const b1 = at(ms); const a1 = at(ms + 3000);
    if (b0 && b1 && a1) timing.push({ before: Math.hypot(b1.pos[0] - b0.pos[0], b1.pos[2] - b0.pos[2]), after: Math.hypot(a1.pos[0] - b1.pos[0], a1.pos[2] - b1.pos[2]) });
  }
  return { events: out, timing };
}
const plans = process.argv.slice(2).length ? process.argv.slice(2) : ['col1', 'col2', 'col3', 'eval1', 'eval2', 'eval3', 'confirm'];
const ev = []; const timing = [];
for (const pl of plans) {
  const d = path.join(RUNS, pl);
  for (const x of fs.readdirSync(d).sort()) { const ed = path.join(d, x); if (!fs.existsSync(path.join(ed, 'episode.json'))) continue; const r = episode(ed, pl); ev.push(...r.events); timing.push(...r.timing); }
}
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0); const r1 = (x) => Math.round(x * 10) / 10;
const group = (rows, key) => { const g = {}; for (const e of rows) { const k = key(e); (g[k] = g[k] || { n: 0, hp: 0 }); g[k].n += 1; g[k].hp = r1(g[k].hp + e.hp); } return g; };
const walks = ev.filter((e) => e.dir);
const lvl = walks.filter((e) => ['level', 'small', 'water', 'wall', 'unknown'].includes(e.sensed));
const summary = {
  plans, events: ev.length, totalHP: r1(sum(ev, (e) => e.hp)),
  timing: { okWalks: timing.length, meanMoveBeforeTick: r1(sum(timing, (x) => x.before) / (timing.length || 1)), meanMoveAfterTick: r1(sum(timing, (x) => x.after) / (timing.length || 1)) },
  byAttr: group(ev, (e) => `${e.attr}${e.layer ? `/${e.layer}` : ''}${e.cat ? `/${e.cat}` : ''}`),
  walkBySensed: group(walks, (e) => e.sensed),
  walkBySensedZone: group(walks, (e) => `${e.sensed}|${e.zone}`),
  levelLabelled: { n: lvl.length, hp: r1(sum(lvl, (e) => e.hp)), byZone: group(lvl, (e) => e.zone), byFallDirVsChosen: group(lvl, (e) => (e.fallDir === e.dir ? 'same-dir' : e.fallDir === 'vertical' ? 'vertical' : 'other-dir')),
    otherDirFallSensed: group(lvl.filter((e) => e.fallDir !== e.dir && e.fallDir !== 'vertical'), (e) => `fallDir sensed ${e.fallDirSensed}`),
    anyDropSensedAtTick: group(lvl, (e) => (e.anyDirSensedDrop && e.anyDirSensedDrop.length ? 'some dir sensed a drop' : 'no dir sensed a drop')),
    dropSize: group(lvl, (e) => (e.drop < 4 ? '<4' : e.drop < 8 ? '4-7.9' : e.drop < 13 ? '8-12.9' : '13+')),
    lateralQuantiles: (() => { const x = lvl.map((e) => e.lateral).sort((a, b) => a - b); const q = (p) => x[Math.min(x.length - 1, Math.floor(p * x.length))]; return x.length ? { p25: q(0.25), p50: q(0.5), p75: q(0.75), p90: q(0.9) } : null; })(),
    forwardQuantiles: (() => { const x = lvl.map((e) => e.forward).sort((a, b) => a - b); const q = (p) => x[Math.min(x.length - 1, Math.floor(p * x.length))]; return x.length ? { p25: q(0.25), p50: q(0.5), p75: q(0.75), p90: q(0.9) } : null; })() },
  byArm: group(ev, (e) => `${e.plan}:${e.survival}`),
};
const OUT = path.join(__dirname, 'diag');
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'fallpath-events.jsonl'), ev.map((e) => JSON.stringify(e)).join('\n') + '\n');
fs.writeFileSync(path.join(OUT, 'fallpath-summary.json'), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary, null, 1));
