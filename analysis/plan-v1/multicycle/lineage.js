// MC (repeated experience learning): checkpoint lineage registry. lineage.json holds every adapter identity used by any MC tool:
// tag -> { file (served basename), sha, parent, source, registeredAt }. Base identities are fixed here; descendants mc1..mc3 are
// appended ONLY by train_mc.py after an integrity pass, before any play. Nothing is ever overwritten (register refuses a known tag).
const fs = require('fs'); const path = require('path');
const F = path.join(__dirname, 'lineage.json');
const BASE = {
  a0: { file: 'survival-a0-empty.pt', sha: '7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a', parent: null, source: 'logs/layers/patches/survival-a0-empty.pt' },
  s1: { file: 'survival-rg-S1.pt', sha: '3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c', parent: null, source: 'sandbox/sp4/frozen/S1-survival-sp3-a1.pt' },
  f1: { file: 'survival-rg-f1.pt', sha: '16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1', parent: 'd1', source: 'sandbox/rg/f1/fit/survival-rg-f1.pt' },
  fa1: { file: 'survival-fall-fa1.pt', sha: '73add251c4cf204e91b66a388b7b94ce2c75b2cedd9390dd2eabddd2a7feb551', parent: 'f1', source: 'sandbox/fall-arr/fit/survival-fall-fa1.pt (not used as parent; reference only)' },
};
function all() { const j = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {}; return { ...BASE, ...(j.tags || {}) }; }
function get(tag) { const t = all()[tag]; if (!t) throw new Error(`lineage: unknown tag ${tag}`); return t; }
module.exports = { F, BASE, all, get, file: (t) => get(t).file, sha: (t) => get(t).sha, has: (t) => !!all()[t] };
