// DR: writes dr_ret.js + dr_sp4env.js, DERIVED from multicycle/mc_ret.js + mc_sp4env.js (S1's own arena retention harness, verbatim rule:
// DELTA 1.5 HP, tq95 cluster CI, support 38, deaths guard) by asserted substitutions. Own home sandbox/dr-ret, service :3078, arena
// 25742/25752 (flat). Candidates and references are DR lineage Survival adapters (lineage-dr.json; plus s1/f1/mc3 identities).
//   node make_dr_ret.js
const fs = require('fs'); const path = require('path');
function subIn(text, name, from, to) { let f = from; let t = to; if (text.includes('\r\n')) { f = f.replace(/\r?\n/g, '\r\n'); t = t.replace(/\r?\n/g, '\r\n'); } const n = text.split(f).length - 1; if (n !== 1) throw new Error(`${name}: expected exactly 1 match, got ${n}: ${from.slice(0, 90)}`); return text.replace(f, () => t); }
const MC = path.join(__dirname, '..', 'multicycle');
let e = fs.readFileSync(path.join(MC, 'mc_sp4env.js'), 'utf8'); const se = (a, b) => { e = subIn(e, 'dr_sp4env', a, b); };
se("const HOME = path.join(M, 'sandbox', 'mc-ret');", "const HOME = path.join(M, 'sandbox', 'dr-ret'); // DR copy (make_dr_ret.js from multicycle/mc_sp4env.js; ports 25742/25752 flat)");
se("MC_PORT: WORLD === 'nat' ? 25663 : 25662, RCON_PORT: WORLD === 'nat' ? 25673 : 25672,", "MC_PORT: WORLD === 'nat' ? 25743 : 25742, RCON_PORT: WORLD === 'nat' ? 25753 : 25752,");
se('const l = `[mc-ret:${WORLD}]', 'const l = `[dr-ret:${WORLD}]');
fs.writeFileSync(path.join(__dirname, 'dr_sp4env.js'), '// DR arena env: DERIVED by make_dr_ret.js from multicycle/mc_sp4env.js (home sandbox/dr-ret, ports 25742/25752).\n' + e);
let s = fs.readFileSync(path.join(MC, 'mc_ret.js'), 'utf8'); const sub = (a, b) => { s = subIn(s, 'dr_ret', a, b); };
sub("const HOME = path.join(M, 'sandbox', 'mc-ret');", "const HOME = path.join(M, 'sandbox', 'dr-ret'); const GD_PATCHES = path.join(M, 'sandbox', 'gd-arr', 'code', 'logs', 'layers', 'patches');");
sub("const LIN = require('./lineage.js'); const CAND = (process.env.MC_CAND || '').trim(); const REF = (process.env.MC_REF || '').trim();",
  "const DRL = JSON.parse(fs.readFileSync(path.join(__dirname, 'lineage-dr.json'), 'utf8')).tags; const BASE = { s1: { file: 'survival-rg-S1.pt', sha: '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c' }, f1: { file: 'survival-rg-f1.pt', sha: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1' }, mc3: { file: 'survival-mc-mc3.pt', sha: 'e2c85d3cd50069e71b7c613ecf3076b1b54a1b23683319d27ad70756ba45dab5' } };\n" +
  "const SURV = (t) => BASE[t] || (DRL[t] && DRL[t].survival); const LIN = { has: (t) => !!SURV(t), sha: (t) => SURV(t).sha, file: (t) => SURV(t).file };\n" +
  "const CAND = (process.env.MC_CAND || '').trim(); const REF = (process.env.MC_REF || '').trim();");
sub("const LOCK = path.join(HOME, 'mc-ret.lock');", "const LOCK = path.join(HOME, 'dr-ret.lock');");
sub("const PORT = 3062;", "const PORT = 3078;");
sub("const ENV = path.join(__dirname, 'mc_sp4env.js');", "const ENV = path.join(__dirname, 'dr_sp4env.js');");
sub("const ARM = { init: REF === 'f1' ? ['f1', 'survival-rg-f1.pt'] : ['s1', 'survival-rg-S1.pt'], trained: [CAND, LIN.has(CAND) ? LIN.file(CAND) : 'none'] };",
  "const ARM = { init: [REF, LIN.has(REF) ? LIN.file(REF) : 'none'], trained: [CAND, LIN.has(CAND) ? LIN.file(CAND) : 'none'] };");
sub('const l = `[mc-ret] ${iso()} ${s}`;', 'const l = `[dr-ret] ${iso()} ${s}`;');
sub("fs.appendFileSync(path.join(HOME, 'mc-ret.log'), l + '\\n');", "fs.appendFileSync(path.join(HOME, 'dr-ret.log'), l + '\\n');");
sub("fs.copyFileSync(path.join(SP4H, 'frozen', 'S1-survival-sp3-a1.pt'), path.join(PATCHES, ARM.init[1]));", "fs.copyFileSync(path.join(SP4H, 'frozen', 'S1-survival-sp3-a1.pt'), path.join(PATCHES, 'survival-rg-S1.pt'));");
sub("  if (sha(path.join(PATCHES, ARM.init[1])) !== SHA.s1) throw new Error('S1 copy sha mismatch');",
  "  if (sha(path.join(PATCHES, 'survival-rg-S1.pt')) !== SHA.s1) throw new Error('S1 copy sha mismatch');\n" +
  "  for (const t of ['mc3', ...Object.keys(DRL)]) { const f = LIN.file(t); const d = path.join(PATCHES, f); if (!fs.existsSync(d)) fs.copyFileSync(path.join(GD_PATCHES, f), d); if (sha(d) !== LIN.sha(t)) throw new Error(`${t} copy sha mismatch`); }");
sub("[['server-port', 25662], ['query.port', 25662], ['rcon.port', 25672]]", "[['server-port', 25742], ['query.port', 25742], ['rcon.port', 25752]]");
sub("const want = which === 's1' ? SHA.s1 : which === 'f1' ? SHA.f1 : candSha();", "const want = LIN.sha(which);");
sub("by: 'mc-ret', note: `MC retention ${which} (sandbox service only)`", "by: 'dr-ret', note: `DR retention ${which} (sandbox service only)`");
s = s.split("if (!['s1', 'f1'].includes(REF) || !LIN.has(CAND) || !(SEED > 0)) throw new Error('MC_REF (s1|f1), a registered MC_CAND and MC_SEED are required');").join("if (!LIN.has(REF) || !LIN.has(CAND) || !(SEED > 0) || REF === CAND) throw new Error('MC_REF, MC_CAND (registered DR/base tags, different) and MC_SEED are required'); if (!(readJson(path.join(__dirname, 'FROZEN.json'), {}).retentionSeeds || []).includes(SEED)) throw new Error(`seed ${SEED} not registered in FROZEN.json`);");
sub("    if (!fs.existsSync(path.join(__dirname, 'FROZEN.json'))) throw new Error('freeze file missing');",
  "    if (!fs.existsSync(path.join(__dirname, 'FROZEN.json'))) throw new Error('freeze file missing');\n" +
  "    for (const t of [CAND, REF]) { const f = LIN.file(t); const d = path.join(PATCHES, f); if (!fs.existsSync(d)) { const src = [path.join(M, 'sandbox', 'dr-arr', 'code', 'logs', 'layers', 'patches', f), path.join(GD_PATCHES, f)].find((x) => fs.existsSync(x)); if (!src) throw new Error(`no source for ${f}`); fs.copyFileSync(src, d); } if (sha(d) !== LIN.sha(t)) throw new Error(`${t} served copy sha mismatch`); } // DR: descendants registered after setup");
const left = s.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => /mc-ret|mc_sp4env/.test(l.replace(/\/\/.*$/, '')));
if (left.length) throw new Error(`residual mc-ret references:\n${left.join('\n')}`);
fs.writeFileSync(path.join(__dirname, 'dr_ret.js'), '// DR arena retention: DERIVED by make_dr_ret.js from multicycle/mc_ret.js (home sandbox/dr-ret, service :3078, arena 25742/25752, DR lineage arms). MC header follows.\n' + s);
console.log('dr_ret.js + dr_sp4env.js written');
