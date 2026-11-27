// Plan v1.18: Gather evidence preflight tests (CPU). node agent/src/learn/gatherPreflight.test.js
const { preflight } = require('./gatherPreflight');
let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };
const T0 = Date.parse('2026-11-27T00:00:00Z');
const row = (i, mcDay, label, gapMin = 15, sit = `s${i}`) => ({ id: `r${i}`, ts: new Date(T0 + i * gapMin * 60e3).toISOString(), mcDay, label, situation: sit, keys: ['pickup', 'nothing'] });
const fresh = { cut: '2026-11-28T00:00:00Z', unique: 160, encounters: 7, consumedCuts: ['2026-11-26T23:57:02.823Z'] };
const plan = { trainTo: 1, heldFrom: 2 };
const train = Array.from({ length: 100 }, (_, i) => row(i, 1, i % 2 ? 'nothing' : 'pickup'));

// a101 shape: held = 180 'nothing' rows in 24 min (one encounter), no gathering, empty parent, consumed hazard cut.
const a101 = [...train, ...Array.from({ length: 180 }, (_, i) => row(1000 + i, 2, 'nothing', 0.13))];
let r = preflight({ rows: a101, plan, parent: { name: 'gather-a0-empty.pt' }, hazard: { ...fresh, cut: '2026-11-26T23:57:02.823Z' } });
ok('a101 shape is BLOCKED', !r.ok, r.problems);
ok('...because held gathering has 0 rows', r.problems.some((p) => /held gathering: 0 unique rows/.test(p)), r.problems);
ok('...and held restraint comes from 1 encounter', r.problems.some((p) => /held restraint: \d+ unique rows from 1 encounters/.test(p)), r.problems);
ok('...and the consumed hazard confirmation cannot be reused', r.problems.some((p) => /already consumed/.test(p)), r.problems);
ok('empty parent: retention reported "not tested", never passed', /not tested/.test(r.inventory.retention), r.inventory.retention);

// Adequate: both classes >= 30 from >= 3 encounters in held, fresh hazard set.
const good = [...train, ...Array.from({ length: 80 }, (_, i) => row(200 + i, 2, i % 2 ? 'nothing' : 'pickup'))];
r = preflight({ rows: good, plan, parent: { name: 'gather-a0-empty.pt' }, hazard: fresh });
ok('two independently supported classes + fresh hazard -> ok', r.ok, r.problems);

// Duplicates do not create support: 80 copies of one gathering situation count once.
const dup = [...train, ...Array.from({ length: 40 }, (_, i) => row(300 + i, 2, 'nothing')), ...Array.from({ length: 80 }, (_, i) => row(400 + i, 2, 'pickup', 15, 'same'))];
r = preflight({ rows: dup, plan, parent: null, hazard: fresh });
ok('duplicated rows are not support', !r.ok && r.problems.some((p) => /held gathering: 1 unique rows/.test(p)), r.problems);

// Learned parent without recorded held days -> retention cannot be tested -> blocked.
r = preflight({ rows: good, plan, parent: { name: 'gather-a7.pt', report: {} }, hazard: fresh });
ok('learned parent without held days -> blocked (retention required)', !r.ok && r.problems.some((p) => /retention/.test(p)), r.problems);
r = preflight({ rows: good, plan, parent: { name: 'gather-a7.pt', report: { heldFrom: 400 } }, hazard: fresh });
ok('learned parent with held days -> retention testable', r.ok && /testable/.test(r.inventory.retention), r);

// No hazard set at all -> blocked (fail closed).
r = preflight({ rows: good, plan, parent: null, hazard: null });
ok('no frozen hazard set -> blocked', !r.ok && r.problems.some((p) => /no frozen hazard set/.test(p)), r.problems);
// Planned vs scored: a 180-row class is scored as 100 after the per-class cap.
r = preflight({ rows: a101, plan, parent: null, hazard: fresh });
ok('planned 180 vs scored 100 held rows reported', r.inventory.held.plannedRows === 180 && r.inventory.held.scoredRowsAfterCap === 100, r.inventory.held);
console.log(fail ? `${fail} FAILED` : 'all passed');
process.exit(fail ? 1 : 0);
