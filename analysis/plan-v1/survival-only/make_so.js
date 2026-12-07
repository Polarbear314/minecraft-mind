// SO: derive the Survival-only study's tools from SR's tools by ASSERTED substitutions (each pattern must match exactly
// the stated number of times). SR itself is never run again (SUPERSEDED.md).   node make_so.js
//   so_arr.js   <- survival-retention/sr_arr.js : home sandbox/so-arr, ports 25800/25810/3090, lineage-so.json, scen_so.js,
//                  ARM_ENV + GATHER_MODE=off + MAKE_MODE=off (Survival is the ONLY behavioural model; identical in every arm),
//                  ground truth + zombie positions/health (RCON, only when the scenario has mobs), scenario items (K only: stone sword in
//                  hotbar.0, identical in every arm), and a PILOT-ONLY forced-attack probe (engineering check that the attack act is
//                  physically effective; prov dream_forced, never a model decision, never in a registered plan).
//   train_so.py <- survival-retention/train_sr.py : home so-arr, lineage-so.json, write.lock by "survival-only", file names *-so-*,
//                  Gather natural anchors for the isolation check only (dev), no dream rows (arm R only: own real Survival rows).
//   agent copy  <- sandbox/sr-arr/code/agent (tree 62b2d427..., = SR = PR = DR), tree hash checked.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HERE = __dirname; const SR = path.join(HERE, '..', 'survival-retention');
function sub(s, a, b, n = 1) { const k = s.split(a).length - 1; if (k !== n) throw new Error(`pattern ${JSON.stringify(a.slice(0, 60))} matched ${k} times, expected ${n}`); return s.split(a).join(b); }
let r = fs.readFileSync(path.join(SR, 'sr_arr.js'), 'utf8');
r = sub(r, "require('../dream-retention/scen_dr.js')", "require('./scen_so.js')");
r = sub(r, 'sr-arr', 'so-arr', 9); r = sub(r, 'SR-ARR', 'SO-ARR'); r = sub(r, 'lineage-sr.json', 'lineage-so.json', 6);
r = sub(r, 'MC_PORT: 25780, RCON_PORT: 25790, CORTEX_PORT: 3086', 'MC_PORT: 25800, RCON_PORT: 25810, CORTEX_PORT: 3090');
r = sub(r, "MINDBOT_ASK_FRESH_THREAT: 'on' }", "MINDBOT_ASK_FRESH_THREAT: 'on', GATHER_MODE: 'off', MAKE_MODE: 'off' }");
r = sub(r, "plk: await score('plk') };",
  "plk: await score('plk') };\n" +
  "      if (scen.mobs.length) { const zl = await q('execute as @e[type=zombie] run data get entity @s Pos'); row.z = [...zl.matchAll(/\\[(-?[\\d.]+)d, (-?[\\d.]+)d, (-?[\\d.]+)d\\]/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]); const zh = await q('execute as @e[type=zombie] run data get entity @s Health'); row.zhp = [...zh.matchAll(/(-?\\d+(?:\\.\\d+)?)f/g)].map((m) => Number(m[1])); }\n" +
  "      if (CTL && !CTL.forced && row.z && row.z.length && row.pos && Math.min(...row.z.map((z) => Math.hypot(z[0] - row.pos[0], z[2] - row.pos[2]))) <= 4.5) { fs.writeFileSync(CTL.file, JSON.stringify({ id: 'atk', mode: 'force', layer: 'survival', key: 'attack' })); CTL.forced = row.t; rec.probe = { forcedAt: row.t, zhp: row.zhp }; }");
r = sub(r, 'rec.mobsAt = iso();', "rec.items = []; for (const it of scen.items || []) rec.items.push(String(await rcon.command(`item replace entity ${CFG.BOT} hotbar.0 with minecraft:${it}`).catch((e) => `error ${e.message}`)).slice(0, 80)); if ((scen.items || []).length && !rec.items.every((x) => /Replaced/.test(x))) throw new Error(`items failed: ${rec.items.join(' | ')}`);\n    rec.mobsAt = iso();");
r = sub(r, '    const env = {};', "    const env = {}; const CTL = plan.pilot && plan.probeAttack ? { file: path.join(dir, 'ctl.json'), forced: false } : null; if (CTL) fs.writeFileSync(CTL.file, JSON.stringify({ mode: 'run' }));");
r = sub(r, "{ RCON_PASSWORD: rconPassword(), DECISION_LOG_DIR: path.join(dir, 'logs') });", "{ RCON_PASSWORD: rconPassword(), DECISION_LOG_DIR: path.join(dir, 'logs') }, CTL ? { MINDBOT_DREAM_CTL: CTL.file } : {});");
r = '// SO runner (Survival-only approved mission 12-06): DERIVED by survival-only/make_so.js from survival-retention/sr_arr.js (asserted\n' +
  '// substitutions): home sandbox/so-arr, ports 25800/25810/3090, lineage-so.json, scen_so.js; GATHER_MODE=off and MAKE_MODE=off in EVERY arm\n' +
  '// (Survival is the only behavioural model); zombie Pos/Health in gt.jsonl when mobs exist; scenario items (K: stone sword, every arm);\n' +
  '// pilot-only forced-attack probe. Body otherwise unchanged. SR header follows.\n' + r;
fs.writeFileSync(path.join(HERE, 'so_arr.js'), r);
let t = fs.readFileSync(path.join(SR, 'train_sr.py'), 'utf8');
t = sub(t, 'HOME = os.path.join(M, "sandbox", "sr-arr")', 'HOME = os.path.join(M, "sandbox", "so-arr")');
t = sub(t, '"lineage-sr.json"', '"lineage-so.json"', 2);
t = sub(t, '{"by": "survival-retention"', '{"by": "survival-only"'); t = sub(t, '.get("by") == "survival-retention"', '.get("by") == "survival-only"');
t = sub(t, 'files = {"survival": f"survival-sr-{tag}.pt"}', 'files = {"survival": f"survival-so-{tag}.pt"}');
t = sub(t, 'note = f"SR {tag} ({arm}): {ptag} + ONE Survival-only own-experience update (cycle {k}); Gather frozen - sandbox only, never promoted"', 'note = f"SO {tag} ({arm}): {ptag} + ONE Survival-only own-experience fall update (cycle {k}); Gather/Make off in play - sandbox only, never promoted"');
t = sub(t, 'need = [r for r in SA + SAd + GA + GAd + TA + TAd if', 'need = [r for r in SA + SAd + GAd + TA + TAd if');
t = sub(t, 'atg = {r["id"]: cache["p"][r["id"]] for r in SA + GA + TA}', 'atg = {r["id"]: cache["p"][r["id"]] for r in SA + TA}');
t = sub(t, '    assert arm in ("R", "D")', '    assert arm == "R", "SO: own real rows only (no dream arm)"');
t = '"""SO trainer (Survival-only approved mission 12-06): DERIVED by survival-only/make_so.js from survival-retention/train_sr.py (asserted\n' +
  'substitutions): home sandbox/so-arr, lineage-so.json, write.lock by "survival-only", adapter survival-so-<tag>.pt, arm R only (6 own REAL\n' +
  'Survival rows per step + 1 Survival anchor + 1 threat anchor, anchors distilled to the parent), Gather natural anchors used only for the\n' +
  'isolation check (dev). Everything else unchanged. SR docstring follows.\n' + t.replace(/^"""/, '');
fs.writeFileSync(path.join(HERE, 'train_so.py'), t);
// agent copy
const { treeHash } = require('../multicycle/make_agent.js');
const SRC = path.join(M, 'sandbox', 'sr-arr', 'code', 'agent'); const DST = path.join(M, 'sandbox', 'so-arr', 'code', 'agent');
function copyDir(src, dst) { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { if (['node_modules', '__pycache__', '.venv-laya'].includes(e.name)) continue; const s = path.join(src, e.name); const d = path.join(dst, e.name); if (e.isDirectory()) copyDir(s, d); else if (e.isFile()) fs.copyFileSync(s, d); } }
if (!fs.existsSync(path.join(DST, 'src'))) copyDir(SRC, DST);
const h1 = treeHash(path.join(SRC, 'src')); const h2 = treeHash(path.join(DST, 'src'));
if (h1 !== h2) throw new Error(`agent copy tree ${h2} != SR tree ${h1}`);
// lineage: p0 (parent: mc3 Survival) and a0g (untrained reference), byte-identical identities from lineage-sr.json
const L = JSON.parse(fs.readFileSync(path.join(SR, 'lineage-sr.json'), 'utf8'));
const LF = path.join(HERE, 'lineage-so.json');
if (!fs.existsSync(LF)) fs.writeFileSync(LF, JSON.stringify({ note: 'SO lineage (Survival-only study 12-06/07). p0 and a0g copied byte-identically from lineage-sr.json. Gather is OFF in play; the gather entry only satisfies the service identity check. New tags only by train_so.py.', tags: { p0: L.tags.p0, a0g: L.tags.a0g } }, null, 1));
console.log(JSON.stringify({ so_arr: crypto.createHash('sha256').update(r).digest('hex').slice(0, 12), train_so: crypto.createHash('sha256').update(t).digest('hex').slice(0, 12), agentTree: h2.slice(0, 12) }));
