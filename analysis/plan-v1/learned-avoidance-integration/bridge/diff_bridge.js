// Learned-avoidance bridge: diff_h generalised (4th arg 'model' = M controller); MINDBOT_AVOID_BRIDGE unset in both trees.
// Behaviour-neutrality check: with MINDBOT_CONTROL unset, the candidate tree (provenance added) must decide exactly as
// the border-fix base 7cdf4cb on the same seeded scenarios (fake service, seeded exploration and shuffles).
//   node diff_h.js <baseAgentSrc> <candAgentSrc> [n]
const path = require('path');
const [baseSrc, candSrc, nArg, ctlArg] = process.argv.slice(2); const CTL = ctlArg === 'model' ? 'model' : null; delete process.env.MINDBOT_AVOID_BRIDGE; const N = Number(nArg || 400);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function prng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function load(root, control) {
  for (const k of Object.keys(require.cache)) if (k.startsWith(path.resolve(root))) delete require.cache[k];
  if (control) process.env.MINDBOT_CONTROL = control; else delete process.env.MINDBOT_CONTROL;
  process.env.MINDBOT_BORDER = 'hard';
  return { layers: require(path.join(root, 'brain', 'layers')), ml: require(path.join(root, 'brain', 'modelLayers')) };
}
function scenario(r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const night = r() < 0.4;
  const inv = r() < 0.5 ? [{ name: 'oak_log', count: 2 }] : r() < 0.5 ? [{ name: 'oak_planks', count: 5 }] : [];
  const food = r() < 0.4 ? [{ name: 'bread', count: 2 }] : [];
  const ents = []; if (r() < 0.4) ents.push({ name: 'cow', distance: 2 + Math.floor(r() * 12), position: { x: 4, y: 64, z: 0 } });
  if (r() < 0.3) ents.push({ name: 'zombie', hostile: true, distance: 3 + Math.floor(r() * 15), position: { x: -6, y: 64, z: 0 } });
  return { ts: '2026-11-29T12:00:00.000Z', isDay: !night, timeOfDay: night ? 14000 : 6000, health: 6 + Math.floor(r() * 15), food: 6 + Math.floor(r() * 15),
    position: { x: 0, y: 64, z: 0 }, borderDistance: pick([30, 3, 2.5, 0.6, 10]), inventory: [...inv, ...food], inventoryFood: food,
    craftable: inv.length && r() < 0.5 ? ['stick', 'wooden_pickaxe'] : [], placeableMade: [], nearbyEntities: ents, nearestHostile: ents.find((e) => e.hostile) || null,
    nearbyItems: r() < 0.3 ? [{ name: 'beef', distance: 3 }] : [], nearbyBlocks: r() < 0.3 ? [{ name: 'oak_log', distance: 4, position: { x: 2, y: 64, z: 2 } }] : [], nearbyCrops: [],
    affordances: { roof: r() < 0.3, skyOverhead: r() < 0.6, walls: Math.floor(r() * 4), enclosed: r() < 0.2, canDigBelow: r() < 0.8, canStepUp: r() < 0.4, canDig: r() < 0.5 ? ['below', 'ahead', 'left'] : ['below'], canPlace: r() < 0.5 ? ['above', 'ahead'] : [], placeable: r() < 0.5 ? ['dirt'] : [] } };
}
async function decideAll(root, seed) {
  const { layers, ml } = load(root, CTL);
  const rs = prng(seed); const rr = prng(seed + 7); const rp = prng(seed + 13);
  const svc = async (_u, { body }) => { const b = JSON.parse(body); const w = b.acts.map(() => rp() ** 2); const s = w.reduce((a, x) => a + x, 0); return { ok: true, json: async () => ({ probs: w.map((x) => x / s), ms: 1, model: 'f', patch: 't' }) }; };
  let t = 100000; const now = () => t;
  const out = [];
  for (let i = 0; i < N; i++) {
    const o = scenario(rs); const o2 = rs() < 0.3 ? scenario(rs) : o;
    const modelLayers = ml.createModelLayers({ mode: 'on', explore: 0.2, gatherRule: false, every: { make: 1, gather: 1, survival: 1 }, fetchImpl: svc, random: rr, now });
    const decide = layers.createLayerStack({ modelLayers, stack: 'three', learnedMode: 'off', experimentChance: 0.2, random: rr, now });
    const drives = { hunger: Math.floor(rs() * 100), fear: Math.floor(rs() * 100), curiosity: Math.floor(rs() * 100), dominant: () => 'curiosity' };
    decide(drives, o); await sleep(2); t += 1500;
    const a = decide(drives, o2);
    out.push(JSON.stringify([a.type, a.layer, a.at || null, a.item || null, a.learned || null, a.voices]));
  }
  return out;
}
(async () => {
  const A = await decideAll(baseSrc, 4242); const B = await decideAll(candSrc, 4242);
  let diff = 0; for (let i = 0; i < N; i++) if (A[i] !== B[i]) { diff += 1; if (diff <= 5) console.log('DIFF', i, A[i], B[i]); }
  const layersSeen = {}; for (const s of A) { const l = JSON.parse(s)[1]; layersSeen[l] = (layersSeen[l] || 0) + 1; }
  console.log(JSON.stringify({ n: N, differences: diff, layersSeen }));
  process.exit(diff ? 1 : 0);
})();
