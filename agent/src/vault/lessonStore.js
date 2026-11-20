// Lessons as notes a layer reads (docs/design-three-layers-and-a-teacher.md, the fast path).
//
// A lesson the teacher drew from a note (learn/lessons.js) and checked twice against real
// moments is kept in Lessons/ as a strong note for that layer. Memory retrieval
// (vault/memory.js, kind "lesson") hands it to the layer's question when the situation is
// like the lesson's "when", so the lesson helps the same day, before any weight write.
//
// The same lesson drawn again (same layer and act, a "when" sharing most of its words) is
// not a new note: the old one is strengthened (times + 1, a little more weight) and the new
// source note linked. Overnight the teacher drew "stay put once sealed in" fifteen times.
//
//   writeLesson(vaultPath, { layer, should, when, lesson, note, applied }) -> { file, merged } | null
//   node src/vault/lessonStore.js [logs dir]   backfill from logs/layers/teacher/lessons-*.jsonl
const fs = require('fs');
const path = require('path');
const fm = require('./frontmatter');
const { sanitize } = require('./paths');

const DIR = 'Lessons';
const SAME_WHEN = 0.5; // share of "when" words two lessons must have in common to be one
const BASE_WEIGHT = 0.8;

// What the act is, in the words of the layer's menu (brain/modelLayers.js).
const DO = {
  stay: 'stay where I am',
  'use bed': 'go and lie in the bed',
  eat: 'eat food I carry',
  hunt: 'hunt an animal nearby',
  'look for food': 'go looking for food',
  pickup: 'pick up what lies nearby',
  harvest: 'harvest the ripe crop',
  'place above': 'set a block over my head',
  'place sides': 'close in my sides with blocks',
  'dig below': 'dig down where I stand',
  nothing: 'do nothing for now',
};

const STOP = new Set('a an the and or of to in on at by for with from is it its my i me no not'.split(' '));
const words = (s) => new Set(String(s || '').toLowerCase().match(/[a-z]+/g)?.filter((w) => w.length > 2 && !STOP.has(w)) || []);
function overlap(a, b) {
  const A = words(a); const B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}

function titleOf(lesson) {
  const w = sanitize(lesson).replace(/[.,;!?']/g, '').split(' ').filter(Boolean).slice(0, 9);
  return w.map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
}

function readAll(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
    const file = path.join(dir, f);
    try { return { file, ...fm.parse(fs.readFileSync(file, 'utf8')) }; } catch (_) { return null; }
  }).filter(Boolean);
}

function bodyOf(l) {
  const act = DO[l.should] || l.should;
  return `When ${l.when || 'this happens'}, I should ${act}.\n\n${l.lesson}\n`;
}

/** Keep one checked lesson as a note (or strengthen the same one). Lessons applied to no moment are not kept. */
function writeLesson(vaultPath, l, { now = new Date() } = {}) {
  if (!vaultPath || !fs.existsSync(vaultPath) || !l || !l.should || !l.lesson) return null;
  if (!(l.applied || []).length) return null; // the teacher found no moment it fits: unchecked
  const layer = l.layer || 'survival';
  const dir = path.join(vaultPath, DIR);
  fs.mkdirSync(dir, { recursive: true });
  const from = l.note ? `[[${l.note}]]` : null;
  const same = readAll(dir).find((n) => n.data.layer === layer && n.data.should === l.should && overlap(n.data.when, l.when) >= SAME_WHEN);
  if (same) {
    const times = (Number(same.data.times) || 1) + 1;
    const sources = [].concat(same.data.from || []);
    if (from && !sources.includes(from)) sources.push(from);
    fs.writeFileSync(same.file, fm.stringify({ ...same.data, times, weight: Math.min(1, BASE_WEIGHT + 0.04 * (times - 1)), from: sources, last_drawn: now.toISOString(),
      moments: (Number(same.data.moments) || 0) + l.applied.length }, same.body));
    return { file: same.file, merged: true };
  }
  let file = path.join(dir, `${titleOf(l.lesson)}.md`);
  for (let k = 2; fs.existsSync(file); k++) file = path.join(dir, `${titleOf(l.lesson)} ${k}.md`);
  fs.writeFileSync(file, fm.stringify({
    is_a: '[[Lesson]]', layer, should: l.should, when: l.when || '', times: 1, weight: BASE_WEIGHT,
    moments: l.applied.length, from: from ? [from] : [], written_on: now.toISOString(), tags: ['type/lesson', `layer/${layer}`],
  }, bodyOf(l)));
  return { file, merged: false };
}

/** Backfill: every lesson in logs/layers/teacher/lessons-*.jsonl, oldest first. */
function backfill(vaultPath, logsDir) {
  const dir = path.join(logsDir, 'layers', 'teacher');
  const out = { kept: 0, merged: 0, skipped: 0 };
  for (const f of fs.readdirSync(dir).filter((x) => /^lessons-.*\.jsonl$/.test(x)).sort()) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      let l; try { l = JSON.parse(line); } catch (_) { continue; }
      const r = writeLesson(vaultPath, l);
      if (!r) out.skipped++; else if (r.merged) out.merged++; else out.kept++;
    }
  }
  return out;
}

module.exports = { writeLesson, backfill, overlap, DO, DIR };

if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
  const logs = process.argv[2] || path.join(__dirname, '..', '..', '..', 'logs');
  console.log(JSON.stringify(backfill(process.env.VAULT_PATH, logs)));
}
