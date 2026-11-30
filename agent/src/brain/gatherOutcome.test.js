// Gather own-consequence attribution fixtures (analysis/plan-v1/gather-own-consequence/PREFLIGHT.md).
// A fake mineflayer bot (EventEmitter) replays the event sequences the real client sees. Written BEFORE gatherOutcome.js (RED).
const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('events');
const { createGatherOutcome } = require('./gatherOutcome');

const V = (x, y, z) => ({ x, y, z, distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); }, floored() { return V(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z)); } });
function fakeBot() {
  const b = new EventEmitter();
  b.entity = { id: 1, position: V(0.5, 64, 0.5) };
  b.inv = {};
  b.inventory = { items: () => Object.entries(b.inv).map(([name, count]) => ({ name, count })) };
  b.targetDigBlock = null;
  return b;
}
function harness() {
  let t = 1000; const out = []; const bot = fakeBot();
  const go = createGatherOutcome({ bot, now: () => t, write: (r) => out.push(r), timeoutMs: 20000, episode: () => 'ep1' });
  return { bot, go, out, adv: (ms) => { t += ms; go.poll(); }, at: () => t };
}
const gatherDig = (pos, name, extra = {}) => ({ type: 'dig', target: { name, position: V(pos[0], pos[1], pos[2]), distance: 2 }, layer: 'gather', learned: 'gather', shadow: { gather: { pick: 'dig log', p: 0.8, q: 'q1' } }, result: { ok: true, did: `breaking the ${name}` }, ...extra });
const block = (pos, name) => ({ name, position: V(pos[0], pos[1], pos[2]) });
const itemEnt = (id, pos, name, count = 1) => ({ id, name: 'item', position: V(pos[0], pos[1], pos[2]), getDroppedItem: () => ({ name, count }) });

test('success: own break -> server air -> own drop -> own pickup = acquired with the drop the server spawned', () => {
  const { bot, go, out, adv } = harness();
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log') });
  adv(2000); bot.emit('diggingCompleted', block([2, 64, 0], 'oak_log'));
  bot.emit('blockUpdate', block([2, 64, 0], 'oak_log'), block([2, 64, 0], 'air'));
  bot.emit('entitySpawn', itemEnt(77, [2.5, 64.2, 0.5], 'oak_log'));
  adv(500); bot.inv.oak_log = 1; bot.emit('playerCollect', bot.entity, { id: 77 });
  go.noteTick({ action: { type: 'idle', layer: 'wander' } });
  adv(21000);
  assert.strictEqual(out.length, 1); const r = out[0];
  assert.strictEqual(r.status, 'acquired'); assert.strictEqual(r.prov, 'model'); assert.ok(r.id && r.episode === 'ep1');
  assert.deepStrictEqual(r.acquired, [{ name: 'oak_log', count: 1, layer: 'gather' }]); assert.ok(r.serverBreakAt != null && r.dropAt != null && r.pickupAt != null);
  assert.strictEqual(r.invDelta.oak_log, 1);
});

test('no drop: stone broken by hand, the server spawns no item = broken_no_drop, not a success (the old "breaking" text said ok)', () => {
  const { bot, go, out, adv } = harness();
  go.noteTick({ action: gatherDig([1, 63, 0], 'stone', { result: { ok: true, did: 'breaking the stone' } }) });
  adv(7500); bot.emit('diggingCompleted', block([1, 63, 0], 'stone')); bot.emit('blockUpdate', block([1, 63, 0], 'stone'), block([1, 63, 0], 'air'));
  adv(21000);
  assert.strictEqual(out[0].status, 'broken_no_drop'); assert.deepStrictEqual(out[0].acquired, []);
});

test('unbreakable / invalid target: the body refuses = failed, no break', () => {
  const { go, out, adv } = harness();
  go.noteTick({ action: gatherDig([1, 64, 0], 'bedrock', { result: { ok: false, reason: 'the bedrock would not break' } }) });
  adv(21000);
  assert.strictEqual(out[0].status, 'failed'); assert.match(out[0].reason, /would not break/);
});

test('unreachable target: walking only, never dug before timeout = timeout_no_break', () => {
  const { go, out, adv } = harness();
  go.noteTick({ action: gatherDig([9, 70, 0], 'oak_log', { result: { ok: true, did: 'walking to it' } }) });
  for (let i = 0; i < 20; i++) { adv(1000); go.noteTick({ action: gatherDig([9, 70, 0], 'oak_log', { result: { ok: true, did: 'walking to it' } }) }); }
  adv(1000);
  assert.strictEqual(out.length, 1); assert.strictEqual(out[0].status, 'timeout_no_break'); assert.ok(out[0].ticks >= 20);
});

test('preemption: another layer wins before the break = preempted (the dig aborts)', () => {
  const { bot, go, out, adv } = harness();
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log') }); adv(1000);
  go.noteTick({ action: { type: 'flee', layer: 'survive' } }); bot.emit('diggingAborted', block([2, 64, 0], 'oak_log'));
  adv(21000);
  assert.strictEqual(out[0].status, 'preempted'); assert.strictEqual(out[0].preemptedBy, 'survive');
});

test('another actor picks up the own drop = drop_taken_by_other, not owned', () => {
  const { bot, go, out, adv } = harness();
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log') }); adv(2000);
  bot.emit('blockUpdate', block([2, 64, 0], 'oak_log'), block([2, 64, 0], 'air')); bot.emit('entitySpawn', itemEnt(78, [2.5, 64.2, 0.5], 'oak_log'));
  bot.emit('playerCollect', { id: 99 }, { id: 78 }); adv(21000);
  assert.strictEqual(out[0].status, 'drop_taken_by_other'); assert.deepStrictEqual(out[0].acquired, []);
});

test('competing pickup: the body collects an item NOT from its own break = counted as other pickup, not owned', () => {
  const { bot, go, out, adv } = harness();
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log') }); adv(500);
  bot.emit('entitySpawn', itemEnt(80, [0.5, 64, 3.5], 'rotten_flesh')); bot.emit('playerCollect', bot.entity, { id: 80 }); adv(21000);
  const r = out[0]; assert.notStrictEqual(r.status, 'acquired'); assert.deepStrictEqual(r.acquired, []); assert.strictEqual(r.otherPickups.length, 1);
});

test('overlapping attempts: two breaks near one drop = ambiguous, attributed to neither', () => {
  const { bot, go, out, adv } = harness();
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log') }); adv(300);
  bot.emit('blockUpdate', block([2, 64, 0], 'oak_log'), block([2, 64, 0], 'air'));
  go.noteTick({ action: gatherDig([2, 65, 0], 'oak_log', { shadow: { gather: { pick: 'dig log', p: 0.7, q: 'q2' } } }) }); adv(300);
  bot.emit('blockUpdate', block([2, 65, 0], 'oak_log'), block([2, 65, 0], 'air'));
  bot.emit('entitySpawn', itemEnt(81, [2.5, 64.6, 0.5], 'oak_log')); bot.emit('playerCollect', bot.entity, { id: 81 }); adv(21000);
  assert.strictEqual(out.length, 2); for (const r of out) { assert.notStrictEqual(r.status, 'acquired'); assert.ok(r.ambiguousDrops >= 1); }
});

test('server/client mismatch: client says digging completed but the server never sends air = no break (client claim kept separately)', () => {
  const { bot, go, out, adv } = harness();
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log') }); adv(2000); bot.emit('diggingCompleted', block([2, 64, 0], 'oak_log')); adv(21000);
  assert.strictEqual(out[0].status, 'client_only_break'); assert.ok(out[0].clientDoneAt != null); assert.strictEqual(out[0].serverBreakAt, null);
});

test('pickup act: the targeted item collected by the body = acquired; collected by another = taken_by_other', () => {
  const { bot, go, out, adv } = harness();
  bot.entities = { 90: itemEnt(90, [3.5, 64, 0.5], 'wheat_seeds'), 91: itemEnt(91, [0.5, 64, 4.5], 'stick') };
  go.noteTick({ action: { type: 'pickup', target: { name: 'wheat_seeds', position: V(3.5, 64, 0.5) }, layer: 'gather', learned: 'gather', shadow: { gather: { pick: 'pickup', p: 0.9, q: 'q3' } } } });
  adv(1000); bot.inv.wheat_seeds = 1; bot.emit('playerCollect', bot.entity, { id: 90 }); adv(21000);
  assert.strictEqual(out[0].status, 'acquired'); assert.deepStrictEqual(out[0].acquired, [{ name: 'wheat_seeds', count: 1, layer: 'gather' }]);
  go.noteTick({ action: { type: 'pickup', target: { name: 'stick', position: V(0.5, 64, 4.5) }, layer: 'gather', learned: 'gather', shadow: { gather: { pick: 'pickup', p: 0.9, q: 'q4' } } } });
  adv(500); bot.emit('playerCollect', { id: 55 }, { id: 91 }); adv(21000);
  assert.strictEqual(out[1].status, 'taken_by_other');
});

test('provenance: explored second choice and hand-written gather are recorded as such, never as model preference', () => {
  const { go, out, adv } = harness();
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log', { shadow: { gather: { pick: 'dig log', p: 0.3, q: 'q5', explored: true } } }) }); adv(21000);
  go.noteTick({ action: gatherDig([3, 64, 0], 'oak_log', { learned: undefined, shadow: undefined }) }); adv(21000);
  assert.strictEqual(out[0].prov, 'explored'); assert.strictEqual(out[1].prov, 'hand');
});

test('non-gather ticks open no attempt; continuation of the same dig is one attempt', () => {
  const { go, out, adv } = harness();
  go.noteTick({ action: { type: 'idle', layer: 'wander' } });
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log') }); adv(1000);
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log', { result: { ok: true, did: 'still breaking the oak log' } }) }); adv(21000);
  assert.strictEqual(out.length, 1); assert.strictEqual(out[0].ticks, 2);
});

test('server-validation regression (dirt_ahead): a failed first tick then a successful dig of the same body-relative cell = acquired', () => {
  let t = 1000; const out = []; const bot = fakeBot(); bot.blockAt = () => ({ name: 'dirt' });
  const go = createGatherOutcome({ bot, now: () => t, write: (r) => out.push(r), timeoutMs: 20000, episode: () => 'ep1', resolveAt: () => V(0, 64, -1) });
  const dig = (r) => ({ type: 'dig', at: 'ahead', layer: 'gather', learned: 'gather', shadow: { gather: { pick: 'dig ahead', p: 0.8, q: 'q' } }, result: r });
  go.noteTick({ action: dig({ ok: false, reason: 'there was only air ahead' }) }); t += 1500;
  go.noteTick({ action: dig({ ok: true, did: 'breaking the dirt ahead' }) }); t += 800;
  bot.emit('blockUpdate', block([0, 64, -1], 'dirt'), block([0, 64, -1], 'air')); bot.emit('entitySpawn', itemEnt(5, [0.5, 64.2, -0.5], 'dirt'));
  bot.inv.dirt = 1; bot.emit('playerCollect', bot.entity, { id: 5 }); t += 21000; go.poll();
  assert.strictEqual(out.length, 1); assert.strictEqual(out[0].status, 'acquired'); assert.strictEqual(out[0].reason, null);
});

test('server-validation regression (server_refuses): client-predicted air reverted by the server = client_only_break, never a break', () => {
  const { bot, go, out, adv } = harness();
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log') }); adv(2000);
  bot.emit('diggingCompleted', block([2, 64, 0], 'oak_log')); bot.emit('blockUpdate', block([2, 64, 0], 'oak_log'), block([2, 64, 0], 'air'));
  adv(100); bot.emit('blockUpdate', block([2, 64, 0], 'air'), block([2, 64, 0], 'oak_log')); adv(21000);
  assert.strictEqual(out[0].status, 'client_only_break'); assert.strictEqual(out[0].serverBreakAt, null); assert.strictEqual(out[0].reverts, 1);
});

test('server check (sandbox RCON): client air with NO revert packet but the server says the block is still there = client_only_break', async () => {
  let t = 1000; const out = []; const bot = fakeBot(); let asked = 0;
  const go = createGatherOutcome({ bot, now: () => t, write: (r) => out.push(r), timeoutMs: 20000, episode: () => 'ep', serverCheck: async () => { asked += 1; return false; } });
  go.noteTick({ action: gatherDig([2, 64, 0], 'oak_log') }); t += 2000;
  bot.emit('blockUpdate', block([2, 64, 0], 'oak_log'), block([2, 64, 0], 'air')); t += 1600; go.poll(); await new Promise((r) => setImmediate(r));
  t += 21000; go.poll();
  assert.strictEqual(asked, 1); assert.strictEqual(out[0].status, 'client_only_break'); assert.strictEqual(out[0].serverRefused, true);
});

test('server check confirms a no-drop break (stone by hand) = broken_no_drop confirmedBy server', async () => {
  let t = 1000; const out = []; const bot = fakeBot();
  const go = createGatherOutcome({ bot, now: () => t, write: (r) => out.push(r), timeoutMs: 20000, episode: () => 'ep', serverCheck: async () => true });
  go.noteTick({ action: gatherDig([1, 63, 0], 'stone') }); t += 7500;
  bot.emit('blockUpdate', block([1, 63, 0], 'stone'), block([1, 63, 0], 'air')); t += 1600; go.poll(); await new Promise((r) => setImmediate(r));
  t += 21000; go.poll();
  assert.strictEqual(out[0].status, 'broken_no_drop'); assert.strictEqual(out[0].confirmedBy, 'server');
});
