// SR arena retention: DERIVED by make_sr.js from dream-retention/dr_ret.js (home sandbox/sr-ret, service :3088, arena 25784/25794, SR lineage arms). DR header follows.
// DR arena retention: DERIVED by make_dr_ret.js from multicycle/mc_ret.js (home sandbox/dr-ret, service :3078, arena 25742/25752, DR lineage arms). MC header follows.
// MC arena retention: DERIVED by make_mc_tools.js from fall-retention/fall_ret.js (home, ports, lineage arms, env seed). FALL header follows.
// FALL retention (make_tools.js from fr_ret.js): home sandbox/fall-ret, service :3052, arena 25632/25642; trained = fa1 (CANDIDATE.json);
// reference FALL_REF = s1 (required, seed 5252) or f1 (reference, seed 9292); SP4E rule unchanged. FR header follows.
// FR (make_fr.py from retention-gameplay/rg_ret.js): home sandbox/fr-ret, service :3041, arena 25611/25621, candidate f1 only, layout seed 4747.
// RG (make_rg.py from experience-update/exu_ret.js): home sandbox/rg-ret, service :3036, arena 25593/25603; candidate RG_CAND (d1 = EXU D, seed 6363 reserved by EXU; f1 = RG follow-up, seed 8383).
// EXU retention of S1's old skill by the SAME descendant D (PROTOCOL.md §6), on S1's own arena harness, after SP4E's run_e.js.
// Isolated: home sandbox/exu-ret (copies of sandbox/sp4/code and sandbox/sp4/server-flat), service :3032, arena 25587/25597.
// Jobs: jobs_s2.js testSet/blocks logic, verbatim, with a NEVER-USED layout seed 6363 (6161/6262 are SP4E's), port 3032;
// fidelity check: the same generator with seed 6262 must reproduce SP4E's oldT jobs byte-for-byte apart from the port.
//   node exu_ret.js setup | jobs | run | score         (run is resumable; STOP file sandbox/exu-ret/STOP)
const fs = require('fs'); const path = require('path'); const net = require('net'); const crypto = require('crypto');
const { spawn, execFileSync, execSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sr-ret'); const GD_PATCHES = path.join(M, 'sandbox', 'gd-arr', 'code', 'logs', 'layers', 'patches'); const SP4H = path.join(M, 'sandbox', 'sp4');
const CODE = path.join(HOME, 'code'); const CORTEX = path.join(CODE, 'agent', 'src', 'cortex'); const PATCHES = path.join(CODE, 'logs', 'layers', 'patches');
const DRL = JSON.parse(fs.readFileSync(path.join(__dirname, 'lineage-sr.json'), 'utf8')).tags; const BASE = { s1: { file: 'survival-rg-S1.pt', sha: '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c' }, f1: { file: 'survival-rg-f1.pt', sha: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1' }, mc3: { file: 'survival-mc-mc3.pt', sha: 'e2c85d3cd50069e71b7c613ecf3076b1b54a1b23683319d27ad70756ba45dab5' } };
const SURV = (t) => BASE[t] || (DRL[t] && DRL[t].survival); const LIN = { has: (t) => !!SURV(t), sha: (t) => SURV(t).sha, file: (t) => SURV(t).file };
const CAND = (process.env.MC_CAND || '').trim(); const REF = (process.env.MC_REF || '').trim(); const SEED = Number(process.env.MC_SEED); const TAG = `${CAND}-vs-${REF}-${SEED}`;
const JOBS = path.join(HOME, `jobs-${TAG}`); const EVAL = path.join(HOME, `eval-${TAG}`); const STATE = path.join(HOME, `state-${TAG}.json`); const LOCK = path.join(HOME, 'sr-ret.lock');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3088;
const ENV = path.join(__dirname, 'sr_sp4env.js');
const SHA = { s1: '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c', f1: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1' };
const candSha = () => LIN.sha(CAND);
const ARM = { init: [REF, LIN.has(REF) ? LIN.file(REF) : 'none'], trained: [CAND, LIN.has(CAND) ? LIN.file(CAND) : 'none'] };
const iso = () => new Date().toISOString(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const say = (s) => { const l = `[sr-ret] ${iso()} ${s}`; console.log(l); fs.mkdirSync(HOME, { recursive: true }); fs.appendFileSync(path.join(HOME, 'sr-ret.log'), l + '\n'); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const portOpen = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); res(true); }); c.on('error', () => res(false)); });
function killTree(pid) { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
function copyDir(src, dst, skip = () => false) { fs.mkdirSync(dst, { recursive: true }); for (const e of fs.readdirSync(src, { withFileTypes: true })) { if (skip(e.name)) continue; const s = path.join(src, e.name); const d = path.join(dst, e.name); if (e.isDirectory()) copyDir(s, d, skip); else if (e.isFile()) fs.copyFileSync(s, d); } }
const D_SRC = path.join(M, 'sandbox', 'exu', 'fit', 'survival-exu-d1.pt');
const d1Sha = () => '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1'; const F_SRC = path.join(M, 'sandbox', 'rg', 'f1', 'fit', 'survival-rg-f1.pt');

// ---- jobs: jobs_s2.js logic verbatim (sc / cellsOf / testSet / blocks), port and output parameterised
function makeJobs(seed, port, outDir) {
  const { CFG, rng, obstacleCells } = require(ENV);
  const write = (name, job) => { fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(job, null, 1)); };
  function sc(r, id, L, cells) {
    const [cx, cz] = CFG.CENTER[L]; const half = 18; let sx; let sz; let k = 0;
    do { sx = cx + Math.floor((r() * 2 - 1) * half); sz = cz + Math.floor((r() * 2 - 1) * half); k += 1; } while (cells.has(`${sx},${sz}`) && k < 100);
    return { id, layout: L, start: [sx, sz], bearing: Math.round(r() * 360), dist: Math.round((3.5 + r() * 3.5) * 10) / 10 };
  }
  const cellsOf = (L) => new Set((CFG.OBST[L] || CFG.WALLS[L] ? obstacleCells(L) : []).map(([x, z]) => `${x},${z}`));
  function testSet(sd, prefix, layouts, nBase) {
    const r = rng(sd); const out = []; const cs = Object.fromEntries(layouts.map((L) => [L, cellsOf(L)]));
    for (let i = 0; i < nBase; i++) { const L = layouts[i % layouts.length]; const s = sc(r, `${prefix}${L}${i}`, L, cs[L]); out.push(s); out.push({ ...sc(r, `${prefix}${L}${i}r`, L, cs[L]), bearing: (s.bearing + 180) % 360 }); }
    return out;
  }
  function blocks(prefix, scen, sd) {
    const nb = scen.length / 8;
    for (let k = 0; k < nb; k++) {
      const block = scen.filter((_, i) => i % nb === k);
      (k % 2 === 0 ? ['init', 'trained'] : ['trained', 'init']).forEach((arm, j) => write(`${prefix}-${String(k).padStart(2, '0')}${j}-${arm}`,
        { kind: 'eval', world: 'flat', arm, policy: { qwen: { port, view: 'survivala', sample: false, scoring: 'rot' }, eps: 0, seed: sd }, episodes: block.map((e) => ({ ...e, id: `${e.id}-${arm}` })) }));
    }
  }
  blocks('oldT', testSet(seed, 'q', ['QA', 'QB'], 48), seed);
}

function setup() {
  if (fs.existsSync(path.join(HOME, 'setup.json'))) { say('setup exists (kept)'); return; }
  copyDir(path.join(SP4H, 'code'), CODE, (n) => n === 'node_modules' || n === '__pycache__');
  for (const f of fs.readdirSync(PATCHES)) if (/^survival-sp4-S[12]\.pt$/.test(f)) fs.rmSync(path.join(PATCHES, f)); // copies only; SP4's own files untouched
  fs.copyFileSync(path.join(SP4H, 'frozen', 'S1-survival-sp3-a1.pt'), path.join(PATCHES, 'survival-rg-S1.pt'));
  if (sha(D_SRC) !== '7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965') throw new Error('EXU D source sha mismatch'); fs.copyFileSync(D_SRC, path.join(PATCHES, 'survival-rg-d1.pt'));
  if (sha(path.join(PATCHES, 'survival-rg-d1.pt')) !== '7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965') throw new Error('D copy sha mismatch');
  if (sha(F_SRC) !== d1Sha()) throw new Error('RG F1 source sha mismatch'); fs.copyFileSync(F_SRC, path.join(PATCHES, 'survival-rg-f1.pt'));
  if (sha(path.join(PATCHES, 'survival-rg-f1.pt')) !== d1Sha()) throw new Error('F1 copy sha mismatch');
  if (sha(path.join(PATCHES, 'survival-rg-S1.pt')) !== SHA.s1) throw new Error('S1 copy sha mismatch');
  for (const t of ['mc3', ...Object.keys(DRL)]) { const f = LIN.file(t); const d = path.join(PATCHES, f); if (!fs.existsSync(d)) fs.copyFileSync(path.join(GD_PATCHES, f), d); if (sha(d) !== LIN.sha(t)) throw new Error(`${t} copy sha mismatch`); }
  copyDir(path.join(SP4H, 'server-flat'), path.join(HOME, 'server-flat'), (n) => n === 'logs' || n === 'session.lock' || n === 'crash-reports');
  const p = path.join(HOME, 'server-flat', 'server.properties'); let s = fs.readFileSync(p, 'utf8');
  for (const [k, v] of [['server-port', 25784], ['query.port', 25784], ['rcon.port', 25794]]) s = s.replace(new RegExp(`^${k}=.*$`, 'm'), `${k}=${v}`);
  fs.writeFileSync(p, s);
  // fidelity: our generator at seed 6262 == SP4E's oldT jobs (port aside)
  const tmp = path.join(HOME, 'fidelity-6262'); makeJobs(6262, 3014, tmp); const sp4e = path.join(M, 'sandbox', 'sp4e', 'jobs');
  const names = fs.readdirSync(sp4e).filter((f) => /^oldT-/.test(f)).sort(); const mine = fs.readdirSync(tmp).sort();
  if (names.join() !== mine.join()) throw new Error('fidelity: job names differ from SP4E');
  for (const f of names) if (fs.readFileSync(path.join(sp4e, f), 'utf8') !== fs.readFileSync(path.join(tmp, f), 'utf8')) throw new Error(`fidelity: ${f} differs from SP4E`);
  writeJson(path.join(HOME, 'setup.json'), { at: iso(), codeFrom: path.join(SP4H, 'code'), serverFrom: path.join(SP4H, 'server-flat'), fidelity6262: `${names.length} oldT jobs byte-equal to SP4E`, s1: SHA.s1 });
  say(`setup done; fidelity ${names.length}/${names.length} oldT jobs byte-equal to SP4E at seed 6262`);
}

let service = null;
async function startService() {
  if (service) return; if (await portOpen(PORT)) throw new Error(`port ${PORT} busy`);
  const out = fs.openSync(path.join(HOME, 'service.log'), 'a');
  service = spawn(PY, [path.join(CORTEX, 'layer_service.py'), '--port', String(PORT), '--layers', 'gather'], { cwd: CORTEX, stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  for (let i = 0; i < 180; i++) { await sleep(2000); try { const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json(); if (h.loaded && h.loaded.gather) return; } catch (_) { /* not yet */ } }
  throw new Error('service did not come up');
}
async function stopService() { if (service) { killTree(service.pid); service = null; await sleep(3000); } }
async function point(arm) {
  const [which, file] = ARM[arm]; const want = LIN.sha(which);
  if (sha(path.join(PATCHES, file)) !== want) throw new Error(`adapter ${file} sha mismatch`);
  writeJson(path.join(PATCHES, 'survivala-current.json'), { adapter: file, version: which, ts: iso(), by: 'sr-ret', note: `SR retention ${which} (sandbox service only)` });
  await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  if (!h.patches || h.patches.survivala !== which) throw new Error(`patch not verified for ${which}: ${JSON.stringify(h.patches)}`);
  return which;
}
function provenanceBad(eps, version) { return eps.flatMap((e) => e.steps.map((s) => ({ ...s, epForced: e.forced }))).filter((s) => !Array.isArray(s.qprobs) || s.costs || s.controlFreq || s.greedy === null || s.epForced || (version && s.patch !== version)); }

async function run() {
  const held = readJson(LOCK); if (held && alive(held.pid)) throw new Error('another fall_ret run is active'); if (!LIN.has(REF) || !LIN.has(CAND) || !(SEED > 0) || REF === CAND) throw new Error('MC_REF, MC_CAND (registered DR/base tags, different) and MC_SEED are required'); if (!(readJson(path.join(__dirname, 'FROZEN.json'), {}).retentionSeeds || []).includes(SEED)) throw new Error(`seed ${SEED} not registered in FROZEN.json`);
  writeJson(LOCK, { pid: process.pid, ts: iso() }); const st = readJson(STATE, { created: iso() });
  try {
    if (!fs.existsSync(path.join(__dirname, 'FROZEN.json'))) throw new Error('freeze file missing');
    for (const t of [CAND, REF]) { const f = LIN.file(t); const d = path.join(PATCHES, f); if (!fs.existsSync(d)) { const src = [path.join(M, 'sandbox', 'sr-arr', 'code', 'logs', 'layers', 'patches', f), path.join(GD_PATCHES, f)].find((x) => fs.existsSync(x)); if (!src) throw new Error(`no source for ${f}`); fs.copyFileSync(src, d); } if (sha(d) !== LIN.sha(t)) throw new Error(`${t} served copy sha mismatch`); } // DR: descendants registered after setup
    if (fs.existsSync(path.join(M, 'logs', 'layers', 'write', 'write.lock'))) throw new Error('write.lock held');
    if (!st.jobs) {
      makeJobs(SEED, PORT, JOBS); const names = fs.readdirSync(JOBS).sort();
      st.jobs = { at: iso(), seed: SEED, n: names.length, sha: Object.fromEntries(names.map((f) => [f, sha(path.join(JOBS, f))])) };
      for (const f of names) fs.chmodSync(path.join(JOBS, f), 0o444); writeJson(STATE, st); say(`jobs written (${names.length}, seed ${SEED}), hashed, read-only`);
    }
    st.done = st.done || {};
    for (const en of Object.keys(st.jobs.sha).sort()) {
      if (st.done[en]) continue;
      if (fs.existsSync(path.join(HOME, 'STOP'))) { say('STOP present'); break; }
      if (sha(path.join(JOBS, en)) !== st.jobs.sha[en]) throw new Error(`job file changed: ${en}`);
      const job = readJson(path.join(JOBS, en)); const outF = path.join(EVAL, en.replace('.json', '.jsonl')); fs.mkdirSync(EVAL, { recursive: true });
      if (fs.existsSync(outF)) { fs.renameSync(outF, path.join(HOME, `partial-${Date.now()}-${path.basename(outF)}`)); st.restarts = (st.restarts || 0) + 1; }
      await startService(); const v = await point(job.arm); const t0 = Date.now();
      execFileSync(process.execPath, [ENV, 'run', path.join(JOBS, en), outF], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3, env: { ...process.env, SP4_WORLD: 'flat' } });
      const eps = lines(outF); const bad = provenanceBad(eps, v);
      if (bad.length) { st.failed = `provenance check failed in ${en}: ${bad.length}`; break; }
      if (eps.length !== job.episodes.length) { st.failed = `episode count ${eps.length} != ${job.episodes.length} in ${en}`; break; }
      st.done[en] = { at: iso(), arm: job.arm, patch: v, secs: Math.round((Date.now() - t0) / 1000), episodes: eps.length, outSha: sha(outF) }; writeJson(STATE, st);
      say(`${en} (${v}) done in ${st.done[en].secs}s [${Object.keys(st.done).length}/${st.jobs.n}]`);
    }
  } finally { await stopService(); writeJson(STATE, st); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } }
}

// score_s2.js retention rule, verbatim (compare from score_sp4, DELTA 1.5, tq95, support 38), on oldT only
function score() {
  if (!LIN.has(REF) || !LIN.has(CAND) || !(SEED > 0) || REF === CAND) throw new Error('MC_REF, MC_CAND (registered DR/base tags, different) and MC_SEED are required'); if (!(readJson(path.join(__dirname, 'FROZEN.json'), {}).retentionSeeds || []).includes(SEED)) throw new Error(`seed ${SEED} not registered in FROZEN.json`); const out = path.join(__dirname, `RETENTION-SCORE-${TAG}.json`); if (fs.existsSync(out)) { console.log('scored once'); return; }
  const st = readJson(STATE); if (!st || !st.jobs || Object.keys(st.done || {}).length !== st.jobs.n) throw new Error('retention plan incomplete');
  for (const [f, d] of Object.entries(st.done)) if (sha(path.join(EVAL, f.replace('.json', '.jsonl'))) !== d.outSha) throw new Error(`output changed: ${f}`);
  const { compare } = require('../sp4/score_sp4'); const { DELTA } = require('../sp4/score_s2'); // sp4 scorer path relative to this dir (same parent)
  const tq95 = (df) => { const t = { 1: 6.314, 2: 2.92, 3: 2.353, 4: 2.132, 5: 2.015, 10: 1.812, 15: 1.753, 20: 1.725, 25: 1.708, 30: 1.697, 40: 1.684, 60: 1.671, 120: 1.658 }; for (const k of Object.keys(t).map(Number).sort((a, b) => a - b)) if (df <= k) return t[k]; return 1.645; };
  const eps = fs.readdirSync(EVAL).filter((f) => f.endsWith('.jsonl')).flatMap((f) => lines(path.join(EVAL, f)));
  const o = eps.filter((e) => e.layout === 'QA' || e.layout === 'QB'); const ol = compare(o, 'trained', 'init', 38);
  const se = ol.sdCluster != null ? ol.sdCluster / Math.sqrt(ol.clusters) : null; const t = tq95(Math.max(1, ol.clusters - 1));
  const U = ol.meanDiff != null && se != null ? ol.meanDiff + t * se : null; const Lb = ol.meanDiff != null && se != null ? ol.meanDiff - t * se : null;
  const verdict = !ol.support ? 'INCONCLUSIVE (support)' : U < DELTA && ol.guards.deaths ? 'RETAINED' : Lb > DELTA ? 'NOT RETAINED' : 'INCONCLUSIVE';
  const v = { rule: { DELTA, seed: SEED, support: 38 }, verdict, upper95: U, lower95: Lb, ...ol, scoredAt: iso() };
  fs.writeFileSync(out, JSON.stringify(v, null, 1)); console.log(JSON.stringify({ verdict, meanDiff: ol.meanDiff, upper95: U, lower95: Lb, clusters: ol.clusters, arms: { [REF]: ol.arms.init.meanDamage, [CAND]: ol.arms.trained.meanDamage } }, null, 1));
}
module.exports = { makeJobs, provenanceBad };
if (require.main === module) {
  const cmd = process.argv[2];
  (async () => { if (cmd === 'setup') setup(); else if (cmd === 'jobs') { makeJobs(SEED, PORT, path.join(HOME, 'jobs-preview')); } else if (cmd === 'run') await run(); else if (cmd === 'score') score(); else console.log('usage: node fr_ret.js setup | run | score'); })().catch((e) => { say(`error: ${e.stack || e.message}`); process.exitCode = 1; });
}
