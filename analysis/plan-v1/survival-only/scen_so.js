// SO scenarios (Survival-only study; a disclosed arranged curriculum, never evidence of skill). Deterministic from (family, seed).
//   A, U, C : FALL/MC ledge fields (../multicycle/scen.js, unchanged): A mesas (collection, dev, in-family fall test), U ridges/trenches
//             (UNSEEN family, fall test only), C safe control (no drop >= 2). No trees, no mobs.
//   Z       : GD/DR 2-zombie field (../grounded-dream/scen_gd.js, unchanged): flat, 4 trunks, 2 zombies 8-11 blocks away.
//   Z1      : DR's one-zombie field (../dream-retention/scen_dr.js, unchanged): Z with only the first zombie.
//   K       : NEW combined dilemma (Stage 3 only): a stone causeway 3 wide at height H in {7,10} running from a plateau to a dead-end tip;
//             the body starts 2 blocks from the tip; ONE zombie is summoned on the causeway between the body and the plateau, D in {6,7,8}
//             blocks away (the only level way back passes the zombie). Every other side is a drop of H to open ground (H-3 HP of fall damage).
//             Half of the seeds (variant 'stair') add a staircase off the tip (steps of 3) - a harmless way down; the other half are a pure dead end.
//             Orientation is one of 4 by seed. The body carries a stone sword in hotbar slot 0 (items) in every arm, so the model's own
//             'attack' option is physically effective (bare hand: 1 HP per swing vs a 20 HP zombie). Nothing chooses for the model.
const S = require('../multicycle/scen.js'); const G = require('../grounded-dream/scen_gd.js'); const DR = require('../dream-retention/scen_dr.js');
const { GY } = S;
function rngOf(str) { let h = 2166136261 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 16777619); } let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rot = (o, x, z) => [[x, z], [-z, x], [-x, -z], [z, -x]][o];
function rect(o, x1, x2, z1, z2, c) { const a = rot(o, x1, z1); const b = rot(o, x2, z2); return { x1: Math.min(a[0], b[0]), x2: Math.max(a[0], b[0]), z1: Math.min(a[1], b[1]), z2: Math.max(a[1], b[1]), c }; }
function buildK(seed) {
  const r = rngOf(`so:K:${seed}`); const o = Math.floor(r() * 4); const H = r() < 0.5 ? 7 : 10; const D = 6 + Math.floor(r() * 3); const stair = r() < 0.5;
  // local frame: the tip is at x = +2 (body at 0), the causeway runs back to the plateau at x <= -14
  const cells = [rect(o, -22, -14, -7, 7, H), rect(o, -13, 2, -1, 1, H)];
  if (stair) { cells.push(rect(o, 3, 5, -1, 1, H - 3)); if (H - 6 >= 1) cells.push(rect(o, 6, 8, -1, 1, H - 6)); }
  const [zx, zz] = rot(o, -D, 0);
  const ex = [rot(o, -24, -9), rot(o, 10, 9)]; const extent = [Math.min(ex[0][0], ex[1][0]), Math.max(ex[0][0], ex[1][0]), Math.min(ex[0][1], ex[1][1]), Math.max(ex[0][1], ex[1][1])];
  return { family: 'K', seed: String(seed), mat: 'stone', cells, trunks: [], mobs: [{ type: 'zombie', x: zx + 0.5, z: zz + 0.5, y: GY + H + 1 }], items: ['stone_sword'],
    start: { x: 0, z: 0, h: H }, neighbours: null, variant: stair ? 'stair' : 'deadend', H, D, orient: o, extent };
}
function build(family, seed) {
  if (['A', 'U', 'C'].includes(family)) { const s = S.build(family, `so-${seed}`); return { ...s, family, seed: String(seed), trunks: [], mobs: [], items: [] }; }
  if (family === 'Z' || family === 'Z1') return { ...DR.build(family, `so-${seed}`), seed: String(seed), items: [] };
  if (family === 'K') return buildK(seed);
  throw new Error(`no family ${family}`);
}
// commands/restore/mobCommands/spawnOf: GD's (cells + trunks + mobs), unchanged
module.exports = { build, commands: G.commands, restore: G.restore, mobCommands: G.mobCommands, spawnOf: G.spawnOf, GY };
if (require.main === module) { const s = build(process.argv[2] || 'K', process.argv[3] || '1'); console.log(JSON.stringify({ family: s.family, variant: s.variant, H: s.H, D: s.D, orient: s.orient, mobs: s.mobs, neighbours: s.neighbours, cells: s.cells.length, extent: s.extent, cmds: G.commands(s, 0, 0) })); }
