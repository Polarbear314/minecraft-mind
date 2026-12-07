// SR: copy of post-retention/states_pr.js, unchanged (writes plans/dream-<name>.json in THIS folder). PR header: same logic as dream-retention/states_dr.js.
// DR: dream-state selection = GD's states_gd.js (statesOf / select, unchanged) + the recorded snapshot of each state (snaps.jsonl of its
// collection episode): the last OK field snapshot taken at or before the Survival question's own time, the body's rotation at the last
// ground-truth row at or before it, and the recorded inventory / health / food. A state with no usable snapshot is still dreamt on a
// pristine field (GD's method) and is marked snap:null (counted separately in the fidelity report).
//   node states_dr.js <dreamName> <parentTag> <nWood> <nOther> <runDir1> [runDir2 ...]   -> plans/dream-<dreamName>.json
const fs = require('fs'); const path = require('path');
const G = require('../grounded-dream/states_gd.js');
const readLines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean) : []);
function withSnaps(dir) {
  const states = G.statesOf(dir); const snaps = readLines(path.join(dir, 'snaps.jsonl'));
  for (const s of states) {
    const qts = s.q.survival.ts; const before = snaps.filter((r) => r.ts <= qts);
    const sn = [...before].reverse().find((r) => r.snap && r.snap.ok); const rr = [...before].reverse().find((r) => r.rot);
    s.snap = sn ? { k: sn.snap.k, ts: sn.ts, lagMs: Date.parse(qts) - Date.parse(sn.ts), dest: sn.snap.dest, box: sn.snap.box, inv: sn.snap.inv, health: sn.snap.health, food: sn.snap.food, rot: rr ? rr.rot : null, rotTs: rr ? rr.ts : null } : null;
  }
  return states;
}
module.exports = { withSnaps };
if (require.main === module) {
  const [name, parent, nW, nO, ...dirs] = process.argv.slice(2);
  const eps = dirs.flatMap((d) => (fs.existsSync(path.join(d, 'episode.json')) ? [d] : fs.readdirSync(d).map((x) => path.join(d, x)).filter((x) => fs.existsSync(path.join(x, 'episode.json')))));
  const all = eps.flatMap(withSnaps); const { states, eligible } = G.select(all, Number(nW), Number(nO));
  const plan = { name, parent, H_MS: 10000, eligible, episodes: eps.length, states, snapStates: states.filter((s) => s.snap).length };
  fs.mkdirSync(path.join(__dirname, 'plans'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'plans', `dream-${name}.json`), JSON.stringify(plan, null, 1));
  console.log(JSON.stringify({ name, episodes: eps.length, eligible, selected: states.length, withSnapshot: plan.snapStates, wood: states.filter((s) => s.wood).length, probes: states.reduce((a, s) => a + s.keys.survival.length + s.keys.gather.length, 0) }));
}
