// SP2 resumable pipeline (after Stage A and the protocol freeze): collect -> train -> eval (8 ABBA blocks) -> score.
// Run by the Windows task "MindBot SP2" every 5 min (IgnoreNew + its own lock); every stage leaves a durable marker,
// episodes already recorded are skipped, a failing child is retried at most 3 times per stage, then the stage fails.
// No shell anywhere (Task Scheduler + shell:bash failed for SP1). Never touches live weights or the live world.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const M = 'C:/Users/hrisch/Documents/minecraft-mind';
const HOME = path.join(M, 'sandbox', 'sp2');
const HERE = __dirname;
const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const STATE = path.join(HOME, 'pipeline-state.json'); const LOCK = path.join(HOME, 'pipeline.lock');
const iso = () => new Date().toISOString();
const say = (s) => { const l = `[sp2-pipe] ${iso()} ${s}`; console.log(l); fs.appendFileSync(path.join(HOME, 'sp2.log'), l + '\n'); };
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const node = (args) => execFileSync(process.execPath, args, { cwd: HERE, stdio: ['ignore', 'pipe', 'pipe'], timeout: 3 * 3600e3 }).toString();

const EVAL = ['eval-00-init', 'eval-01-trained', 'eval-10-trained', 'eval-11-init', 'eval-20-init', 'eval-21-trained', 'eval-30-trained', 'eval-31-init'];
const STAGES = [
  ['collect', () => node([path.join(HERE, 'sp2env.js'), 'run', path.join(HOME, 'jobs', 'collect-1.json'), path.join(HOME, 'data', 'collect-1.jsonl')])],
  ['train', () => execFileSync(PY, [path.join(HERE, 'train.py'), 'train', path.join(HOME, 'data', 'collect-1.jsonl'), '--out', path.join(HOME, 'weights'), '--seed', '0'], { cwd: HERE, timeout: 3600e3 }).toString()],
  ...EVAL.map((j) => [j, () => node([path.join(HERE, 'sp2env.js'), 'run', path.join(HOME, 'jobs', `${j}.json`), path.join(HOME, 'eval', `${j}.jsonl`)])]),
  ['score', () => node([path.join(HERE, 'score.js'), path.join(HOME, 'eval')])],
];

function main() {
  const held = readJson(LOCK); if (held && alive(held.pid)) return;
  fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, ts: iso() }));
  const st = readJson(STATE, { created: iso(), done: {}, tries: {} });
  try {
    if (!fs.existsSync(path.join(HOME, 'PROTOCOL-FROZEN'))) { say('waiting: protocol not frozen'); return; }
    fs.mkdirSync(path.join(HOME, 'data'), { recursive: true }); fs.mkdirSync(path.join(HOME, 'eval'), { recursive: true });
    for (const [name, fn] of STAGES) {
      if (st.done[name]) continue;
      if (st.failed) { say(`stopped: ${st.failed}`); return; }
      if (name === 'train' && fs.existsSync(path.join(HOME, 'weights', 'trained.json'))) { st.done.train = iso(); continue; } // trained once only
      say(`stage ${name} starting`);
      try { const out = fn(); st.done[name] = iso(); say(`stage ${name} done: ${out.trim().split('\n').slice(-1)[0].slice(0, 400)}`); }
      catch (e) { st.tries[name] = (st.tries[name] || 0) + 1; const msg = String(e.stderr || e.message).slice(-400); say(`stage ${name} failed (try ${st.tries[name]}): ${msg}`); if (st.tries[name] >= 3) st.failed = `${name} failed 3 times`; fs.writeFileSync(STATE, JSON.stringify(st, null, 1)); return; }
      fs.writeFileSync(STATE, JSON.stringify(st, null, 1));
    }
    if (!st.finished) { st.finished = iso(); say('pipeline finished'); }
  } finally { fs.writeFileSync(STATE, JSON.stringify(st, null, 1)); try { fs.unlinkSync(LOCK); } catch (_) { /* gone */ } }
}
main();
