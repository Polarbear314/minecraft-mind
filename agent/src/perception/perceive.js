// Pure, read-only perception: turns live bot state into a plain observation
// object. No vault access and no decision logic here, so it runs identically
// against a real mineflayer bot or the mock bot in simulate.js.
const { isHostile, FOOD_ITEMS } = require('../vault/ontologyMap');
const { borderOf, edgeDistance } = require('./worldBorder');
const { senseAffordances } = require('./affordances');

const PERCEPTION_RADIUS = 16;

/** B1: nearest 'zombie' (by 3-D distance, as the arena), horizontal offset, health, collision flags +x,-x,+z,-z. */
function avoidFacts(bot, p, ents) {
  try {
    const { Vec3 } = require('vec3');
    const z = ents.find((e) => e.name === 'zombie' && e.position);
    const solid = (x, y, zz) => { const b = bot.blockAt(new Vec3(x, y, zz)); return !!(b && b.boundingBox === 'block'); };
    const fx = Math.floor(p.x); const fy = Math.floor(p.y + 0.01); const fz = Math.floor(p.z);
    const blocked = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([vx, vz]) => (solid(fx + vx, fy, fz + vz) || solid(fx + vx, fy + 1, fz + vz) ? 1 : 0));
    const dx = z ? z.position.x - p.x : 0; const dz = z ? z.position.z - p.z : 0;
    return { pos: [p.x, p.y, p.z], zombie: z ? [z.position.x, z.position.y, z.position.z] : null, dist: z ? Math.hypot(dx, dz) : 16, health: bot.health, blocked };
  } catch (_) { return null; }
}

function perceive(bot) {
  const me = bot.entity;
  const myPos = me && me.position;

  const nearbyEntities = [];
  const nearbyItems = []; // things lying on the ground (dropped item entities)
  if (myPos && bot.entities) {
    for (const entity of Object.values(bot.entities)) {
      if (!entity || entity === me || !entity.position || !entity.name) continue;
      if (entity.name === 'experience_orb') continue;
      const distance = entity.position.distanceTo(myPos);
      if (distance > PERCEPTION_RADIUS) continue;
      if (entity.name === 'item') {
        // Resolve what the dropped stack actually is, when mineflayer can.
        let dropped = null;
        try {
          dropped = typeof entity.getDroppedItem === 'function' ? entity.getDroppedItem() : null;
        } catch (_) { /* metadata not loaded yet — fine */ }
        nearbyItems.push({
          name: (dropped && dropped.name) || 'item',
          distance: Math.round(distance * 10) / 10,
          position: entity.position,
        });
        continue;
      }
      // Other people are perceived by name, not as anonymous 'player' blobs —
      // the vault gives each person their own Concept (Entity/Person/<Name>).
      const isPlayer = entity.type === 'player' && entity.username;
      nearbyEntities.push({
        name: isPlayer ? entity.username : entity.name,
        isPlayer: !!isPlayer,
        distance: Math.round(distance * 10) / 10,
        position: entity.position,
        hostile: !isPlayer && isHostile(entity.name),
      });
    }
  }
  nearbyEntities.sort((a, b) => a.distance - b.distance);
  nearbyItems.sort((a, b) => a.distance - b.distance);

  const hostiles = nearbyEntities.filter((e) => e.hostile);
  // Learned-avoidance bridge B1 (MINDBOT_AVOID_BRIDGE=s1, sandbox only): the raw facts the SP2-SP4 arena gave S1. Unset: absent.
  const avoidRaw = (process.env.MINDBOT_AVOID_BRIDGE || '').trim().toLowerCase() === 's1' && myPos ? avoidFacts(bot, myPos, nearbyEntities) : null;
  const items = bot.inventory && typeof bot.inventory.items === 'function' ? bot.inventory.items() : [];
  const inventoryFood = items.filter((i) => FOOD_ITEMS.has(i.name));

  return {
    health: bot.health,
    food: bot.food,
    isDay: bot.time ? !!bot.time.isDay : true,
    // 0-24000; dusk begins ~11800, beds work from ~12542, night ends ~23000.
    timeOfDay: bot.time && Number.isFinite(bot.time.timeOfDay) ? bot.time.timeOfDay : null,
    position: myPos || null,
    nearbyEntities,
    nearbyItems,
    nearestHostile: hostiles[0] || null,
    hostileCount: hostiles.length,
    ...(avoidRaw ? { avoidRaw } : {}),
    inventory: items.map((i) => ({ name: i.name, count: i.count })),
    inventoryFood,
    heldItem: bot.heldItem ? bot.heldItem.name : null,
    sleeping: !!bot.isSleeping, // lying in a bed (plan test: "slept through the night")
    digging: !!bot.targetDigBlock, // a hand still breaking a block (the plan runner waits for it)
    // Blocks to the world border's nearest edge (negative = outside), or null
    // when there is no border worth minding.
    // What the world around the body offers it right now (affordances.js).
    affordances: (() => {
      try {
        return senseAffordances(bot);
      } catch (_) {
        return null; // a failed glance must never break a tick
      }
    })(),
    // The border's square ({ x, z, half }) or null: lets reflexes tell whether
    // something they want lies beyond the edge of the world.
    border: borderOf(bot),
    borderDistance: (() => {
      const border = borderOf(bot);
      if (!border || !myPos) return null;
      return Math.round(edgeDistance(border, myPos.x, myPos.z) * 10) / 10;
    })(),
  };
}

module.exports = { perceive, PERCEPTION_RADIUS };
