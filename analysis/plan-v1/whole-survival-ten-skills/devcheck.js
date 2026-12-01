// DEV smoke readiness checks (PROTOCOL §3). Unscored; prints facts per dev episode.   node devcheck.js [plan=dev]
const fs = require('fs'); const path = require('path'); const S = require('./wss_score');
const plan = process.argv[2] || 'dev'; const R = path.join('C:/Users/hrisch/Documents/minecraft-mind/sandbox/wss/runs', plan);
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
for (const d of fs.readdirSync(R).sort()) {
  const dir = path.join(R, d); if (!fs.existsSync(path.join(dir, 'episode.json'))) continue;
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'episode.json'), 'utf8')); const L = path.join(dir, 'logs');
  const files = fs.existsSync(L) ? fs.readdirSync(L) : [];
  const ticks = files.filter((f) => /^ticks-/.test(f)).flatMap((f) => readLines(path.join(L, f))).filter((t) => t.ts >= rec.playStart && t.ts <= rec.playEnd).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const qs = files.filter((f) => /^questions-/.test(f)).flatMap((f) => readLines(path.join(L, f)));
  const qts = new Set(qs.filter((q) => q.layer === 'survival').map((q) => q.ts));
  const sv = ticks.filter((t) => t.action && t.action.learned === 'survival' && t.action.prov && t.action.prov.q);
  const joined = sv.filter((t) => qts.has(t.action.prov.q)).length;
  // physical effect of held steps: dig -> y drops within 3 ticks; place -> roof/walls change within 3 ticks
  let digs = 0; let digDrop = 0; let places = 0; let placeEff = 0;
  ticks.forEach((t, i) => { const a = t.action || {}; if (!(a.digIn || a.held)) return; const nx = ticks.slice(i + 1, i + 4);
    if (a.type === 'dig') { digs += 1; if (nx.some((u) => u.pos && t.pos && u.pos.y < t.pos.y - 0.5)) digDrop += 1; }
    if (a.type === 'place') { places += 1; if (nx.some((u) => u.aff && t.aff && ((u.aff.roof && !t.aff.roof) || (u.aff.walls || 0) > (t.aff.walls || 0) || u.aff.enclosed))) placeEff += 1; } });
  const digMenus = qs.filter((q) => q.layer === 'survival' && q.keys.includes('dig in'));
  const m = S.episodeMeasures(dir);
  console.log(JSON.stringify({ id: d, status: rec.status, errors: rec.errors, restarts: rec.restarts, gameTicks: rec.gameTicks, serving: [rec.servingStart && rec.servingStart.patch, rec.servingEnd && rec.servingEnd.patches && rec.servingEnd.patches.survivala],
    startState: rec.startState, ticks: ticks.length, gtRows: readLines(path.join(dir, 'gt.jsonl')).length, unknownShare: m.unknownShare, authority: m.authority, cats: m.cats,
    survivalTicksWithQ: sv.length, joinedToQuestion: joined, survivalQs: qs.filter((q) => q.layer === 'survival').length, digInOnMenu: digMenus.length, meanP0DigIn: digMenus.length ? digMenus.reduce((s, q) => s + (q.probs['dig in'] || 0), 0) / digMenus.length : null,
    digIn: m.digIn, heldDigs: digs, digDropped: digDrop, heldPlaces: places, placeEffect: placeEff, nightEnclosed: m.nightEnclosedShare, nightOutcome: m.nightOutcome, deaths: m.deaths, deathsServer: m.deathsServerLog, nightHarmObs: m.nightHarmObserver, endEnclosed: m.endEnclosed }, null, 0));
}
