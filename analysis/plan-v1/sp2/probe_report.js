// SP2 Stage A report: the frozen validity criteria over the forced-action probes (engineering controls only).
//   node probe_report.js   -> sandbox/sp2/probe-report.json
const fs = require('fs');
const path = require('path');
const DIR = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp2/probe';
const eps = fs.readdirSync(DIR).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(DIR, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
// 1. motor: open-ground server displacement per walk step, in its own direction
const dirOf = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };
const motor = {};
for (const a of Object.keys(dirOf)) {
  const st = eps.filter((e) => e.layout === 'A' && e.forced === a).flatMap((e) => e.steps).filter((s) => s.serverDelta);
  const along = st.map((s) => s.serverDelta[0] * dirOf[a][0] + s.serverDelta[1] * dirOf[a][1]);
  motor[a] = { steps: st.length, meanAlong: r2(mean(along)), shareAtLeast1: r2(along.filter((x) => x >= 1).length / Math.max(1, along.length)) };
}
const stay = eps.filter((e) => e.layout === 'A' && e.forced === 'stay').flatMap((e) => e.steps).filter((s) => s.serverMoved != null);
motor.stay = { steps: stay.length, meanServerMoved: r2(mean(stay.map((s) => s.serverMoved))) };
// 2-3. outcome by (bearing, action) in layout A
const table = {};
for (const b of [0, 90, 180, 270]) {
  table[b] = {};
  for (const a of ['stay', '+x', '-x', '+z', '-z']) { const xs = eps.filter((e) => e.layout === 'A' && e.bearing === b && e.forced === a); table[b][a] = { n: xs.length, damage: xs.map((e) => e.damage), mean: r2(mean(xs.map((e) => e.damage))), deaths: xs.filter((e) => e.died).length }; }
}
const best = Object.fromEntries(Object.entries(table).map(([b, row]) => { const ks = Object.keys(row).filter((k) => row[k].n); ks.sort((x, y) => row[x].mean - row[y].mean); return [b, { best: ks[0], bestMean: row[ks[0]].mean, stayMean: row.stay.mean, worst: ks[ks.length - 1], worstMean: row[ks[ks.length - 1]].mean }]; }));
const bestSet = new Set(Object.values(best).map((x) => x.best));
const crit = {
  c1_motor: ['+x', '-x', '+z', '-z'].every((a) => motor[a].steps > 0 && motor[a].meanAlong >= 1 && motor[a].shareAtLeast1 >= 0.8),
  c2_bestDependsOnBearing: bestSet.size > 1 && Object.values(table).every((row) => { const ms = Object.values(row).map((x) => x.mean); return Math.max(...ms) - Math.min(...ms) >= 1; }),
  c3_betterThanStayEveryBearing: Object.values(best).every((x) => x.stayMean - x.bestMean >= 1),
};
const B = eps.filter((e) => e.layout === 'B').map((e) => ({ id: e.id, forced: e.forced, bearing: e.bearing, damage: e.damage, died: e.died, moved: e.moved, stillSteps: e.stillSteps, blockedSeen: e.steps.some((s) => s.obs.slice(4).some((v) => v === 1)) }));
const rep = { at: new Date().toISOString(), episodes: eps.length, motor, tableA: table, bestA: best, layoutB: B, criteria: crit, valid: Object.values(crit).every(Boolean) };
fs.writeFileSync('C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp2/probe-report.json', JSON.stringify(rep, null, 1));
console.log(JSON.stringify({ motor, bestA: best, criteria: crit, valid: rep.valid }, null, 1));
console.log('layout B:', B.map((x) => `${x.id}:${x.damage}${x.died ? 'D' : ''}/still${x.stillSteps}`).join(' '));
