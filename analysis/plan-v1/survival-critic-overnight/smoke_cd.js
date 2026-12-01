// Engineering smoke (pre-freeze; never scored): 2 c3 + 2 init episodes on TRAINING layout FA (not the diagnostic layout),
// to verify the live path: service, S1 pointer, critic override, logging, provenance.  node smoke_cd.js
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const { testSet } = require('../survival-cumulative/jobs_sc');
const R = require('./run_cd');
const D = path.join(R.HOME, 'smoke'); fs.mkdirSync(D, { recursive: true });
const C3 = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/sc/c3/C3.json';
let svc = null;
const scen = testSet(9191, 's', ['FA'], 1);
(async () => {
  const run = require('./run_cd'); // reuse service helpers via a fresh require of internals
  const { spawn } = require('child_process');
  const out = {};
  try {
    await startSvc();
    for (const arm of ['c3', 'init']) {
      const job = { kind: 'smoke', world: 'flat', arm, policy: { qwen: { port: 3018, view: 'survivala', sample: false, scoring: 'rot' }, eps: 0, seed: 9191, ...(arm === 'c3' ? { critic: true, weights: C3 } : {}) }, episodes: scen.map((e) => ({ ...e, id: `${e.id}-${arm}` })) };
      const jf = path.join(D, `smoke-${arm}.json`); const of = path.join(D, `smoke-${arm}.jsonl`); fs.writeFileSync(jf, JSON.stringify(job)); if (fs.existsSync(of)) fs.unlinkSync(of);
      execFileSync(process.execPath, [path.join(__dirname, 'cdenv.js'), 'run', jf, of], { cwd: __dirname, stdio: 'inherit', env: { ...process.env, SP4_WORLD: 'flat' } });
      const eps = fs.readFileSync(of, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      out[arm] = { eps: eps.length, bad: run.provenanceBad(eps, arm, 'S1').length, dmg: eps.map((e) => e.damage), acts: eps.map((e) => e.steps.map((s) => s.act[0] === 's' ? '.' : s.act).join(' ')), ties: eps.flatMap((e) => e.steps).filter((s) => s.ties > 1).length,
        agree: eps.flatMap((e) => e.steps).filter((s) => s.s1Greedy != null && s.a === s.s1Greedy).length, qms: eps.flatMap((e) => e.steps).map((s) => s.qms).slice(0, 5), moved: eps.map((e) => e.moved) };
    }
  } finally { await stopSvc(); }
  console.log(JSON.stringify(out, null, 1));
})().then(() => process.exit(0)).catch(async (e) => { console.error(e); await stopSvc(); process.exit(1); });
// minimal local copies of the runner's service start/point (the runner keeps its service handle private)

async function startSvc() { const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const CORTEX = path.join(R.HOME, 'code', 'agent', 'src', 'cortex'); const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
  R.verifyFrozen(); const o = fs.openSync(path.join(R.HOME, 'service-smoke.log'), 'a');
  svc = require('child_process').spawn(PY, [path.join(CORTEX, 'layer_service.py'), '--port', '3018', '--layers', 'gather'], { cwd: CORTEX, stdio: ['ignore', o, o], windowsHide: true });
  let up = false; for (let i = 0; i < 180 && !up; i++) { await new Promise((r) => setTimeout(r, 2000)); try { const h = await (await fetch('http://127.0.0.1:3018/health', { signal: AbortSignal.timeout(5000) })).json(); up = !!(h.loaded && h.loaded.gather); } catch (_) { /* */ } } console.log('service up', up);
  console.log('reloading'); await fetch('http://127.0.0.1:3018/reload', { signal: AbortSignal.timeout(60000), method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
  const h = await (await fetch('http://127.0.0.1:3018/health')).json(); if (!h.patches || h.patches.survivala !== 'S1') throw new Error(`not S1: ${JSON.stringify(h.patches)}`); }
async function stopSvc() { if (svc) { try { require('child_process').execSync(`taskkill /PID ${svc.pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* */ } svc = null; } }
