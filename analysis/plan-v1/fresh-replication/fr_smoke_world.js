// FR uncounted smoke world (PROTOCOL.md §8): copy RG's USED snapshot of 1201341 (consumed by RG Stage A) into sandbox/fr/worlds,
// hash-equal to RG's manifest, and register it in the fr manifest marked smokeUsed (never a counted world).   node fr_smoke_world.js
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const SEED = '1201341';
const src = path.join(M, 'sandbox', 'rg', 'worlds', `rg-${SEED}`); const dst = path.join(M, 'sandbox', 'fr', 'worlds', `fr-${SEED}`);
function copyDir(s, d, skip) { fs.mkdirSync(d, { recursive: true }); for (const e of fs.readdirSync(s, { withFileTypes: true })) { if (skip(e.name)) continue; const a = path.join(s, e.name); const b = path.join(d, e.name); if (e.isDirectory()) copyDir(a, b, skip); else fs.copyFileSync(a, b); } }
function treeHash(dir, skip) { const h = crypto.createHash('sha256'); const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (skip(e.name)) continue; const p = path.join(d, e.name); const r = `${rel}/${e.name}`; if (e.isDirectory()) walk(p, r); else { h.update(r); h.update(fs.readFileSync(p)); } } }; walk(dir, ''); return h.digest('hex'); }
const rgm = JSON.parse(fs.readFileSync(path.join(M, 'sandbox', 'rg', 'manifest.json'), 'utf8')); const want = rgm.worlds[SEED].sha;
if (!fs.existsSync(dst)) copyDir(src, dst, (n) => n === 'session.lock');
const got = treeHash(dst, (n) => n === 'session.lock'); if (got !== want) throw new Error(`smoke world hash ${got} != RG ${want}`);
const mf = path.join(M, 'sandbox', 'fr', 'manifest.json'); const man = JSON.parse(fs.readFileSync(mf, 'utf8')); man.worlds = man.worlds || {};
man.worlds[SEED] = { sha: got, center: JSON.parse(fs.readFileSync(path.join(dst, 'center.json'), 'utf8')), from: src, smokeUsed: true };
fs.writeFileSync(mf, JSON.stringify(man, null, 1)); console.log(`smoke world ${SEED} imported (hash-equal to RG manifest), marked smokeUsed`);
