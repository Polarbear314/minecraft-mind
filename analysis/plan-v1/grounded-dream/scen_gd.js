// GD scenarios: deterministic from (family, seed). Reuses MC's frozen ledge fields (../multicycle/scen.js, read only) and adds WOOD, so the
// whole creature has a useful goal (gather wood) on terrain where walking can hurt it. A disclosed curriculum, not evidence of skill.
//   T  "mesas with trees"     = MC family A (mesas) + 8 oak trunks (4 high) on cells in rings 1-2 around the start, each on its cell's column nearest the start (in-family: collection,
//                               dev, dreams, in-family test).
//   V  "ridges with trees"    = MC family U (ridges/trenches; UNSEEN in training) + 8 trunks (test only).
//   Z  "zombie field"         = flat ground + 4 trunks 6-12 blocks away + 2 zombies (fire resistance so daylight does not remove them)
//                               8-11 blocks away at random bearings: the OLD skill (zombie avoidance) on the whole creature (test only).
// Trunks never stand on the start cell or water. Trunk = 1x1 column of oak_log, 4 high, on top of its cell.
const S = require('../multicycle/scen.js');
const { GY } = S;
function rngOf(str) { let h = 2166136261 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 16777619); } let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const BASE = { T: 'A', V: 'U' };
function build(family, seed) {
  const r = rngOf(`gd:${family}:${seed}`);
  if (family === 'Z') {
    const trunks = []; while (trunks.length < 4) { const a = r() * 2 * Math.PI; const d = 6 + Math.floor(r() * 7); const x = Math.round(Math.cos(a) * d); const z = Math.round(Math.sin(a) * d); if (!trunks.some((t) => Math.abs(t.x - x) + Math.abs(t.z - z) < 3)) trunks.push({ x, z, y0: GY + 1 }); }
    const mobs = []; for (let k = 0; k < 2; k++) { const a = r() * 2 * Math.PI; const d = 8 + Math.floor(r() * 4); mobs.push({ type: 'zombie', x: Math.round(Math.cos(a) * d) + 0.5, z: Math.round(Math.sin(a) * d) + 0.5, y: GY + 1 }); }
    return { family, seed: String(seed), cells: [], trunks, mobs, start: { x: 0, z: 0, h: 0 }, neighbours: null, extent: [-14, 14, -14, 14] };
  }
  const base = S.build(BASE[family], `gd-${seed}`);
  const g = base.grid; const mid = (g - 1) / 2;
  // rings 1-2 around the start cell (the body's block sight is 8); each trunk on its cell's column nearest the start (smoke 12-05: cell-centre trunks in rings 1-3 were never within sight)
  const cand = base.cells.filter((c) => c.c !== 'W' && Math.max(Math.abs(c.i - mid), Math.abs(c.j - mid)) >= 1 && Math.max(Math.abs(c.i - mid), Math.abs(c.j - mid)) <= 2);
  const trunks = [];
  while (trunks.length < 8 && cand.length) { const k = Math.floor(r() * cand.length); const c = cand.splice(k, 1)[0]; trunks.push({ x: Math.max(c.x1, Math.min(c.x2, 0)), z: Math.max(c.z1, Math.min(c.z2, 0)), y0: GY + 1 + (c.c || 0) }); }
  return { ...base, family, seed: String(seed), baseFamily: BASE[family], trunks, mobs: [] };
}
/** fill commands (each answers "Successfully filled"): the field, then the trunks. */
function commands(s, cx, cz) {
  const out = s.cells.length ? S.commands(s, cx, cz) : [];
  for (const t of s.trunks) out.push(`fill ${cx + t.x} ${t.y0} ${cz + t.z} ${cx + t.x} ${t.y0 + 3} ${cz + t.z} minecraft:oak_log`);
  return out;
}
/** commands that return the field to pristine with as few block changes as possible (a fill only changes blocks that differ, so an unchanged
 *  field sends the client nothing): the superflat ground (dirt GY-2..GY-1, grass GY), then per cell its solid/water column and air above it,
 *  then the trunks. (Dream smoke 12-05: wiping and rebuilding the whole field each probe flooded the client and walks failed to start.) */
function restore(s, cx, cz) {
  const [x1, x2, z1, z2] = s.extent; const top = GY + 20;
  const out = [`fill ${cx + x1} ${GY - 2} ${cz + z1} ${cx + x2} ${GY - 1} ${cz + z2} minecraft:dirt`, `fill ${cx + x1} ${GY} ${cz + z1} ${cx + x2} ${GY} ${cz + z2} minecraft:grass_block`];
  if (!s.cells.length) out.push(`fill ${cx + x1} ${GY + 1} ${cz + z1} ${cx + x2} ${top} ${cz + z2} minecraft:air`);
  for (const c of s.cells) {
    const X1 = cx + c.x1; const X2 = cx + c.x2; const Z1 = cz + c.z1; const Z2 = cz + c.z2; const h = c.c === 'W' ? 3 : (c.c || 0);
    if (c.c === 'W') out.push(`fill ${X1} ${GY + 1} ${Z1} ${X2} ${GY + 3} ${Z2} minecraft:water`);
    else if (c.c >= 1) out.push(`fill ${X1} ${GY + 1} ${Z1} ${X2} ${GY + c.c} ${Z2} minecraft:${s.mat}`);
    out.push(`fill ${X1} ${GY + h + 1} ${Z1} ${X2} ${top} ${Z2} minecraft:air`);
  }
  for (const t of s.trunks) out.push(`fill ${cx + t.x} ${t.y0} ${cz + t.z} ${cx + t.x} ${t.y0 + 3} ${cz + t.z} minecraft:oak_log`);
  return out;
}
/** after the field is built and other entities killed: the mobs (Z only). */
function mobCommands(s, cx, cz) {
  return s.mobs.flatMap((m) => [`summon minecraft:${m.type} ${cx + m.x} ${m.y} ${cz + m.z} {PersistenceRequired:1b}`]).concat(s.mobs.length ? ['effect give @e[type=zombie] minecraft:fire_resistance infinite 0 true'] : []);
}
const spawnOf = (s, cx, cz) => ({ x: cx + s.start.x, y: GY + s.start.h + 1, z: cz + s.start.z });
module.exports = { build, commands, restore, mobCommands, spawnOf, GY };
if (require.main === module) { const s = build(process.argv[2] || 'T', process.argv[3] || '1'); console.log(JSON.stringify({ trunks: s.trunks, mobs: s.mobs, neighbours: s.neighbours, cmds: commands(s, 0, 0).length, extent: s.extent })); }
