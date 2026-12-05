// GD: writes the runner gd_arr.js, DERIVED from the frozen r1/r1_arr.js by asserted substitutions (each must match exactly once) plus
// one appended mode (--dream, grounded-dream probes, dream_mode.js.txt). node make_gd_runner.js
// Arms are SURVIVAL adapters from lineage-gd.json (root mc3); Gather is fixed at g0 (gather-v5.pt + empty adapter) in every arm.
// (A first draft pointed Gather arms; smoke 2 showed Survival acts on every tick under ask-fresh, so Gather arms could not differ: replaced
// before any data.)
const fs = require('fs'); const path = require('path');
function subIn(text, name, from, to) { let f = from; let t = to; if (text.includes('\r\n')) { f = f.replace(/\r?\n/g, '\r\n'); t = t.replace(/\r?\n/g, '\r\n'); } const n = text.split(f).length - 1; if (n !== 1) throw new Error(`${name}: expected exactly 1 match, got ${n}: ${from.slice(0, 90)}`); return text.replace(f, () => t); }
const DREAM_MODE = fs.readFileSync(path.join(__dirname, 'dream_mode.js.txt'), 'utf8');
const POINT_SURV = `function survIdent(tag) { const t = (readJson(path.join(__dirname, 'lineage-gd.json'), { tags: {} }).tags || {})[tag]; if (!t || !t.survival || !t.gather) throw new Error(\`creature tag \${tag} not in lineage-gd.json\`); return t; }
// A GD arm is a CREATURE tag: its Survival adapter (view survivala) and its Gather adapter (view gathera, on the gather-v5 MLP patch). Make a0 fixed.
async function pointSurvival(which) {
  const t = survIdent(which);
  for (const r of ['survival', 'gather']) { const f = path.join(PATCHES, t[r].file); if (!fs.existsSync(f)) throw new Error(\`\${r} adapter \${t[r].file} not in the served patches\`); if (sha(fs.readFileSync(f)) !== t[r].sha) throw new Error(\`\${r} adapter \${t[r].file} sha does not match its registered identity\`); }
  if (sha(fs.readFileSync(path.join(PATCHES, 'gather-v5.pt'))) !== V5_SHA) throw new Error('gather-v5.pt changed');
  if (fs.existsSync(path.join(M, 'logs', 'layers', 'write', 'write.lock'))) throw new Error('write.lock held (a fit owns the GPU)');
  if (pointed !== which) {
    fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), JSON.stringify({ adapter: t.survival.file, version: which, ts: iso(), by: 'gd-arr', note: 'GD sandbox creature arm: Survival (sandbox service only)' }, null, 1));
    fs.writeFileSync(path.join(PATCHES, 'gathera-current.json'), JSON.stringify({ file: 'gather-v5.pt', adapter: t.gather.file, version: which, ts: iso(), by: 'gd-arr', note: 'GD sandbox creature arm: Gather (sandbox service only)' }, null, 1));
    await fetch(\`http://127.0.0.1:\${CFG.CORTEX_PORT}/reload\`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ layers: ['survivala', 'gathera'] }) });
  }
  const h = await health(); const got = h.patches && h.patches.survivala; const ga = h.patches && h.patches.gathera; pointed = String(got) === which && String(ga) === which ? which : null;
  return { files: { survival: t.survival, gather: t.gather }, patch: got, gather: ga, ok: String(got) === which && String(ga) === which };
}
`;
const SRC = path.join(__dirname, '..', 'r1', 'r1_arr.js'); let s = fs.readFileSync(SRC, 'utf8'); const N = 'gd_arr';
const sub = (a, b) => { s = subIn(s, N, a, b); };
sub('// R1 arranged-episode runner:', '// GD runner: DERIVED by grounded-dream/make_gd_runner.js from r1/r1_arr.js (asserted substitutions): own home sandbox/gd-arr, ports\n' +
  '// 25700/25710/3066; scenarios scen_gd.js (trees; Z zombies); arms = CREATURE tags (lineage-gd.json: Survival + Gather adapters; root p0 = mc3 + g0);\n' +
  '// R1 + Gather ground words + R1 for Gather walks + ask-fresh in EVERY arm (ARM_ENV); wood scoreboards; appended --dream probe mode.\n// R1 arranged-episode runner:');
sub("const S = require('../multicycle/scen.js');", "const S = require('./scen_gd.js');");
sub("const HOME = path.join(M, 'sandbox', 'r1-arr');", "const HOME = path.join(M, 'sandbox', 'gd-arr');");
sub("const LOCK = path.join(HOME, 'r1-arr.lock');", "const LOCK = path.join(HOME, 'gd-arr.lock');");
sub('MC_PORT: 25680, RCON_PORT: 25690, CORTEX_PORT: 3064,', 'MC_PORT: 25700, RCON_PORT: 25710, CORTEX_PORT: 3066,');
sub("const ARM_ENV = { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic', MINDBOT_DROP_SENSE: 'on', MINDBOT_WALK_MAX_DROP: '64' };",
  "const ARM_ENV = { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic', MINDBOT_DROP_SENSE: 'on', MINDBOT_WALK_MAX_DROP: '64', MINDBOT_WALK_FRESH: 'on', MINDBOT_WALK_FRESH_GATHER: 'on', MINDBOT_GATHER_GROUND: 'on', MINDBOT_ASK_FRESH: 'on', MINDBOT_SCAN_ALL: 'on', MINDBOT_IDLE_FIX: 'on' }; const V5_SHA = 'e04be66a4f263b6fa478cd49c366680ad0c20e7ee69c011d6a9ffb33191e3fd4';");
sub('const l = `[r1-arr] ${iso()} ${s}`;', 'const l = `[gd-arr] ${iso()} ${s}`;');
sub("fs.appendFileSync(path.join(HOME, 'r1-arr.log'), l + '\\n');", "fs.appendFileSync(path.join(HOME, 'gd-arr.log'), l + '\\n');");
sub("throw new Error('agent copy missing: run r1/make_r1.js first');", "throw new Error('agent copy missing: run grounded-dream/make_gd.js first');");
sub("JSON.stringify({ adapter: ADAPTER.a0, version: 'a0', ts: iso(), by: 'r1-arr setup' }, null, 1));",
  "JSON.stringify({ adapter: ADAPTER.mc3, version: 'mc3', ts: iso(), by: 'gd-arr setup (parent mc3; arms point Survival per episode)' }, null, 1));\n" +
  "  if (sha(fs.readFileSync(path.join(PATCHES, 'gather-v5.pt'))) !== V5_SHA) throw new Error('gather-v5 copy sha mismatch');\n" +
  "  fs.writeFileSync(path.join(PATCHES, 'gathera-current.json'), JSON.stringify({ file: 'gather-v5.pt', adapter: 'gather-a0-empty.pt', version: 'g0', ts: iso(), by: 'gd-arr setup (Gather fixed at g0 in every GD arm)' }, null, 1));");
sub("motd: 'MindBot R1-ARR SANDBOX'", "motd: 'MindBot GD-ARR SANDBOX'");
const a = s.indexOf('async function pointSurvival(which) {'); const b = s.indexOf('async function startServer() {'); if (a < 0 || b < a) throw new Error('pointSurvival not found');
s = s.slice(0, a) + POINT_SURV + s.slice(b);
sub("'scoreboard objectives add dth deathCount', 'kill @e[type=!player]'", "'scoreboard objectives add dth deathCount', 'scoreboard objectives add logm minecraft.mined:minecraft.oak_log', 'scoreboard objectives add logp minecraft.picked_up:minecraft.oak_log', 'scoreboard objectives add plk minecraft.crafted:minecraft.oak_planks', 'kill @e[type=!player]'");
sub('arm: ep.arm, survival: ARMS[ep.arm],', 'arm: ep.arm, survival: ARMS[ep.arm], gather: ARMS[ep.arm],');
sub('const sv = await pointSurvival(ARMS[ep.arm]); rec.servingStart = sv; if (!sv.ok) throw new Error(`service did not confirm survival=${ARMS[ep.arm]}`);',
  'const sv = await pointSurvival(ARMS[ep.arm]); rec.servingStart = sv; if (!sv.ok) throw new Error(`service did not confirm survival+gather=${ARMS[ep.arm]}`);');
sub("'worldborder set 75']) await rcon.command(c).catch((e) => rec.errors.push(`rcon ${c}: ${e.message}`));",
  "'worldborder set 75']) await rcon.command(c).catch((e) => rec.errors.push(`rcon ${c}: ${e.message}`));\n" +
  "    rec.mobs = []; for (const c of S.mobCommands(scen, cx, cz)) rec.mobs.push(String(await rcon.command(c).catch((e) => `error ${e.message}`)).slice(0, 80));\n" +
  "    if (scen.mobs.length && rec.mobs.filter((x) => /Summoned/.test(x)).length !== scen.mobs.length) throw new Error(`mobs failed: ${rec.mobs.join(' | ')}`);");
sub("dth: await score('dth') };", "dth: await score('dth'), logm: await score('logm'), logp: await score('logp'), plk: await score('plk') };");
sub("dth: await score('dth'), pos:", "dth: await score('dth'), logm: await score('logm'), logp: await score('logp'), plk: await score('plk'), pos:");
sub("ARMS = plan.arms; for (const e of Object.values(plan.armEnv || {})) for (const k of Object.keys(e)) if (k !== 'MINDBOT_WALK_FRESH') throw new Error(`armEnv may only set MINDBOT_WALK_FRESH (got ${k})`);",
  "ARMS = plan.arms; if (plan.armEnv && Object.keys(plan.armEnv).length) throw new Error('GD: every arm has the identical env (no armEnv)');");
sub("plan.sample ? { SURVIVAL_SAMPLE: 'on' } : {}", "plan.sample ? { SURVIVAL_SAMPLE: 'on', GATHER_SAMPLE: 'on' } : {}");
sub('for (const t of Object.values(ARMS)) LIN.sha(t);', 'for (const t of Object.values(ARMS)) survIdent(t);');
sub("  else if (cmd === '--run') await runPlan(arg);", "  else if (cmd === '--run') await runPlan(arg);\n  else if (cmd === '--dream') await runDream(arg);");
sub('\nasync function main() {', '\n' + DREAM_MODE + '\nasync function main() {');
const left = s.split('\n').filter((l) => /r1-arr/.test(l.replace(/\/\/.*$/, '')));
if (left.length) throw new Error(`residual r1-arr references:\n${left.join('\n')}`);
fs.writeFileSync(path.join(__dirname, 'gd_arr.js'), s); console.log('gd_arr.js written');
