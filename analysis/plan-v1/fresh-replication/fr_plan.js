// FR plan (PROTOCOL.md §5): 4 arms x 10 fresh seeds = 40 episodes. Arm order per seed = one row of a 4x4 Williams square
// (each arm once in each position per 4 rows; each ordered adjacent pair once), rows assigned to seeds by a fixed seeded
// shuffle (mulberry32(20261202)) of three copies of rows 0-3, first 10 taken. Deterministic; written once before any play.
//   node fr_plan.js   -> plans/fr1.json
const fs = require('fs'); const path = require('path');
const G0 = 1203611; const ARMS = ['F', 'D', 'P', 'U'];
const W = [[0, 1, 3, 2], [1, 2, 0, 3], [2, 3, 1, 0], [3, 0, 2, 1]];
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r = mulberry32(20261202); const rows = [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3];
for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
const episodes = [];
for (let k = 0; k < 10; k++) { const seed = String(G0 + k); for (const a of W[rows[k]].map((x) => ARMS[x])) episodes.push({ id: `fr1-${seed}-${a}`, seed, arm: a }); }
const plan = { name: 'fr1', split: 'eval', needFrozen: 'FR-FROZEN.json', note: 'FR: F1 / D / S1 (P) / a0 (U) on fresh seeds 1203611-1203620, Williams-square order', williamsRows: rows.slice(0, 10), episodes };
const out = path.join(__dirname, 'plans', 'fr1.json'); if (fs.existsSync(out)) { console.log('plans/fr1.json exists (kept)'); process.exit(0); }
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(plan, null, 1)); console.log(`plans/fr1.json: ${episodes.length} episodes, rows ${rows.slice(0, 10).join(',')}`);
