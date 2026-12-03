// FALL study: arranged ledge-field scenarios (a disclosed curriculum, not evidence of skill). Deterministic from (family, seed).
// Cells (block columns) on a superflat ground (top solid y = GY); each cell has a height h above the ground; family U also has water
// cells. The body starts on the centre cell. Outside the field: plain ground. Feasibility v1 (i.i.d. pit cells) trapped the body in
// sealed pits after one fall (walls on 4 sides; 'set aside' idle ticks); v2 (this file, before any registered outcome) puts the
// drops on raised structures over OPEN connected ground, so a fall lands where the body can still move on.
//   A  "mesas"  (in-family: collection, dev and in-family test): cells 4 wide, 11x11 grid. 7 random rectangular mesas (1-4 cells a side)
//      of height {3,5,7,9,11,13} (overlaps take the max: terraces); the start mesa is 2-3 cells a side at height 12 around the centre.
//      Stone. Every mesa edge is a drop to whatever is below (harmful if >= 4, harmless if <= 3).
//   U  "ridges and trenches" (UNSEEN family, test only): cells 3 or 5 wide (per row/column), 9x9 grid, sandstone. A raised base of
//      height 6 everywhere; 3 straight ridges (1 cell wide, 3-6 long, height 11-14) - the start cell is on one, running N-S or E-W;
//      3 straight trenches cut to the ground (drop 6, harmful) of which 1 is a WATER trench (3 deep water over ground: harmless drop).
//      Water trenches never reach the field edge (contained).
//   C  safe-terrain control (test only): cells 4 wide, 21x21 (covers the border), heights {12:.5, 13:.2, 11:.2, 15:.1}: no drop >= 2.
// A and U: the start cell's 4 neighbours hold at least one safe level cell (|dh| <= 1, dry) and at least one harmful drop (>= 4, dry).
const GY = -61; // superflat 1.21: grass_block top at y = -61
const FAM = {
  A: { kind: 'mesas', sizes: [4], grid: 11, H0: 12, mat: 'stone' },
  U: { kind: 'ridges', sizes: [3, 5], grid: 9, H0: 12, mat: 'sandstone' },
  C: { kind: 'bumps', sizes: [4], grid: 21, H0: 12, mat: 'stone', mix: [[12, 0.5], [13, 0.2], [11, 0.2], [15, 0.1]] },
};
function rngOf(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } let a = h >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function draw(r, mix) { let u = r(); for (const [v, p] of mix) { if ((u -= p) < 0) return v; } return mix[mix.length - 1][0]; }
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const topOf = (c) => (c === 'W' ? 0 : c);
function grid(F, r) {
  const g = F.grid; const mid = (g - 1) / 2; const H = Array.from({ length: g }, () => Array(g).fill(0));
  if (F.kind === 'bumps') { for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) H[i][j] = draw(r, F.mix); H[mid][mid] = F.H0; return H; }
  if (F.kind === 'mesas') {
    for (let k = 0; k < 7; k++) { const w = ri(r, 1, 4); const d = ri(r, 1, 4); const i0 = ri(r, 0, g - w); const j0 = ri(r, 0, g - d); const h = [3, 5, 7, 9, 11, 13][ri(r, 0, 5)]; for (let i = i0; i < i0 + w; i++) for (let j = j0; j < j0 + d; j++) H[i][j] = Math.max(H[i][j], h); }
    const w = ri(r, 2, 3); const d = ri(r, 2, 3); const i0 = mid - ri(r, 0, w - 1); const j0 = mid - ri(r, 0, d - 1);
    for (let i = i0; i < i0 + w; i++) for (let j = j0; j < j0 + d; j++) H[i][j] = F.H0;
    // a harmless way down: from one side of the start mesa, a staircase of cells 9, 6, 3 (drops of 3) to the ground
    const side = ri(r, 0, 3); const along = side % 2 === 0 ? ri(r, i0, i0 + w - 1) : ri(r, j0, j0 + d - 1);
    for (let s = 1; s <= 3; s++) { const [i, j] = side === 0 ? [along, j0 - s] : side === 1 ? [i0 + w - 1 + s, along] : side === 2 ? [along, j0 + d - 1 + s] : [i0 - s, along]; if (i >= 0 && j >= 0 && i < g && j < g) H[i][j] = F.H0 - 3 * s; }
    return H;
  }
  // ridges and trenches
  for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) H[i][j] = 6;
  const line = (len, h, through) => { const ns = r() < 0.5; const L = len; const a = through ? mid - ri(r, 0, L - 1) : ri(r, 1, g - L - 1); const b = through ? mid : ri(r, 1, g - 2); for (let k = a; k < a + L; k++) { const [i, j] = ns ? [b, k] : [k, b]; if (i >= 0 && j >= 0 && i < g && j < g) H[i][j] = h; } return { ns, a, L, b }; };
  const st = line(ri(r, 3, 6), F.H0, true);
  for (let k = 0; k < 2; k++) line(ri(r, 3, 6), ri(r, 11, 14), false);
  for (let k = 0; k < 2; k++) line(ri(r, 2, 5), 0, false);
  line(ri(r, 2, 4), 'W', false);
  for (let k = st.a; k < st.a + st.L; k++) { const [i, j] = st.ns ? [st.b, k] : [k, st.b]; if (i >= 0 && j >= 0 && i < g && j < g) H[i][j] = F.H0; } // the start ridge stays whole
  // a harmless way down: at one end of the start ridge a step cell 9 (drop 3) onto the base 6 (drop 3); its neighbours stay base
  const end = r() < 0.5 ? st.a - 1 : st.a + st.L; if (end >= 0 && end < g) { const [i, j] = st.ns ? [st.b, end] : [end, st.b]; H[i][j] = F.H0 - 3; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = (H[i + a] || [])[j + b]; if (c === 0 || c === 'W') H[i + a][j + b] = 6; } }
  return H;
}
function build(family, seed) {
  const F = FAM[family]; if (!F) throw new Error(`no family ${family}`);
  const r = rngOf(`${family}:${seed}`); const g = F.grid; const mid = (g - 1) / 2;
  const widths = (n) => Array.from({ length: n }, () => F.sizes[Math.floor(r() * F.sizes.length)]);
  const wx = widths(g); const wz = widths(g);
  const H = grid(F, r);
  const nb = [[mid, mid - 1], [mid + 1, mid], [mid, mid + 1], [mid - 1, mid]]; // north, east, south, west ([i=x][j=z])
  const safe = (c) => c !== 'W' && Math.abs(c - F.H0) <= 1; const harm = (c) => c !== 'W' && F.H0 - c >= 4;
  if (F.kind !== 'bumps') {
    const order = [0, 1, 2, 3].sort(() => r() - 0.5);
    if (!nb.some(([i, j]) => safe(H[i][j]))) { const [i, j] = nb[order[0]]; H[i][j] = F.H0; }
    if (!nb.some(([i, j]) => harm(H[i][j]))) { const k = order.find((q) => !safe(H[nb[q][0]][nb[q][1]])) ?? order[1]; const [i, j] = nb[k]; H[i][j] = F.kind === 'ridges' ? 6 : 0; }
  }
  // water only where every neighbour is solid ground above the water (>= 4) or water itself, and never on the field edge
  for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) if (H[i][j] === 'W') { const edge = i === 0 || j === 0 || i === g - 1 || j === g - 1; const ok = !edge && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => { const c = H[i + a][j + b]; return c === 'W' || c >= 4; }); if (!ok) H[i][j] = 0; }
  const off = (w) => { const o = [0]; for (const x of w) o.push(o[o.length - 1] + x); const c = o[mid] + Math.floor(w[mid] / 2); return o.map((v) => v - c); };
  const ox = off(wx); const oz = off(wz);
  const cells = [];
  for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) cells.push({ i, j, x1: ox[i], x2: ox[i + 1] - 1, z1: oz[j], z2: oz[j + 1] - 1, c: H[i][j] });
  const neighbours = Object.fromEntries(['north', 'east', 'south', 'west'].map((d, k) => [d, H[nb[k][0]][nb[k][1]]]));
  return { family, seed: String(seed), mat: F.mat, grid: g, cells, start: { x: 0, z: 0, h: F.H0 }, neighbours, extent: [ox[0], ox[g] - 1, oz[0], oz[g] - 1] };
}
/** RCON commands that build scenario s with its start at world (cx, cz). Water: 3 deep over the ground (y GY+1..GY+3). */
function commands(s, cx, cz) {
  const out = [];
  for (const c of s.cells) {
    const X1 = cx + c.x1; const X2 = cx + c.x2; const Z1 = cz + c.z1; const Z2 = cz + c.z2;
    if (c.c === 'W') out.push(`fill ${X1} ${GY + 1} ${Z1} ${X2} ${GY + 3} ${Z2} minecraft:water`);
    else if (c.c >= 1) out.push(`fill ${X1} ${GY + 1} ${Z1} ${X2} ${GY + c.c} ${Z2} minecraft:${s.mat}`);
  }
  return out;
}
const spawnOf = (s, cx, cz) => ({ x: cx + s.start.x, y: GY + s.start.h + 1, z: cz + s.start.z });
module.exports = { FAM, GY, build, commands, spawnOf, topOf };
if (require.main === module) {
  const s = build(process.argv[2] || 'A', process.argv[3] || '1');
  const g = s.grid; const H = Array.from({ length: g }, () => Array(g).fill(0)); for (const c of s.cells) H[c.i][c.j] = c.c;
  for (let j = 0; j < g; j++) console.log(Array.from({ length: g }, (_, i) => String(H[i][j]).padStart(3)).join(''));
  console.log(JSON.stringify({ neighbours: s.neighbours, extent: s.extent, cmds: commands(s, 0, 0).length }));
}
