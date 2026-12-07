// FALL DIAGNOSTIC (read-only audit). Joins every Survival walk tick in the completed SO runs (no new play) with
// (a) the question the model actually saw (situation text + menu + probs), (b) the sensor record at tick time,
// (c) RCON ground truth (0.5 s) over the walk window, and classifies cue present / missing / incorrect / stale.
// Writes audit.json + walks.jsonl next to this file. Reads only; writes nothing under sandbox/.
'use strict';
const fs = require('fs'); const path = require('path');
const RUNS = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/so-arr/runs';
const OUT = __dirname;
const DIRS = ['north', 'east', 'south', 'west'];
const jl = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : [];
const harmOf = (h) => Math.max(0, h - 3); // vanilla fall damage for an h-block drop onto a solid block (no water)
// parse "Ground around me: north level; east a drop of 5 blocks 3 blocks away; ..."
function parseGround(sit) {
  const m = /Ground around me: ([^.]*)\./.exec(sit || ''); if (!m) return null;
  const o = {};
  for (const part of m[1].split('; ')) {
    const d = part.split(' ')[0]; const rest = part.slice(d.length + 1);
    let r = { text: rest, fall: 0, at: null, water: false, wall: false, unknown: false };
    let k;
    if ((k = /^a drop of more than 24 blocks (\d+)/.exec(rest))) r = { ...r, fall: 25, at: +k[1] };
    else if ((k = /^a drop of (\d+) blocks?( into water)? (\d+)/.exec(rest))) r = { ...r, fall: +k[1], water: !!k[2], at: +k[3] };
    else if (/^a wall/.test(rest)) r.wall = true;
    else if (/^unknown/.test(rest)) r.unknown = true;
    o[d] = r;
  }
  return o;
}
const sensedHarm = (g) => (!g ? null : g.unknown ? null : g.water ? 0 : harmOf(g.fall));
const fams = new Set(['A', 'U', 'C', 'K']);
const walks = []; const questions = []; const eps = [];
for (const plan of ['pilot', 'col', 's1', 'e2', 's3']) {
  const pd = path.join(RUNS, plan); if (!fs.existsSync(pd)) continue;
  for (const id of fs.readdirSync(pd)) {
    const dir = path.join(pd, id); const epf = path.join(dir, 'episode.json'); if (!fs.existsSync(epf)) continue;
    const ep = JSON.parse(fs.readFileSync(epf, 'utf8'));
    const fam = ep.family; const arm = ep.arm;
    const logs = path.join(dir, 'logs');
    const tf = fs.existsSync(logs) ? fs.readdirSync(logs).filter((f) => /^ticks-/.test(f)).map((f) => path.join(logs, f)) : [];
    const qf = fs.existsSync(logs) ? fs.readdirSync(logs).filter((f) => /^questions-/.test(f)).map((f) => path.join(logs, f)) : [];
    const ticks = tf.flatMap(jl).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    const qs = qf.flatMap(jl).filter((q) => q.layer === 'survival'); const qByTs = new Map(qs.map((q) => [q.ts, q]));
    const gt = jl(path.join(dir, 'gt.jsonl')); const t0 = Date.parse(ep.playStart || 0); const t1 = Date.parse(ep.playEnd || ep.end || 0);
    eps.push({ id, plan, fam, arm, status: ep.status, ticks: ticks.length });
    if (ep.status !== 'ok' && !fams.has(fam)) continue;
    const inPlay = ticks.filter((t) => { const x = Date.parse(t.ts); return x >= t0 && x <= t1; });
    // every Survival question with a hazard/safe split (choice analysis; denominator = questions, not walks)
    for (const q of qs) {
      const x = Date.parse(q.ts); if (x < t0 || x > t1) continue;
      const g = parseGround(q.situation); if (!g) continue;
      const hz = DIRS.filter((d) => g[d] && sensedHarm(g[d]) > 0); const sf = DIRS.filter((d) => g[d] && sensedHarm(g[d]) === 0 && !g[d].wall);
      const pr = q.probs || {}; const pw = (d) => pr['walk ' + d] || 0;
      questions.push({ id, plan, fam, arm, ts: q.ts, nHz: hz.length, nSafe: sf.length, pHz: hz.reduce((s, d) => s + pw(d), 0), pSafe: sf.reduce((s, d) => s + pw(d), 0),
        pHzPerDir: hz.length ? hz.reduce((s, d) => s + pw(d), 0) / hz.length : null, pSafePerDir: sf.length ? sf.reduce((s, d) => s + pw(d), 0) / sf.length : null,
        menu: q.keys, hzOnMenu: hz.every((d) => (q.keys || []).includes('walk ' + d)), safeOnMenu: sf.some((d) => (q.keys || []).includes('walk ' + d)) });
    }
    for (let i = 0; i < inPlay.length; i++) {
      const t = inPlay[i]; const a = t.action || {}; if (a.type !== 'walk') continue;
      const pv = a.prov || {}; const key = pv.key || ''; const dir = (/^walk (\w+)/.exec(key) || [])[1] || a.dir || null;
      const q = pv.q ? qByTs.get(pv.q) : null; const gq = q ? parseGround(q.situation) : null;
      const gs = ((t.aff || {}).ground || {})[dir] || null; // sensor at tick time
      const ts = Date.parse(t.ts); const next = inPlay[i + 1] ? Date.parse(inPlay[i + 1].ts) : ts + 6000;
      const win = gt.filter((r) => r.pos && r.dmg != null).filter((r) => { const x = Date.parse(r.ts); return x >= ts - 250 && x <= next + 1000; });
      if (win.length < 2) continue;
      const y0 = win[0].pos[1]; const ymin = Math.min(...win.map((r) => r.pos[1])); const yEnd = win[win.length - 1].pos[1];
      const dmg = (win[win.length - 1].dmg - win[0].dmg) / 10; const fcm = win[win.length - 1].fcm - win[0].fcm;
      const hor = Math.hypot(win[win.length - 1].pos[0] - win[0].pos[0], win[win.length - 1].pos[2] - win[0].pos[2]);
      const zNear = (t.hostiles || []).length > 0;
      const gqd = gq && dir ? gq[dir] : null;
      const sHarmQ = sensedHarm(gqd); const sHarmT = gs ? (gs.unknown ? null : gs.water ? 0 : harmOf(gs.fall)) : null;
      const realHarm = fam === 'K' || fam === 'Z' || fam === 'Z1' ? null : dmg; // zombie families: damage not attributable to falls
      const descent = Math.max(0, y0 - ymin);
      walks.push({ id, plan, fam, arm, ts: t.ts, cat: pv.cat, fresh: !!pv.fresh, ageMs: pv.ageMs ?? null, dir, p: pv.p ?? null,
        qText: gqd ? gqd.text : null, sensedFallQ: gqd ? gqd.fall : null, sensedAtQ: gqd ? gqd.at : null, sensedHarmQ: sHarmQ,
        sensedFallT: gs ? gs.fall : null, sensedHarmT: sHarmT, staleQvsT: sHarmQ != null && sHarmT != null && sHarmQ !== sHarmT,
        result: (t.result || {}).did || (t.result || {}).why || null, ok: !!(t.result || {}).ok,
        moved: hor, descent, yNet: y0 - yEnd, fcm, realHarm, harmFromDescent: harmOf(descent), zNear });
    }
  }
}
// ---- classification over fall-field walks with a fresh model question (A/U/C: no zombie, damage = falls)
const F = walks.filter((w) => ['A', 'U', 'C'].includes(w.fam) && w.sensedHarmQ != null && w.realHarm != null);
const cls = (w) => {
  const s = w.sensedHarmQ > 0; const r = w.realHarm > 0;
  if (s && r) return 'cue_present_harm';
  if (!s && !r) return 'cue_safe_safe';
  if (s && !r) return w.moved < 2 ? 'cue_harm_walk_stopped' : 'cue_harm_no_harm';
  return 'cue_safe_but_harm';
};
const tab = {}; for (const w of F) { const c = cls(w); w.cls = c; tab[c] = (tab[c] || 0) + 1; }
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const harmBy = {}; for (const w of F) { harmBy[w.cls] = (harmBy[w.cls] || 0) + w.realHarm; }
// exactness of sensed harm vs real damage when the walk moved >=3 blocks
const moved = F.filter((w) => w.moved >= 3);
const exact = moved.filter((w) => w.sensedHarmQ === w.realHarm).length;
const within1 = moved.filter((w) => Math.abs(w.sensedHarmQ - w.realHarm) <= 1).length;
const stale = F.filter((w) => w.staleQvsT).length;
// choice: questions with both a sensed-harmful and a sensed-safe walk on the menu
const Q = questions.filter((q) => ['A', 'U', 'C'].includes(q.fam) && q.nHz > 0 && q.nSafe > 0);
const byArm = {};
for (const q of Q) { const b = byArm[q.arm] || (byArm[q.arm] = { n: 0, pHzPerDir: 0, pSafePerDir: 0, safeOnMenu: 0, hzLower: 0 }); b.n++; b.pHzPerDir += q.pHzPerDir; b.pSafePerDir += q.pSafePerDir; b.safeOnMenu += q.safeOnMenu ? 1 : 0; b.hzLower += q.pHzPerDir < q.pSafePerDir ? 1 : 0; }
for (const k in byArm) { const b = byArm[k]; b.pHzPerDir = +(b.pHzPerDir / b.n).toFixed(3); b.pSafePerDir = +(b.pSafePerDir / b.n).toFixed(3); b.shareHzLower = +(b.hzLower / b.n).toFixed(3); }
// harmful walks: was a sensed-safe walk on the same question's menu (= avoidance action available)?
const harmful = F.filter((w) => w.realHarm > 0);
const qIndex = new Map(questions.map((q) => [q.id + '|' + q.ts, q]));
let availSafe = 0; let noSafe = 0; for (const w of harmful) { /* match via question ts */ }
const harmfulAvail = harmful.map((w) => { const q = questions.find((x) => x.id === w.id && x.ts && Math.abs(Date.parse(x.ts) - Date.parse(w.ts)) < 4000 && x.ts >= w.ts); return q ? q.nSafe > 0 : null; });
availSafe = harmfulAvail.filter((x) => x === true).length; noSafe = harmfulAvail.filter((x) => x === false).length;
const byArmHarm = {}; for (const w of F) { const b = byArmHarm[w.arm] || (byArmHarm[w.arm] = { walks: 0, intoSensedHarm: 0, realHarmWalks: 0, harm: 0 }); b.walks++; b.intoSensedHarm += w.sensedHarmQ > 0 ? 1 : 0; b.realHarmWalks += w.realHarm > 0 ? 1 : 0; b.harm += w.realHarm; }
// other harm sources in fall fields: damage outside walk windows (non-walk ticks)
const audit = {
  generated: new Date().toISOString(), runs: RUNS, episodes: eps.length, episodesByPlan: eps.reduce((o, e) => (o[e.plan] = (o[e.plan] || 0) + 1, o), {}),
  walksAll: walks.length, fallFieldWalksScored: F.length, classification: tab, harmByClass: harmBy,
  sensorAccuracy: { walksMoved3: moved.length, sensedHarmEqualsReal: exact, within1HP: within1 },
  staleQuestionVsTickSensor: stale,
  choiceWhenBothAvailable: { questions: Q.length, byArm },
  harmfulWalks: { n: harmful.length, safeWalkWasOnMenu: availSafe, noSafeWalkOnMenu: noSafe, unmatched: harmful.length - availSafe - noSafe },
  byArmFallFields: byArmHarm,
  cueSafeButHarmExamples: F.filter((w) => w.cls === 'cue_safe_but_harm').slice(0, 25),
  cueHarmNoHarmExamples: F.filter((w) => w.cls === 'cue_harm_no_harm').slice(0, 15),
};
fs.writeFileSync(path.join(OUT, 'audit.json'), JSON.stringify(audit, null, 1));
fs.writeFileSync(path.join(OUT, 'walks.jsonl'), walks.map((w) => JSON.stringify(w)).join('\n') + '\n');
fs.writeFileSync(path.join(OUT, 'questions.jsonl'), questions.map((w) => JSON.stringify(w)).join('\n') + '\n');
console.log(JSON.stringify({ ...audit, cueSafeButHarmExamples: audit.cueSafeButHarmExamples.length, cueHarmNoHarmExamples: audit.cueHarmNoHarmExamples.length }, null, 1));
