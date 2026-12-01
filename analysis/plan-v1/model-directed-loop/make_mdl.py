# Derives mdl.js from the proven whole-survival runner wss.js by asserted substitutions only (same pattern as SP4's make_sp4env.py).
import os
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, '..', 'whole-survival-ten-skills', 'wss.js'), encoding='utf8').read()

def sub(old, new, count=1):
    global src
    assert src.count(old) >= 1, old[:80]
    src = src.replace(old, new) if count == 0 else src.replace(old, new, count)

sub("// Whole-creature survival, ten skills (DESIGN.md / PROTOCOL.md): SANDBOX runner for first-night whole-creature episodes.",
    "// Model-directed learning loop (DESIGN.md / PROTOCOL.md in this dir): SANDBOX runner, derived from whole-survival wss.js by make_mdl.py.\n// Own home sandbox/mdl (MC 25567 / RCON 25577 / service :3023). Env, vault snapshot, server and patches are copied from sandbox/wss\n// (already sanitised there; .env is never read here). Arms: H (hybrid, live-like), A (atomic model-directed body), AP (A + Survival\n// own-distribution sampling, collection), D (A + the ONE dream candidate).")
sub("const HOME = path.join(M, 'sandbox', 'wss');", "const HOME = path.join(M, 'sandbox', 'mdl'); const WSS = path.join(M, 'sandbox', 'wss');")
sub("const SRC_AGENT = path.join(M, '.claude', 'worktrees', 'whole-survival', 'agent', 'src');", "const SRC_AGENT = path.join(M, '.claude', 'worktrees', 'model-directed', 'agent', 'src');")
sub("const LOCK = path.join(HOME, 'wss.lock');", "const LOCK = path.join(HOME, 'mdl.lock');")
sub("const CFG = { MC_PORT: 25569, RCON_PORT: 25579, CORTEX_PORT: 3021,", "const CFG = { MC_PORT: 25567, RCON_PORT: 25577, CORTEX_PORT: 3023,")
sub("const SEEDS = { dev: ['1201001', '1201002'], collect: Array.from({ length: 18 }, (_, i) => String(1201101 + i)), eval: Array.from({ length: 9 }, (_, i) => String(1201201 + i)) };",
    "const SEEDS = { smoke: ['1201301', '1201302'], pilot: Array.from({ length: 4 }, (_, i) => String(1201311 + i)), collect: Array.from({ length: 12 }, (_, i) => String(1201321 + i)), eval: Array.from({ length: 10 }, (_, i) => String(1201341 + i)) };")
# arms
i = src.index("const ARMS = {"); j = src.index("const ADAPTER = {")
src = src[:i] + """const ARMS = {
  H: { env: {}, survival: 'a0' }, // live-like hybrid (EXPLORE 0.2 from live, hand layers, fear flee), border hard: ENGINEERING baseline only
  A: { env: { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic' }, survival: 'a0' }, // model-directed atomic body, parent weights
  AP: { env: { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic', SURVIVAL_SAMPLE: 'on' }, survival: 'a0' }, // collection: A + Survival own-distribution sampling
  D: { env: { MINDBOT_CONTROL: 'model', MINDBOT_ACTS: 'atomic' }, survival: 'd1' }, // A body + the ONE dream candidate (only if gated GO)
};
""" + src[j:]
sub("const ADAPTER = { a0: 'survival-a0-empty.pt', d1: 'survival-wss-d1.pt' };", "const ADAPTER = { a0: 'survival-a0-empty.pt', d1: 'survival-mdl-d1.pt' };")
sub("const say = (s) => { const l = `[wss] ${iso()} ${s}`;", "const say = (s) => { const l = `[mdl] ${iso()} ${s}`;")
sub("fs.appendFileSync(path.join(HOME, 'wss.log'), l + '\\n'); };", "fs.appendFileSync(path.join(HOME, 'mdl.log'), l + '\\n'); };")
# setup: patches, server, vault, env from sandbox/wss (no .env read)
sub("  if (dirty) throw new Error(`whole-survival agent/src has uncommitted changes:\\n${dirty}`);", "  if (dirty) throw new Error(`model-directed agent/src has uncommitted changes:\\n${dirty}`);")
i = src.index("  // 2. Service patches dir"); j = src.index("  say(`setup done:")
src = src[:i] + """  // 2. Service patches: exactly the files sandbox/wss served (gathera v5+a0, makea a0, survivala a0); sha-checked into the manifest.
  const wssPatches = path.join(WSS, 'code', 'logs', 'layers', 'patches'); fs.mkdirSync(PATCHES, { recursive: true });
  for (const f of fs.readdirSync(wssPatches)) if (f.endsWith('.pt') || f.endsWith('-current.json')) if (!fs.existsSync(path.join(PATCHES, f)) || f.endsWith('.json')) fs.copyFileSync(path.join(wssPatches, f), path.join(PATCHES, f));
  const serving = Object.fromEntries(['gathera', 'makea', 'survivala'].map((v) => [v, readJson(path.join(PATCHES, `${v}-current.json`))]));
  if (!serving.survivala || serving.survivala.adapter !== ADAPTER.a0) throw new Error('survivala pointer is not a0');
  // 3. Server dir (from sandbox/wss/server, without worlds/logs), own ports.
  if (!fs.existsSync(path.join(SERVER, 'server.jar'))) copyDir(path.join(WSS, 'server'), SERVER, (n) => ['terrarium', 'logs', 'world', 'crash-reports'].includes(n) || /\\.bak$/.test(n) || /^(hs_err|replay)_pid/.test(n));
  setProp('server-port', CFG.MC_PORT); setProp('query.port', CFG.MC_PORT); setProp('rcon.port', CFG.RCON_PORT); setProp('difficulty', 'easy'); setProp('level-name', 'terrarium');
  setProp('motd', 'MindBot model-directed SANDBOX');
  // 4. Vault snapshot + nature: the copies sandbox/wss took (read-only; refreshed into VAULT before every episode).
  if (!fs.existsSync(VAULT_SNAP)) copyDir(path.join(WSS, 'vault-snapshot'), VAULT_SNAP);
  fs.copyFileSync(path.join(WSS, 'brain-map.live.json'), path.join(HOME, 'brain-map.live.json'));
  // 5. Env: the non-secret keys sandbox/wss recorded, with this home's ports and paths.
  const env = { ...readJson(path.join(WSS, 'manifest.json')).env, MC_PORT: String(CFG.MC_PORT), RCON_PORT: String(CFG.RCON_PORT), CORTEX_PORT: String(CFG.CORTEX_PORT), VAULT_PATH: VAULT, SERVER_DIR: SERVER, LEARNED_LAYERS: 'shadow' };
  const pat = Object.fromEntries(fs.readdirSync(PATCHES).filter((f) => f.endsWith('.pt')).map((f) => [f, sha(fs.readFileSync(path.join(PATCHES, f)))]));
  const prevWorlds = (readJson(MANIFEST) || {}).worlds;
  writeJson(MANIFEST, { ...(prevWorlds ? { worlds: prevWorlds } : {}), setup: iso(), agentCommit: commit, agentTreeSha: treeHash(path.join(AGENT, 'src'), noPyc), vaultSnapSha: treeHash(VAULT_SNAP),
    env, arms: ARMS, servingAtSetup: serving, patches: pat, cfg: CFG, seeds: SEEDS, jar: sha(fs.readFileSync(path.join(SERVER, 'server.jar'))).slice(0, 16) });
""" + src[j:]
# gen: only the seeds of named groups (arg), so smoke/pilot worlds come first
sub("async function gen() {", "async function gen(groups) {")
sub("  const all = [...SEEDS.dev, ...SEEDS.collect, ...SEEDS.eval];", "  const want = (groups ? groups.split(',') : Object.keys(SEEDS)).flatMap((g) => SEEDS[g]);\n  const all = Object.values(SEEDS).flat().filter((s) => fs.existsSync(path.join(snapOf(s), 'center.json')) || want.includes(s));")
sub("    if (fs.existsSync(path.join(snapOf(seed), 'center.json'))) continue;", "    if (fs.existsSync(path.join(snapOf(seed), 'center.json')) || !want.includes(seed)) continue;")
sub("const snapOf = (seed) => path.join(WORLDS, `wss-${seed}`);", "const snapOf = (seed) => path.join(WORLDS, `mdl-${seed}`);")
sub("if (await portOpen(CFG.CORTEX_PORT)) throw new Error(`port ${CFG.CORTEX_PORT} busy before the wss service started`);", "if (await portOpen(CFG.CORTEX_PORT)) throw new Error(`port ${CFG.CORTEX_PORT} busy before the mdl service started`);")
sub("throw new Error('wss model service did not come up in 10 minutes');", "throw new Error('mdl model service did not come up in 10 minutes');")
sub("if (!fs.existsSync(path.join(PATCHES, file))) throw new Error(`no adapter ${file} in the wss patches dir`);", "if (!fs.existsSync(path.join(PATCHES, file))) throw new Error(`no adapter ${file} in the mdl patches dir`);")
sub("by: 'wss', note: `whole-survival sandbox arm survival=${which} (sandbox service only)`", "by: 'mdl', note: `model-directed sandbox arm survival=${which} (sandbox service only)`")
sub("  const arm = ARMS[ep.arm]; if (!arm) throw new Error(`unknown arm ${ep.arm}`);", "  const arm = ARMS[ep.arm]; if (!arm) throw new Error(`unknown arm ${ep.arm}`);\n  if (arm.survival === 'd1' && !(plan.needFrozen && fs.existsSync(path.join(__dirname, plan.needFrozen)))) throw new Error('arm D only in a plan that needs a frozen eval file');")
sub("    if (plan.harmStop) { const v = require('./wss_score').harmStop(plan);", "    if (plan.harmStop) { const v = require('./mdl_score').harmStop(plan);")
sub("  else if (cmd === '--gen') { takeLock('gen'); try { await gen(); } finally { dropLock(); } }", "  else if (cmd === '--gen') { takeLock('gen'); try { await gen(arg); } finally { dropLock(); } }")
sub("  else console.log('usage: node wss.js --setup | --gen | --run <plan.json> | --status');", "  else console.log('usage: node mdl.js --setup | --gen [groups] | --run <plan.json> | --status');")
src = src.replace('wss.lock', 'mdl.lock')
assert 'wss.lock' not in src; print([l for l in src.splitlines() if "'wss'" in l])
open(os.path.join(HERE, 'mdl.js'), 'w', encoding='utf8', newline='\n').write(src)
print('mdl.js written', len(src))
