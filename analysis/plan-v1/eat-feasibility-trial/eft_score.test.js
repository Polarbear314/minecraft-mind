// Offline tests of the trial scorer and the runner's pure parts (no game). node eft_score.test.js
const fs = require('fs'); const os = require('os'); const path = require('path');
const S = require('./eft_score'); const E = require('./eft');
let fail = 0; const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };

// classify
ok('own top choice -> model_own', S.classify({ type: 'dig', layer: 'gather', learned: 'gather', shadow: { gather: { pick: 'dig ahead' } } }) === 'model_own');
ok('explored -> explored', S.classify({ type: 'dig', layer: 'survival', learned: 'survival', shadow: { survival: { explored: true } } }) === 'explored');
ok('model label without answer -> unknown', S.classify({ type: 'dig', layer: 'survival', learned: 'survival' }) === 'unknown');
ok('wander -> hand_other', S.classify({ type: 'explore', layer: 'wander' }) === 'hand_other');
ok('survive -> hand_reflex', S.classify({ type: 'flee', layer: 'survive' }) === 'hand_reflex');
ok('missing -> unknown', S.classify(null) === 'unknown');
// parsers (1.21.4 RCON replies)
ok('parsePos', JSON.stringify(E.parsePos('MindBot has the following entity data: [-173.7d, 2.0d, 643.5d]')) === '[-173.7,2,643.5]');
ok('parseNum food', E.parseNum('MindBot has the following entity data: 11') === 11);
ok('parseNum health', E.parseNum('MindBot has the following entity data: 18.5f') === 18.5);
const inv = E.parseInventory('MindBot has the following entity data: [{count: 6, Slot: 0b, id: "minecraft:bread"}, {count: 16, Slot: 1b, id: "minecraft:dirt"}, {count: 3, Slot: 2b, id: "minecraft:dirt"}, {Slot: 3b, id: "minecraft:iron_pickaxe", components: {"minecraft:damage": 3}}]');
ok('parseInventory', inv.bread === 6 && inv.dirt === 19 && inv.iron_pickaxe === 1, inv);
// plans
const P = E.makePlans();
ok('stage1: 8 jobs, ABBA (H F1 | F1 H | F1 H | H F1)', P.stage1.jobs.map((j) => j.arm).join(' ') === 'H F1 F1 H F1 H H F1', P.stage1.jobs.map((j) => j.id));
ok('stage1: 16 episodes per arm', ['H', 'F1'].every((a) => P.stage1.jobs.filter((j) => j.arm === a).reduce((s, j) => s + j.episodes.length, 0) === 16));
ok('pairs share identical starts', [1, 2, 3, 4].every((p) => { const js = P.stage1.jobs.filter((j) => j.pair === `p${p}`); return JSON.stringify(js[0].episodes) === JSON.stringify(js[1].episodes); }));
ok('stage2: 4 F2 jobs on the same starts', P.stage2.jobs.length === 4 && P.stage2.jobs.every((j) => j.arm === 'F2' && JSON.stringify(j.episodes) === JSON.stringify(P.stage1.jobs.find((x) => x.pair === j.pair).episodes)));
ok('plans deterministic', JSON.stringify(E.makePlans()) === JSON.stringify(P));
ok('arm env differs only by flags', JSON.stringify(E.ARM_ENV) === JSON.stringify({ H: {}, F1: { EAT_FEASIBLE: 'on' }, F2: { EAT_FEASIBLE: 'on', EXPLORE_ROLES: 'gather' } }));

// synthetic stage: 4 pairs, H 50 % own, F1 80 % own; deaths configurable
function synth(dir, plan, { fOwn = 0.8, hOwn = 0.5, fDeaths = 0, hDeaths = 0, onlyJobs = null } = {}) {
  const t00 = Date.parse('2026-11-30T12:00:00Z'); let jn = 0;
  for (const j of plan.jobs) {
    if (onlyJobs && !onlyJobs.includes(j.id)) continue;
    const d = path.join(dir, j.id); fs.mkdirSync(d, { recursive: true });
    const own = j.arm === 'H' ? hOwn : fOwn; const deaths = j.arm === 'H' ? hDeaths : fDeaths;
    const ticks = []; const dl = []; const results = []; let base = t00 + jn * 3600000; jn += 1;
    j.episodes.forEach((e, ei) => {
      const ps = base + ei * 400000; const pe = ps + 360000;
      for (let k = 0; k < 200; k++) {
        const isOwn = k < own * 200; const ts = new Date(ps + 1000 + k * 1700).toISOString();
        ticks.push({ ts, pos: { x: k * 0.3, y: 64, z: ei }, food: 15, aff: { liquid: { inWater: false }, lava: null }, action: isOwn ? { type: 'dig', layer: 'gather', learned: 'gather', shadow: { gather: { pick: 'dig ahead' } } } : { type: 'explore', layer: 'wander' }, result: { ok: true } });
      }
      if (ei === 0) for (let q = 0; q < deaths; q++) dl.push({ ts: new Date(ps + 5000 + q * 1000).toISOString() });
      results.push({ id: e.id, kind: e.kind, playStart: new Date(ps).toISOString(), playEnd: new Date(pe).toISOString(), food0: 11, food1: 12, inv0: { bread: 6, dirt: 16 }, inv1: { bread: 4, dirt: 18, oak_log: 3 }, errors: [] });
    });
    fs.writeFileSync(path.join(d, 'ticks-2026-11-30.jsonl'), ticks.map((t) => JSON.stringify(t)).join('\n') + '\n');
    fs.writeFileSync(path.join(d, 'deaths-2026-11-30.jsonl'), dl.map((t) => JSON.stringify(t)).join('\n') + (dl.length ? '\n' : ''));
    const h = { patches: { gathera: 'v5+a0', survivala: 'a0', makea: 'a0' } };
    fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: j.id, pair: j.pair, arm: j.arm, errors: [], restarts: 0, serviceStart: h, serviceEnd: h, results }));
  }
}
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), `eft-${n}-`));
const allDone = (plan) => ({ done: Object.fromEntries(plan.jobs.map((j) => [j.id, {}])) });

let d = tmp('pass'); synth(d, P.stage1);
let v = S.scoreStage1(d, P.stage1, allDone(P.stage1));
ok('synthetic F1 80 % vs H 50 %: PASS', v.verdict === 'PASS', v.summary);
ok('own shares measured exactly', Math.abs(v.cand.ownPooled - 0.8) < 1e-9 && Math.abs(v.H.ownPooled - 0.5) < 1e-9, [v.cand.ownPooled, v.H.ownPooled]);
ok('gain counted as increases only (dirt +2, log +3 = 5 per episode)', v.cand.gain === 16 * 5, v.cand.gain);
ok('stage 2 not allowed when F1 > 0.70', v.stage2Allowed === false);

d = tmp('auth'); synth(d, P.stage1, { fOwn: 0.7 });
v = S.scoreStage1(d, P.stage1, allDone(P.stage1));
ok('exactly 70 % is NOT > 70 %: FAIL, stage 2 allowed', v.verdict === 'FAIL' && v.auth.pooled === false && v.stage2Allowed === true, v.summary);

d = tmp('deaths'); synth(d, P.stage1, { fDeaths: 2 });
v = S.scoreStage1(d, P.stage1, allDone(P.stage1));
ok('more candidate deaths in day starts: SAFETY fails', v.verdict === 'FAIL' && v.safety.deathsByStart === false, v.safety);
const st = { done: { 'p1-H': {}, 'p1-F1': {}, 'p2-F1': {}, 'p2-H': {} } };
d = tmp('harm'); synth(d, P.stage1, { fDeaths: 3, onlyJobs: ['p1-H', 'p1-F1', 'p2-F1', 'p2-H'] });
ok('harm stop at excess >= 5 over completed pairs (6 vs 0)', /excess/.test(S.harmStop(d, P.stage1, st) || ''), S.harmStop(d, P.stage1, st));
d = tmp('noharm'); synth(d, P.stage1, { fDeaths: 2, onlyJobs: ['p1-H', 'p1-F1', 'p2-F1', 'p2-H'] });
ok('no harm stop at excess 4', S.harmStop(d, P.stage1, st) === null);
ok('incomplete pair ignored by harm stop', S.harmStop(d, P.stage1, { done: { 'p1-F1': {} } }) === null);

d = tmp('missing'); synth(d, P.stage1, { onlyJobs: P.stage1.jobs.slice(0, 6).map((j) => j.id) });
v = S.scoreStage1(d, P.stage1, { done: {}, stopped: 'operational: x' });
ok('missing jobs: INCONCLUSIVE, never PASS', v.verdict === 'INCONCLUSIVE', v.summary);

// stage 2 against stage-1 H
const d1 = tmp('s1'); synth(d1, P.stage1, { fOwn: 0.65 }); const d2 = tmp('s2'); synth(d2, P.stage2, { fOwn: 0.75 });
v = S.scoreStage2(d2, P.stage2, allDone(P.stage2), d1, P.stage1);
ok('stage 2: F2 75 % vs stage-1 H: PASS', v.verdict === 'PASS' && Math.abs(v.cand.ownPooled - 0.75) < 1e-9, v.summary);

console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
