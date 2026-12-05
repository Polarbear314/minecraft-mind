// GD study (analysis/plan-v1/grounded-dream; SANDBOX ONLY): the dream control file, read by the model layers (yieldNow) and by dreamCtl.
// Copied into the GD agent copy as brain/dreamFlag.js by make_gd.js. MINDBOT_DREAM_CTL unset (collection, evaluation) = never anything.
const fs = require('fs');
let cache = null;
function ctl() {
  const f = (process.env.MINDBOT_DREAM_CTL || '').trim(); if (!f) return null;
  try { const st = fs.statSync(f); if (cache && cache.f === f && cache.m === st.mtimeMs && cache.size === st.size) return cache.c; const c = JSON.parse(fs.readFileSync(f, 'utf8')); cache = { f, m: st.mtimeMs, size: st.size, c }; return c; } catch (_) { return cache ? cache.c : null; }
}
/** A forced "nothing" for this layer: the layer keeps yielding while this probe lasts (the other parts act by their own policy). */
function yieldNow(layer) { const c = ctl(); return !!(c && c.mode === 'force' && c.layer === layer && c.key === 'nothing'); }
module.exports = { ctl, yieldNow };
