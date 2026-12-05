// DR: writes dr_arr.js, DERIVED from the frozen grounded-dream/gd_arr.js by asserted substitutions (each must match exactly once).
// Own home sandbox/dr-arr, ports 25720/25730/3076, lock dr-arr.lock, lineage lineage-dr.json, scenarios scen_dr.js (adds Z1).
// ARM_ENV = GD's + MINDBOT_ASK_FRESH_THREAT=on (identical in every arm). The ONLY per-arm env allowed is MINDBOT_ASK_FRESH_THREAT and only in
// a plan marked pilot:true (the engineering feasibility pilot of the repair; never in a registered comparison). node make_dr_runner.js
const fs = require('fs'); const path = require('path');
function subIn(text, name, from, to) { let f = from; let t = to; if (text.includes('\r\n')) { f = f.replace(/\r?\n/g, '\r\n'); t = t.replace(/\r?\n/g, '\r\n'); } const n = text.split(f).length - 1; if (n !== 1) throw new Error(`${name}: expected exactly 1 match, got ${n}: ${from.slice(0, 90)}`); return text.replace(f, () => t); }
let s = fs.readFileSync(path.join(__dirname, '..', 'grounded-dream', 'gd_arr.js'), 'utf8'); const sub = (a, b) => { s = subIn(s, 'dr_arr', a, b); };
sub('// GD runner: DERIVED', '// DR runner: DERIVED by dream-retention/make_dr_runner.js from grounded-dream/gd_arr.js (home sandbox/dr-arr, ports 25720/25730/3076,\n// lineage-dr.json, scen_dr.js, + MINDBOT_ASK_FRESH_THREAT in every arm; pilot-only armEnv for that one flag). GD header follows.\n// GD runner: DERIVED');
sub("const S = require('./scen_gd.js');", "const S = require('./scen_dr.js');");
sub("const HOME = path.join(M, 'sandbox', 'gd-arr');", "const HOME = path.join(M, 'sandbox', 'dr-arr'); const GD_PATCHES = path.join(M, 'sandbox', 'gd-arr', 'code', 'logs', 'layers', 'patches');");
sub("const LOCK = path.join(HOME, 'gd-arr.lock');", "const LOCK = path.join(HOME, 'dr-arr.lock');");
sub('MC_PORT: 25700, RCON_PORT: 25710, CORTEX_PORT: 3066,', 'MC_PORT: 25720, RCON_PORT: 25730, CORTEX_PORT: 3076,');
sub("MINDBOT_SCAN_ALL: 'on', MINDBOT_IDLE_FIX: 'on' };", "MINDBOT_SCAN_ALL: 'on', MINDBOT_IDLE_FIX: 'on', MINDBOT_ASK_FRESH_THREAT: 'on' };");
sub('const l = `[gd-arr] ${iso()} ${s}`;', 'const l = `[dr-arr] ${iso()} ${s}`;');
sub("fs.appendFileSync(path.join(HOME, 'gd-arr.log'), l + '\\n');", "fs.appendFileSync(path.join(HOME, 'dr-arr.log'), l + '\\n');");
sub("throw new Error('agent copy missing: run grounded-dream/make_gd.js first');", "throw new Error('agent copy missing: run dream-retention/make_dr.js first');");
sub("by: 'gd-arr setup (Gather fixed at g0 in every GD arm)' }, null, 1));",
  "by: 'dr-arr setup' }, null, 1));\n" +
  "  { const T = readJson(path.join(__dirname, 'lineage-dr.json')).tags; for (const t of Object.values(T)) for (const r of ['survival', 'gather']) { const d = path.join(PATCHES, t[r].file); if (!fs.existsSync(d)) fs.copyFileSync(path.join(GD_PATCHES, t[r].file), d); if (sha(fs.readFileSync(d)) !== t[r].sha) throw new Error(`${t[r].file} copy sha mismatch`); } }");
sub("by: 'gd-arr setup (parent mc3; arms point Survival per episode)'", "by: 'dr-arr setup (arms point Survival per episode)'");
sub("motd: 'MindBot GD-ARR SANDBOX'", "motd: 'MindBot DR-ARR SANDBOX'");
sub("const t = (readJson(path.join(__dirname, 'lineage-gd.json'), { tags: {} }).tags || {})[tag]; if (!t || !t.survival || !t.gather) throw new Error(`creature tag ${tag} not in lineage-gd.json`);",
  "const t = (readJson(path.join(__dirname, 'lineage-dr.json'), { tags: {} }).tags || {})[tag]; if (!t || !t.survival || !t.gather) throw new Error(`creature tag ${tag} not in lineage-dr.json`);");
sub("by: 'gd-arr', note: 'GD sandbox creature arm: Survival (sandbox service only)'", "by: 'dr-arr', note: 'DR sandbox creature arm: Survival (sandbox service only)'");
sub("by: 'gd-arr', note: 'GD sandbox creature arm: Gather (sandbox service only)'", "by: 'dr-arr', note: 'DR sandbox creature arm: Gather (sandbox service only)'");
sub("if (plan.armEnv && Object.keys(plan.armEnv).length) throw new Error('GD: every arm has the identical env (no armEnv)');",
  "if (plan.armEnv && Object.keys(plan.armEnv).length) { if (!plan.pilot) throw new Error('DR: every registered arm has the identical env (armEnv only in pilot plans)'); for (const e of Object.values(plan.armEnv)) for (const k of Object.keys(e)) if (k !== 'MINDBOT_ASK_FRESH_THREAT') throw new Error(`pilot armEnv may only set MINDBOT_ASK_FRESH_THREAT (got ${k})`); }");
const left = s.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => /gd-arr|lineage-gd/.test(l.replace(/\/\/.*$/, '')) && !/GD_PATCHES = /.test(l));
if (left.length) throw new Error(`residual gd-arr references:\n${left.join('\n')}`);
fs.writeFileSync(path.join(__dirname, 'dr_arr.js'), s); console.log('dr_arr.js written');
