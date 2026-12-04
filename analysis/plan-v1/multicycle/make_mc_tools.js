// MC: derive this study's runners from FALL's FROZEN tools by ASSERTED substitutions only (each pattern must match exactly n times;
// the FALL source files are read and sha-checked against FALL's FROZEN.json, never edited).   node make_mc_tools.js
// Changes only: homes (sandbox/mc-arr, mc-nat, mc-ret), locks, ports (MC 25660-25663 / RCON 25670-25673 / services 3060-3062),
// arms taken from lineage.json tags (plan.arms for arranged plans; MC_CAND/MC_REF/MC_SEED for arena retention; MC_FINAL for natural),
// optional own-distribution sampling for collection plans (plan.sample -> SURVIVAL_SAMPLE=on, logged model_sample), natural seeds
// 1204901-910 (collision-scanned), world snapshot prefix mcn-. Body, sensor, scenario generator, scoring rules: unchanged.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const SRC = path.join(__dirname, '..', 'fall-retention');
const FROZEN = JSON.parse(fs.readFileSync(path.join(SRC, 'FROZEN.json'), 'utf8')).files;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
let s = ''; let cur = '';
const load = (f) => { const raw = fs.readFileSync(path.join(SRC, f)); const want = FROZEN[f]; const got = sha(raw); const gotLF = sha(Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'))); if (want && got !== want && gotLF !== want) throw new Error(`${f} differs from FALL FROZEN`); s = raw.toString('utf8').replace(/\r\n/g, '\n'); cur = f; };
const sub = (a, b, n = 1) => { const k = s.split(a).length - 1; if (k !== n) throw new Error(`${cur}: expected ${n} x "${a.slice(0, 100)}", got ${k}`); s = s.split(a).join(b); };
const save = (f, head) => { fs.writeFileSync(path.join(__dirname, f), (head ? `${head}\n` : '') + s); console.log(`${f} written from ${cur}`); };
const LINP = "const LIN = require('./lineage.js'); const ADAPTER = new Proxy({}, { get: (_, k) => LIN.file(String(k)) });";

// verbatim copies (dependencies)
for (const f of ['scen.js', 'make_agent.js', 'sensor.test.js']) { load(f); save(f); }

// ---- mc_arr.js (arranged episodes) from fall_arr.js
load('fall_arr.js');
sub("const HOME = path.join(M, 'sandbox', 'fall-arr');", "const HOME = path.join(M, 'sandbox', 'mc-arr');");
sub("const LOCK = path.join(HOME, 'fall-arr.lock');", "const LOCK = path.join(HOME, 'mc-arr.lock');");
sub('CFG = { MC_PORT: 25630, RCON_PORT: 25640, CORTEX_PORT: 3050,', 'CFG = { MC_PORT: 25660, RCON_PORT: 25670, CORTEX_PORT: 3060,');
sub("const ADAPTER = { f1: 'survival-rg-f1.pt', s1: 'survival-rg-S1.pt', a0: 'survival-a0-empty.pt', fa1: 'survival-fall-fa1.pt' };", LINP);
sub("const ARMS = { F: 'f1', C: 'fa1' }; // F = parent F1, C = the fall candidate (registered later)", 'let ARMS = {}; // per plan: plan.arms = { label: lineage tag }');
sub(/const expectSha = \(which\) => \{[^\n]*\n/.exec(s)[0], 'const expectSha = (which) => LIN.sha(which);\n');
sub('const l = `[fall-arr] ${iso()} ${s}`;', 'const l = `[mc-arr] ${iso()} ${s}`;');
sub("fs.appendFileSync(path.join(HOME, 'fall-arr.log'), l + '\\n');", "fs.appendFileSync(path.join(HOME, 'mc-arr.log'), l + '\\n');");
sub("motd: 'MindBot FALL-ARR SANDBOX'", "motd: 'MindBot MC-ARR SANDBOX'");
sub("by: 'fall-arr setup'", "by: 'mc-arr setup'");
sub("by: 'fall-arr', note: 'FALL sandbox arm (sandbox service only)'", "by: 'mc-arr', note: 'MC sandbox arm (sandbox service only)'");
sub("const plan = readJson(path.resolve(planFile)); if (!plan) throw new Error(`no plan ${planFile}`);", "const plan = readJson(path.resolve(planFile)); if (!plan) throw new Error(`no plan ${planFile}`);\n  if (!plan.arms) throw new Error('plan has no arms'); ARMS = plan.arms; for (const t of Object.values(ARMS)) LIN.sha(t);");
sub('Object.assign(env, man.env, ARM_ENV, { RCON_PASSWORD', "Object.assign(env, man.env, ARM_ENV, plan.sample ? { SURVIVAL_SAMPLE: 'on' } : {}, { RCON_PASSWORD");
sub('const rec = { id: ep.id, plan: plan.name,', 'const rec = { sample: !!plan.sample, id: ep.id, plan: plan.name,');
save('mc_arr.js', '// MC arranged-episode runner: DERIVED by make_mc_tools.js from fall-retention/fall_arr.js (asserted substitutions). FALL header follows.');

// ---- mc_arr_score.js from arr_score.js
load('arr_score.js');
sub("const RUNS = path.join(M, 'sandbox', 'fall-arr', 'runs');", "const RUNS = path.join(M, 'sandbox', 'mc-arr', 'runs');");
save('mc_arr_score.js', '// MC per-episode measures: DERIVED by make_mc_tools.js from fall-retention/arr_score.js (home only). FALL header follows.');

// ---- mc_sp4env.js from fall_sp4env.js
load('fall_sp4env.js');
sub("const HOME = path.join(M, 'sandbox', 'fall-ret');", "const HOME = path.join(M, 'sandbox', 'mc-ret');");
sub("MC_PORT: WORLD === 'nat' ? 25633 : 25632, RCON_PORT: WORLD === 'nat' ? 25643 : 25642,", "MC_PORT: WORLD === 'nat' ? 25663 : 25662, RCON_PORT: WORLD === 'nat' ? 25673 : 25672,");
sub('const l = `[fall-ret:${WORLD}]', 'const l = `[mc-ret:${WORLD}]');
save('mc_sp4env.js', '// MC arena env: DERIVED by make_mc_tools.js from fall-retention/fall_sp4env.js (home, ports). FALL header follows.');

// ---- mc_ret.js from fall_ret.js
load('fall_ret.js');
sub("const HOME = path.join(M, 'sandbox', 'fall-ret');", "const HOME = path.join(M, 'sandbox', 'mc-ret');");
sub("const CAND = 'fa1'; const REF = (process.env.FALL_REF || '').trim(); const TAG = `${CAND}-vs-${REF}`;", "const LIN = require('./lineage.js'); const CAND = (process.env.MC_CAND || '').trim(); const REF = (process.env.MC_REF || '').trim(); const SEED = Number(process.env.MC_SEED); const TAG = `${CAND}-vs-${REF}-${SEED}`;");
sub("const LOCK = path.join(HOME, 'fall-ret.lock');", "const LOCK = path.join(HOME, 'mc-ret.lock');");
sub("const PORT = 3052; const SEED = REF === 'f1' ? 9292 : 5252;", 'const PORT = 3062;');
sub("const ENV = path.join(__dirname, 'fall_sp4env.js');", "const ENV = path.join(__dirname, 'mc_sp4env.js');");
sub(/const candSha = \(\) => [^\n]*\n/.exec(s)[0], 'const candSha = () => LIN.sha(CAND);\n');
sub("trained: [CAND, 'survival-fall-fa1.pt'] };", "trained: [CAND, LIN.has(CAND) ? LIN.file(CAND) : 'none'] };");
sub('const l = `[fall-ret] ${iso()} ${s}`;', 'const l = `[mc-ret] ${iso()} ${s}`;');
sub("fs.appendFileSync(path.join(HOME, 'fall-ret.log'), l + '\\n');", "fs.appendFileSync(path.join(HOME, 'mc-ret.log'), l + '\\n');");
sub("[['server-port', 25632], ['query.port', 25632], ['rcon.port', 25642]]", "[['server-port', 25662], ['query.port', 25662], ['rcon.port', 25672]]");
sub("by: 'fall-ret', note: `FALL retention", "by: 'mc-ret', note: `MC retention");
sub("if (!['s1', 'f1'].includes(REF)) throw new Error('FALL_REF must be s1 or f1');", "if (!['s1', 'f1'].includes(REF) || !LIN.has(CAND) || !(SEED > 0)) throw new Error('MC_REF (s1|f1), a registered MC_CAND and MC_SEED are required');", 2);
sub("if (!fs.existsSync(path.join(__dirname, 'FROZEN.json')) || !fs.existsSync(path.join(__dirname, 'CANDIDATE.json'))) throw new Error('freeze or candidate file missing');", "if (!fs.existsSync(path.join(__dirname, 'FROZEN.json'))) throw new Error('freeze file missing');");
save('mc_ret.js', '// MC arena retention: DERIVED by make_mc_tools.js from fall-retention/fall_ret.js (home, ports, lineage arms, env seed). FALL header follows.');

// ---- mc_nat.js from fall_nat.js
load('fall_nat.js');
sub("const HOME = path.join(M, 'sandbox', 'fall-nat'); const ARR = path.join(M, 'sandbox', 'fall-arr');", "const HOME = path.join(M, 'sandbox', 'mc-nat'); const ARR = path.join(M, 'sandbox', 'mc-arr');");
sub("const LOCK = path.join(HOME, 'fall-nat.lock');", "const LOCK = path.join(HOME, 'mc-nat.lock');");
sub('CFG = { MC_PORT: 25631, RCON_PORT: 25641, CORTEX_PORT: 3051,', 'CFG = { MC_PORT: 25661, RCON_PORT: 25671, CORTEX_PORT: 3061,');
sub('String(1203701 + i)', 'String(1204901 + i)');
sub("  C: { env: FALL_ENV, survival: 'fa1' }, // FALL candidate (registered in CANDIDATE.json)", "  C: { env: FALL_ENV, survival: (process.env.MC_FINAL || '').trim() }, // MC final descendant (lineage.json)");
sub("const ADAPTER = { a0: 'survival-a0-empty.pt', s1: 'survival-rg-S1.pt', f1: 'survival-rg-f1.pt', fa1: 'survival-fall-fa1.pt' };", LINP);
sub(/const EXPECT = \(\) => \(\{[^\n]*\n/.exec(s)[0], 'const EXPECT = () => new Proxy({}, { get: (_, k) => LIN.sha(String(k)) });\n');
sub('const l = `[fall-nat] ${iso()} ${s}`;', 'const l = `[mc-nat] ${iso()} ${s}`;');
sub("fs.appendFileSync(path.join(HOME, 'fall-nat.log'), l + '\\n');", "fs.appendFileSync(path.join(HOME, 'mc-nat.log'), l + '\\n');");
sub('const snapOf = (seed) => path.join(WORLDS, `fn-${seed}`);', 'const snapOf = (seed) => path.join(WORLDS, `mcn-${seed}`);');
sub("by: 'fall-nat setup'", "by: 'mc-nat setup'");
sub('throw new Error(`fall-nat.lock held', 'throw new Error(`mc-nat.lock held'); sub('say(`stale fall-nat.lock', 'say(`stale mc-nat.lock');
sub("if (['fa1'].includes(arm.survival) && !(plan.needFrozen", "if (arm.survival !== 'f1' && !(plan.needFrozen");
save('mc_nat.js', '// MC natural-world runner: DERIVED by make_mc_tools.js from fall-retention/fall_nat.js (home, ports, seeds 1204901-910, arm C = MC_FINAL). FALL header follows.');

// ---- mc_genw.js from fall_genw.js
load('fall_genw.js');
sub("const HOME = path.join(M, 'sandbox', 'fall-nat');", "const HOME = path.join(M, 'sandbox', 'mc-nat');");
sub("const LOCK = path.join(HOME, 'fall-nat.lock');", "const LOCK = path.join(HOME, 'mc-nat.lock');");
sub('const CFG = { MC_PORT: 25631, RCON_PORT: 25641 };', 'const CFG = { MC_PORT: 25661, RCON_PORT: 25671 };');
sub('String(1203701 + i)', 'String(1204901 + i)');
sub('`fn-${seed}`', '`mcn-${seed}`', 2); sub('throw new Error(`fall-nat.lock present', 'throw new Error(`mc-nat.lock present');
sub('const l = `[fall-genw] ${iso()} ${s}`;', 'const l = `[mc-genw] ${iso()} ${s}`;');
sub("fs.appendFileSync(path.join(HOME, 'fall-nat.log'), l + '\\n');", "fs.appendFileSync(path.join(HOME, 'mc-nat.log'), l + '\\n');");
save('mc_genw.js', '// MC natural world generator: DERIVED by make_mc_tools.js from fall-retention/fall_genw.js (home, ports, seeds). FALL header follows.');

// ---- mc_score.js from fall_score.js
load('fall_score.js');
sub("const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/fall-nat';", "const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/mc-nat';");
sub("const VERSION = { F: 'f1', C: 'fa1' };", "const VERSION = { F: 'f1', C: (process.env.MC_FINAL || '').trim() };");
save('mc_score.js', '// MC natural-world scorer: DERIVED by make_mc_tools.js from fall-retention/fall_score.js (home, arm C = MC_FINAL). FALL header follows.');

// residual check: no FALL home/port/tag left in executable lines
for (const f of ['mc_arr.js', 'mc_arr_score.js', 'mc_sp4env.js', 'mc_ret.js', 'mc_nat.js', 'mc_genw.js', 'mc_score.js']) {
  const bad = fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').map((l, i) => [i + 1, l.replace(/\s\/\/ .*$/, '')]).filter(([, l]) => !/^\s*\/\//.test(l) && /'fall-(arr|nat|ret)'|fall-(arr|nat|ret)\.lock|2563\d|2564\d|\b305[0-2]\b|'fa1'|CANDIDATE\.json|1203701/.test(l));
  if (bad.length) throw new Error(`${f} residual FALL refs: ${bad.map(([n, l]) => `${n}: ${l.slice(0, 120)}`).join(' | ')}`);
}
console.log('derivation OK');
