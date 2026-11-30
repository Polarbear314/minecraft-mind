// Gather own-consequence attribution (SANDBOX ONLY, GATHER_OUTCOME=on; analysis/plan-v1/gather-own-consequence/PREFLIGHT.md).
// OBSERVES only: it never proposes, vetoes or changes an act. One record per Gather-won attempt:
//   start (tick won by layer 'gather', with provenance model / explored / hand), the body's own result text,
//   server-confirmed break (a server block-change packet to air at the target), the item entity the server spawned there
//   (its identity read from the entity itself, no guessed block->drop mapping), and who collected it (playerCollect).
//   Ends at timeoutMs after start. Ambiguity (two own breaks near one drop) is attributed to neither attempt.
const DROP_R = 1.6; const DROP_WIN = 4000; const PICK_R = 0.75; const SETTLE = 1500; // a client-side air must survive SETTLE ms with no server revert
// (server validation 11-30: mineflayer predicts the break locally; in adventure mode the server refused and the block came back)

function keyOf(p) { return p ? `${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}` : null; }
function center(p) { return { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5, z: Math.floor(p.z) + 0.5 }; }
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const isAir = (b) => !b || /^(air|cave_air|void_air)$/.test(b.name);

function defaultResolveAt() { try { return require('../actions/bodyFrame').resolve; } catch (_) { return null; } }

function createGatherOutcome({ bot, write, now = () => Date.now(), timeoutMs = 20000, resolveAt = defaultResolveAt(), serverCheck = null, episode = () => { const f = process.env.GOC_EPISODE_FILE; if (f) { try { return require('fs').readFileSync(f, 'utf8').trim() || null; } catch (_) { return null; } } return process.env.GOC_EPISODE || null; } } = {}) {
  let seq = 0; const open = []; let current = null; let lastLayer = null; // the layer holding the body on the latest tick
  const inv = () => { const m = {}; try { for (const i of bot.inventory.items()) m[i.name] = (m[i.name] || 0) + (i.count || 1); } catch (_) { /* none */ } return m; };
  const drops = new Map(); // entity id -> { attempts: [ids], name, count, at }

  function provOf(action) {
    const sh = action.shadow && action.shadow.gather;
    if (action.learned === 'gather' && sh) return sh.explored ? 'explored' : 'model';
    return 'hand';
  }
  function targetOf(action) {
    if (action.type === 'dig' && action.target && action.target.position) return { pos: action.target.position, name: action.target.name || null, how: 'target' };
    if (action.type === 'dig' && action.at) {
      // the body-relative cell as the body resolves it (bodyFrame.resolve), else the block mineflayer is digging
      let pos = action.cell && Number.isFinite(action.cell.x) ? { ...action.cell } : null; if (!pos) { try { pos = resolveAt ? resolveAt(bot, action.at) : null; } catch (_) { pos = null; } } // a held dig carries its fixed cell (loop rethink A1)
      const b = bot.targetDigBlock; if (!pos && b) pos = b.position;
      let name = null; try { const bl = pos && bot.blockAt ? bot.blockAt(pos) : null; name = bl ? bl.name : (b ? b.name : null); } catch (_) { /* */ }
      return { pos, name, how: `at:${action.at}` };
    }
    if (action.type === 'pickup' && action.target && action.target.position) {
      let ent = null; for (const e of Object.values(bot.entities || {})) if (e && e.name === 'item' && e.position && dist(e.position, action.target.position) <= PICK_R) { ent = e; break; }
      return { pos: action.target.position, name: action.target.name || null, how: 'pickup', entityId: ent ? ent.id : null };
    }
    return { pos: null, name: null, how: action.type };
  }
  function sameAttempt(a, action, tgt) {
    if (a.type !== action.type) return false;
    if (a.type === 'pickup') return a.target.entityId != null ? a.target.entityId === tgt.entityId : keyOf(a.target.pos) === keyOf(tgt.pos);
    if (a.at && action.at) return a.at === action.at && (tgt.pos == null || a.target.pos == null || keyOf(tgt.pos) === keyOf(a.target.pos));
    return keyOf(a.target.pos) != null && keyOf(a.target.pos) === keyOf(tgt.pos);
  }

  function noteTick({ action }) {
    if (!action) return;
    const t = now(); lastLayer = action.layer || action.type || null;
    if (action.layer !== 'gather') {
      for (const a of open) if (!a.ended && a.serverBreakAt == null && a.status == null && a === current) { a.preemptedBy = action.layer || action.type; a.preemptedAt = t; }
      current = null; poll(); return;
    }
    const tgt = targetOf(action);
    if (current && !current.ended && sameAttempt(current, action, tgt)) {
      current.ticks += 1; if (!current.target.pos && tgt.pos) current.target = { ...current.target, ...tgt };
      const r = action.result; if (r && current.serverBreakAt == null) current.failedReason = r.ok === false ? r.reason : null; // the latest tick's own result
      if (r) current.results.push(String(r.did || r.reason || '').slice(0, 60));
      poll(); return;
    }
    if (current && current.serverBreakAt == null && !current.preemptedBy) { current.preemptedBy = 'gather-other'; current.preemptedAt = t; }
    const sh = (action.shadow && action.shadow.gather) || {};
    const a = { id: `ga-${process.pid}-${++seq}`, episode: episode(), t0: t, type: action.type, at: action.at || null, key: sh.pick || null, p: sh.p != null ? sh.p : null, q: sh.q || null,
      prov: provOf(action), target: tgt, ticks: 1, results: action.result ? [String(action.result.did || action.result.reason || '').slice(0, 60)] : [],
      failedReason: action.result && action.result.ok === false ? action.result.reason : null, inv0: inv(), clientDoneAt: null, abortedAt: null, serverBreakAt: null, breakCandAt: null, reverts: 0, confirmedBy: null, brokenName: null,
      drops: [], ambiguousDrops: 0, acquired: [], takenByOther: [], otherPickups: [], preemptedBy: null, preemptedAt: null, ended: false };
    open.push(a); current = a; poll();
  }

  const at = (pos) => open.filter((a) => !a.ended && a.target.pos && keyOf(a.target.pos) === keyOf(pos));
  function onDone(block) { for (const a of at(block.position)) if (a.clientDoneAt == null) a.clientDoneAt = now(); }
  function onAbort(block) { for (const a of at(block.position)) if (a.abortedAt == null && a.serverBreakAt == null) a.abortedAt = now(); }
  function onBlock(oldB, newB) {
    if (!newB || !newB.position) return;
    if (!isAir(newB)) { for (const a of at(newB.position)) if (a.serverBreakAt == null && a.breakCandAt != null) { a.reverts = (a.reverts || 0) + 1; a.breakCandAt = null; } return; }
    if (oldB && isAir(oldB)) return;
    for (const a of at(newB.position)) if (a.serverBreakAt == null && a.breakCandAt == null) { a.breakCandAt = now(); a.brokenName = oldB ? oldB.name : a.target.name; }
  }
  function confirm(a, t) { if (a.serverBreakAt == null && a.breakCandAt != null) { a.serverBreakAt = a.breakCandAt; a.confirmedBy = a.confirmedBy || 'settle'; } }
  // serverCheck(pos) -> Promise<true air | false not air | null unknown>: the SERVER's own block state (sandbox: RCON 'execute if block').
  // Server validation 11-30: when the server refuses a break the client may stay desynced (air) with no revert packet, so the client
  // view alone cannot confirm a no-drop break.
  function check(a) {
    a.checking = true; const cand = a.breakCandAt;
    Promise.resolve().then(() => serverCheck(a.target.pos)).then((air) => {
      a.checking = false; if (a.serverBreakAt != null || a.breakCandAt !== cand) return;
      if (air === true) { a.serverBreakAt = cand; a.confirmedBy = 'server'; } else if (air === false) { a.reverts = (a.reverts || 0) + 1; a.serverRefused = true; a.breakCandAt = null; } else { a.unverified = true; confirm(a); }
    }).catch(() => { a.checking = false; a.unverified = true; confirm(a); });
  }
  function onSpawn(e) {
    if (!e || e.name !== 'item' || !e.position) return; const t = now();
    const bt = (a) => (a.serverBreakAt != null ? a.serverBreakAt : a.breakCandAt);
    const near = open.filter((a) => bt(a) != null && t - bt(a) <= DROP_WIN && a.target.pos && dist(center(a.target.pos), e.position) <= DROP_R);
    if (!near.length) return;
    for (const a of near) if (a.serverBreakAt == null) { a.confirmedBy = 'drop'; confirm(a, t); } // an item entity exists only on the server's word
    let it = null; try { it = typeof e.getDroppedItem === 'function' ? e.getDroppedItem() : null; } catch (_) { /* metadata later */ }
    const d = { id: e.id, name: it ? it.name : null, count: it ? it.count : null, at: t, attempts: near.map((a) => a.id), entity: e };
    drops.set(e.id, d);
    if (near.length > 1) { for (const a of near) a.ambiguousDrops += 1; return; }
    near[0].drops.push(d.id); if (near[0].dropAt == null) near[0].dropAt = t;
  }
  function onCollect(collector, collected) {
    if (!collected) return; const t = now(); const mine = collector && bot.entity && collector.id === bot.entity.id;
    const d = drops.get(collected.id);
    if (d && d.attempts.length === 1) {
      const a = open.find((x) => x.id === d.attempts[0]);
      if (a && !a.ended) {
        if ((d.name == null) && d.entity) { try { const it = d.entity.getDroppedItem(); if (it) { d.name = it.name; d.count = it.count; } } catch (_) { /* unknown */ } }
        if (mine) { a.acquired.push({ name: d.name, count: d.count, layer: lastLayer }); if (a.pickupAt == null) a.pickupAt = t; } else a.takenByOther.push({ name: d.name, by: collector && collector.id });
        return;
      }
    }
    // pickup attempts: the targeted entity
    for (const a of open) if (!a.ended && a.type === 'pickup' && a.target.entityId != null && a.target.entityId === collected.id) {
      if (mine) { const e = (bot.entities || {})[collected.id] || collected; let it = null; try { it = e.getDroppedItem && e.getDroppedItem(); } catch (_) { /* */ } a.acquired.push({ name: it ? it.name : a.target.name, count: it ? it.count : null, layer: lastLayer }); a.pickupAt = t; } else a.takenByOther.push({ name: a.target.name, by: collector && collector.id });
      return;
    }
    if (mine) { let it = null; try { const e = (bot.entities || {})[collected.id] || collected; it = e.getDroppedItem && e.getDroppedItem(); } catch (_) { /* */ }
      for (const a of open) if (!a.ended) a.otherPickups.push({ name: it ? it.name : null, at: t, ambiguous: !!(d && d.attempts.length > 1) }); }
  }
  bot.on('diggingCompleted', onDone); bot.on('diggingAborted', onAbort); bot.on('blockUpdate', onBlock); bot.on('entitySpawn', onSpawn); bot.on('playerCollect', onCollect);

  function statusOf(a) {
    if (a.acquired.length) return 'acquired';
    if (a.type === 'pickup') return a.takenByOther.length ? 'taken_by_other' : a.failedReason ? 'failed' : a.preemptedBy ? 'preempted' : 'pickup_not_collected';
    if (a.serverBreakAt != null) {
      if (a.takenByOther.length) return 'drop_taken_by_other';
      if (a.ambiguousDrops) return 'ambiguous_drop';
      if (a.drops.length) return 'drop_not_collected';
      return 'broken_no_drop';
    }
    if (a.failedReason) return 'failed';
    if (a.clientDoneAt != null || a.reverts) return 'client_only_break';
    if (a.preemptedBy) return 'preempted';
    if (a.abortedAt != null) return 'aborted';
    return 'timeout_no_break';
  }
  function finish(a) {
    a.ended = true; const inv1 = inv(); const delta = {};
    for (const n of new Set([...Object.keys(a.inv0), ...Object.keys(inv1)])) { const d = (inv1[n] || 0) - (a.inv0[n] || 0); if (d) delta[n] = d; }
    const rel = (x) => (x == null ? null : x - a.t0);
    const rec = { id: a.id, episode: a.episode, t0: new Date(a.t0).toISOString(), type: a.type, at: a.at, key: a.key, p: a.p, q: a.q, prov: a.prov,
      target: { pos: a.target.pos ? [a.target.pos.x, a.target.pos.y, a.target.pos.z] : null, name: a.target.name, how: a.target.how, entityId: a.target.entityId ?? null },
      ticks: a.ticks, results: a.results.slice(0, 6), reason: a.failedReason, status: statusOf(a), brokenName: a.brokenName,
      clientDoneAt: rel(a.clientDoneAt), reverts: a.reverts || 0, confirmedBy: a.confirmedBy || null, serverRefused: !!a.serverRefused, unverified: !!a.unverified, abortedAt: rel(a.abortedAt), serverBreakAt: rel(a.serverBreakAt), dropAt: rel(a.dropAt), pickupAt: rel(a.pickupAt),
      drops: a.drops.map((id) => { const d = drops.get(id); return { name: d.name, count: d.count }; }), ambiguousDrops: a.ambiguousDrops, acquired: a.acquired, takenByOther: a.takenByOther,
      otherPickups: a.otherPickups.map((o) => ({ name: o.name, at: o.at - a.t0, ambiguous: o.ambiguous })), preemptedBy: a.preemptedBy, preemptedAt: rel(a.preemptedAt), invDelta: delta, timeoutMs };
    try { write(rec); } catch (_) { /* logging never breaks the body */ }
  }
  function poll() { const t = now(); for (const a of open) if (!a.ended && a.breakCandAt != null && a.serverBreakAt == null && !a.checking && t - a.breakCandAt >= SETTLE) { if (serverCheck) check(a); else confirm(a, t); }
    for (const a of open) if (!a.ended && !a.checking && t - a.t0 >= timeoutMs) finish(a); for (let i = open.length - 1; i >= 0; i--) if (open[i].ended) open.splice(i, 1); if (current && current.ended) current = null; }
  return { noteTick, poll, openCount: () => open.length };
}
module.exports = { createGatherOutcome };
