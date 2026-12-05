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
// ---- DR environment fairness (identical in every arm; engineering): mobs are summoned only AFTER the body has appeared on its start
// cell (GD summoned them ~10 s before the bot joined, so a zombie could already stand at the start: pilot S1 drp01 first tick at 0.5).
{ const MOBS = "    rec.mobs = []; for (const c of S.mobCommands(scen, cx, cz)) rec.mobs.push(String(await rcon.command(c).catch((e) => `error ${e.message}`)).slice(0, 80));\n" +
    "    if (scen.mobs.length && rec.mobs.filter((x) => /Summoned/.test(x)).length !== scen.mobs.length) throw new Error(`mobs failed: ${rec.mobs.join(' | ')}`);\n";
  sub(MOBS, '');
  sub("throw new Error(`the body did not appear on the start cell (${JSON.stringify(p0)} vs ${JSON.stringify(sp)})`);\n",
    "throw new Error(`the body did not appear on the start cell (${JSON.stringify(p0)} vs ${JSON.stringify(sp)})`);\n" + MOBS.replace('    rec.mobs = [];', '    rec.mobsAt = iso(); rec.mobs = [];')); }
// ---- DR snapshots (dream fidelity): helper block + collection hooks (only with plan.snapshot) + dream restore for states that carry a snapshot.
const SNAP_MODE = fs.readFileSync(path.join(__dirname, 'snap_mode.js.txt'), 'utf8');
sub('\nasync function runEpisode(ep, plan) {', '\n' + SNAP_MODE + '\nasync function runEpisode(ep, plan) {');
sub("    rec.playStart = iso(); const t0 = Date.now(); const gtf = path.join(dir, 'gt.jsonl'); rec.death = null;",
  "    const SN = plan.snapshot ? snapper(scen, cx, cz, q, dir) : null; if (SN) await SN.prepare(); // DR: collection snapshots only\n" +
  "    rec.playStart = iso(); const t0 = Date.now(); const gtf = path.join(dir, 'gt.jsonl'); rec.death = null;");
sub("      fs.appendFileSync(gtf, JSON.stringify(row) + '\\n');\n",
  "      fs.appendFileSync(gtf, JSON.stringify(row) + '\\n'); if (SN) await SN.tick(row);\n");
sub("    rec.playEnd = iso(); rec.playSecs = Math.round((Date.now() - t0) / 1000);",
  "    rec.playEnd = iso(); rec.playSecs = Math.round((Date.now() - t0) / 1000); if (SN) rec.snapshots = await SN.finish();");
sub("          const bad = await restore(); if (bad) throw new Error(`restore failed (${bad}): ${badReplies.slice(0, 2).join(' | ')}`);\n" +
  "          for (const c of ['kill @e[type=item]', `clear ${CFG.BOT}`, `effect give ${CFG.BOT} minecraft:instant_health 1 5 true`, `effect give ${CFG.BOT} minecraft:saturation 1 5 true`]) await q(c);\n" +
  "          const tx = cx + (qp.x - p.s.region.cx); const tz = cz + (qp.z - p.s.region.cz);\n" +
  "          rec.tp = (await q(`tp ${CFG.BOT} ${tx} ${qp.y} ${tz}`)).slice(0, 80); await sleep(1800);",
  "          const SS = p.s.snap || null; // DR: a snapshot state is rebuilt from its own recorded field, items, rotation and health\n" +
  "          if (SS) { const sb = slotBox(SS.dest, SS.box); await q(loadCmd(sb, true)); await sleep(700); const db = snapBox(scen, cx, cz); const rep = []; for (const c of cloneCmds(sb, { x: db.x1, y: db.y1, z: db.z1 })) rep.push(await q(c)); await q(loadCmd(sb, false)); rec.snapRestore = { k: SS.k, ok: rep.every(cloneOk) }; if (!rec.snapRestore.ok) throw new Error(`snapshot restore failed: ${String(rep.find((r) => !cloneOk(r))).slice(0, 100)}`); }\n" +
  "          else { const bad = await restore(); if (bad) throw new Error(`restore failed (${bad}): ${badReplies.slice(0, 2).join(' | ')}`); }\n" +
  "          for (const c of ['kill @e[type=item]', `clear ${CFG.BOT}`, `effect give ${CFG.BOT} minecraft:instant_health 1 5 true`, `effect give ${CFG.BOT} minecraft:saturation 1 5 true`]) await q(c);\n" +
  "          if (SS) { rec.items = []; for (const it of invItems(SS.inv)) { const sn = slotName(it.slot); if (sn) rec.items.push(String(await q(`item replace entity ${CFG.BOT} ${sn} with ${it.id} ${it.count}`)).slice(0, 60)); } }\n" +
  "          const tx = cx + (qp.x - p.s.region.cx); const tz = cz + (qp.z - p.s.region.cz); const rot = SS && SS.rot ? ` ${SS.rot[0]} ${SS.rot[1]}` : '';\n" +
  "          rec.tp = (await q(`tp ${CFG.BOT} ${tx} ${qp.y} ${tz}${rot}`)).slice(0, 80);\n" +
  "          if (SS && SS.health != null && SS.health < 19.5) { await sleep(600); rec.hurt = String(await q(`damage ${CFG.BOT} ${Math.round((20 - SS.health) * 10) / 10} minecraft:generic`)).slice(0, 60); }\n" +
  "          await sleep(1800);");
const left = s.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => /gd-arr|lineage-gd/.test(l.replace(/\/\/.*$/, '')) && !/GD_PATCHES = /.test(l));
if (left.length) throw new Error(`residual gd-arr references:\n${left.join('\n')}`);
fs.writeFileSync(path.join(__dirname, 'dr_arr.js'), s); console.log('dr_arr.js written');
