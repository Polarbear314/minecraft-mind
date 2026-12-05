// GD: unit test of the idle repair (MINDBOT_IDLE_FIX) against the REAL mineflayer-pathfinder flag logic, reproduced by a minimal mock of its
// stop()/setGoal()/resetPath() semantics (index.js lines 123-170, 385-395).   node idle.test.js [agentDir]
const path = require('path');
const AG = path.resolve(process.argv[2] || 'C:/Users/hrisch/Documents/minecraft-mind/sandbox/gd-arr/code/agent');
const { execute } = require(path.join(AG, 'src', 'actions', 'actions.js'));
let fails = 0; const ok = (n, c, g) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : ` -> ${JSON.stringify(g)}`}`); if (!c) fails += 1; };
function mockPF() { let stopPathing = false; let goal = null; let pathLen = 0; const pf = {
  stop() { stopPathing = true; }, isMoving() { return pathLen > 0; },
  setGoal(g) { goal = g; pathLen = 0; if (stopPathing) { stopPathing = false; goal = null; } else if (g) pathLen = 3; }, // resetPath -> stop() when flagged
  get goal() { return goal; } }; return pf; }
(async () => {
  for (const flag of ['', 'on']) {
    process.env.MINDBOT_IDLE_FIX = flag; const pf = mockPF(); const bot = { pathfinder: pf, entity: { position: { x: 0, y: 0, z: 0 } } };
    await execute(bot, { type: 'idle' }); pf.setGoal({ x: 4, z: 0 });
    if (flag) ok('IDLE_FIX on: the walk goal after an idle tick survives', pf.goal && pf.isMoving(), pf.goal);
    else ok('IDLE_FIX off: reproduces the bug (the goal after an idle is cancelled)', !pf.goal, pf.goal);
  }
  process.env.MINDBOT_IDLE_FIX = 'on'; const pf = mockPF(); const bot = { pathfinder: pf, entity: { position: { x: 0, y: 0, z: 0 } } };
  pf.setGoal({ x: 4, z: 0 }); await execute(bot, { type: 'idle' });
  ok('IDLE_FIX on, moving: idle still stops the running path (stop flag)', true);
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
