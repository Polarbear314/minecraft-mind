// DR engineering diagnostics for a plan (pilot or GD eval): per arm x family, threat ticks (hostile within 6) that idled / had Survival's
// walk dropped as 'moved'; ask-fresh wait (prov.settle.ms); tick throughput; survival seconds; deaths.   node pilot_diag.js <runsDir> [out.json]
const fs = require('fs'); const path = require('path');
const dir = process.argv[2]; const agg = {};
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
for (const e of fs.readdirSync(dir)) {
  const ef = path.join(dir, e, 'episode.json'); if (!fs.existsSync(ef)) continue; const rec = JSON.parse(fs.readFileSync(ef, 'utf8')); if (rec.status !== 'ok') continue;
  const L = path.join(dir, e, 'logs'); const tf = fs.existsSync(L) ? fs.readdirSync(L).find((f) => f.startsWith('ticks')) : null; if (!tf) continue;
  const ticks = fs.readFileSync(path.join(L, tf), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((t) => t.pos && t.ts >= rec.playStart && t.ts <= (rec.death ? rec.death.ts : rec.playEnd));
  const k = `${rec.arm}|${rec.family}`; const a = (agg[k] = agg[k] || { episodes: 0, deaths: 0, surviveS: [], ticks: 0, secs: 0, threat: 0, threatIdle: 0, threatMoved: 0, threatWalk: 0, calm: 0, calmIdle: 0, calmMoved: 0, settleThreat: [], settleCalm: [] });
  a.episodes += 1; a.deaths += rec.death ? 1 : 0; a.surviveS.push(rec.death ? rec.death.t : rec.playSecs); a.ticks += ticks.length; a.secs += rec.death ? rec.death.t : rec.playSecs;
  for (const t of ticks) {
    const p = (t.action || {}).prov || {}; const s = (p.roles || {}).survival || {}; const idle = /^idle/.test(p.cat || ''); const th = (t.hostiles || []).some((h) => h.d <= 6);
    const ms = p.settle && typeof p.settle.ms === 'number' ? p.settle.ms : null;
    if (th) { a.threat += 1; if (idle) a.threatIdle += 1; if (s.yieldWhy === 'moved') a.threatMoved += 1; if ((t.action || {}).type === 'walk') a.threatWalk += 1; if (ms != null) a.settleThreat.push(ms); }
    else { a.calm += 1; if (idle) a.calmIdle += 1; if (s.yieldWhy === 'moved') a.calmMoved += 1; if (ms != null) a.settleCalm.push(ms); }
  }
}
const out = Object.fromEntries(Object.entries(agg).sort().map(([k, a]) => [k, { episodes: a.episodes, deaths: a.deaths, meanSurviveS: +(a.surviveS.reduce((x, y) => x + y, 0) / a.episodes).toFixed(1), surviveS: a.surviveS,
  ticksPerMin: +(60 * a.ticks / a.secs).toFixed(1), threatTicks: a.threat, threatIdleShare: a.threat ? +(a.threatIdle / a.threat).toFixed(3) : null, threatMovedShare: a.threat ? +(a.threatMoved / a.threat).toFixed(3) : null, threatWalkShare: a.threat ? +(a.threatWalk / a.threat).toFixed(3) : null,
  calmTicks: a.calm, calmIdleShare: a.calm ? +(a.calmIdle / a.calm).toFixed(3) : null, calmMoved: a.calmMoved, settleMsThreat: { median: q(a.settleThreat, 0.5), p90: q(a.settleThreat, 0.9) }, settleMsCalm: { median: q(a.settleCalm, 0.5), p90: q(a.settleCalm, 0.9) } }]));
console.log(JSON.stringify(out, null, 1)); if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
