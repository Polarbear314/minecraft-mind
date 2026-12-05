// DR scenarios: GD's scen_gd.js unchanged for T, V, Z; plus Z1 = the Z field with ONE zombie (the first of Z's two, same seed rule).
// Z1 exists only as the predeclared bounded alternative if the 2-zombie field stays a floor after the repair (PROTOCOL.md).
const G = require('../grounded-dream/scen_gd.js');
function build(family, seed) { if (family !== 'Z1') return G.build(family, seed); const s = G.build('Z', seed); return { ...s, family: 'Z1', mobs: s.mobs.slice(0, 1) }; }
module.exports = { ...G, build };
