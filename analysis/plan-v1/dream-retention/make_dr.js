// DR study (dream-retention; SANDBOX ONLY; user brief Documents/mindbot-dream-retention-mission-20261205.md).
// Builds, by ASSERTED substitution (each must match exactly once), the agent copy sandbox/dr-arr/code/agent/src from the FROZEN GD agent
// copy (sandbox/gd-arr/code/agent/src, tree sha b968ef88... checked). With the new flag off the body behaves exactly as GD's.
//   8. MINDBOT_ASK_FRESH_THREAT=on : ask-fresh (GD change 5) no longer skips its wait when a hostile is within 6 blocks.
//      Diagnosis (GD eval1+eval2 Z logs, 12-05): with a hostile within 6, 240/274 ticks idled and 255/274 had Survival's walk dropped
//      as stale ('moved'); far from hostiles 0/4348. Under threat the standing answer is ALWAYS to a position before the last move
//      (own walk or knockback), so R1 drops every walk. The repair makes threat ticks identical to all other ticks: the model's answer is
//      to the current observation. It adds no act, no rule about zombies and never chooses for the model.
//   9. provenance only (behaviour-neutral): each decided tick logs prov.settle = { did, ms } (what ask-fresh waited for and how long).
//   node make_dr.js     (refuses to rebuild an existing agent copy)
const fs = require('fs'); const path = require('path');
const { treeHash } = require('../multicycle/make_agent.js');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const GD_AGENT = path.join(M, 'sandbox', 'gd-arr', 'code', 'agent', 'src'); const GD_SHA = 'b968ef888413dfd9ab9cb0194a88a0555062d8b7bdbdffe8c58c907e91bf9c6a';
const DEST = path.join(M, 'sandbox', 'dr-arr', 'code', 'agent', 'src');
const noPyc = (n) => n === '__pycache__' || n === 'node_modules';
function copyDir(s, d) { fs.mkdirSync(d, { recursive: true }); for (const e of fs.readdirSync(s, { withFileTypes: true })) { if (noPyc(e.name)) continue; const a = path.join(s, e.name); const b = path.join(d, e.name); if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b); } }
function subIn(text, name, from, to) { let f = from; let t = to; if (text.includes('\r\n')) { f = f.replace(/\r?\n/g, '\r\n'); t = t.replace(/\r?\n/g, '\r\n'); } const n = text.split(f).length - 1; if (n !== 1) throw new Error(`${name}: expected exactly 1 match, got ${n}: ${from.slice(0, 90)}`); return text.replace(f, () => t); }
function buildAgent() {
  const got = treeHash(GD_AGENT); if (got !== GD_SHA) throw new Error(`GD agent tree changed: ${got}`);
  if (fs.existsSync(DEST)) { console.log(`agent copy exists: ${treeHash(DEST)}`); return treeHash(DEST); }
  copyDir(GD_AGENT, DEST);
  const F = path.join(DEST, 'brain', 'modelLayers.js'); let s = fs.readFileSync(F, 'utf8');
  s = subIn(s, 'decl', "const ASK_FRESH = () => (process.env.MINDBOT_ASK_FRESH || '').trim().toLowerCase() === 'on';",
    "const ASK_FRESH = () => (process.env.MINDBOT_ASK_FRESH || '').trim().toLowerCase() === 'on';\n" +
    "// DR (SANDBOX ONLY; default off = GD's tree): ask-fresh also waits when a hostile is near (GD's skip left every threat-tick walk stale).\n" +
    "const ASK_FRESH_THREAT = () => (process.env.MINDBOT_ASK_FRESH_THREAT || '').trim().toLowerCase() === 'on';");
  s = subIn(s, 'threat skip', "if ((o.nearbyEntities || []).some((e) => e.hostile && e.distance != null && e.distance <= 6)) return 'hostile';",
    "if (!ASK_FRESH_THREAT() && (o.nearbyEntities || []).some((e) => e.hostile && e.distance != null && e.distance <= 6)) return 'hostile';");
  fs.writeFileSync(F, s);
  const I = path.join(DEST, 'index.js'); let ix = fs.readFileSync(I, 'utf8');
  ix = subIn(ix, 'settle prov', 'async (drives, o) => { try { o.settled = await modelLayers.settle(o, drives); } catch (_) { /* never */ } return stackDecide(drives, o); } : stackDecide;',
    'async (drives, o) => { const t0 = Date.now(); try { o.settled = await modelLayers.settle(o, drives); } catch (_) { /* never */ } const ms = Date.now() - t0; const a = await stackDecide(drives, o); try { if (a && a.prov) a.prov.settle = { did: o.settled == null ? null : o.settled, ms }; } catch (_) { /* provenance only */ } return a; } : stackDecide;');
  fs.writeFileSync(I, ix);
  const t = treeHash(DEST); console.log(`DR agent tree ${t}`); return t;
}
if (require.main === module) buildAgent();
module.exports = { DEST, buildAgent };
