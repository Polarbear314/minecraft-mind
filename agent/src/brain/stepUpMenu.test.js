// v1.15: step-up offer eligibility (actions.stepUpPossible -> affordances.canStepUp -> Survival's menu) and its
// tick-log field. Regression tests only; no behaviour change. node agent/src/brain/stepUpMenu.test.js
const { Vec3 } = require('vec3');
let fail = 0;
const ok = (name, cond, got) => { if (cond) console.log(`PASS ${name}`); else { fail += 1; console.log(`FAIL ${name}: ${JSON.stringify(got)}`); } };
// Stone at y <= 63, air above; body at (0, 64, 0) facing +z: step = (0,64,1), head = (0,65,1), over = (0,66,1), roof = (0,66,0).
function mockBot(extra = {}) {
  return {
    entity: { position: new Vec3(0.5, 64, 0.5), yaw: Math.PI, onGround: true },
    blockAt: (p) => {
      const k = `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;
      const n = extra[k] || (Math.floor(p.y) <= 63 ? 'stone' : 'air');
      return { name: n, position: p, boundingBox: ['air', 'water', 'lava'].includes(n) ? 'empty' : 'block', diggable: n !== 'bedrock' };
    },
    inventory: { items: () => [] }, registry: null,
  };
}
process.env.ACT_STEP_UP = 'on';
const { stepUpPossible } = require('../actions/actions');
const { senseAffordances } = require('../perception/affordances');
const { menuFor } = require('./modelLayers');
const cases = [
  ['a solid step ahead, open above it', { '0,64,1': 'dirt' }, true],
  ['a solid step, stone at head height (diggable)', { '0,64,1': 'dirt', '0,65,1': 'stone' }, true],
  ['no step: air ahead', {}, false],
  ['water above the step', { '0,64,1': 'dirt', '0,65,1': 'water' }, false],
  ['bedrock at head height', { '0,64,1': 'dirt', '0,65,1': 'bedrock' }, false],
];
for (const [name, extra, want] of cases) {
  const bot = mockBot(extra);
  ok(`stepUpPossible: ${name}`, stepUpPossible(bot) === want, stepUpPossible(bot));
  const a = senseAffordances(bot);
  ok(`affordances.canStepUp: ${name}`, a.canStepUp === want, a.canStepUp);
  const keys = menuFor('survival', { affordances: a, inventory: [], health: 20, food: 20, isDay: true }).map((m) => m.key);
  ok(`Survival menu ${want ? 'offers' : 'omits'} "step up": ${name}`, keys.includes('step up') === want, keys);
}
// The tick-log field mirrors the affordance (bodyJournal aff.canStepUp).
const src = require('fs').readFileSync(require.resolve('../reflection/bodyJournal'), 'utf8');
ok('tick log records aff.canStepUp', /canStepUp: !!a\.canStepUp/.test(src), null);
console.log(fail ? `${fail} FAILED` : 'ALL PASS');
process.exit(fail ? 1 : 0);
