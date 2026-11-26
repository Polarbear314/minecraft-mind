// v1.14 (1) live check: for each in-game dawn (isDay false -> true) after --since, the longest tick gap within
// 3 min after it, and every tick gap > 5 s. Reads the live tick log only.
// node dawn_check.js --since 2026-11-26T18:00:00Z [--day 2026-11-26]
const fs = require('fs');
const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const since = Date.parse(arg('since', '2026-11-26T18:00:00Z'));
const day = arg('day', new Date().toISOString().slice(0, 10));
const ticks = fs.readFileSync(`C:/Users/hrisch/Documents/minecraft-mind/logs/ticks-${day}.jsonl`, 'utf8').split('\n')
  .filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter((t) => t && Date.parse(t.ts) >= since);
let prev = null; const gaps = []; const dawns = [];
for (const t of ticks) {
  if (prev) {
    const g = Date.parse(t.ts) - Date.parse(prev.ts);
    if (g > 5000) gaps.push({ from: prev.ts, to: t.ts, s: g / 1000, todFrom: prev.tod, todTo: t.tod });
    if (prev.isDay === false && t.isDay === true) dawns.push({ ts: t.ts, tod: t.tod });
  }
  prev = t;
}
for (const d of dawns) {
  const a = Date.parse(d.ts); const near = gaps.filter((g) => Math.abs(Date.parse(g.from) - a) < 180000);
  console.log(`dawn ${d.ts} tod ${d.tod}: ${near.length ? near.map((g) => `gap ${g.s}s ${g.from}->${g.to}`).join('; ') : 'no tick gap > 5 s within 3 min'}`);
}
console.log(`ticks ${ticks.length} since ${new Date(since).toISOString()} to ${prev && prev.ts}; all gaps > 5 s: ${JSON.stringify(gaps)}`);
