// The body's journal: what actually happened, tick by tick, and how each night
// went. Two jobs (design-learning-from-the-readings.md, Phase 1):
//
// 1. PERFORMANCE TRACE (Lucken): one JSON line per tick in logs/ticks-*.jsonl
//    — where the body was, what it sensed around it, what it did, who chose
//    it (Claude, a held plan, or instinct), and whether the body managed it.
//    This is also the raw material for a learned threat model later (Buckner:
//    every tick is an example, not just the notable ones).
//
// 2. GRADED OUTCOMES (Newell & Simon's "clicks"): death is all-or-nothing and
//    teaches little. At every dawn the night is graded — survived or not, how
//    hurt, and how much of it was spent under cover vs. in the open — and
//    written as an Experience. That conjunction (night AND exposed vs. night
//    AND sheltered) is exactly what "The Night Hurts Whatever I Do" couldn't
//    see (Rumelhart's XOR lesson). Deaths become Experiences too.
const { appendJsonLine } = require('../decision/decisionLog');
const { logExperience } = require('../vault/experienceLog');

const r1 = (n) => (typeof n === 'number' ? Math.round(n * 10) / 10 : null);

function share(part, whole) {
  return whole > 0 ? part / whole : 0;
}

function howOften(fraction) {
  if (fraction >= 0.8) return 'nearly all of it';
  if (fraction >= 0.55) return 'most of it';
  if (fraction >= 0.3) return 'some of it';
  if (fraction > 0) return 'a little of it';
  return 'none of it';
}

function timesWord(n) {
  return n === 1 ? 'once' : n === 2 ? 'twice' : 'again and again';
}

/** Grade one night into { title, body, valenceBand, report }. */
function gradeNight(n, endedAt) {
  const coverShare = share(n.coveredTicks, n.ticks);
  const enclosedShare = share(n.enclosedTicks, n.ticks);
  const report = {
    started: n.startedAt.toISOString(),
    ended: endedAt.toISOString(),
    minutes: r1((endedAt - n.startedAt) / 60000),
    ticks: n.ticks,
    deaths: n.deaths,
    survived: n.deaths === 0,
    healthLost: r1(n.healthLost),
    hurtTicks: n.hurtTicks,
    shareUnderCover: r1(coverShare),
    shareEnclosed: r1(enclosedShare),
    shareHostileNear: r1(share(n.hostileNearTicks, n.ticks)),
  };
  const where = enclosedShare >= 0.55 ? ' Enclosed' : coverShare >= 0.55 ? ' Under Cover' : coverShare < 0.2 ? ' In The Open' : '';
  let title;
  let valenceBand;
  let hurt;
  if (n.deaths > 0) {
    title = `Died In The Night${where}`;
    valenceBand = 'negative';
    hurt = `I died ${timesWord(n.deaths)}.`;
  } else if (n.healthLost <= 0) {
    title = `Came Through The Night Unhurt${where}`;
    valenceBand = 'positive';
    hurt = 'Nothing hurt me.';
  } else {
    title = `Came Through The Night Hurt${where}`;
    valenceBand = n.healthLost >= 10 ? 'negative' : 'neutral';
    hurt = n.healthLost >= 10 ? 'I was badly hurt, but I lived to see the light.' : 'I was hurt a little, but I lived to see the light.';
  }
  const body = `The night came and went. I spent ${howOften(coverShare)} with something over my head ` +
    `and ${howOften(enclosedShare)} closed in on every side. ` +
    `${n.hostileNearTicks ? `Hostile things were near for ${howOften(share(n.hostileNearTicks, n.ticks))}. ` : ''}${hurt}`;
  return { title, body, valenceBand, report };
}

/**
 * createBodyJournal({ vaultPath, logDir }) -> { observe(...), noteDeath(now) }.
 * observe() is called once per tick by the loop (after acting); noteDeath()
 * by the bot's 'death' event. Neither ever throws into its caller.
 */
function createBodyJournal({ vaultPath, logDir = null, hostileRange = 10, onNight = null, recordSecs = 120, messageWaitMs = 3000 } = {}) {
  let night = null;
  let lastHealth = null;
  let lastLocated = [];
  // Plan v1.1 (docs/plan-v1.md): the last `recordSecs` of the body's own trace, so a death note says what
  // was actually happening, not only "everything went dark". Facts only: nothing here guesses a cause.
  const recent = [];
  let deathMessage = null; // the server's death line ("MindBot was slain by Zombie"), if it was heard

  function freshNight(now) {
    return {
      startedAt: now, ticks: 0, deaths: 0, healthLost: 0, hurtTicks: 0,
      coveredTicks: 0, enclosedTicks: 0, hostileNearTicks: 0,
    };
  }

  function observe({ observation: o, action, tookDamage, drives, now = new Date(), locatedIn = [] }) {
    lastLocated = locatedIn;
    const a = o.affordances || null;
    const hostiles = (o.nearbyEntities || []).filter((e) => e.hostile).slice(0, 5)
      .map((e) => ({ name: e.name, d: e.distance }));
    if (logDir) {
      appendJsonLine(logDir, 'ticks', {
        ts: now.toISOString(),
        pos: o.position ? { x: r1(o.position.x), y: r1(o.position.y), z: r1(o.position.z) } : null,
        health: r1(o.health),
        food: o.food,
        isDay: o.isDay,
        // For a learning cortex (design-plasticity-and-a-learning-cortex.md, B1):
        // the hour, the non-hostile company, and what is carried.
        tod: o.timeOfDay != null ? Math.round(o.timeOfDay) : null,
        near: (o.nearbyEntities || []).filter((e) => !e.hostile).slice(0, 4).map((e) => ({ name: e.name, d: e.distance, ...(e.isPlayer ? { isPlayer: true } : {}) })),
        crops: (o.nearbyCrops || []).slice(0, 4).map((c) => ({ name: c.name, ripe: c.ripe, d: c.distance })),
        foodCarried: (o.inventoryFood || []).reduce((n, i) => n + (i.count || 1), 0),
        items: (o.nearbyItems || []).slice(0, 4).map((i) => ({ name: i.name, d: i.distance != null ? Math.round(i.distance * 10) / 10 : null })),
        inv: (o.inventory || []).slice(0, 8).map((i) => `${i.name} x${i.count}`).join(', ') || null,
        border: o.borderDistance,
        aff: a ? {
          sky: a.skyOverhead, roof: a.roof, walls: a.walls, enclosed: a.enclosed,
          door: a.door ? a.door.distance : null, bed: a.bed ? a.bed.distance : null, blocks: a.placeable.length,
          // v1.15: was the step-up act offerable this tick (logging only; the menu reads the same a.canStepUp)
          ...(a.canStepUp !== undefined ? { canStepUp: !!a.canStepUp } : {}),
          ...((process.env.OBS_SCHEMA || '').trim() === 'v2' ? { obs: 'v2', canDig: a.canDig || [], ...(a.liquid ? { liquid: a.liquid } : {}),
            water: ((o.nearbyBlocks || []).find((b) => b.name === 'water') || {}).distance ?? null, lava: ((o.nearbyBlocks || []).find((b) => b.name === 'lava') || {}).distance ?? null } : {}),
        } : null,
        hostiles,
        ...(o.avoidRaw ? { avoid: o.avoidRaw } : {}),
        ...(o.nativeRaw ? { native: o.nativeRaw } : {}), // NATIVE N1 (logging only) // learned-avoidance bridge B1 (logging only; absent unless MINDBOT_AVOID_BRIDGE=s1)
        action: { type: action.type, ...(action.dir ? { dir: action.dir } : {}), at: action.at || null, ...((process.env.OBS_SCHEMA || '').trim() === 'v2' && action.item ? { item: action.item } : {}), source: action.source || null, ...(action.plan ? { plan: action.plan } : {}), ...(action.layer ? { layer: action.layer, voices: action.voices || [] } : {}), ...(action.harvest ? { harvest: action.harvest } : {}), ...(action.shadow ? { shadow: action.shadow } : {}), ...(action.learned ? { learned: action.learned } : {}), ...(action.prov ? { prov: action.prov } : {}) },
        result: action.result || null,
        tookDamage: !!tookDamage,
        drives: drives || null,
      });
    }

    try {
      const ms = now.getTime();
      recent.push({ ms, health: o.health, food: o.food, isDay: o.isDay, sky: a ? !!a.skyOverhead : null, enclosed: a ? !!a.enclosed : null,
        pos: o.position ? { x: o.position.x, z: o.position.z } : null, hostiles,
        act: action ? action.type : null, by: action ? (action.layer || action.source || null) : null });
      while (recent.length && recent[0].ms < ms - recordSecs * 1000) recent.shift();
    } catch (_) { /* the record must never break the journal */ }

    // Night grading.
    const healthDrop = lastHealth != null && o.health < lastHealth ? lastHealth - o.health : 0;
    lastHealth = o.health;
    if (!o.isDay) {
      if (!night) night = freshNight(now);
      night.ticks += 1;
      night.healthLost += healthDrop;
      if (tookDamage) night.hurtTicks += 1;
      if (a && !a.skyOverhead) night.coveredTicks += 1;
      if (a && a.enclosed) night.enclosedTicks += 1;
      if (hostiles.some((h) => h.d != null && h.d <= hostileRange)) night.hostileNearTicks += 1;
    } else if (night) {
      const done = night;
      night = null;
      if (done.ticks >= 10) { // a flicker of dark is not a night
        const g = gradeNight(done, now);
        if (logDir) appendJsonLine(logDir, 'nights', g.report);
        logExperience(vaultPath, {
          title: g.title, timestamp: now, involves: [], locatedIn, deltas: {}, valenceBand: g.valenceBand, body: g.body,
        });
        if (onNight) Promise.resolve().then(() => onNight(g.report, now)).catch(() => {});
      }
    }
  }

  /** The factual death record (plan v1.1): what the last `recordSecs` of its own trace show. Pure. */
  function deathRecord(trace, message) {
    if (!trace.length) return { facts: {}, lines: [] };
    const first = trace[0]; const last = trace[trace.length - 1];
    const secs = Math.round((last.ms - first.ms) / 1000);
    const healths = trace.map((t) => t.health).filter((h) => h != null);
    const foods = trace.map((t) => t.food).filter((f) => f != null);
    const foes = new Map();
    for (const t of trace) for (const h of t.hostiles || []) {
      if (h.d == null) continue;
      const f = foes.get(h.name) || { name: h.name, closest: Infinity, ticks: 0 };
      f.closest = Math.min(f.closest, h.d); f.ticks += 1; foes.set(h.name, f);
    }
    const foeList = [...foes.values()].sort((x, y) => x.closest - y.closest);
    const acts = new Map();
    for (const t of trace) { const k = `${t.act || 'nothing'}${t.by ? ` (${t.by})` : ''}`; acts.set(k, (acts.get(k) || 0) + 1); }
    const actList = [...acts].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const lastActs = trace.slice(-5).map((t) => `${t.act || 'nothing'}${t.by ? ` (${t.by})` : ''}`);
    const open = trace.filter((t) => t.sky === true).length;
    const closed = trace.filter((t) => t.enclosed === true).length;
    const dark = trace.filter((t) => t.isDay === false).length;
    let moved = null;
    const ps = trace.map((t) => t.pos).filter(Boolean);
    if (ps.length >= 2) moved = Math.round(Math.hypot(ps[ps.length - 1].x - ps[0].x, ps[ps.length - 1].z - ps[0].z));
    const facts = {
      death_message: message || null,
      record_secs: secs,
      health_from: healths.length ? r1(healths[0]) : null,
      health_lowest: healths.length ? r1(Math.min(...healths)) : null,
      food_from: foods.length ? foods[0] : null,
      food_last: foods.length ? foods[foods.length - 1] : null,
      dark_share: r1(share(dark, trace.length)),
      open_sky_share: r1(share(open, trace.length)),
      enclosed_share: r1(share(closed, trace.length)),
      hostiles_seen: foeList.map((f) => `${f.name} (closest ${r1(f.closest)})`).join(', ') || null,
      acts: actList.map(([k, n]) => `${k} x${n}`).join(', ') || null,
      last_acts: lastActs.join(' > ') || null,
      moved_blocks: moved,
    };
    const lines = [
      message ? `The server said: "${message}".` : 'No death message was heard.',
      `In the last ${secs} seconds: health ${facts.health_from} down to ${facts.health_lowest}; food ${facts.food_from} to ${facts.food_last}.`,
      `It was dark ${howOften(share(dark, trace.length))}; I was under open sky ${howOften(share(open, trace.length))} and closed in on every side ${howOften(share(closed, trace.length))}.`,
      facts.hostiles_seen ? `Hostile things near: ${facts.hostiles_seen}.` : 'No hostile thing was seen near.',
      facts.acts ? `What I was doing: ${facts.acts}. Last: ${facts.last_acts}.` : '',
      moved != null ? `I moved ${moved} blocks.` : '',
    ].filter(Boolean);
    return { facts, lines, foes: foeList.map((f) => f.name) };
  }

  function noteDeathMessage(text) { deathMessage = { text: String(text).slice(0, 200), ms: Date.now() }; }

  function noteDeath(now = new Date()) {
    try {
      const atNight = !!night;
      if (night) night.deaths += 1;
      lastHealth = null; // respawn resets the body
      if (logDir) appendJsonLine(logDir, 'ticks', { ts: now.toISOString(), event: 'death', night: atNight });
      const trace = recent.splice(0, recent.length);
      const diedMs = Date.now(); // wall clock, as the death message is stamped
      const located = lastLocated;
      const write = () => {
        try {
          const msg = deathMessage && Math.abs(deathMessage.ms - diedMs) <= messageWaitMs + 5000 ? deathMessage.text : null;
          deathMessage = null;
          const rec = deathRecord(trace, msg);
          if (logDir) appendJsonLine(logDir, 'deaths', { ts: now.toISOString(), night: atNight, ...rec.facts });
          logExperience(vaultPath, {
            title: atNight ? 'Died At Night' : 'Died By Day',
            timestamp: now,
            involves: (rec.foes || []).map((n) => n.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')),
            locatedIn: located,
            causes: ['Fear'],
            deltas: { fear_delta: 1.0, ...Object.fromEntries(Object.entries(rec.facts).filter(([, v]) => v != null)) },
            valenceBand: 'negative',
            body: `${atNight ? 'Everything went dark. I died in the night, and woke again where I began.' : 'Everything went dark in daylight. I died, and woke again where I began.'}

${rec.lines.join(' ')}`,
          });
        } catch (_) { /* a death must not crash the mind */ }
      };
      if (messageWaitMs > 0) setTimeout(write, messageWaitMs); else write();
    } catch (_) { /* a death must not crash the mind */ }
  }

  return { observe, noteDeath, noteDeathMessage, deathRecord };
}

module.exports = { createBodyJournal, gradeNight };
