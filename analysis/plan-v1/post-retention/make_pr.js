// PR (post-retention follow-on): builds the PR tools by ASSERTED substitutions from DR's frozen files (DR files are only read):
//   pr_arr.js    <- dream-retention/dr_arr.js   (home sandbox/pr-arr, ports 25760/25770/3082, lock pr-arr.lock, lineage-pr.json)
//   train_pr.py  <- dream-retention/train_dr.py (home pr-arr, lineage-pr.json, write.lock by "post-retention", files *-pr-<tag>.pt,
//                   and ROLE-SCOPED: only the Gather adapter is trainable; Survival is loaded frozen and its file/sha is carried over)
// and copies DR's agent tree (sandbox/dr-arr/code/agent: src + brain-map.json) into sandbox/pr-arr/code/agent, checking its tree hash.
//   node make_pr.js
const fs = require('fs'); const path = require('path');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HERE = __dirname; const DR = path.join(HERE, '..', 'dream-retention');
const { treeHash } = require('../multicycle/make_agent.js');
function sub(src, pairs, label) {
  let s = src;
  for (const [a, b, n] of pairs) {
    const re = a instanceof RegExp ? a : new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const m = s.match(re); const k = m ? m.length : 0;
    if (n != null ? k !== n : k < 1) throw new Error(`${label}: "${a}" matched ${k} times (expected ${n ?? '>=1'})`);
    s = s.replace(re, b);
  }
  return s;
}
// ---- runner
{
  const src = fs.readFileSync(path.join(DR, 'dr_arr.js'), 'utf8');
  let s = sub(src, [
    ["require('./scen_dr.js')", "require('../dream-retention/scen_dr.js')", 1],
    ['MC_PORT: 25720, RCON_PORT: 25730, CORTEX_PORT: 3076', 'MC_PORT: 25760, RCON_PORT: 25770, CORTEX_PORT: 3082', 1],
    ['lineage-dr.json', 'lineage-pr.json'],
    ['DR-ARR', 'PR-ARR'],
    [/'dr-arr'/g, "'pr-arr'"],
    ['dr-arr setup', 'pr-arr setup', 2],
    ['dr-arr.lock', 'pr-arr.lock', 1],
    ['[dr-arr]', '[pr-arr]', 1],
    ['dr-arr.log', 'pr-arr.log', 1],
    ['run dream-retention/make_dr.js first', 'run post-retention/make_pr.js first', 1],
  ], 'pr_arr');
  const left = s.split('\n').slice(2).filter((l) => /dr-arr|lineage-dr|25720|25730|3076/.test(l.replace(/\/\/.*$/, '')));
  if (left.length) throw new Error(`pr_arr: residual DR references:\n${left.join('\n')}`);
  s = `// PR runner: DERIVED by post-retention/make_pr.js from dream-retention/dr_arr.js (home sandbox/pr-arr, ports 25760/25770/3082,\n// lineage-pr.json; body, arm env, snapshots and dream mode unchanged). DR header follows.\n${s}`;
  fs.writeFileSync(path.join(HERE, 'pr_arr.js'), s);
}
// ---- trainer (role-scoped: Gather only)
{
  const src = fs.readFileSync(path.join(DR, 'train_dr.py'), 'utf8').replace(/\r\n/g, '\n');
  let s = sub(src, [
    ['HOME = os.path.join(M, "sandbox", "dr-arr")', 'HOME = os.path.join(M, "sandbox", "pr-arr")', 1],
    ['"lineage-dr.json"', '"lineage-pr.json"', 2],
    ['"by": "dream-retention"', '"by": "post-retention"', 1],
    ['.get("by") == "dream-retention"', '.get("by") == "post-retention"', 1],
    // Gather-only rows: the role-scoped update trains on Gather real rows and Gather dream rows only
    ['F, Fd, Dr = rows(os.path.join(ROWS, "real-train.jsonl")), rows(os.path.join(ROWS, "real-dev.jsonl")), rows(os.path.join(ROWS, "dream.jsonl"))',
      'F, Fd, Dr = rows(os.path.join(ROWS, "real-train.jsonl")), rows(os.path.join(ROWS, "real-dev.jsonl")), rows(os.path.join(ROWS, "dream.jsonl"))\n    FdAll = list(Fd)  # PR: dev stats keep both roles (Survival must be unchanged)\n    F = [r for r in F if r["role"] == "gather"]; Fd = [r for r in Fd if r["role"] == "gather"]; Dr = [r for r in Dr if r["role"] == "gather"]', 1],
    ['random.Random(SEED + 1).shuffle(Fd); Fd = Fd[:300]', 'random.Random(SEED + 1).shuffle(Fd); Fd = Fd[:300]; random.Random(SEED + 2).shuffle(FdAll); FdS = [r for r in FdAll if r["role"] == "survival"][:150]', 1],
    ['"batch": "6 real + 1 S-anchor + 1 G-anchor" if arm == "R" else "3 real + 3 dream + 1 S-anchor + 1 G-anchor"', '"batch": "6 real Gather + 1 G-anchor" if arm == "R" else "3 real Gather + 3 dream Gather + 1 G-anchor", "roleScope": "gather only (Survival frozen)"', 1],
    ['As = ad.load(S.model, os.path.join(PATCHES, P["survival"]["file"]), name="survivala", trainable=True)', 'As = ad.load(S.model, os.path.join(PATCHES, P["survival"]["file"]), name="survivala", trainable=False)', 1],
    ['params = As.parameters() + Ag.parameters()', 'params = Ag.parameters()', 1],
    ['a1 = random.choice(SA); a2 = random.choice(GA); batch += [(a1, atg[a1["id"]]), (a2, atg[a2["id"]])]', 'a2 = random.choice(GA); batch += [(a2, atg[a2["id"]])]', 1],
    // pre/post Survival probabilities on Survival dev questions: must be unchanged (role isolation check)
    ['        devT = [tgt[r["id"]] for r in Fd]', '        preS = {r["id"]: S.probs(r["q"], VIEW["survival"]) for r in FdS}\n        devT = [tgt[r["id"]] for r in Fd]', 1],
    ['files = {"survival": f"survival-dr-{tag}.pt", "gather": f"gather-dr-{tag}.pt"}', 'files = {"gather": f"gather-pr-{tag}.pt"}', 1],
    ['note = f"GD {tag} ({arm}): {ptag} + ONE joint own-experience update (cycle {k}) - sandbox only, never promoted"', 'note = f"PR {tag} ({arm}): {ptag} + ONE Gather-only own-experience update (cycle {k}); Survival frozen - sandbox only, never promoted"', 1],
    ['        As.save(os.path.join(OUT, files["survival"]), {"note": note, "parentSha": P["survival"]["sha"]})\n', '', 1],
    ['rep["adapters"] = {r: {"file": files[r], "sha": sha(os.path.join(OUT, files[r])), "norm": round((As if r == "survival" else Ag).norm(), 4)} for r in files}',
      'rep["adapters"] = {"gather": {"file": files["gather"], "sha": sha(os.path.join(OUT, files["gather"])), "norm": round(Ag.norm(), 4)}}\n        postS = {r["id"]: S.probs(r["q"], VIEW["survival"]) for r in FdS}\n        rep["survivalIsolation"] = {"n": len(FdS), "maxTV": max([tv1(preS[i], postS[i]) for i in preS] or [0]), "survivalFileSha": sha(os.path.join(PATCHES, P["survival"]["file"]))}', 1],
    ['rep["integrity"] = {"shasChanged": all(rep["adapters"][r]["sha"] != P[r]["sha"] for r in files),', 'rep["integrity"] = {"gatherShaChanged": rep["adapters"]["gather"]["sha"] != P["gather"]["sha"], "survivalUnchanged": rep["survivalIsolation"]["survivalFileSha"] == P["survival"]["sha"] and rep["survivalIsolation"]["maxTV"] < 1e-3,', 1],
    ['lin["tags"][tag] = {"survival": {"file": files["survival"], "sha": rep["adapters"]["survival"]["sha"]}, "gather": {"file": files["gather"], "sha": rep["adapters"]["gather"]["sha"]},',
      'lin["tags"][tag] = {"survival": dict(P["survival"]), "gather": {"file": files["gather"], "sha": rep["adapters"]["gather"]["sha"]}, "roleScope": "gather",', 1],
  ], 'train_pr');
  if (/dr-arr|lineage-dr|"dream-retention"/.test(s.slice(s.indexOf('"""', 3) + 3))) throw new Error('train_pr: residual DR references');
  s = `"""PR trainer: DERIVED by post-retention/make_pr.js from dream-retention/train_dr.py. Changes: home sandbox/pr-arr, lineage-pr.json,\nwrite.lock by "post-retention", and ROLE-SCOPED: only the Gather adapter is trainable (Survival loaded frozen; its file and sha carried\ninto the new tag; isolation checked on Survival dev questions); rows restricted to role gather; per step 1 Gather anchor (no Survival anchor,\nas no Survival weight moves). Integrity: Gather sha changed, Survival unchanged (file sha equal AND max TV < 1e-3), finite, gradients on\nevery step, <= 120 GPU-min. DR docstring follows.\n${s.slice(3)}`;
  fs.writeFileSync(path.join(HERE, 'train_pr.py'), s);
}
// ---- agent copy
{
  const SRC = path.join(M, 'sandbox', 'dr-arr', 'code', 'agent'); const DST = path.join(M, 'sandbox', 'pr-arr', 'code', 'agent');
  const want = JSON.parse(fs.readFileSync(path.join(M, 'sandbox', 'dr-arr', 'manifest.json'), 'utf8')).agentTreeSha;
  if (treeHash(path.join(SRC, 'src')) !== want) throw new Error('DR agent copy does not match its manifest tree');
  const copy = (a, b) => { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { if (e.name === '__pycache__' || e.name === 'node_modules') continue; const s = path.join(a, e.name); const d = path.join(b, e.name); if (e.isDirectory()) copy(s, d); else if (!fs.existsSync(d)) fs.copyFileSync(s, d); } };
  copy(path.join(SRC, 'src'), path.join(DST, 'src')); fs.copyFileSync(path.join(SRC, 'brain-map.json'), path.join(DST, 'brain-map.json'));
  const got = treeHash(path.join(DST, 'src')); if (got !== want) throw new Error(`PR agent tree ${got} != DR ${want}`);
  console.log('agent tree', got.slice(0, 12), '(= DR)');
}
console.log('PR tools written: pr_arr.js, train_pr.py');
