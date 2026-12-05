// GD study (analysis/plan-v1/grounded-dream; SANDBOX ONLY): grounded-dream probe control. Copied into the GD agent copy as brain/dreamCtl.js
// by make_gd.js. MINDBOT_DREAM_CTL=<file> is set ONLY by the dream runner (gd_arr.js --dream), never in collection or evaluation.
// Unset = every action passes unchanged.
// Control file {id, mode, layer, key}: 'run' = the creature's own policy; 'pause' = idle (pathfinder stopped); 'force' = a counterfactual:
//   key != 'nothing': on the first tick of this id the named act of that layer's CURRENT menu executes (prov dream_forced: chosen by the
//     dream runner, never a model decision); on the following ticks of this id the body HOLDS (no new act is executed; the forced act's
//     motor goal runs to its end: prov dream_hold); a TARGET act (log, item, creature) is re-issued from the current menu while it is still
//     there (prov dream_pursue), as the body needs a repeated choice to break an out-of-reach log. The probe measures what that act does;
//   key 'nothing': that layer yields on every tick of this id (modelLayers reads dreamFlag.yieldNow) and the rest of the creature acts by
//     its own policy: the probe measures what yielding leads to.
// Each forced tick appends what the body sensed (ground words, menu keys, position) to <file>.ack.jsonl for the fidelity check.
const fs = require('fs');
const ML = require('./modelLayers');
const { ctl } = require('./dreamFlag');
let forcedId = null;
function filter(action, o) {
  const f = (process.env.MINDBOT_DREAM_CTL || '').trim(); if (!f) return action;
  const c = ctl(); if (!c || c.mode === 'run' || !c.id) return action;
  if (c.mode === 'pause') return { type: 'idle', layer: 'dream', source: 'dream:pause', prov: { cat: 'dream_pause', id: c.id } };
  if (c.mode !== 'force') return action;
  if (forcedId !== c.id) {
    forcedId = c.id;
    let menu = []; try { menu = ML.menuFor(c.layer || 'survival', o); } catch (_) { menu = []; }
    const m = menu.find((x) => x.key === c.key);
    const pos = o.position ? { x: o.position.x, y: o.position.y, z: o.position.z } : null;
    const ack = { id: c.id, ts: new Date().toISOString(), layer: c.layer, key: c.key, found: !!(m && (m.act || m.key === 'nothing')), keys: menu.map((x) => x.key), ground: ML.groundWords(o), compass: ML.compassWords(o), pos, health: o.health,
      firstAct: { layer: action && action.layer, type: action && action.type, cat: (action && action.prov && action.prov.cat) || null } };
    try { fs.appendFileSync(f + '.ack.jsonl', JSON.stringify(ack) + '\n'); } catch (_) { /* never */ }
    if (c.key === 'nothing' && m) return action; // the layer already yielded (dreamFlag): the rest of the creature acts
    if (m && m.act) return { ...m.act, layer: 'dream', source: 'dream:forced', prov: { cat: 'dream_forced', id: c.id, key: c.key } };
    return { type: 'idle', layer: 'dream', source: 'dream:missing', prov: { cat: 'dream_missing', id: c.id, key: c.key } };
  }
  if (c.key === 'nothing') return action; // yielding goes on; the others act by their own policy
  // A TARGET act (break a named log, pick up an item, hit a creature) is pursued: re-issued from the CURRENT menu while it is still there (the
  // body's dig walks to an out-of-reach target and only a repeated choice breaks it). Position acts (walk, dig/place at a side, climb) ran once.
  let menu = []; try { menu = ML.menuFor(c.layer || 'survival', o); } catch (_) { menu = []; }
  const m = menu.find((x) => x.key === c.key);
  if (m && m.act && m.act.target) return { ...m.act, layer: 'dream', source: 'dream:pursue', prov: { cat: 'dream_pursue', id: c.id, key: c.key } };
  return { type: 'idle', dreamHold: true, layer: 'dream', source: 'dream:hold', prov: { cat: 'dream_hold', id: c.id } }; // loop.js does not execute it
}
module.exports = { filter };
