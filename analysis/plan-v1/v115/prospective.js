// v1.15 step 2: prospective validation of the ONE candidate (rate_spec.js), exactly as in OUTCOME-RULE-v115.md.
//   node prospective.js freeze  <tries.jsonl>          -> writes frozen-recs.json (table from tries before FREEZE)
//   node prospective.js support <tries.jsonl>          -> counts only (tries, lives per act); no outcome is read
//   node prospective.js score   <tries.jsonl>          -> the ONE validation look (refuses if already scored)
// <tries.jsonl> comes from measure_audit.js --dump (same code, unchanged).
const fs = require('fs');
const path = require('path');
const S = require('./rate_spec');
const FREEZE_A = Date.parse('2026-11-26T19:45:00Z'); // tries at or after this are fresh
const CHECKPOINT = '2026-11-28T20:00:00Z';
const MIN_PAIRS = 6; const MIN_LIVES_TOTAL = 30; const MIN_N = 5; const MIN_LIVES = 3; const NB = 2000;
const [cmd, file] = process.argv.slice(2);
// v1.21 (spawn repair, C:/Users/hrisch/Documents/mindbot-spawn-reproduction-and-conditional-repair-authorization-20261127.md):
// `--epoch b` = v1.15b, the separate repaired-condition epoch. Same frozen table, measure, support and checkpoint;
// fresh = tries at/after the intervention boundary T; its own single-score file. Without the flag nothing changes.
const EPOCH_B_FROM = '2026-11-27T16:30:00Z';
const EPOCH = process.argv.includes('--epoch') ? process.argv[process.argv.indexOf('--epoch') + 1] : 'a';
if (!['a', 'b'].includes(EPOCH)) throw new Error(`unknown --epoch ${EPOCH}`);
const read = () => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((e) => ({ ...e, q: { keys: e.keys } }));
const FREEZE = EPOCH === 'b' ? Date.parse(EPOCH_B_FROM) : FREEZE_A;
const FROZEN = path.join(__dirname, 'frozen-recs.json'); const SCORED = path.join(__dirname, EPOCH === 'b' ? 'prospective-score-v115b.json' : 'prospective-score.json');

if (cmd === 'freeze') {
  if (EPOCH !== 'a') throw new Error('freeze is epoch a only');
  if (fs.existsSync(FROZEN)) throw new Error('already frozen');
  const pre = read().filter((e) => e.t < FREEZE);
  const tab = S.table(pre);
  const recs = new Map(); const cls = {};
  for (const e of pre) { const l = S.label(e, tab); if (!l) continue; cls[`${l.kind}:${l.label}`] = (cls[`${l.kind}:${l.label}`] || 0) + 1; if (l.kind === 'better') recs.set(`${l.lvl}|${l.g}|${l.A}|${l.B}`, { lvl: l.lvl, g: l.g, A: l.A, B: l.B }); }
  fs.writeFileSync(FROZEN, JSON.stringify({ freeze: new Date(FREEZE).toISOString(), preTries: pre.length, lastPre: pre[pre.length - 1].ts, rowClasses: cls, recs: [...recs.values()] }, null, 1));
  console.log(JSON.stringify({ preTries: pre.length, recs: recs.size, rowClasses: cls }));
  process.exit(0);
}

const frozen = JSON.parse(fs.readFileSync(FROZEN, 'utf8'));
const fresh = read().filter((e) => e.t >= FREEZE);
const inG = (r) => (e) => (r.lvl === 'fine' ? e.fine : e.coarse) === r.g;
const sets = frozen.recs.map((r) => ({ r, a: fresh.filter((e) => inG(r)(e) && e.chose === r.A), b: fresh.filter((e) => inG(r)(e) && e.chose === r.B) }));
const lives = (xs) => new Set(xs.map((e) => e.life)).size;
const elig = sets.filter((s) => s.a.length >= MIN_N && s.b.length >= MIN_N && lives(s.a) >= MIN_LIVES && lives(s.b) >= MIN_LIVES);
const livesTotal = new Set(elig.flatMap((s) => [...s.a, ...s.b].map((e) => e.life))).size;
const support = { fresh: fresh.length, freshLives: lives(fresh), lastFresh: fresh.length ? fresh[fresh.length - 1].ts : null, eligiblePairs: elig.length, needPairs: MIN_PAIRS, livesInEligible: livesTotal, needLives: MIN_LIVES_TOTAL,
  perPair: sets.map((s) => ({ pair: `${s.r.lvl} ${s.r.g} | ${s.r.A} -> ${s.r.B}`, nA: s.a.length, nB: s.b.length, livesA: lives(s.a), livesB: lives(s.b) })).filter((p) => p.nA + p.nB > 0) };
if (cmd === 'support') { console.log(JSON.stringify({ ...support, reached: elig.length >= MIN_PAIRS && livesTotal >= MIN_LIVES_TOTAL, checkpoint: CHECKPOINT }, null, 1)); process.exit(0); }

if (cmd === 'score') {
  if (fs.existsSync(SCORED)) throw new Error('already scored once: prospective-score.json');
  const reached = elig.length >= MIN_PAIRS && livesTotal >= MIN_LIVES_TOTAL;
  const atCheckpoint = Date.now() >= Date.parse(CHECKPOINT);
  if (!reached && !atCheckpoint) throw new Error('support not reached and checkpoint not due: run support, not score');
  const stats = (ps, wt) => {
    const f = { hard: (e) => +e.L.hard, trap: (e) => +e.L.trap, stuck: (e) => e.L.stuckMin, ate: (e) => e.L.ate, walked: (e) => e.L.walked, picked: (e) => e.L.picked };
    const out = {}; let W = 0;
    for (const k of Object.keys(f)) out[k] = { A: 0, B: 0 };
    for (const s of ps) {
      const w = Math.min(s.a.length, s.b.length); let XA = 0; let XB = 0; const sa = {}; const sb = {};
      for (const e of s.a) { const m = wt(e.life); XA += m * e.L.obsMin; for (const k of Object.keys(f)) sa[k] = (sa[k] || 0) + m * f[k](e); }
      for (const e of s.b) { const m = wt(e.life); XB += m * e.L.obsMin; for (const k of Object.keys(f)) sb[k] = (sb[k] || 0) + m * f[k](e); }
      if (!XA || !XB) continue;
      W += w; for (const k of Object.keys(f)) { out[k].A += w * 60 * sa[k] / XA; out[k].B += w * 60 * sb[k] / XB; } // per alive hour
    }
    for (const k of Object.keys(out)) { out[k].A /= W || 1; out[k].B /= W || 1; }
    return out;
  };
  const res = { epoch: EPOCH, freshFrom: new Date(FREEZE).toISOString(), support, reached, at: new Date().toISOString() };
  if (!reached) { res.verdict = 'INCONCLUSIVE (support not reached by the checkpoint)'; fs.writeFileSync(SCORED, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1)); process.exit(0); }
  const point = stats(elig, () => 1);
  const allL = [...new Set(elig.flatMap((s) => [...s.a, ...s.b].map((e) => e.life)))];
  let seed = 0; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const ratios = [];
  for (let b = 0; b < NB; b++) { const c = new Map(); for (let j = 0; j < allL.length; j++) { const l = allL[Math.floor(rnd() * allL.length)]; c.set(l, (c.get(l) || 0) + 1); } const s = stats(elig, (l) => c.get(l) || 0); if (s.hard.A > 0) ratios.push(s.hard.B / s.hard.A); }
  ratios.sort((x, y) => x - y);
  const R = point.hard.A > 0 ? point.hard.B / point.hard.A : null; const hi = ratios[Math.floor(0.975 * ratios.length) - 1];
  const guards = { trapNotWorse: point.trap.B <= point.trap.A, stuckFracNotWorse: point.stuck.B <= point.stuck.A };
  const noRescue = stats(elig.map((s) => ({ a: s.a.filter((e) => !e.L.rescued), b: s.b.filter((e) => !e.L.rescued) })).filter((s) => s.a.length && s.b.length), () => 1);
  res.point = point; res.hardRatio = R; res.hardRatioHi95 = hi; res.guards = guards; res.sensitivityNoRescue = noRescue;
  res.perPair = elig.map((s) => { const p = stats([s], () => 1); return { pair: `${s.r.lvl} ${s.r.g} | ${s.r.A} -> ${s.r.B}`, nA: s.a.length, nB: s.b.length, livesA: lives(s.a), livesB: lives(s.b), hardPerH: [p.hard.A, p.hard.B], trapPerH: [p.trap.A, p.trap.B], stuckPerH: [p.stuck.A, p.stuck.B], eatPerH: [p.ate.A, p.ate.B] }; });
  res.verdict = !guards.trapNotWorse || !guards.stuckFracNotWorse || R == null || R >= 1 ? 'FAIL' : hi < 1 ? 'PASS' : 'INCONCLUSIVE (better point estimate, interval includes no difference)';
  fs.writeFileSync(SCORED, JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ ...res, support: { eligiblePairs: support.eligiblePairs, livesInEligible: support.livesInEligible } }, null, 1));
}
