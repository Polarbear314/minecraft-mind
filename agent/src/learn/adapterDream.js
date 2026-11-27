// The nightly dream of plan v1 (docs/plan-v1.md section 3, Stage 0.4): each model layer's LoRA adapter on the
// one open base (Qwen3-1.7B) learns from that layer's own outcome-labelled tries, cumulatively from its current
// adapter, and is promoted only if every pre-declared gate holds. It replaces the closed-form write for the
// three layers (learn/nightlyWrite.js stays on disk for rollback).
//
//   1. LABEL (no answer key): Survival and Make, learn/experience.js (how life went after each try; plan 3a/3b
//      label fixes); Gather, learn/gatherLabels.js. Rows go to the dream's own folder (logs/layers/dream/rows),
//      never the live writer's.
//   2. DEATHS (plan v1.2): every death time in the tick logs; adapter_learn.py keeps every training row from the
//      2 minutes before one in the "new" pool (never replay-subsampled) and reports the counts.
//   3. TRAIN (cortex/adapter_learn.py --gates v1): parent = the layer's current adapter; data = rows since the
//      parent's training cut + a 50 % replay of older rows; held out = the newest Minecraft day(s), never trained.
//   4. GATE + PROMOTE: only when every gate holds (and not --dry): the adapter is copied into
//      logs/layers/patches/, <view>-current.json points at it, and the service reloads that view. Rollback =
//      point the view back at an earlier file. Every version and report is kept.
//
// GPU: --mode beside trains next to the live service (only if Stage 0.3 showed it fits); --mode paused (default)
// stops the service, trains, and starts it again (learn/nightlyWrite.js live ops), under the same write.lock.
//
//   node agent/src/learn/adapterDream.js [--layers survival,gather,make] [--dry] [--mode paused|beside]
//        [--logs <dir>] [--steps 300] [--plan-only]
const fs = require('fs');
const path = require('path');

// MINDBOT_ROOT: run this code against another checkout's venv, launchers and data (a worktree has none).
const ROOT = process.env.MINDBOT_ROOT ? path.resolve(process.env.MINDBOT_ROOT) : path.resolve(__dirname, '..', '..', '..');
const SRC = path.resolve(__dirname, '..');
const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);

// What the live creature asks each layer on (the one base's adapter views, cortex/layer_service.py VIEWS).
const VIEW = { survival: 'survivala', gather: 'gathera', make: 'makea' };
const ROWS_PREFIX = { survival: 'survival-rows-experience-', make: 'make-rows-experience-', gather: 'gather-rows-' };
const HELD_MIN = { survival: 150, gather: 150, make: 30 }; // rows the held-out days must hold at least
const NEW_MIN = { survival: 100, gather: 100, make: 30 }; // new training rows since the parent (plan: Make >= 30 tries)
const PRE_DEATH_SECS = 120; // plan v1.2

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) { if (!line.trim()) continue; try { out.push(JSON.parse(line)); } catch (_) { /* partial */ } }
  return out;
}

/** Every death in the tick logs: the respawn rule the labellers use (health <= 6 then 20) and the journal's event lines. */
function deathTimes(logs) {
  const out = new Set();
  for (const f of fs.readdirSync(logs).filter((x) => /^ticks-\d{4}-\d\d-\d\d\.jsonl$/.test(x)).sort()) {
    let p = null;
    for (const t of readJsonl(path.join(logs, f))) {
      if (t.event === 'death') { out.add(t.ts); continue; }
      if (t.health == null) continue;
      if (p && p.health != null && p.health <= 6 && t.health === 20 && Date.parse(t.ts) - Date.parse(p.ts) < 30000) out.add(p.ts);
      p = t;
    }
  }
  // An event line and the respawn rule can mark one death twice, seconds apart: keep the first of any within 20 s.
  const ts = [...out].sort();
  return ts.filter((t, i) => i === 0 || Date.parse(t) - Date.parse(ts[i - 1]) > 20000);
}

/** The layer's own-outcome rows (with a Minecraft day), from the dream's rows folder. */
function layerRows(dir, layer) {
  const rows = new Map();
  if (!fs.existsSync(dir)) return [];
  for (const f of fs.readdirSync(dir).filter((x) => x.startsWith(ROWS_PREFIX[layer]) && x.endsWith('.jsonl'))) {
    for (const r of readJsonl(path.join(dir, f))) if (r.mcDay) rows.set(r.id, r);
  }
  return [...rows.values()].sort((a, b) => (a.ts < b.ts ? -1 : 1));
}

/** The layer's current adapter (what the live view loads), or null: { file, version, meta }. */
function currentAdapter(layer, patches) {
  try {
    const cur = JSON.parse(fs.readFileSync(path.join(patches, `${VIEW[layer]}-current.json`), 'utf8'));
    if (!cur.adapter && !cur.file) return null;
    // A view may hold a closed-form stack with no adapter yet (Gather: v5 under an empty adapter, plan 0.6):
    // then there is no parent to train from, but the stack stays on under the new adapter.
    if (!cur.adapter) return { file: null, name: null, version: cur.version, stack: cur.file, report: null, cur };
    let report = null;
    try { report = JSON.parse(fs.readFileSync(path.join(patches, cur.adapter.replace(/\.pt$/, '.json')), 'utf8')); } catch (_) { /* no report beside it */ }
    return { file: path.join(patches, cur.adapter), name: cur.adapter, version: cur.version, stack: cur.file || null, report, cur };
  } catch (_) { return null; }
}

/**
 * planLayer({ layer, rows, parent }) -> { ok, why, trainTo, heldFrom, heldTo, retention, counts }. Pure.
 * Held out = the newest Minecraft day(s) holding at least HELD_MIN rows (never trained on). Train to the day before.
 * New rows = training rows after the parent's training cut (all of them for a first version).
 */
function planLayer({ layer, rows, parent = null }) {
  const days = [...new Set(rows.map((r) => r.mcDay))].sort((a, b) => a - b);
  if (days.length < 2) return { ok: false, why: `rows on ${days.length} Minecraft day(s); need 2 or more` };
  let k = days.length - 1; let held = 0;
  const per = new Map(); for (const r of rows) per.set(r.mcDay, (per.get(r.mcDay) || 0) + 1);
  while (k > 0 && held < HELD_MIN[layer]) { held += per.get(days[k]); k -= 1; }
  if (held < HELD_MIN[layer]) return { ok: false, why: `${held} held-out rows; need ${HELD_MIN[layer]}` };
  const heldFrom = days[k + 1]; const trainTo = days[k];
  const parentTo = parent && parent.report ? parent.report.trainTo : null;
  const newRows = rows.filter((r) => r.mcDay <= trainTo && (parentTo == null || r.mcDay > parentTo)).length;
  if (newRows < NEW_MIN[layer]) return { ok: false, why: `${newRows} new training rows since the parent (to day ${parentTo}); need ${NEW_MIN[layer]}`, trainTo, heldFrom };
  // Retention (plan A2): the parent's own held-out days, if it has any older than this night's held-out ones.
  let retention = null;
  if (parent && parent.report && parent.report.heldFrom) {
    const a = parent.report.heldFrom; const b = Math.min(parent.report.heldTo || trainTo, trainTo);
    if (b >= a) retention = `${a}-${b}`;
  }
  return { ok: true, trainTo, heldFrom, retention, counts: { rows: rows.length, held, newRows, days: days.length } };
}

/**
 * Plan v1.18 containment: a runtime-read hold (logs/layers/dream/hold.json, { "<layer>": { since, reason, by } }).
 * Read at every dream (the agent spawns this file afresh at each dawn, so no restart is needed). A held layer is still
 * labelled (collection goes on) but is never trained or promoted; inference is untouched. A corrupt/unreadable file
 * holds every layer (fail closed); a missing file holds none.
 */
function heldLayers(logs) {
  const f = path.join(logs, 'layers', 'dream', 'hold.json');
  if (!fs.existsSync(f)) return {};
  try { const h = JSON.parse(fs.readFileSync(f, 'utf8')); return h && typeof h === 'object' ? h : { survival: {}, gather: {}, make: {} }; } catch (_) { return { survival: { reason: 'hold.json unreadable' }, gather: { reason: 'hold.json unreadable' }, make: { reason: 'hold.json unreadable' } }; }
}

function nextVersion(layer, dirs) {
  let v = 0;
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) { const m = f.match(new RegExp(`^${layer}-a(\\d+)\\.pt$`)); if (m) v = Math.max(v, Number(m[1])); }
  }
  return v + 1;
}

async function dream({ layers = ['survival', 'gather', 'make'], dry = false, mode = 'paused', logs = path.join(ROOT, 'logs'), steps = 300,
  planOnly = false, log = console.log, ops = null, endpoint = 'http://127.0.0.1:3010', now = new Date(), runImpl = null } = {}) {
  const nw = require('./nightlyWrite'); const { live } = nw; const run = runImpl || nw.run; // runImpl: tests only
  ops = ops || live;
  const python = path.join(ROOT, 'agent', '.venv-laya', 'Scripts', 'python.exe');
  const patches = path.join(logs, 'layers', 'patches');
  const adapters = path.join(logs, 'layers', 'adapters');
  const dreamDir = path.join(logs, 'layers', 'dream');
  const rowsDir = path.join(dreamDir, 'rows');
  const stamp = now.toISOString().replace(/[:.]/g, '').slice(0, 15);
  const runDir = path.join(dreamDir, `${dry ? 'dry-' : ''}${stamp}`);
  fs.mkdirSync(rowsDir, { recursive: true }); fs.mkdirSync(runDir, { recursive: true }); fs.mkdirSync(adapters, { recursive: true });
  const report = { ts: now.toISOString(), dry, mode, layers: {}, plan: 'docs/plan-v1.md (v1.3)' };
  const t0 = Date.now();

  // 1. Label.
  const node = process.execPath;
  const labelDays = fs.readdirSync(logs).map((f) => (f.match(/^questions-(\d{4}-\d\d-\d\d)\.jsonl$/) || [])[1]).filter(Boolean).sort();
  for (const layer of layers) {
    let r;
    if (layer === 'gather') r = await run(node, [path.join(SRC, 'learn', 'gatherLabels.js'), '--logs', logs, '--out', rowsDir, '--days', labelDays.join(',')]);
    else r = await run(node, ['--max-old-space-size=8192', path.join(SRC, 'learn', 'experience.js'), '--logs', logs, '--layer', layer, '--out', rowsDir, '--rows-only']);
    const lines = String(r.out || '').split('\n').filter((l) => /^\[(experience|gather|labels)/.test(l)).slice(-6);
    report.layers[layer] = { label: { code: r.code, lines } };
    log(`[dream] ${layer}: labelled (exit ${r.code}) ${lines.join(' | ').slice(0, 400)}`);
  }

  // 2. Deaths (plan v1.2).
  const deaths = deathTimes(logs);
  const deathsFile = path.join(runDir, 'deaths.json');
  fs.writeFileSync(deathsFile, JSON.stringify(deaths));
  report.deaths = deaths.length;

  // 3. Plan each layer.
  const todo = [];
  for (const layer of layers) {
    const rows = layerRows(rowsDir, layer);
    const parent = currentAdapter(layer, patches);
    let p = planLayer({ layer, rows, parent });
    const hold = heldLayers(logs)[layer];
    if (hold) p = { ...p, ok: false, held: hold, why: `HELD (logs/layers/dream/hold.json: ${hold.reason || 'no reason given'}); data plan was ${p.ok ? 'trainable' : p.why}` };
    // Plan v1.18: the Gather evidence preflight (learn/gatherPreflight.js) before any GPU time. The hazard set must be a
    // fresh frozen one (logs/layers/dream/gather-hazard.json), never a consumed cut (gather-hazard-consumed.json).
    if (layer === 'gather' && p.ok) {
      const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(dreamDir, f), 'utf8')); } catch (_) { return d; } };
      const hz = rd('gather-hazard.json', null);
      const pre = require('./gatherPreflight').preflight({ rows, plan: p, parent, hazard: hz && { ...hz, consumedCuts: rd('gather-hazard-consumed.json', []) } });
      report.layers[layer].preflight = { ok: pre.ok, problems: pre.problems, held: pre.inventory && pre.inventory.held, retention: pre.inventory && pre.inventory.retention };
      if (!pre.ok) p = { ...p, ok: false, why: `PREFLIGHT: ${pre.problems.join('; ')}` };
    }
    Object.assign(report.layers[layer], { parent: parent ? parent.name : null, stack: parent ? parent.stack : null, plan: p });
    log(`[dream] ${layer}: ${p.ok ? `train to day ${p.trainTo}, held from ${p.heldFrom}, retention ${p.retention || 'none'}, ${JSON.stringify(p.counts)}` : `not training: ${p.why}`}; parent ${parent && parent.name ? parent.name : 'none'}${parent && parent.stack ? ` (stack ${parent.stack})` : ''}`);
    if (p.ok) todo.push({ layer, parent, p, version: nextVersion(layer, [adapters, patches, path.join(ROOT, 'sandbox', 'whole-agent', 'adapters')]) });
  }
  if (planOnly || !todo.length) { finish(); return report; }

  // 4. Train (the GPU: beside the service, or with it paused).
  const lock = path.join(logs, 'layers', 'write', 'write.lock');
  try { const held = JSON.parse(fs.readFileSync(lock, 'utf8')); if (Date.now() - Date.parse(held.ts) < 3 * 3600 * 1000) { report.error = `write.lock held by pid ${held.pid} since ${held.ts}`; log(`[dream] ${report.error}: not training`); finish(); return report; } } catch (_) { /* free */ }
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, ts: new Date().toISOString(), by: 'adapterDream' }));
  // Heartbeat: the old closed-form writer takes a lock older than 60 min as dead; keep ours fresh.
  const beat = setInterval(() => { try { fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, ts: new Date().toISOString(), by: 'adapterDream' })); } catch (_) { /* fine */ } }, 10 * 60 * 1000);
  let wasUp = false;
  try {
    if (mode === 'paused') { wasUp = ops.stop(); log(`[dream] ${wasUp ? 'models paused' : 'model service was not running'}`); await ops.sleep(5000); }
    for (const { layer, parent, p, version } of todo) {
      const a = [path.join(SRC, 'cortex', 'adapter_learn.py'), '--layer', layer, '--rows', rowsDir, '--rows-prefix', ROWS_PREFIX[layer],
        '--train-to', String(p.trainTo), '--held-from', String(p.heldFrom), '--version', String(version), '--out', adapters,
        '--replay', '0.5', '--steps', String(steps), '--gates', 'v1', '--deaths', deathsFile, '--pre-death-secs', String(PRE_DEATH_SECS)];
      if (parent && parent.file) a.push('--parent', parent.file);
      if (p.retention) a.push('--retention', p.retention);
      if (layer === 'gather') {
        const q = path.join(logs, 'questions-2026-11-23.jsonl');
        if (fs.existsSync(q)) a.push('--water', q);
        if (parent && parent.stack) a.push('--stack-patch', path.join(patches, parent.stack));
        a.push('--harm-weight', '10'); // G-a3's setting: rare "gathered, then hurt" rows not outvoted
      }
      const env = { ...process.env, TRANSFORMERS_VERBOSITY: 'error', HF_HUB_DISABLE_PROGRESS_BARS: '1', PYTHONUNBUFFERED: '1' };
      const tl = Date.now();
      const r = await run(python, a, { env });
      fs.writeFileSync(path.join(runDir, `${layer}-a${version}.log`), String(r.out || ''));
      const res = String(r.out || '').split('\n').reverse().find((l) => l.includes('RESULT '));
      let result = null; try { result = JSON.parse(res.slice(res.indexOf('RESULT ') + 7)); } catch (_) { /* unreadable */ }
      let full = null; try { full = JSON.parse(fs.readFileSync(path.join(adapters, `${layer}-a${version}.json`), 'utf8')); } catch (_) { /* none */ }
      Object.assign(report.layers[layer], { version, exit: r.code, minutes: Math.round((Date.now() - tl) / 6000) / 10, result,
        gates: full && full.gates, held: full && full.new && full.new.held, unedited: full && full.unedited && full.unedited.held,
        parentScores: full && full.parentScores && full.parentScores.held, plainKL: full && full.plainKL, preDeath: full && full.counts && full.counts.preDeath });
      log(`[dream] ${layer}-a${version}: exit ${r.code}, ${result ? `passed ${result.passed}, held ${result.held} vs unedited ${result.unedited}, gates ${JSON.stringify(result.gates)}` : `no result: ${String(r.out || '').slice(-400)}`}`);
      // 5. Promote (never in a dry run).
      const holdNow = heldLayers(logs)[layer]; // re-read: a hold placed during training also blocks promotion
      if (holdNow) { report.layers[layer].promoted = null; report.layers[layer].heldAtPromotion = holdNow; log(`[dream] ${layer}: passed=${result && result.passed} but HELD: not promoted`); }
      if (result && result.passed && !dry && !holdNow) {
        const name = `${layer}-a${version}.pt`;
        fs.copyFileSync(path.join(adapters, name), path.join(patches, name));
        fs.copyFileSync(path.join(adapters, `${layer}-a${version}.json`), path.join(patches, `${layer}-a${version}.json`));
        const curFile = path.join(patches, `${VIEW[layer]}-current.json`);
        try { fs.copyFileSync(curFile, path.join(runDir, `${VIEW[layer]}-current.before.json`)); } catch (_) { /* first one */ }
        const cur = { adapter: name, version: `a${version}`, ...(parent && parent.stack ? { file: parent.stack } : {}), ts: new Date().toISOString(), by: 'adapterDream' };
        fs.writeFileSync(curFile, JSON.stringify(cur, null, 1));
        report.layers[layer].promoted = cur;
        log(`[dream] ${layer}: PROMOTED ${name} (view ${VIEW[layer]})`);
      }
    }
  } finally {
    if (wasUp) {
      ops.start();
      let h = null;
      for (let k = 0; k < 30 && !h; k++) { await ops.sleep(10000); h = await ops.healthy(endpoint); }
      report.serviceBack = !!h;
      log(`[dream] ${h ? 'models back' : 'models started but not answering after 5 minutes'}`);
    } else if (mode === 'beside' && !dry) {
      const want = Object.entries(report.layers).filter(([, x]) => x.promoted).map(([l]) => VIEW[l]);
      if (want.length) { try { await fetch(`${endpoint}/reload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: want }) }); } catch (err) { log(`[dream] reload failed: ${err.message}`); } }
    }
    clearInterval(beat);
    try { fs.unlinkSync(lock); } catch (_) { /* gone */ }
  }
  finish();
  return report;

  function finish() {
    report.minutes = Math.round((Date.now() - t0) / 6000) / 10;
    fs.writeFileSync(path.join(runDir, 'report.json'), JSON.stringify(report, null, 1));
    const md = [`# Nightly dream ${report.ts}${dry ? ' (DRY RUN: nothing promoted)' : ''}`, '', `Mode ${mode}; deaths known ${report.deaths}; ${report.minutes} min.`, ''];
    for (const [l, x] of Object.entries(report.layers)) {
      md.push(`## ${l}`, `- parent: ${x.parent || 'none (unedited base)'}`, `- plan: ${x.plan ? (x.plan.ok ? `train to ${x.plan.trainTo}, held from ${x.plan.heldFrom}, retention ${x.plan.retention || 'none'}, ${JSON.stringify(x.plan.counts)}` : `not training: ${x.plan.why}`) : 'n/a'}`);
      if (x.version) md.push(`- a${x.version}: held ${x.held ? x.held.balanced : '?'} vs unedited ${x.unedited ? x.unedited.balanced : '?'}${x.parentScores ? ` vs parent ${x.parentScores.balanced}` : ''}; plain KL ${x.plainKL}; gates ${JSON.stringify(x.gates)}; pre-death rows ${JSON.stringify(x.preDeath)}`, `- promoted: ${x.promoted ? x.promoted.adapter : 'no'}`);
      md.push('');
    }
    fs.writeFileSync(path.join(runDir, 'report.md'), md.join('\n'));
    log(`[dream] report: ${path.join(runDir, 'report.md')}`);
  }
}

if (require.main === module) {
  try { require('dotenv').config({ path: path.join(ROOT, 'agent', '.env') }); } catch (_) { /* no dotenv */ }
  dream({ layers: arg('layers', 'survival,gather,make').split(',').filter(Boolean), dry: process.argv.includes('--dry'), mode: arg('mode', 'paused'),
    logs: path.resolve(arg('logs', path.join(ROOT, 'logs'))), steps: Number(arg('steps', 300)), planOnly: process.argv.includes('--plan-only') })
    .catch((err) => { console.log(`[dream] failed: ${err.stack || err.message}`); process.exitCode = 1; });
}

module.exports = { dream, heldLayers, planLayer, deathTimes, layerRows, currentAdapter, nextVersion, VIEW, ROWS_PREFIX };
