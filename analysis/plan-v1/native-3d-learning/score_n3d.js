// C1 fresh native test score (PROTOCOL.md; one score). Paired by encounter start: N1 - P health lost per 60 s encounter.
//   node score_n3d.js <testDir>   -> results/verdict-native.json (refuses a second score)
const fs = require('fs'); const path = require('path');
const { jobRows } = require('./rows'); const { prng } = require('./n3d');
const RULE = { SUPPORT: 50, AUTH: 0.70, TRAP_MARGIN: 0.10, NATIVE_EXEC_MIN: 0.5, DRAWS: 200000, SEED: 424242 };
const T = (s) => Date.parse(s);
function trapped(enc, deathTs) { // server displacement from start never > 1 block before the first death in the window (or its end)
  const a = T(enc.t0); const b = T(enc.t1); const d = deathTs.filter((x) => x > a && x <= b).sort()[0] || Infinity;
  const pts = (enc.track || []).filter((p) => p.bot && T(p.ts) < d); if (!enc.start || !pts.length) return null;
  return Math.max(...pts.map((p) => Math.hypot(p.bot[0] - enc.start[0], p.bot[2] - enc.start[2]))) <= 1;
}
function armData(dir, jobIds) {
  const enc = {}; const auth = []; let z16 = 0; let nat = 0; let walks = 0; let blocked = 0; let climbs = 0; let climbsUp = 0; const roles = { gatherExec: 0, makeExec: 0, gatherOffer: 0, makeOffer: 0 };
  for (const j of jobIds) {
    const d = path.join(dir, j); const r = jobRows(d); const job = JSON.parse(fs.readFileSync(path.join(d, 'job.json'), 'utf8'));
    const deaths = fs.readdirSync(d).filter((f) => /^deaths-/.test(f)).flatMap((f) => fs.readFileSync(path.join(d, f), 'utf8').split('\n').filter(Boolean).map((l) => T(JSON.parse(l).ts)));
    const ticks = fs.readdirSync(d).filter((f) => /^ticks-/.test(f)).flatMap((f) => fs.readFileSync(path.join(d, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))).filter((k) => k.action);
    let tot = 0; let model = 0; const cats = {};
    for (const e of r.encounters) {
      const res = job.results.find((x) => x.id === e.id);
      enc[e.id] = { cond: e.cond, damage: e.damage, died: e.died, trapped: trapped(res, deaths), nativeExec: e.nativeExec, zombie16: e.zombie16, errors: job.errors.length };
      z16 += e.zombie16; nat += e.nativeExec; walks += e.walks; blocked += e.walksBlocked; climbs += e.climbs; climbsUp += e.climbsUp;
      for (const [c, n] of Object.entries(e.cats)) { cats[c] = (cats[c] || 0) + n; tot += n; if (['model_argmax', 'model_valid_argmax', 'model_sample'].includes(c)) model += n; }
      const a = T(res.t0); const b = T(res.t1);
      for (const k of ticks.filter((x) => T(x.ts) >= a && T(x.ts) <= b)) { const rl = (k.action.prov || {}).roles || {};
        if (rl.gather && rl.gather.key && rl.gather.key !== 'nothing') roles.gatherOffer += 1; if (rl.make && rl.make.key && rl.make.key !== 'nothing') roles.makeOffer += 1;
        if (k.action.layer === 'gather' && (k.action.prov || {}).cat && k.action.prov.cat.startsWith('model')) roles.gatherExec += 1; if (k.action.layer === 'make' && (k.action.prov || {}).cat && k.action.prov.cat.startsWith('model')) roles.makeExec += 1; }
    }
    auth.push({ job: j, ticks: tot, model, share: tot ? model / tot : null, cats, patchesStart: job.patchesStart, patchesEnd: job.patchesEnd, errors: job.errors });
  }
  return { enc, auth, nativeExecShare: z16 ? nat / z16 : null, walkBlockedShare: walks ? blocked / walks : null, climbs, climbsUp, roles };
}
function signFlip(d, draws, seed) { const r = prng(seed); const m = d.reduce((a, b) => a + b, 0) / d.length; let le = 0; for (let k = 0; k < draws; k++) { let s = 0; for (const x of d) s += r() < 0.5 ? -x : x; if (s / d.length <= m) le += 1; } return (le + 1) / (draws + 1); }
function scoreNative(dir, plan) {
  const ids = (arm) => plan.jobs.filter((j) => j.arm === arm).map((j) => j.id).filter((j) => fs.existsSync(path.join(dir, j, 'job.json')));
  const P = armData(dir, ids('P')); const N = armData(dir, ids('N1'));
  const pairs = Object.keys(P.enc).filter((k) => N.enc[k] && !P.enc[k].errors && !N.enc[k].errors).sort();
  const diffs = pairs.map((k) => N.enc[k].damage - P.enc[k].damage);
  const mean = diffs.length ? diffs.reduce((a, b) => a + b, 0) / diffs.length : null;
  const sd = diffs.length > 1 ? Math.sqrt(diffs.reduce((a, b) => a + (b - mean) ** 2, 0) / (diffs.length - 1)) : null;
  const p = diffs.length ? signFlip(diffs, RULE.DRAWS, RULE.SEED) : null;
  const sum = (A, f) => pairs.reduce((a, k) => a + (f(A.enc[k]) ? 1 : 0), 0);
  const trapShare = (A) => { const v = pairs.map((k) => A.enc[k].trapped).filter((x) => x != null); return v.length ? v.filter(Boolean).length / v.length : null; };
  const g = {
    support: pairs.length >= RULE.SUPPORT, effect: mean != null && mean < 0 && p < 0.05, deaths: sum(N, (e) => e.died) <= sum(P, (e) => e.died),
    nativeExec: N.nativeExecShare != null && N.nativeExecShare >= RULE.NATIVE_EXEC_MIN, trap: trapShare(N) != null && trapShare(P) != null && trapShare(N) <= trapShare(P) + RULE.TRAP_MARGIN,
  };
  const learned = g.support && g.effect && g.deaths && g.nativeExec && g.trap;
  const pooled = (A) => { const t = A.auth.reduce((a, x) => a + x.ticks, 0); return t ? A.auth.reduce((a, x) => a + x.model, 0) / t : null; };
  const authority = { N1_each: N.auth.map((x) => [x.job, x.share]), N1_pooled: pooled(N), P_pooled: pooled(P), pass: N.auth.every((x) => x.share > RULE.AUTH) && pooled(N) > RULE.AUTH };
  const byCond = (c) => { const ks = pairs.filter((k) => P.enc[k].cond === c); const ds = ks.map((k) => N.enc[k].damage - P.enc[k].damage); return { n: ks.length, meanDiff: ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : null }; };
  return { rule: RULE, pairs: pairs.length, meanDiff: mean, sdDiff: sd, se: sd != null ? sd / Math.sqrt(pairs.length) : null, signFlipP: p,
    arms: { P: { meanDamage: pairs.reduce((a, k) => a + P.enc[k].damage, 0) / pairs.length, deaths: sum(P, (e) => e.died), trapShare: trapShare(P), nativeExecShare: P.nativeExecShare, walkBlockedShare: P.walkBlockedShare, climbs: P.climbs, climbsUp: P.climbsUp, roles: P.roles },
      N1: { meanDamage: pairs.reduce((a, k) => a + N.enc[k].damage, 0) / pairs.length, deaths: sum(N, (e) => e.died), trapShare: trapShare(N), nativeExecShare: N.nativeExecShare, walkBlockedShare: N.walkBlockedShare, climbs: N.climbs, climbsUp: N.climbsUp, roles: N.roles } },
    byCondition: { L: byCond('L'), D: byCond('D') }, guards: g, verdict: !g.support ? 'INCONCLUSIVE (support)' : learned ? 'NATIVE LEARNED' : 'NOT DEMONSTRATED', authority,
    auth: { P: P.auth, N1: N.auth }, perEncounter: pairs.map((k) => ({ id: k, cond: P.enc[k].cond, P: P.enc[k].damage, N1: N.enc[k].damage, Pdied: P.enc[k].died, Ndied: N.enc[k].died })) };
}
module.exports = { scoreNative, RULE };
if (require.main === module) {
  const out = path.join(__dirname, 'results', 'verdict-native.json'); if (fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', 'test.json'), 'utf8'));
  const v = scoreNative(process.argv[2], plan); v.scoredAt = new Date().toISOString(); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(v, null, 1));
  console.log(JSON.stringify({ verdict: v.verdict, pairs: v.pairs, meanDiff: v.meanDiff, p: v.signFlipP, guards: v.guards, authority: v.authority, arms: v.arms }, null, 1));
}
