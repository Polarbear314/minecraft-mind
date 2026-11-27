// v1.22 task 1: the missed Gather preflight support recount (CPU, counts only; no scores, no confirmation outcomes).
// Labels ALL days with the unchanged gatherLabels.js into a scratch folder (never the dream rows), plans with the
// dream's own planLayer(), applies the CURRENT written gate (gatherPreflight.js), and adds the v1.20 encounter-aware
// family dedup (preserve_data.split_v2) as a stricter sensitivity. Hazard support: freeze_hazard_v2.py counts.
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const M = 'C:/Users/hrisch/Documents/minecraft-mind'; const WT = M; // the main checkout (mindbot-phase2, same code; has node_modules)
const AD = require(path.join(WT, 'agent/src/learn/adapterDream.js'));
const PF = require(path.join(WT, 'agent/src/learn/gatherPreflight.js'));
const OUT = path.join(M, 'logs/layers/eval/v122-gather-recount'); const rowsDir = path.join(OUT, 'rows'); fs.mkdirSync(rowsDir, { recursive: true });
const logs = path.join(M, 'logs');
const days = fs.readdirSync(logs).map((f) => (f.match(/^questions-(\d{4}-\d\d-\d\d)\.jsonl$/) || [])[1]).filter(Boolean).sort();
const t0 = new Date().toISOString();
execFileSync(process.execPath, [path.join(WT, 'agent/src/learn/gatherLabels.js'), '--logs', logs, '--out', rowsDir, '--days', days.join(',')], { stdio: 'inherit' });
const rows = AD.layerRows(rowsDir, 'gather');
const parent = AD.currentAdapter('gather', path.join(logs, 'layers', 'patches'));
const plan = AD.planLayer({ layer: 'gather', rows, parent });
const hzDir = path.join(OUT, 'hazard'); fs.mkdirSync(hzDir, { recursive: true });
const py = path.join(M, 'agent/.venv-laya/Scripts/python.exe');
execFileSync(py, [path.join(WT, 'analysis/plan-v1/v112/freeze_hazard_v2.py'), new Date().toISOString()], { cwd: hzDir, stdio: 'inherit' });
const C = require(path.join(WT, 'analysis/plan-v1/v117/coordinator.js'));
const hz = C.hazardCounts(hzDir);
const consumed = JSON.parse(fs.readFileSync(path.join(logs, 'layers/dream/gather-hazard-consumed.json'), 'utf8'));
const pre = PF.preflight({ rows, plan, parent, hazard: { cut: 'recount-' + t0, ...hz, consumedCuts: [].concat(consumed.cut || consumed) } });
const res = { startedAt: t0, finishedAt: new Date().toISOString(), days: [days[0], days[days.length - 1], days.length], rowsLabelled: rows.length,
  parent: parent && parent.name, plan: { ok: plan.ok, why: plan.why, trainTo: plan.trainTo, heldFrom: plan.heldFrom, heldTo: plan.heldTo },
  gate: PF.REQ, preflightOk: pre.ok, problems: pre.problems, inventory: pre.inventory, hazard: hz };
fs.writeFileSync(path.join(__dirname, process.argv[2] || 'gather-recount.json'), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ rowsLabelled: res.rowsLabelled, plan: res.plan, ok: pre.ok, problems: pre.problems, heldByClass: pre.inventory && pre.inventory.held.byClass, trainByClass: pre.inventory && pre.inventory.train.byClass, hazard: hz }, null, 1));
