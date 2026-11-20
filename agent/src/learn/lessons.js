// Lessons from experience notes (docs/design-three-layers-and-a-teacher.md): one thing
// lived or watched, generalised by the teacher into many moments of the layer's own life.
//
// A person shows the creature something once (it watches, or is told), and it becomes a
// memory note. A small model needs dozens of consistent examples to learn a choice; the
// teacher supplies them by reaching back into what the layer was really asked:
//
//   1. READ: the Experience notes written since the last teaching (things watched, things
//      people said, its own experiences). Opus picks out any that carry a lesson for the
//      layer, as "in situations like WHEN, choose SHOULD" (SHOULD one of the layer's acts).
//   2. FIND: for each lesson, the layer's logged questions whose menu had SHOULD, ranked by
//      how much their situation resembles WHEN (embeddings, or shared words without them).
//   3. CHECK: Opus reads each candidate as the layer saw it and says whether the lesson
//      applies there. Asked twice, in a different order: only moments both passes agree on
//      become rows. A lesson that reaches too far is refused moment by moment, and the gate
//      still decides whether the written result is kept.
//
// Every row says which lesson and which note it came from, so a person can check where a
// lesson was applied.
const fs = require('fs');
const path = require('path');

const SURVIVAL_KEYS = ['dig below', 'place above', 'place ahead', 'place behind', 'place left', 'place right', 'use bed',
  'stay', 'eat', 'pickup', 'harvest', 'hunt', 'look for food', 'nothing'];
const KEYS = { survival: SURVIVAL_KEYS };
const MAX_NOTES = 40;
const MAX_LESSONS = 5;
const CANDIDATES = 24; // moments checked per lesson
const REFUSED_NEAR_MS = 5 * 60 * 1000; // a moment within this of the act being refused is no place to teach it
const APART_MS = 45000; // candidates at least this far apart, and no two with the same situation:
// the first real lesson (2026-11-19) reached 24 near-copies of one sheltered night.

/** The Experience notes written after `since` (ISO), newest last: [{ title, ts, involves, text }]. */
function notesSince(vaultPath, since, { max = MAX_NOTES } = {}) {
  const dir = vaultPath && path.join(vaultPath, 'Experiences');
  if (!dir || !fs.existsSync(dir)) return [];
  const fm = require('../vault/frontmatter');
  const out = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md'))) {
    try {
      const { data, body } = fm.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      const ts = data.timestamp ? new Date(data.timestamp).toISOString() : null;
      if (!ts || (since && ts <= since)) continue;
      out.push({ title: f.replace(/\.md$/, ''), ts, involves: (data.involves || []).map((x) => String(x).replace(/[[\]]/g, '')), text: String(body).trim().replace(/\s+/g, ' ').slice(0, 400) });
    } catch (_) { /* unreadable note */ }
  }
  return out.sort((a, b) => (a.ts < b.ts ? -1 : 1)).slice(-max);
}

/**
 * What was said in chat since `since`, both sides (logs/conversation-<date>.jsonl), as ONE
 * note, so a lesson told in answers keeps its questions (a person's "it makes 3 sticks"
 * means little without "how many sticks does a plank give?").
 */
function conversationNote(logs, since, now = new Date()) {
  const lines = [];
  for (let k = 2; k >= 0; k--) {
    const d = new Date(now.getTime() - k * 86400000);
    const file = path.join(logs, `conversation-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.jsonl`);
    if (!fs.existsSync(file)) continue;
    for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!l.trim()) continue;
      try {
        const e = JSON.parse(l);
        if (since && e.ts <= since) continue;
        if (e.heard) lines.push({ ts: e.ts, text: `${e.to}: ${e.heard}` });
        if (e.question && e.answer) lines.push({ ts: e.ts, text: `MindBot asked: ${e.question} / ${e.from}: ${e.answer}` });
        if (e.said) lines.push({ ts: e.ts, text: `MindBot: ${e.said}` });
      } catch (_) { /* partial line */ }
    }
  }
  if (!lines.length) return null;
  lines.sort((a, b) => (a.ts < b.ts ? -1 : 1));
  return { title: `Conversation since ${lines[0].ts.slice(0, 16)}`, ts: lines[lines.length - 1].ts, involves: [], text: lines.map((x) => x.text).join(' | ').slice(0, 6000) };
}

function lessonsPrompt(layer, job, notes) {
  return [
    `You are teaching one layer of MindBot, a creature living in a small Minecraft world. This layer is ${layer.toUpperCase()}, a small language model. Its job, in its own words: "${job}"`,
    `Its acts (the only things it can ever choose): ${KEYS[layer].map((k) => `"${k}"`).join(', ')}.`,
    'Below are its memory notes since it was last taught: things it lived through, things it watched another being do, things people said to it.',
    'Pick out only the notes that carry a clear LESSON for this layer: a choice it should make in a kind of situation. A person showing it something once, or telling it, is a lesson worth taking. Most notes carry none: leave them out. Do not invent lessons the notes do not support.',
    'For each lesson give: "when", the kind of situation, described the way the layer would see it (time of day, health, food, shelter, what is near); "should", one of its acts exactly as written; and the note it came from.',
    '',
    ...notes.map((n, k) => `N${k + 1} [${n.ts}] ${n.title}: ${n.text}`),
    '',
    `Reply with JSON only: [{"note": "N3", "when": "...", "should": "<an act>", "lesson": "<one sentence>"}], at most ${MAX_LESSONS}, or [] if there are none.`,
  ].join('\n');
}

function checkPrompt(layer, lesson, cands) {
  return [
    `A lesson for MindBot's ${layer.toUpperCase()} layer: "${lesson.lesson}" In situations like: ${lesson.when}, it should choose "${lesson.should}".`,
    'Below are real moments from its life, each as the layer saw it, with its menu. For each, does the lesson apply there, so that choosing it would have been right? Say no wherever the situation differs in a way that matters (night instead of day, a hostile close, already fed, the act would be unwise here). When unsure, say no.',
    '',
    ...cands.map((c, k) => `#${k + 1} ${c.q.situation} Its menu: ${c.q.keys.join(', ')}.`),
    '',
    'Reply with JSON only: [{"id": 1, "applies": true | false}], one entry per moment.',
  ].join('\n');
}

const parseArray = (text) => {
  const raw = String(text || ''); const s = raw.indexOf('['); const e = raw.lastIndexOf(']');
  if (s < 0 || e <= s) return [];
  try { const v = JSON.parse(raw.slice(s, e + 1)); return Array.isArray(v) ? v : []; } catch (_) { return []; }
};
const words = (s) => new Set(String(s).toLowerCase().match(/[a-z]+/g) || []);

/** The top n of a ranking, each a distinct moment: not the same situation, not within APART_MS of another. */
function distinct(ranked, n) {
  const out = [];
  const seen = new Set();
  for (const c of ranked) {
    if (out.length >= n) break;
    const key = String(c.q.situation).replace(/\s+/g, ' ').trim();
    const t = Date.parse(c.q.ts);
    if (seen.has(key)) continue;
    if (!Number.isNaN(t) && out.some((o) => Math.abs(Date.parse(o.q.ts) - t) < APART_MS)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

/** Questions ranked by resemblance to the lesson's situation: embeddings if given, else shared words. */
async function rank(when, questions, embed = null) {
  if (embed && questions.length) {
    try {
      const vecs = await embed([when, ...questions.map((q) => q.situation)]);
      const [w, ...qs] = vecs;
      const cos = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return d / (Math.sqrt(na * nb) || 1); };
      return questions.map((q, k) => ({ q, score: cos(w, qs[k]) })).sort((a, b) => b.score - a.score);
    } catch (_) { /* no embeddings: shared words below */ }
  }
  const ww = words(when);
  return questions.map((q) => { const qw = words(q.situation); let n = 0; for (const x of ww) if (qw.has(x)) n += 1; return { q, score: n / (ww.size || 1) }; })
    .sort((a, b) => b.score - a.score);
}

/**
 * lessonsFromNotes({ layer, notes, questions, ask, embed, day, mcDayOf }) -> { lessons, rows, tally }
 * questions: the layer's logged questions (the pool a lesson reaches into). Pure apart from ask/embed.
 */
/**
 * refusedIndex(ticks) -> (key, ts) => true when that act was refused within REFUSED_NEAR_MS of ts.
 * A lesson must not be taught where its act could not be done (2026-11-19: "use a bed at dark"
 * reached the night the beds were stuck "occupied", refused all night).
 */
function refusedIndex(ticks) {
  const { keyOf } = require('../brain/layers');
  const by = new Map();
  for (const t of ticks || []) {
    if (!t.action || !t.result || t.result.ok !== false) continue;
    let k = keyOf(t.action);
    // The tick log keeps a bed act as plain "use" (no target): the reason names the bed.
    if (k === 'use' && /\bbed\b/.test(String(t.result.reason))) k = 'use bed';
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(Date.parse(t.ts));
  }
  return (key, ts) => {
    const xs = by.get(key);
    const t = Date.parse(ts);
    return !!xs && !Number.isNaN(t) && xs.some((x) => Math.abs(x - t) <= REFUSED_NEAR_MS);
  };
}

async function lessonsFromNotes({ layer = 'survival', notes, questions, ask, embed = null, day = null, mcDayOf = () => null, refused = () => false }) {
  const { JOB } = require('../brain/modelLayers');
  const tally = { notes: notes.length, lessons: 0, candidates: 0, rows: 0 };
  if (!notes.length) return { lessons: [], rows: [], tally };
  const pool = questions.filter((q) => q.layer === layer);
  const got = parseArray((await ask(lessonsPrompt(layer, JOB[layer], notes)) || {}).text);
  const lessons = [];
  for (const l of got.slice(0, MAX_LESSONS)) {
    if (!l || !KEYS[layer].includes(l.should) || !l.when) continue; // off its acts: not a lesson it can learn
    const note = notes[Number(String(l.note || '').replace(/\D/g, '')) - 1];
    lessons.push({ note: note ? note.title : null, when: String(l.when), should: l.should, lesson: String(l.lesson || '') });
  }
  tally.lessons = lessons.length;
  const rows = [];
  for (const [n, lesson] of lessons.entries()) {
    const cands = distinct(await rank(lesson.when, pool.filter((q) => q.keys.includes(lesson.should) && !refused(lesson.should, q.ts)), embed), CANDIDATES);
    lesson.candidates = cands.length;
    tally.candidates += cands.length;
    if (!cands.length) continue;
    const order2 = cands.map((c, k) => k).reverse();
    const a = new Map(parseArray((await ask(checkPrompt(layer, lesson, cands)) || {}).text).map((v) => [Number(v.id), v.applies === true]));
    const b2 = parseArray((await ask(checkPrompt(layer, lesson, order2.map((k) => cands[k]))) || {}).text);
    const b = new Map(b2.map((v) => [order2[Number(v.id) - 1] + 1, v.applies === true]));
    const applied = cands.filter((c, k) => a.get(k + 1) && b.get(k + 1));
    lesson.applied = applied.map((c) => c.q.ts);
    for (const c of applied) {
      rows.push({ id: `lesson-${day || 'day'}-${n + 1}-${c.q.ts}`, ts: c.q.ts, day, mcDay: mcDayOf(c.q.ts), job: c.q.job, situation: c.q.situation, memories: c.q.memories || [],
        keys: c.q.keys, acts: c.q.acts, label: lesson.should, why: `lesson: ${lesson.lesson}`, source: 'lesson', lesson: lesson.lesson, note: lesson.note });
    }
  }
  tally.rows = rows.length;
  return { lessons, rows, tally };
}

function lessonsReport(r) {
  if (!r.lessons.length) return `Lessons from ${r.tally.notes} notes: none.`;
  return [`Lessons from ${r.tally.notes} notes: ${r.lessons.length}, applied to ${r.tally.rows} of ${r.tally.candidates} similar moments.`, '',
    ...r.lessons.map((l) => `- **"${l.should}"**: ${l.lesson} (when ${l.when}; from [[${l.note}]]): applied to ${(l.applied || []).length} of ${l.candidates || 0} moments.`)].join('\n');
}

module.exports = { lessonsFromNotes, notesSince, conversationNote, distinct, refusedIndex, rank, lessonsPrompt, checkPrompt, lessonsReport, KEYS };
