// Loop rethink: old-skill and hazard preservation (PROTOCOL.md §7), run ONCE after fresh gameplay (GPU free: the runner has stopped
// the model service). Rule = gather-own-consequence/PROTOCOL-C-ADDENDUM.md §3, unchanged; the candidate is gather-lr1.pt.
//   node preserve_lr.js  -> results/preserve/{water.json, incumbent.jsonl, candidate.jsonl, scorecard.json, preserve-verdict.json}
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const PY = path.join(M, 'agent', '.venv-laya', 'Scripts', 'python.exe');
const OUT = path.join(__dirname, 'results', 'preserve'); const PE = path.join(M, 'agent', 'src', 'cortex', 'preserve_eval.py');
const CAND = path.join(M, 'sandbox', 'lr', 'code', 'logs', 'layers', 'patches', 'gather-lr1.pt'); const LP = path.join(M, 'logs', 'layers', 'patches');
const MAN = path.join(__dirname, '..', 'gather-own-consequence', 'preserve', 'confirm-manifest.json');
const run = (args) => { const o = execFileSync(PY, args, { cwd: path.dirname(PE), encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }); fs.appendFileSync(path.join(OUT, 'preserve.log'), `$ ${args.join(' ')}\n${o}\n`); return o; };
if (fs.existsSync(path.join(OUT, 'preserve-verdict.json'))) { console.log('preservation already scored once'); process.exit(0); }
fs.mkdirSync(OUT, { recursive: true }); const lock = path.join(OUT, 'scratch.lock');
const spec = (name, adapter) => { const f = path.join(OUT, `spec-${name}.json`); fs.writeFileSync(f, JSON.stringify({ name, view: 'gather', parts: path.join(LP, 'gather-v5.pt'), adapter })); return f; };
if (!fs.existsSync(path.join(OUT, 'water.json'))) run([path.join(__dirname, '..', 'gather-own-consequence', 'water_goc.py'), '--candidate', CAND, '--out', path.join(OUT, 'water.json')]);
for (const [n, a] of [['incumbent', path.join(LP, 'gather-a0-empty.pt')], ['candidate', CAND]]) if (!fs.existsSync(path.join(OUT, `${n}.jsonl`))) run([PE, 'score', '--manifest', MAN, '--spec', spec(n, a), '--out', path.join(OUT, `${n}.jsonl`), '--lock', lock]);
run([PE, 'compare', '--incumbent', path.join(OUT, 'incumbent.jsonl'), '--candidate', path.join(OUT, 'candidate.jsonl'), '--out', path.join(OUT, 'scorecard.json')]);
const water = JSON.parse(fs.readFileSync(path.join(OUT, 'water.json'), 'utf8')); const sc = JSON.parse(fs.readFileSync(path.join(OUT, 'scorecard.json'), 'utf8'));
const per = sc.perSkill || {}; const regress = new Set(sc.regressions || []);
const bucket = (k) => { const s = per[k]; if (sc.error || !s || !s.delta || s.delta.delta == null) return 'NOT ESTABLISHED'; return !regress.has(k) && s.delta.delta >= -0.05 ? 'RETAINED' : 'NOT RETAINED'; };
const v = { at: new Date().toISOString(), rule: 'PROTOCOL-C-ADDENDUM §3: bucket RETAINED iff not in the scorecard regressions (paired encounter bootstrap delta CI hi < 0) AND point delta >= -0.05; water: candidate picked-nothing >= parent - 0.05',
  scorecardError: sc.error || null, restraint: bucket('restraint'), gathering: bucket('gathering'), water: water.retained ? 'RETAINED' : 'NOT RETAINED', waterDetail: water,
  perSkill: Object.fromEntries(Object.entries(per).map(([k, s]) => [k, { incumbent: s.incumbent, candidate: s.candidate, delta: s.delta }])) };
v.retained = v.restraint === 'RETAINED' && v.gathering === 'RETAINED' && v.water === 'RETAINED';
fs.writeFileSync(path.join(OUT, 'preserve-verdict.json'), JSON.stringify(v, null, 1)); console.log(JSON.stringify(v, null, 1));
