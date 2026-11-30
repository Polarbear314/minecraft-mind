// Loop rethink: development sanity probe check + support preflight (PROTOCOL.md §3). Development data only: never rows or evidence.
//   node sanity_lr.js [sanityDir]  -> results/sanity.json
const fs = require('fs'); const path = require('path');
const { build } = require('../gather-own-consequence/rows'); const { funnel } = require('../gather-own-consequence/funnel'); const { isHard } = require('./classes');
const DIR = process.argv[2] || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/lr/sanity';
const rd = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plans', process.argv[3] || 'sanity.json'), 'utf8')); plan.jobs.forEach((j) => { j.split = 'train'; });
const jobs = fs.readdirSync(DIR).filter((d) => /^s\d+-j\d$/.test(d)).map((d) => path.join(DIR, d));
let ticks = 0; let held = 0; let named = 0; let twoSides = 0; let gq = 0; const ends = {}; const errors = []; let eps = 0; const att = [];
for (const D of jobs) {
  const job = JSON.parse(fs.readFileSync(path.join(D, 'job.json'), 'utf8')); errors.push(...job.errors); eps += job.results.length;
  for (const f of fs.readdirSync(D)) {
    if (/^ticks-/.test(f)) for (const t of rd(path.join(D, f))) { ticks += 1; const g = t.action && t.action.shadow && t.action.shadow.gather; if (t.action.layer === 'gather' && g && g.held) held += 1; const he = t.action.shadow && t.action.shadow.hold && t.action.shadow.hold.end; if (he) ends[he] = (ends[he] || 0) + 1; }
    if (/^questions-/.test(f)) for (const q of rd(path.join(D, f))) if (q.layer === 'gather') { gq += 1; if (q.acts.some((a) => /^break the .+ block (ahead|behind|left|right|[a-z]+-[a-z]+) to carry it/.test(a))) named += 1; if (q.keys.filter((k) => /^dig /.test(k) && k !== 'dig log').length >= 2) twoSides += 1; }
    if (/^gather-attempts-/.test(f)) att.push(...rd(path.join(D, f)));
  }
}
const { rows, excluded } = build(DIR, plan);
const own = att.filter((a) => a.episode && a.prov !== 'hand'); const pre = own.filter((a) => a.status === 'preempted').length;
const perEp = eps ? rows.length / eps : 0; const projectedTrain = perEp * 88;
const checks = {
  noJobErrors: errors.length === 0, ticked: ticks > 100, namedDigOptions: named > 0, heldTicks: held > 0, holdsEnd: Object.keys(ends).length > 0,
  attemptsResolved: rows.length > 0, preemptedShareOk: own.length ? pre / own.length <= 0.30 : false, supportProjection: projectedTrain >= 150,
};
const out = { at: new Date().toISOString(), dir: DIR, episodes: eps, ticks, heldTicks: held, heldShare: ticks ? held / ticks : 0, holdEnds: ends, gatherQuestions: gq, namedDigQuestions: named, twoSideDigQuestions: twoSides,
  modelAttempts: own.length, preempted: pre, rows: rows.length, rowsR1: rows.filter((r) => r.r === 1).length, hardRows: rows.filter(isHard).length, excluded, rowsPerEpisode: perEp, projectedTrainRows: projectedTrain,
  statuses: own.reduce((m, a) => { m[a.status] = (m[a.status] || 0) + 1; return m; }, {}), funnel: funnel(jobs), errors, checks, pass: Object.values(checks).every(Boolean) };
fs.mkdirSync(path.join(__dirname, 'results'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'results', 'sanity.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, funnel: { authority: out.funnel.authority, shares: out.funnel.shares } }, null, 1));
