// Loop rethink: ONE score of the fresh paired comparison (PROTOCOL.md §6). Frozen in FRESH-FROZEN.json before any fresh job.
//   node score_lr.js [--dry <freshDir>]  -> results/fresh-verdict.json (refuses a second score)
const fs = require('fs'); const path = require('path');
const { prng } = require('../native-3d-learning/n3d'); const { labelOf } = require('../gather-own-consequence/rows'); const { funnel } = require('../gather-own-consequence/funnel'); const { isHard } = require('./classes');
const RULE = { SUPPORT: 40, ALPHA: 0.05, FLIPS: 100000, FLIP_SEED: 424242, BOOT: 10000, BOOT_SEED: 777, AUTH_MIN: 0.70, HARM_EXTRA_DEATHS: 3 };
const FRESH = 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/lr/fresh';
const rd = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
function flipP(d) { const r = prng(RULE.FLIP_SEED); const m = Math.abs(mean(d)); let ge = 0; for (let k = 0; k < RULE.FLIPS; k++) { let s = 0; for (const x of d) s += r() < 0.5 ? -x : x; if (Math.abs(s / d.length) >= m - 1e-12) ge += 1; } return (ge + 1) / (RULE.FLIPS + 1); }
function bootCI(d) { const r = prng(RULE.BOOT_SEED); const ms = []; for (let k = 0; k < RULE.BOOT; k++) { let s = 0; for (let i = 0; i < d.length; i++) s += d[Math.floor(r() * d.length)]; ms.push(s / d.length); } ms.sort((a, b) => a - b); return [ms[Math.floor(0.025 * RULE.BOOT)], ms[Math.floor(0.975 * RULE.BOOT) - 1]]; }
function armData(dir, arm) {
  const jobs = fs.readdirSync(dir).filter((d) => new RegExp(`^fresh-${arm}-b[0-9]+$`).test(d)).map((d) => path.join(dir, d));
  const per = {}; const perAll = {}; const att = []; let deaths = 0; let hpLost = 0; let waterTicks = 0; let ticks = 0; let stuck = 0; let held = 0; const holdEnds = {}; const eps = new Set(); const views = {}; const qPatches = {};
  for (const D of jobs) {
    const job = JSON.parse(fs.readFileSync(path.join(D, 'job.json'), 'utf8')); views[path.basename(D)] = { env: job.envOverride, serviceStart: job.serviceStart && job.serviceStart.patches, serviceEnd: job.serviceEnd && job.serviceEnd.patches, errors: job.errors };
    for (const r of job.results || []) { eps.add(r.id); const hp = [r.health0, ...r.track.map((t) => t.hp)].filter((x) => x != null); for (let i = 1; i < hp.length; i++) if (hp[i] < hp[i - 1]) hpLost += hp[i - 1] - hp[i];
      const ps = r.track.map((t) => t.bot).filter(Boolean); if (ps.length && r.start && Math.max(...ps.map((p) => Math.hypot(p[0] - r.start[0], p[2] - r.start[2]))) <= 1) stuck += 1; }
    for (const f of fs.readdirSync(D)) { if (/^gather-attempts-.*\.jsonl$/.test(f)) att.push(...rd(path.join(D, f))); if (/^questions-.*\.jsonl$/.test(f)) for (const q of rd(path.join(D, f))) { const k = `${q.layer}:${q.patch || 'none'}`; qPatches[k] = (qPatches[k] || 0) + 1; } if (/^deaths-.*\.jsonl$/.test(f)) deaths += rd(path.join(D, f)).length;
      if (/^ticks-.*\.jsonl$/.test(f)) for (const t of rd(path.join(D, f))) { ticks += 1; const l = t.aff && t.aff.liquid; if (l && l.inWater) waterTicks += 1; const g = t.action && t.action.shadow && t.action.shadow.gather; if (t.action && t.action.layer === 'gather' && g && g.held) held += 1; const he = t.action && t.action.shadow && t.action.shadow.hold && t.action.shadow.hold.end; if (he) holdEnds[he] = (holdEnds[he] || 0) + 1; } }
  }
  for (const e of eps) { per[e] = 0; perAll[e] = 0; }
  const own = att.filter((a) => a.episode && (a.prov === 'model' || a.prov === 'explored'));
  for (const a of own) if (labelOf(a).r === 1 && per[a.episode] != null) per[a.episode] += 1;
  for (const a of att) if (a.episode && a.status === 'acquired' && perAll[a.episode] != null) perAll[a.episode] += 1;
  const items = {}; for (const a of own) if (labelOf(a).r === 1) for (const i of a.acquired) items[i.name] = (items[i.name] || 0) + (i.count || 1);
  const st = {}; for (const a of own) st[a.status] = (st[a.status] || 0) + 1;
  const kinds = {}; for (const a of own) { const k = a.type === 'pickup' ? 'pickup' : a.target && a.target.how === 'target' ? 'dig log' : isHard(a) ? 'dig side HARD' : 'dig side soft'; kinds[k] = (kinds[k] || 0) + 1; }
  const digs = own.filter((a) => a.type === 'dig');
  return { jobs: jobs.length, episodes: eps.size, views, questionPatches: qPatches, perEpisode: per, perEpisodeAll: perAll, ownAttempts: own.length, ownAcquired: own.filter((a) => labelOf(a).r === 1).length, acqPerAttempt: own.length ? own.filter((a) => labelOf(a).r === 1).length / own.length : null,
    hardDigShareOfOwnDigs: digs.length ? digs.filter(isHard).length / digs.length : null, statuses: st, kinds, items, deaths, healthLost: hpLost, waterTicks, ticks, heldTicks: held, heldShare: ticks ? held / ticks : null, holdEnds, stuckEpisodes: stuck, funnel: funnel(jobs) };
}
function score(dir) {
  const P = armData(dir, 'P'); const C = armData(dir, 'C');
  const starts = Object.keys(P.perEpisode).filter((e) => e in C.perEpisode).sort();
  const d = starts.map((e) => C.perEpisode[e] - P.perEpisode[e]); const dAll = starts.map((e) => C.perEpisodeAll[e] - P.perEpisodeAll[e]);
  const res = { rule: RULE, completeStarts: starts.length, support: starts.length >= RULE.SUPPORT };
  res.primary = d.length ? { meanP: mean(starts.map((e) => P.perEpisode[e])), meanC: mean(starts.map((e) => C.perEpisode[e])), meanDiff: mean(d), ci95: bootCI(d), p: flipP(d), perStart: starts.map((e, i) => [e, P.perEpisode[e], C.perEpisode[e], d[i]]) } : null;
  res.secondaryAllAcquisitions = dAll.length ? { meanP: mean(starts.map((e) => P.perEpisodeAll[e])), meanC: mean(starts.map((e) => C.perEpisodeAll[e])), meanDiff: mean(dAll), ci95: bootCI(dAll) } : null;
  res.improved = !!(res.primary && res.support && res.primary.meanDiff > 0 && res.primary.p < RULE.ALPHA);
  const auth = (f) => ({ genuine: f.authority.modelOwnTop, includingExplored: f.authority.modelIncludingExplored, shares: f.shares, roles: f.roles, gatherFunnel: f.gather });
  res.arms = { P: { ...P, funnel: undefined, authority: auth(P.funnel), perEpisode: undefined, perEpisodeAll: undefined }, C: { ...C, funnel: undefined, authority: auth(C.funnel), perEpisode: undefined, perEpisodeAll: undefined } };
  res.authorityPass = { P: P.funnel.authority.modelOwnTop > RULE.AUTH_MIN, C: C.funnel.authority.modelOwnTop > RULE.AUTH_MIN };
  res.harmStop = C.deaths > P.deaths + RULE.HARM_EXTRA_DEATHS;
  res.verdict = res.harmStop ? 'STOPPED (harm)' : !res.support ? 'INCONCLUSIVE (support)' : res.improved ? 'IMPROVED' : 'NOT LEARNED';
  return res;
}
module.exports = { score, armData, RULE };
if (require.main === module) {
  const di = process.argv.indexOf('--dry'); const dir = di >= 0 ? process.argv[di + 1] : FRESH; const out = path.join(__dirname, 'results', 'fresh-verdict.json');
  if (di < 0 && fs.existsSync(out)) { console.log(`already scored once: ${out}`); process.exit(0); }
  const v = { scoredAt: new Date().toISOString(), dir, ...score(dir) }; if (di < 0) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(v, null, 1)); }
  const { primary, ...rest } = v; console.log(JSON.stringify({ ...rest, primary: primary && { ...primary, perStart: undefined } }, null, 1).slice(0, 6000));
}
