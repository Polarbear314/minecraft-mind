// Fall-retention study (FALL): build the SANDBOX agent copy by asserted substitution from the model-directed tree (7d25fc3, the tree
// FR/RG/EXU/MDL served, sha 623e3021...). Two env-gated technical repairs, identical for every arm; default off = byte-for-byte the
// old behaviour:
//   MINDBOT_DROP_SENSE=on  sensor: the body senses, as facts, what the ground does along each compass walk line (4 blocks):
//                          level / rises / a step up / a wall N high / a drop of N blocks (into water) / no ground within 24.
//                          Added to Survival's situation words (atomic mode) and to the tick log (aff.ground). No advice, no rule.
//   MINDBOT_WALK_MAX_DROP=n body: during a MODEL-chosen atomic walk only, the pathfinder may plan drops up to n blocks, and the walk's
//                          goal is cleared when the walk returns (motor boundary, not drop-specific) (default
//                          pathfinder limit 4 is a hand-written fall guard that would otherwise decide the tested behaviour).
//                          Hand-written moves (flee, border return, wander) keep the default limit 4.
//   node make_agent.js <destAgentDir>      (copies <src>/agent/src -> <dest>/src, applies, verifies, prints tree sha)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const SRC = 'C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/model-directed/agent/src';
const SRC_TREE = '623e3021'; // prefix of the served tree sha (FR manifest agentTreeSha)
const noPyc = (n) => n === '__pycache__' || n === 'node_modules';
function copyDir(s, d) { fs.mkdirSync(d, { recursive: true }); for (const e of fs.readdirSync(s, { withFileTypes: true })) { if (noPyc(e.name)) continue; const a = path.join(s, e.name); const b = path.join(d, e.name); if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b); } }
function treeHash(dir) { const h = crypto.createHash('sha256'); const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { if (noPyc(e.name)) continue; const p = path.join(d, e.name); const r = `${rel}/${e.name}`; if (e.isDirectory()) walk(p, r); else { h.update(r); h.update(fs.readFileSync(p)); } } }; walk(dir, ''); return h.digest('hex'); }
function sub(file, from, to) { const s = fs.readFileSync(file, 'utf8'); if (s.includes('\r\n')) { from = from.replace(/\r?\n/g, '\r\n'); to = to.replace(/\r?\n/g, '\r\n'); } const n = s.split(from).length - 1; if (n !== 1) throw new Error(`${path.basename(file)}: expected exactly 1 match, got ${n}: ${from.slice(0, 80)}`); fs.writeFileSync(file, s.replace(from, () => to)); }

const SENSOR = `
// FALL study (analysis/plan-v1/fall-retention; SANDBOX ONLY): MINDBOT_DROP_SENSE=on. What the ground does along each compass
// walk line, up to GROUND_STEPS blocks from the feet (= the 4-block walk) (north = -z, east = +x). Facts only: the largest single drop (a fall) and
// its distance, whether it lands in water, a wall (2+ blocks high) or a one-block step up, and the net height change.
const GROUND_STEPS = 4; const GROUND_SCAN = 24;
const DROP_SENSE = () => (process.env.MINDBOT_DROP_SENSE || '').trim().toLowerCase() === 'on';
function senseGround(bot, feet) {
  const out = {};
  for (const [name, dx, dz] of [['north', 0, -1], ['south', 0, 1], ['east', 1, 0], ['west', -1, 0]]) {
    let s = 0; let fall = 0; let fallAt = null; let water = false; let wall = null; let bottomless = false; let unknown = false;
    for (let k = 1; k <= GROUND_STEPS; k++) {
      const x = feet.x + dx * k; const z = feet.z + dz * k;
      const f = at(bot, x, feet.y + s, z);
      if (f == null) { unknown = true; break; }
      if (isSolid(f)) {
        if (!isSolid(at(bot, x, feet.y + s + 1, z)) && !isSolid(at(bot, x, feet.y + s + 2, z))) { s += 1; continue; } // a step up
        let h = 1; while (h < 6 && isSolid(at(bot, x, feet.y + s + h, z))) h += 1;
        wall = { h, at: k }; break;
      }
      let d = 0; let landed = false;
      for (let j = 1; j <= GROUND_SCAN; j++) {
        const b = at(bot, x, feet.y + s - j, z);
        if (b == null) { unknown = true; break; }
        if (b.name === 'water' || b.name === 'bubble_column') { d = j - 1; landed = true; if (d > fall) { fall = d; fallAt = k; water = true; } break; }
        if (isSolid(b)) { d = j - 1; landed = true; if (d > fall) { fall = d; fallAt = k; water = false; } break; }
      }
      if (unknown) break;
      if (!landed) { bottomless = true; fall = GROUND_SCAN; fallAt = k; water = false; break; }
      s -= d;
    }
    out[name] = { fall, fallAt, water, wall, bottomless, unknown, net: s };
  }
  return out;
}
`;
const WORDS = `
// FALL study: MINDBOT_DROP_SENSE=on, Survival's question states the sensed ground along each compass walk line (facts only).
const DROP_WORDS = () => (process.env.MINDBOT_DROP_SENSE || '').trim().toLowerCase() === 'on';
function groundWords(o) {
  const g = (o.affordances || {}).ground; if (!g) return '';
  const one = (d) => {
    const x = g[d]; if (!x) return null;
    if (x.unknown && !x.fall && !x.wall) return \`\${d} unknown\`;
    if (x.bottomless) return \`\${d} a drop of more than 24 blocks \${x.fallAt} block\${x.fallAt === 1 ? '' : 's'} away\`;
    if (x.wall && !x.fall) return \`\${d} a wall \${x.wall.h >= 6 ? '6 or more' : x.wall.h} blocks high \${x.wall.at} block\${x.wall.at === 1 ? '' : 's'} away\`;
    if (x.fall > 0) return \`\${d} a drop of \${x.fall} block\${x.fall === 1 ? '' : 's'}\${x.water ? ' into water' : ''} \${x.fallAt} block\${x.fallAt === 1 ? '' : 's'} away\`;
    if (x.net > 0) return \`\${d} rises \${x.net} block\${x.net === 1 ? '' : 's'}\`;
    return \`\${d} level\`;
  };
  const parts = ['north', 'east', 'south', 'west'].map(one).filter(Boolean);
  return parts.length ? \` Ground around me: \${parts.join('; ')}.\` : '';
}
`;

function apply(dest) {
  const A = (f) => path.join(dest, 'src', f);
  // 1. sensor (perception/affordances.js)
  sub(A('perception/affordances.js'), '/** Something solid beside a spot to set a block against', SENSOR + '\n/** Something solid beside a spot to set a block against');
  sub(A('perception/affordances.js'), '    ...nearbyUsable(bot, feet),\n  };', '    ...nearbyUsable(bot, feet),\n    ...(DROP_SENSE() ? { ground: senseGround(bot, feet) } : {}),\n  };');
  // 2. Survival words (brain/modelLayers.js)
  sub(A('brain/modelLayers.js'), 'const isLog = (n) => /_(log|stem)$/.test(n);', WORDS + 'const isLog = (n) => /_(log|stem)$/.test(n);');
  sub(A('brain/modelLayers.js'), "(ATOMIC() && layer !== 'make' ? compassWords(o) : '');", "(ATOMIC() && layer !== 'make' ? compassWords(o) : '') + (ATOMIC() && layer === 'survival' && DROP_WORDS() ? groundWords(o) : '');");
  sub(A('brain/modelLayers.js'), 'module.exports = { ATOMIC,', 'module.exports = { groundWords, ATOMIC,');
  // 3. tick log (reflection/bodyJournal.js)
  sub(A('reflection/bodyJournal.js'), "          ...(a.canStepUp !== undefined ? { canStepUp: !!a.canStepUp } : {}),", "          ...(a.canStepUp !== undefined ? { canStepUp: !!a.canStepUp } : {}),\n          ...(a.ground ? { ground: a.ground } : {}), // FALL study sensor (MINDBOT_DROP_SENSE=on)");
  // 4. body: model-chosen atomic walk may plan drops up to MINDBOT_WALK_MAX_DROP (actions/actions.js)
  sub(A('actions/actions.js'), "      const g = goalXZ(bot, pos.x + V[0] * 4, pos.z + V[1] * 4);\n      setGoal(bot, g);",
    "      const g = goalXZ(bot, pos.x + V[0] * 4, pos.z + V[1] * 4);\n" +
    "      // FALL study (SANDBOX ONLY): MINDBOT_WALK_MAX_DROP lifts the pathfinder's hand-written 4-block drop guard for this model walk only.\n" +
    "      const WMD = Number(process.env.MINDBOT_WALK_MAX_DROP); const mv = bot.pathfinder && bot.pathfinder.movements; const oldDrop = mv ? mv.maxDropDown : null;\n" +
    "      if (mv && Number.isFinite(WMD) && WMD > 0) mv.maxDropDown = WMD;\n" +
    "      try {\n      setGoal(bot, g);");
  sub(A('actions/actions.js'), "      const p1 = (bot.entity && bot.entity.position) || from; const moved = Math.round(Math.hypot(p1.x - from.x, p1.z - from.z) * 10) / 10;\n      if (moved < 0.5) return fail(`I could not get ${action.dir}`);\n      return done(`walked ${moved} blocks ${action.dir}`);\n    }",
    "      const p1 = (bot.entity && bot.entity.position) || from; const moved = Math.round(Math.hypot(p1.x - from.x, p1.z - from.z) * 10) / 10;\n      if (moved < 0.5) return fail(`I could not get ${action.dir}`);\n      return done(`walked ${moved} blocks ${action.dir}`);\n" +
    // motor boundary (feasibility v2, before any registered outcome): the walk primitive ends when it ends; its goal no longer stays
    // set into the next decision's window (it had carried the body over an edge after the walk returned). Not drop-specific.
    "      } finally { if (mv && oldDrop != null) mv.maxDropDown = oldDrop; if (mv && Number.isFinite(WMD) && WMD > 0) setGoal(bot, null); }\n    }");
}

if (require.main === module) {
  const dest = process.argv[2] && path.resolve(process.argv[2]); if (!dest) throw new Error('usage: node make_agent.js <destAgentDir>');
  const st = treeHash(SRC); if (!st.startsWith(SRC_TREE)) throw new Error(`source tree ${st} is not the served tree ${SRC_TREE}`);
  fs.rmSync(path.join(dest, 'src'), { recursive: true, force: true });
  copyDir(SRC, path.join(dest, 'src')); apply(dest);
  for (const f of ['perception/affordances.js', 'brain/modelLayers.js', 'reflection/bodyJournal.js', 'actions/actions.js']) require('child_process').execFileSync(process.execPath, ['--check', path.join(dest, 'src', f)]); // parses
  console.log(JSON.stringify({ srcTree: st, destTree: treeHash(path.join(dest, 'src')) }));
}
module.exports = { treeHash, apply, SRC };
