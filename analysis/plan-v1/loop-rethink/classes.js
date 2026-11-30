// Loop rethink: the ONE pre-declared outcome-relevant option class used by the signal gate and the fresh mechanism check (PROTOCOL.md).
// HARD = a dig whose block gives no drop to a bare hand in vanilla Minecraft (needs a pickaxe). Declared from the game rule and the
// consumed-data retrospective (stone-type 0/32); the gate then tests it on FRESH dev rows. Training never uses this class: only r.
const HARD = /^(stone|cobblestone|mossy_cobblestone|smooth_stone|andesite|diorite|granite|deepslate|cobbled_deepslate|tuff|calcite|dripstone_block|sandstone|red_sandstone|obsidian|basalt|blackstone|netherrack|bricks|stone_bricks|terracotta|[a-z_]+_terracotta|[a-z_]+_ore|polished_[a-z_]+|[a-z_]+_concrete)$/;
/** The block a dig row/attempt targeted, in this order: the option text the model saw ("break the stone block right to carry it"),
 *  the tracker's target name, the server-confirmed broken block, the body's own result text ("breaking the stone ahead-down"). */
const DIR = '(ahead|behind|left|right|above|below|[a-z]+-[a-z]+)';
const norm = (w) => w.trim().replace(/ /g, '_');
function blockOf(x) {
  if (x.acts && x.keys && x.executed) { const m = String(x.acts[x.keys.indexOf(x.executed)] || '').match(new RegExp(`^break the (.+?) ${DIR} to carry it`)); if (m && m[1] !== 'block') return norm(m[1].replace(/ block$/, '') === m[1] ? m[1] : (/^(grass|dripstone)/.test(m[1]) ? m[1] : m[1].replace(/ block$/, ''))); }
  const t = x.target || {}; if (t.name) return String(t.name).replace(/^minecraft:/, '');
  if (x.brokenName) return String(x.brokenName).replace(/^minecraft:/, '');
  for (const r of x.results || []) { const m = String(r).match(new RegExp(`breaking the (.+) ${DIR}$`)); if (m) return norm(m[1]); }
  return null;
}
const isDig = (x) => (x.kind ? x.kind !== 'pickup' : x.type === 'dig');
const isHard = (x) => isDig(x) && HARD.test(blockOf(x) || '');
module.exports = { HARD, blockOf, isHard, isDig };
