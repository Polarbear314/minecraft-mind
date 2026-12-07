// SO: registered plans (written once before freezing). node mk_plans_so.js
const fs = require('fs'); const path = require('path');
const seq = (p, n) => Array.from({ length: n }, (_, i) => `${p}${String(i + 1).padStart(2, '0')}`);
function plan(name, arms, fams, extra = {}) {
  const labels = Object.keys(arms); const episodes = []; let k = 0;
  for (const [fam, seeds] of fams) for (const s of seeds) { const order = labels.map((_, i) => labels[(i + k) % labels.length]); k += 1; for (const a of order) episodes.push({ id: `${name}-${fam}-${s}-${a}`, family: fam, seed: s, arm: a }); }
  const p = { name, split: name, sample: false, arms, episodes, ...extra }; fs.writeFileSync(path.join(__dirname, 'plans', `${name}.json`), JSON.stringify(p, null, 1)); return p.episodes.length;
}
const n = {
  s1: plan('s1', { P0: 'p0', A0: 'a0g' }, [['Z', seq('s1z', 8)], ['Z1', seq('s1y', 8)]], { needFrozen: 'FROZEN.json' }),
  col: plan('col', { P0: 'p0' }, [['A', seq('soa', 20)]], { sample: true, needFrozen: 'FROZEN.json' }),
  e2: plan('e2', { S6: 's6', P0: 'p0' }, [['A', seq('sea', 12)], ['U', seq('seu', 8)], ['C', seq('sec', 4)], ['Z', seq('sez', 8)], ['Z1', seq('sey', 8)]], { needFrozen: 'FROZEN.json' }),
  s3: plan('s3', { S6: 's6', P0: 'p0', A0: 'a0g' }, [['K', seq('sk', 10)]], { needFrozen: 'FROZEN.json' }),
};
fs.writeFileSync(path.join(__dirname, 'splits.json'), JSON.stringify({ col: { train: seq('soa', 15), dev: seq('soa', 20).slice(15) } }, null, 1));
console.log(n);
