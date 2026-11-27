// v1.22b: post-repair Gather support by window (counts only). Same unique-row rule as gatherPreflight.inventory;
// encounters by the WRITTEN rule (10-min gaps) and by the v1.20 sensitivity rule (also broken at deaths / logged rescues).
const fs = require('fs'); const path = require('path');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const PF = require(path.join(M, 'agent/src/learn/gatherPreflight.js'));
const dir = path.join(M, 'logs/layers/eval/v122-gather-recount/rows');
const rows = fs.readdirSync(dir).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
const T = '2026-11-27T16:30:00Z'; const CUT = '2026-11-26T23:57:02.823Z';
const deaths = fs.readdirSync(path.join(M, 'logs')).filter((f) => /^deaths-.*\.jsonl$/.test(f)).flatMap((f) => fs.readFileSync(path.join(M, 'logs', f), 'utf8').split('\n').filter(Boolean).map((l) => { try { return Date.parse(JSON.parse(l).ts); } catch (_) { return NaN; } })).filter(Number.isFinite);
const resc = []; for (const f of fs.readdirSync(path.join(M, 'logs')).filter((x) => /^rescue-.*\.log$/.test(x))) for (const l of fs.readFileSync(path.join(M, 'logs', f), 'utf8').split('\n')) { const m = l.match(/^(\d{4}-\d\d-\d\dT[\d:.]+Z)\s+(?:>\s*tp\s+MindBot|.*Teleported MindBot)/); if (m) resc.push(Date.parse(m[1])); }
const breaks = [...deaths, ...resc].sort((a, b) => a - b);
const enc2 = (ts) => { const t = ts.map(Date.parse).sort((a, b) => a - b); let n = 0; for (let i = 0; i < t.length; i++) { if (i === 0 || t[i] - t[i - 1] > PF.REQ.encounterGapMs || breaks.some((b) => b > t[i - 1] && b <= t[i])) n++; } return n; };
const win = (from, to) => {
  const seen = new Set(); const xs = rows.filter((r) => r.ts >= from && r.ts < to).sort((a, b) => (a.ts < b.ts ? -1 : 1)).filter((r) => { const k = `${r.situation}|${(r.keys || []).join(',')}|${r.label}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const by = {}; for (const c of ['restraint', 'gathering']) { const ys = xs.filter((r) => PF.classOf(r.label) === c); by[c] = { uniqueRows: ys.length, encWritten: PF.encounters(ys.map((r) => r.ts)), encV120: enc2(ys.map((r) => r.ts)) }; }
  const meets = (k) => ['restraint', 'gathering'].every((c) => by[c].uniqueRows >= 30 && by[c][k] >= 3);
  return { from, to, rowsRaw: rows.filter((r) => r.ts >= from && r.ts < to).length, unique: xs.length, by, meetsWritten: meets('encWritten'), meetsV120: meets('encV120') };
};
const now = new Date().toISOString();
const res = { built: now, note: 'dedup key = situation|keys|label (approximation of the gate unique-row rule; the gate itself is gather-recount-postrepair-*.json)', postCut: win(CUT, now), preT_postCut: win(CUT, T), postT: win(T, now) };
fs.writeFileSync(path.join(__dirname, process.argv[2] || 'gather-postT-sensitivity.json'), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
