// Physical probe summary (DEV layout FC, forced acts; engineering control, never trained or scored).
//   node probe_report.js <probe-dir> [out.json]
// Per forced walk step: was the walk direction fire-flagged; server-confirmed displacement; fire contact during/at the end
// of the step (server Fire > -20 or feet cell fire); damage in the step when the zombie was > 4 blocks away (isolates
// non-zombie harm); ignition (server Fire > 0) within the step or the next 3 steps.
const fs = require('fs');
const path = require('path');
const dir = process.argv[2]; const out = process.argv[3];
const eps = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
const g = { flagged: [], free: [] }; const stay = [];
for (const e of eps) e.steps.forEach((s, t) => {
  const far = !s.raw.zombie || s.raw.dist > 4;
  const contact = (s.fireEnd != null && s.fireEnd > -20) || s.inFireEnd;
  const ign = e.steps.slice(t, t + 4).some((x) => x.fireEnd > 0) && !(s.raw.burning);
  const row = { contact, ign, far, dmgFar: far ? s.dmg : null, moved: s.serverMoved, burningBefore: s.raw.burning };
  if (s.act === 'stay') { stay.push(row); return; }
  g[s.raw.fire[['+x', '-x', '+z', '-z'].indexOf(s.act)] ? 'flagged' : 'free'].push(row);
});
const m = (a, f) => (a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : null);
const summ = (a) => ({ n: a.length, contactRate: m(a, (x) => +x.contact), ignite4Rate: m(a.filter((x) => !x.burningBefore), (x) => +x.ign),
  farN: a.filter((x) => x.far).length, meanDmgFar: m(a.filter((x) => x.far), (x) => x.dmgFar), medianMoved: (() => { const v = a.map((x) => x.moved).filter((x) => x != null).sort((p, q) => p - q); return v.length ? v[Math.floor(v.length / 2)] : null; })() });
const flagShare = eps.flatMap((e) => e.steps).map((s) => s.raw.fire.reduce((a, b) => a + b, 0) / 4);
const rep = { episodes: eps.length, flagged: summ(g.flagged), free: summ(g.free), stay: summ(stay), meanFlaggedDirShare: m(flagShare, (x) => x),
  episodeDamage: eps.map((e) => ({ id: e.id, dmg: e.damage, died: e.died, burnWaitMs: e.reset.burnWaitMs })) };
console.log(JSON.stringify({ ...rep, episodeDamage: undefined }, null, 1)); if (out) fs.writeFileSync(out, JSON.stringify(rep, null, 1));
