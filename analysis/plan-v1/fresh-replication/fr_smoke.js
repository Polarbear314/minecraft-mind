// FR uncounted technical smoke (copy of retention-gameplay/smoke_serving.js; fr service :3040; adds F1). RG header follows.
// RG uncounted technical smoke (PROTOCOL.md §3): the rg sandbox service (:3035) serves a0 / S1 / D on ACTUAL logged Survival
// questions from USED MDL collect data (seed 1201321; no eval world, no gameplay). Checks: each response names the arm's patch,
// S1 and D answers differ from each other and from a0 (the adapter really acts), all probabilities finite.  node smoke_serving.js
const fs = require('fs'); const path = require('path'); const { spawn, execSync } = require('child_process'); const crypto = require('crypto');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const HOME = path.join(M, 'sandbox', 'fr'); const CODE = path.join(HOME, 'code');
const PATCHES = path.join(CODE, 'logs', 'layers', 'patches'); const CORTEX = path.join(CODE, 'agent', 'src', 'cortex');
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe'); const PORT = 3040;
const ADAPTER = { a0: 'survival-a0-empty.pt', s1: 'survival-rg-S1.pt', d1: 'survival-rg-d1.pt', f1: 'survival-rg-f1.pt' };
const SHA = { a0: '7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a', s1: '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c', d1: '7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965', f1: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const Q = fs.readFileSync(path.join(M, 'sandbox', 'mdl', 'runs', 'collect', 'k-1201321', 'logs', 'questions-2026-12-01.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((q) => q.layer === 'survival');
(async () => {
  if (fs.existsSync(path.join(M, 'logs', 'layers', 'write', 'write.lock'))) throw new Error('write.lock held');
  const pick = Q.filter((_, i) => i % Math.floor(Q.length / 40) === 0).slice(0, 40);
  const out = fs.openSync(path.join(HOME, 'service-smoke.log'), 'a');
  const svc = spawn(PY, [path.join(CORTEX, 'layer_service.py'), '--port', String(PORT), '--layers', 'gather'], { cwd: CORTEX, stdio: ['ignore', out, out], windowsHide: true, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  const res = { at: new Date().toISOString(), questions: pick.length, source: 'sandbox/mdl/runs/collect/k-1201321 (used MDL collect data)', arms: {} };
  try {
    let up = false; for (let i = 0; i < 200 && !up; i++) { await sleep(3000); try { up = (await fetch(`http://127.0.0.1:${PORT}/health`)).ok; } catch (_) { /* not yet */ } }
    if (!up) throw new Error('service did not come up');
    const original = fs.readFileSync(path.join(PATCHES, 'survivala-current.json'), 'utf8');
    for (const v of ['a0', 's1', 'd1', 'f1', 'f1']) {
      if (sha(path.join(PATCHES, ADAPTER[v])) !== SHA[v]) throw new Error(`${v} sha mismatch`);
      fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), JSON.stringify({ adapter: ADAPTER[v], version: v, by: 'fr-smoke' }));
      await fetch(`http://127.0.0.1:${PORT}/reload`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ layers: ['survivala'] }) });
      const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
      const answers = [];
      for (const q of pick) { const r = await (await fetch(`http://127.0.0.1:${PORT}/choose`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ layer: 'gather', view: 'survivala', job: q.job, situation: q.situation, memories: q.memories, acts: q.acts }) })).json(); answers.push(r); }
      const key = res.arms[v] ? `${v}-repeat` : v;
      res.arms[key] = { healthPatch: h.patches && h.patches.survivala, responsePatches: [...new Set(answers.map((a) => String(a.patch)))], finite: answers.every((a) => a.probs.every(Number.isFinite)), probs: answers.map((a) => a.probs), picks: answers.map((a) => a.pick) };
    }
    fs.writeFileSync(path.join(PATCHES, 'survivala-current.json'), original);
    const tv = (a, b) => { const x = res.arms[a].probs; const y = res.arms[b].probs; return x.reduce((s, p, i) => s + 0.5 * p.reduce((t, v, j) => t + Math.abs(v - y[i][j]), 0), 0) / x.length; };
    res.tv = { a0_s1: tv('a0', 's1'), a0_d1: tv('a0', 'd1'), s1_d1: tv('s1', 'd1'), d1_f1: tv('d1', 'f1'), s1_f1: tv('s1', 'f1'), a0_f1: tv('a0', 'f1'), f1_f1repeat: tv('f1', 'f1-repeat') };
    res.pickAgree = { d1_f1: res.arms.d1.picks.filter((p, i) => p === res.arms.f1.picks[i]).length / pick.length, s1_d1: res.arms.s1.picks.filter((p, i) => p === res.arms.d1.picks[i]).length / pick.length, a0_s1: res.arms.a0.picks.filter((p, i) => p === res.arms.s1.picks[i]).length / pick.length };
    res.ok = ['a0', 's1', 'd1', 'f1'].every((v) => res.arms[v].healthPatch === v && res.arms[v].responsePatches.join() === v && res.arms[v].finite) && res.tv.s1_d1 > 0.01 && res.tv.a0_s1 > 0.01 && res.tv.d1_f1 > 0.01 && res.tv.f1_f1repeat < 0.005;
  } finally { try { execSync(`taskkill /PID ${svc.pid} /T /F`, { stdio: 'ignore' }); } catch (_) { /* gone */ } }
  for (const k of Object.keys(res.arms)) { delete res.arms[k].probs; }
  fs.writeFileSync(path.join(__dirname, 'SMOKE-SERVING.json'), JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ ok: res.ok, tv: res.tv, pickAgree: res.pickAgree, patches: Object.fromEntries(Object.entries(res.arms).map(([k, v]) => [k, [v.healthPatch, v.responsePatches, v.finite]])) }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
