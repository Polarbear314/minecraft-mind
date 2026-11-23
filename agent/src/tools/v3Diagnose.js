// v3 diagnosis D1-D3 (docs/sandbox-plan-v3-2026-11-22.md, follow-up). Read-only over the sandbox logs.
//   node src/tools/v3Diagnose.js [sandboxDir] [episodesFile]
// D1 dusk readiness: blocks, food, health, food carried at the start of the prep window (DUSK-2400) and at dusk;
//    ticks from dusk to enclosed; each death classed day / night by the last tick before it.
// D2 hunting efficiency: swingAt ticks, swings that land ("swung at") vs chasing ("closing in"), raw-food gains
//    per 100 swingAt ticks, swingAt->returnInside alternations, swingAt ticks near the border.
// D3 night hunger: food at dusk, share of night ticks with food 0, share of night ticks with food <= 6.
const fs = require('fs');
const path = require('path');
const SB = process.argv[2] || path.resolve(__dirname, '../../../sandbox');
const EPF = process.argv[3] || path.join(SB, 'episodes-v3.jsonl');
const DUSK = 11800, PREP = 2400, DAWN = 23000;

const eps = fs.readFileSync(EPF, 'utf8').trim().split('\n').map(JSON.parse).filter((e) => !e.smoke);
eps.forEach((e, i) => { e.n = i + 1; e.t0 = Date.parse(e.playStart || e.start); e.t1 = Date.parse(e.playEnd || e.end); });

const tickFiles = fs.readdirSync(path.join(SB, 'logs')).filter((f) => /^ticks-.*\.jsonl$/.test(f)).map((f) => path.join(SB, 'logs', f));
const ticks = [];
for (const f of tickFiles) for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
  if (!l) continue;
  let t; try { t = JSON.parse(l); } catch { continue; }
  t.ms = Date.parse(t.ts);
  ticks.push(t);
}
ticks.sort((a, b) => a.ms - b.ms);

const night = (t) => t.isDay === false || (t.tod != null && t.tod >= DUSK && t.tod < DAWN);
const rawFood = (t) => t.foodCarried || 0;
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const r = (v, d = 2) => (v == null ? null : +v.toFixed(d));

const rows = [];
for (const e of eps) {
  const T = ticks.filter((t) => t.ms >= e.t0 && t.ms <= e.t1);
  const alive = T.filter((t) => t.health != null && t.health > 0);
  const prep = T.find((t) => t.isDay && t.tod != null && t.tod >= DUSK - PREP && t.tod < DUSK);
  const duskI = T.findIndex((t) => night(t));
  const dusk = duskI >= 0 ? T[duskI] : null;
  let toEnclosed = null;
  if (duskI >= 0) { const j = T.slice(duskI).findIndex((t) => t.aff && t.aff.enclosed); toEnclosed = j >= 0 ? j : 'never'; }
  const deaths = (e.deathTimes || []).map((d) => {
    const ms = Date.parse(d); const before = T.filter((t) => t.ms < ms && t.health != null).pop();
    return before ? (night(before) ? 'night' : 'day') + '@' + (before.tod != null ? before.tod : '?') : '?';
  });
  const sw = T.filter((t) => t.action && t.action.type === 'swingAt');
  const swungHit = sw.filter((t) => t.result && /^swung at/.test(t.result.did || '')).length;
  const chasing = sw.filter((t) => t.result && /^closing in/.test(t.result.did || '')).length;
  let gains = 0, alt = 0;
  for (let i = 1; i < T.length; i++) {
    const g = rawFood(T[i]) - rawFood(T[i - 1]);
    if (g > 0 && T[i - 1].action && T[i - 1].action.type === 'swingAt') gains += g;
    const a = T[i - 1].action && T[i - 1].action.type, b = T[i].action && T[i].action.type;
    if (a === 'swingAt' && b === 'returnInside') alt++;
  }
  const swNearBorder = sw.filter((t) => t.border != null && t.border <= 4).length;
  const swLearned = sw.filter((t) => t.action.source === 'layer:survival').length;
  const N = T.filter(night).filter((t) => t.health != null);
  rows.push({
    n: e.n, arm: e.arm, fedAlive: r(e.fedAlive), deaths: e.deaths, eats: e.eats,
    // D1
    prepBlocks: prep && prep.aff ? prep.aff.blocks : null, prepFood: prep ? prep.food : null, prepHealth: prep ? r(prep.health, 1) : null, prepCarried: prep ? rawFood(prep) : null,
    duskBlocks: dusk && dusk.aff ? dusk.aff.blocks : null, duskFood: dusk ? dusk.food : null, duskHealth: dusk ? r(dusk.health, 1) : null, duskCarried: dusk ? rawFood(dusk) : null,
    ticksToEnclosed: toEnclosed, deathsWhen: deaths.join(' '),
    // D2
    swingTicks: sw.length, swingLearnedShare: sw.length ? r(swLearned / sw.length) : null, swungShare: sw.length ? r(swungHit / sw.length) : null,
    chaseShare: sw.length ? r(chasing / sw.length) : null, foodGainPer100Swing: sw.length ? r((100 * gains) / sw.length, 1) : null,
    swingToReturnInside: alt, swingNearBorder: swNearBorder,
    // D3
    nightTicks: N.length, nightFood0Share: N.length ? r(N.filter((t) => t.food === 0).length / N.length) : null,
    nightFoodLe6Share: N.length ? r(N.filter((t) => t.food <= 6).length / N.length) : null,
    aliveTicks: alive.length,
  });
}

const out = { generated: new Date().toISOString(), episodes: rows, byArm: {} };
for (const arm of ['L', 'H']) {
  const x = rows.filter((w) => w.arm === arm);
  const agg = {};
  for (const k of Object.keys(rows[0])) {
    if (['n', 'arm', 'deathsWhen'].includes(k)) continue;
    const v = x.map((w) => w[k]).filter((v) => typeof v === 'number');
    agg[k] = r(mean(v));
  }
  const dw = x.flatMap((w) => (w.deathsWhen ? w.deathsWhen.split(' ') : []));
  agg.deathsNight = dw.filter((d) => d.startsWith('night')).length;
  agg.deathsDay = dw.filter((d) => d.startsWith('day')).length;
  agg.neverEnclosed = x.filter((w) => w.ticksToEnclosed === 'never').length;
  agg.duskBlocksUnder8 = x.filter((w) => typeof w.duskBlocks === 'number' && w.duskBlocks < 8).length;
  agg.duskFoodUnder18 = x.filter((w) => typeof w.duskFood === 'number' && w.duskFood < 18).length;
  agg.duskCarriedNone = x.filter((w) => w.duskCarried === 0).length;
  out.byArm[arm] = agg;
}
console.log(JSON.stringify(out, null, 1));
