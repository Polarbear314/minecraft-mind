// FALL study: derive the natural-world gameplay runner, its world generator and scorer, and the arena-retention runner from FR's frozen
// tools by ASSERTED substitutions only (each pattern must match exactly once). FR's files are read, never edited.   node make_tools.js
// Changes: homes (sandbox/fall-nat, sandbox/fall-ret), ports, seeds (natural 1203701-710; arena 5252 vs S1 / 9292 vs F1, collision-
// scanned), arms (F = F1, C = the fall candidate fa1 from CANDIDATE.json), the agent tree (make_agent.js: drop sensor + model-walk drop
// limit, identical in both arms), the freeze file (FROZEN.json), and passive fall measurement (scoreboard fall/damage statistics).
const fs = require('fs'); const path = require('path');
const FR = path.join(__dirname, '..', 'fresh-replication');
let s = '';
const load = (f) => { s = fs.readFileSync(path.join(FR, f), 'utf8'); };
const sub = (a, b, n = 1) => { const k = s.split(a).length - 1; if (k !== n) throw new Error(`expected ${n} x "${a.slice(0, 90)}", got ${k}`); s = s.split(a).join(b); };
const save = (f) => { fs.writeFileSync(path.join(__dirname, f), s); console.log(f, 'written'); };
const CAND_SHA = "(() => { const c = JSON.parse(fs.readFileSync(path.join(__dirname, 'CANDIDATE.json'), 'utf8')); if (c.tag !== 'fa1') throw new Error('CANDIDATE.json is not fa1'); return c.sha; })()";

// ---------------- fall_nat.js from fr.js
load('fr.js');
sub('// FR (fresh-replication PROTOCOL.md): SANDBOX runner', '// FALL natural-world stage (fall-retention PROTOCOL.md §8): fr.js with only: home sandbox/fall-nat, ports 25631/25641/:3051, arms F (F1) / C (fa1),\n// seeds 1203701-710 (fall_genw.js), agent tree = make_agent.js (drop sensor + model-walk drop limit, BOTH arms), passive fall/damage statistics. make_tools.js.\n// FR (fresh-replication PROTOCOL.md): SANDBOX runner');
sub("const HOME = path.join(M, 'sandbox', 'fr');", "const HOME = path.join(M, 'sandbox', 'fall-nat'); const ARR = path.join(M, 'sandbox', 'fall-arr');");
sub("const LOCK = path.join(HOME, 'fr.lock');", "const LOCK = path.join(HOME, 'fall-nat.lock');");
sub('CFG = { MC_PORT: 25610, RCON_PORT: 25620, CORTEX_PORT: 3040,', 'CFG = { MC_PORT: 25631, RCON_PORT: 25641, CORTEX_PORT: 3051,');
sub('String(1203611 + i)', 'String(1203701 + i)');
sub(/const ARMS = \{[\s\S]*?\n\};/.exec(s)[0], "const FALL_ENV = { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic', MINDBOT_DROP_SENSE: 'on', MINDBOT_WALK_MAX_DROP: '64' }; // identical in both arms\nconst ARMS = {\n  F: { env: FALL_ENV, survival: 'f1' }, // parent F1\n  C: { env: FALL_ENV, survival: 'fa1' }, // FALL candidate (registered in CANDIDATE.json)\n};");
sub("const ADAPTER = { a0: 'survival-a0-empty.pt', s1: 'survival-rg-S1.pt', d1: 'survival-rg-d1.pt', f1: 'survival-rg-f1.pt' };", "const ADAPTER = { a0: 'survival-a0-empty.pt', s1: 'survival-rg-S1.pt', f1: 'survival-rg-f1.pt', fa1: 'survival-fall-fa1.pt' };");
sub("d1: '7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965', f1: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1' });", `f1: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1', get fa1() { return ${CAND_SHA}; } });`);
sub("const l = `[fr] ${iso()} ${s}`;", "const l = `[fall-nat] ${iso()} ${s}`;");
sub("fs.appendFileSync(path.join(HOME, 'fr.log'), l +", "fs.appendFileSync(path.join(HOME, 'fall-nat.log'), l +");
sub('const snapOf = (seed) => path.join(WORLDS, `fr-${seed}`);', 'const snapOf = (seed) => path.join(WORLDS, `fn-${seed}`);');
sub('throw new Error(`fr.lock held', 'throw new Error(`fall-nat.lock held'); sub('say(`stale fr.lock', 'say(`stale fall-nat.lock');
// setup: agent = make_agent.js (same tree as fall-arr); patches = fall-arr's served files (sha-checked)
const a = s.indexOf('  // 1. Agent copy'); const b = s.indexOf('  // 3. Server dir'); if (a < 0 || b < 0) throw new Error('setup block not found');
s = s.slice(0, a) + `  // 1. Agent copy: make_agent.js (the fall-arr tree: drop sensor + model-walk drop limit, env-gated, both arms); node_modules junction.
  const commit = 'make_agent.js';
  execSync(\`"\${process.execPath}" "\${path.join(__dirname, 'make_agent.js')}" "\${AGENT}"\`, { stdio: 'inherit' });
  fs.copyFileSync(path.join(M, 'agent', 'package.json'), path.join(AGENT, 'package.json'));
  if (!fs.existsSync(path.join(AGENT, 'node_modules'))) execSync(\`cmd /c mklink /J "\${path.join(AGENT, 'node_modules')}" "\${path.join(M, 'agent', 'node_modules')}"\`);
  { const t = treeHash(path.join(AGENT, 'src'), noPyc); const want = readJson(path.join(ARR, 'manifest.json')).agentTreeSha; if (t !== want) throw new Error(\`agent tree \${t} != fall-arr tree \${want}\`); }
  // 2. Patches: fall-arr's served files (gather v5+a0, make a0, survival a0/S1/F1), sha-checked; survivala pointer a0 at setup.
  fs.mkdirSync(PATCHES, { recursive: true }); const arrP = path.join(ARR, 'code', 'logs', 'layers', 'patches');
  for (const f of ['gather-a0-empty.pt', 'gather-v5.pt', 'make-a0-empty.pt', 'survival-a0-empty.pt', 'survival-rg-S1.pt', 'survival-rg-f1.pt', 'gathera-current.json', 'makea-current.json']) fs.copyFileSync(path.join(arrP, f), path.join(PATCHES, f));
  fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), JSON.stringify({ adapter: ADAPTER.a0, version: 'a0', ts: iso(), by: 'fall-nat setup' }, null, 1));
  const serving = Object.fromEntries(['gathera', 'makea', 'survivala'].map((v) => [v, readJson(path.join(PATCHES, \`\${v}-current.json\`))]));
  for (const k of ['a0', 's1', 'f1']) if (sha(fs.readFileSync(path.join(PATCHES, ADAPTER[k]))) !== EXPECT()[k]) throw new Error(\`\${k} copy sha mismatch\`);
` + s.slice(b);
sub("copyDir(path.join(WSS, 'server'), SERVER,", "copyDir(path.join(M, 'sandbox', 'fr', 'server'), SERVER,");
sub("  setProp('motd', 'MindBot FR SANDBOX');", "  setProp('motd', 'MindBot FALL-NAT SANDBOX');");
sub("  if (!fs.existsSync(VAULT_SNAP)) copyDir(path.join(WSS, 'vault-snapshot'), VAULT_SNAP);\n  fs.copyFileSync(path.join(WSS, 'brain-map.live.json'), path.join(HOME, 'brain-map.live.json'));", "  if (!fs.existsSync(VAULT_SNAP)) copyDir(path.join(M, 'sandbox', 'fr', 'vault-snapshot'), VAULT_SNAP);\n  fs.copyFileSync(path.join(M, 'sandbox', 'fr', 'brain-map.live.json'), path.join(HOME, 'brain-map.live.json'));");
sub("const env = { ...readJson(path.join(WSS, 'manifest.json')).env,", "const env = { ...readJson(path.join(M, 'sandbox', 'fr', 'manifest.json')).env,");
sub("if (['d1', 'f1'].includes(arm.survival) && !(plan.needFrozen", "if (['fa1'].includes(arm.survival) && !(plan.needFrozen");
sub("'difficulty easy', `time set ${CFG.START_TIME}`]) await rcon.command(c)", "'difficulty easy', 'scoreboard objectives add fcm minecraft.custom:minecraft.fall_one_cm', 'scoreboard objectives add dmg minecraft.custom:minecraft.damage_taken', `time set ${CFG.START_TIME}`]) await rcon.command(c)");
sub("pos: pos(await q(`data get entity ${CFG.BOT} Pos`)) }) + '\\n'); } catch (_) { /* observer gap */ } };", "pos: pos(await q(`data get entity ${CFG.BOT} Pos`)), fcm: num(await q(`scoreboard players get ${CFG.BOT} fcm`)), dmg: num(await q(`scoreboard players get ${CFG.BOT} dmg`)) }) + '\\n'); } catch (_) { /* observer gap */ } };");
sub("module.exports = { serialRcon, CFG, SEEDS, ARMS, ADAPTER, HOME, RUNS, M };", "module.exports = { serialRcon, CFG, SEEDS, ARMS, ADAPTER, HOME, RUNS, M, FALL_ENV };");
save('fall_nat.js');

// ---------------- fall_genw.js from fr_genw.js
load('fr_genw.js');
sub('// FR world generation', '// FALL natural worlds (make_tools.js from fr_genw.js: home sandbox/fall-nat, seeds 1203701-710, ports 25631/25641). FR header follows.\n// FR world generation');
sub("const HOME = path.join(M, 'sandbox', 'fr');", "const HOME = path.join(M, 'sandbox', 'fall-nat');");
sub("const LOCK = path.join(HOME, 'fr.lock');", "const LOCK = path.join(HOME, 'fall-nat.lock');");
sub('const CFG = { MC_PORT: 25610, RCON_PORT: 25620 };', 'const CFG = { MC_PORT: 25631, RCON_PORT: 25641 };');
sub('String(1203611 + i)', 'String(1203701 + i)');
sub('const l = `[fr-genw] ${iso()} ${s}`;', 'const l = `[fall-genw] ${iso()} ${s}`;');
sub("fs.appendFileSync(path.join(HOME, 'fr.log'), l +", "fs.appendFileSync(path.join(HOME, 'fall-nat.log'), l +");
sub('path.join(WORLDS, `fr-${seed}`)', 'path.join(WORLDS, `fn-${seed}`)', 2);
sub("throw new Error(`fr.lock present", "throw new Error(`fall-nat.lock present");
sub("generated: 'fr_genw.js'", "generated: 'fall_genw.js'");
save('fall_genw.js');

// ---------------- fall_score.js from fr_score.js (+ passive fall measures)
load('fr_score.js');
sub("// RG scorer (PROTOCOL.md §5).", "// FALL natural-world scorer (make_tools.js from fr_score.js; home sandbox/fall-nat; arms F = f1, C = fa1) + passive fall measures:\n// fallAssocHarm = health lost in tick windows where the body's y dropped >= 4 between consecutive ticks; fallCm / dmg = scoreboard statistics (10-s samples).\n// RG scorer (PROTOCOL.md §5).");
sub("const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/fr';", "const HOME = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/fall-nat';");
sub("const VERSION = { P: 's1', D: 'd1', U: 'a0', F: 'f1' };", "const VERSION = { F: 'f1', C: 'fa1' };");
sub("  return { survivalQuestions: qs.length,", "  const st = [...ticks].sort((x, y) => (x.ts < y.ts ? -1 : 1)); let fallAssocHarm = 0; let fallDrops = 0;\n  for (let i = 1; i < st.length; i++) { const p = st[i - 1]; const c = st[i]; if (!p.pos || !c.pos || p.health == null || c.health == null || c.health <= 0) continue; if (p.pos.y - c.pos.y >= 4) { fallDrops += 1; const dh = p.health - c.health; if (dh > 0) fallAssocHarm += dh; } }\n  const gt = readLines(path.join(dir, 'gt.jsonl')).filter((r) => r.fcm != null); const fallCm = gt.length ? gt[gt.length - 1].fcm - gt[0].fcm : null; const dmgStat = gt.length && gt[gt.length - 1].dmg != null ? (gt[gt.length - 1].dmg - (gt[0].dmg || 0)) / 10 : null;\n  return { fallAssocHarm, fallDrops, fallCm, dmgStat, survivalQuestions: qs.length,");
sub("  modelStayShare: (e) => e.modelIdleShare,", "  fallAssocHarm: (e) => e.x.fallAssocHarm, fallDrops: (e) => e.x.fallDrops, fallCm: (e) => e.x.fallCm,\n  modelStayShare: (e) => e.modelIdleShare,");
save('fall_score.js');

// ---------------- fall_sp4env.js from fr_sp4env.js
load('fr_sp4env.js');
sub("const HOME = path.join(M, 'sandbox', 'fr-ret'); // FR retention copy (make_fr.py)", "const HOME = path.join(M, 'sandbox', 'fall-ret'); // FALL retention copy (make_tools.js from fr_sp4env.js; ports 25632/25642 flat, 25633/25643 nat)");
sub("MC_PORT: WORLD === 'nat' ? 25612 : 25611, RCON_PORT: WORLD === 'nat' ? 25622 : 25621,", "MC_PORT: WORLD === 'nat' ? 25633 : 25632, RCON_PORT: WORLD === 'nat' ? 25643 : 25642,");
sub('const l = `[fr-ret:${WORLD}]', 'const l = `[fall-ret:${WORLD}]');
save('fall_sp4env.js');

// ---------------- fall_ret.js from fr_ret.js
load('fr_ret.js');
sub('// FR (make_fr.py from retention-gameplay/rg_ret.js):', "// FALL retention (make_tools.js from fr_ret.js): home sandbox/fall-ret, service :3052, arena 25632/25642; trained = fa1 (CANDIDATE.json);\n// reference FALL_REF = s1 (required, seed 5252) or f1 (reference, seed 9292); SP4E rule unchanged. FR header follows.\n// FR (make_fr.py from retention-gameplay/rg_ret.js):");
sub("const HOME = path.join(M, 'sandbox', 'fr-ret');", "const HOME = path.join(M, 'sandbox', 'fall-ret');");
sub("const CAND = 'f1';", "const CAND = 'fa1'; const REF = (process.env.FALL_REF || '').trim(); const TAG = `${CAND}-vs-${REF}`;");
sub("const JOBS = path.join(HOME, `jobs-${CAND}`); const EVAL = path.join(HOME, `eval-${CAND}`); const STATE = path.join(HOME, `state-${CAND}.json`); const LOCK = path.join(HOME, 'fr-ret.lock');", "const JOBS = path.join(HOME, `jobs-${TAG}`); const EVAL = path.join(HOME, `eval-${TAG}`); const STATE = path.join(HOME, `state-${TAG}.json`); const LOCK = path.join(HOME, 'fall-ret.lock');");
sub('const PORT = 3041; const SEED = 4747;', "const PORT = 3052; const SEED = REF === 'f1' ? 9292 : 5252;");
sub("const ENV = path.join(__dirname, 'fr_sp4env.js');", "const ENV = path.join(__dirname, 'fall_sp4env.js');");
sub("const SHA = { s1: '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c' };", "const SHA = { s1: '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c', f1: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1' };\nconst candSha = () => " + CAND_SHA + ';');
sub("const ARM = { init: ['s1', 'survival-rg-S1.pt'], trained: [CAND, `survival-rg-${CAND}.pt`] };", "const ARM = { init: REF === 'f1' ? ['f1', 'survival-rg-f1.pt'] : ['s1', 'survival-rg-S1.pt'], trained: [CAND, 'survival-fall-fa1.pt'] };");
sub("const say = (s) => { const l = `[fr-ret] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'fr-ret.log'), l + '\\n'); };", "const say = (s) => { const l = `[fall-ret] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'fall-ret.log'), l + '\\n'); };");
sub("for (const [k, v] of [['server-port', 25611], ['query.port', 25611], ['rcon.port', 25621]])", "for (const [k, v] of [['server-port', 25632], ['query.port', 25632], ['rcon.port', 25642]])");
sub("const [which, file] = ARM[arm]; const want = which === 's1' ? SHA.s1 : d1Sha();", "const [which, file] = ARM[arm]; const want = which === 's1' ? SHA.s1 : which === 'f1' ? SHA.f1 : candSha();");
sub("by: 'fr-ret', note: `FR retention ${which} (sandbox service only)` });", "by: 'fall-ret', note: `FALL retention ${which} (sandbox service only)` });");
sub("if (held && alive(held.pid)) throw new Error('another fr_ret run is active');", "if (held && alive(held.pid)) throw new Error('another fall_ret run is active'); if (!['s1', 'f1'].includes(REF)) throw new Error('FALL_REF must be s1 or f1');");
sub("if (!fs.existsSync(path.join(__dirname, 'FR-FROZEN.json'))) throw new Error('freeze file missing');", "if (!fs.existsSync(path.join(__dirname, 'FROZEN.json')) || !fs.existsSync(path.join(__dirname, 'CANDIDATE.json'))) throw new Error('freeze or candidate file missing');");
sub("const out = path.join(__dirname, `RETENTION-SCORE-${CAND}.json`);", "if (!['s1', 'f1'].includes(REF)) throw new Error('FALL_REF must be s1 or f1'); const out = path.join(__dirname, `RETENTION-SCORE-${TAG}.json`);");
sub("arms: { S1: ol.arms.init.meanDamage, D: ol.arms.trained.meanDamage } }", "arms: { [REF]: ol.arms.init.meanDamage, [CAND]: ol.arms.trained.meanDamage } }");
save('fall_ret.js');
