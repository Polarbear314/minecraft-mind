// The teacher (docs/design-three-layers-and-a-teacher.md, step 1b): a larger model
// reads the moments that mattered in a layer's day and says, for each, what the
// layer should have chosen from the menu it really had. Its agreed verdicts are
// what the layer's weights later learn from (cortex/nightly_write.py).
//
//   node agent/src/learn/teacher.js --layer survival --days 2026-11-20 [--dry] [--out <dir>]
//     -> logs/layers/teacher/verdicts-<day>.jsonl  (every moment, both passes, the agreed verdict)
//        logs/layers/teacher/<layer>-rows-<day>.jsonl  (agreed verdicts as training rows)
//        logs/layers/teacher/<layer>-<day>.md  (to read)
//   --dry: pick the moments and print the prompt; Opus is not asked.
//
// The rows are NOT put where the nightly write reads them (logs/layers/write/):
// training on them is a separate, deliberate step (and waits on the terms check).
//
// Each night (nightlyTeach, from the bot's sleep with TEACHER=survival in agent/.env):
// the moments since the last teaching are judged, the verdicts kept and summarised in
// the vault's Lab/Teacher note. With TEACHER_TRAIN=on (off by default) the agreed rows
// are also put where the nightly write reads them, so the loop closes:
//   the layer acts -> what happened -> the teacher's verdicts -> rows -> the write -> the gate.
//
// Rules, given to the teacher and checked here:
//   1. Only the menu it had: "should" must be one of that question's own keys.
//   2. "uncertain" is a full answer: a bad outcome doesn't prove a bad choice.
//   3. "right" counts too: good choices are confirmed, not only mistakes corrected.
//   4. Asked twice, the moments in a different order: only verdicts that agree are kept.
//   5. Hindsight stays with the teacher: the row is the question as the layer saw it
//      (matched by its q stamp), never anything that came after.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const MAX_MOMENTS = 30;
const AFTER = 80; // ticks (~2 minutes) of what followed, shown to the teacher
// Not two moments within this many ticks (~45 s): one per episode. At 10, one death
// gave three moments in 30 seconds, so its lesson counted three times (2026-11-19).
const APART = 30;
const isDayTime = (t) => (t.tod != null ? t.tod < 12000 || t.tod >= 23000 : t.isDay !== false); // the isDay flag lags dusk
const DUSK = [11500, 13000];
const VERDICTS = ['right', 'should have', 'uncertain'];

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch (_) { /* partial */ }
  }
  return out;
}

/** What followed tick i, in words (health, food, shelter, deaths, what the body did). */
function followed(ticks, i, span = AFTER) {
  const t = ticks[i];
  let after = ticks.slice(i + 1, i + span + 1);
  if (!after.length) return 'the log ends here';
  // A death: what followed ends there (the respawn at full health would read as "no harm").
  let diedAt = -1;
  for (let k = 0; k < after.length; k++) {
    const p = k ? after[k - 1] : t; const c = after[k];
    if (p.health != null && c.health != null && p.health <= 6 && c.health === 20) { diedAt = k; break; }
  }
  const died = diedAt >= 0;
  if (died) after = after.slice(0, diedAt);
  if (!after.length) after = [t];
  const end = after[after.length - 1];
  let lost = 0;
  for (let k = 0; k < after.length; k++) {
    const p = k ? after[k - 1] : t; const c = after[k];
    if (p.health != null && c.health != null && c.health < p.health) lost += p.health - c.health;
  }
  const acts = {};
  for (const c of after) { const a = c.action || {}; const k = `${a.layer || '?'}: ${a.type}${a.at ? ` ${a.at}` : ''}`; acts[k] = (acts[k] || 0) + 1; }
  const night = after.filter((c) => c.tod != null && c.tod >= 13000 && c.tod < 23000);
  const parts = [];
  if (died) parts.push(`it DIED ${Math.round((diedAt + 1) * 1.5)} seconds later (health ${t.health} -> dead${lost ? `, after losing ${Math.round(lost)}` : ''})`);
  else parts.push(lost ? `lost ${Math.round(lost)} health (health ${t.health} -> ${end.health})` : `no harm (health ${t.health} -> ${end.health})`);
  if (t.food != null && end.food != null) parts.push(`food bar ${t.food} -> ${end.food}`);
  if (t.foodCarried != null && end.foodCarried != null) parts.push(`food carried ${t.foodCarried} -> ${end.foodCarried}`);
  if (night.length) parts.push(`${Math.round((100 * night.filter((c) => c.aff && c.aff.enclosed).length) / night.length)}% of the night ticks closed in`);
  const hostiles = after.filter((c) => (c.hostiles || []).some((h) => h.d != null && h.d <= 8)).length;
  if (hostiles) parts.push(`a hostile within 8 blocks on ${hostiles} ticks`);
  parts.push(`the body did: ${Object.entries(acts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} x${n}`).join(', ')}`);
  return parts.join('; ');
}

/**
 * The moments that mattered for Survival: each dusk, before every death and every
 * real hurt, hungry stretches, food in reach that the body didn't take, and a few
 * that went well. Only ticks whose Survival question is in the log (q stamp).
 */
function survivalMoments(ticks, byQ, { max = MAX_MOMENTS, endAt = ticks.length } = {}) {
  const ok = (i) => i < endAt && i >= 0 && (() => { const sh = ((ticks[i] || {}).action || {}).shadow; const q = sh && sh.survival && sh.survival.q; return !!(q && byQ.has(q)); })();
  const near = (i) => { for (let d = 0; d <= APART; d++) { if (ok(i - d)) return i - d; if (ok(i + d)) return i + d; } return -1; };
  const picked = [];
  const add = (i, kind) => {
    const j = near(i);
    if (j < 0 || picked.length >= max || picked.some((p) => Math.abs(p.i - j) < APART)) return;
    picked.push({ i: j, kind });
  };
  const n = ticks.length;
  const every = (xs, m, kind) => { for (let k = 0; k < xs.length; k += Math.max(1, Math.floor(xs.length / m))) add(xs[k], kind); };
  const died = (k) => k > 0 && ticks[k - 1].health != null && ticks[k - 1].health <= 6 && ticks[k].health === 20;
  for (let k = 1; k < n; k++) if (died(k)) add(Math.max(0, k - 12), 'shortly before it died');
  for (let k = 1; k < n; k++) {
    const lost = ticks.slice(k, k + 10).reduce((s, c, m) => { const p = ticks[k + m - 1]; return s + (p && p.health != null && c.health != null && c.health < p.health ? p.health - c.health : 0); }, 0);
    if (lost >= 4) { add(Math.max(0, k - 3), 'just before it was hurt'); k += 20; }
  }
  for (let k = 1; k < n; k++) {
    const t = ticks[k]; const p = ticks[k - 1];
    if (t.tod != null && p.tod != null && t.tod >= DUSK[0] && p.tod < DUSK[0]) add(k, 'dusk is coming');
    if (t.tod != null && p.tod != null && t.tod >= 12600 && p.tod < 12600) add(k, 'dusk');
  }
  // Settling in: the stretch after dusk when the body digs in and seals its roof. Those acts come
  // once a night against a whole night of "stay", so the write had 16 dig-below rows in two days
  // (2026-11-20); a few more of these moments a night give the weak answers something to learn from.
  const SETTLE = ['dig below', 'place above', 'place sides', 'place ahead'];
  const settling = [];
  for (let k = 0; k < n; k++) {
    const t = ticks[k];
    if (t.tod != null && t.tod >= 12000 && t.tod < 14000 && ok(k) && byQ.get(t.action.shadow.survival.q).keys.some((x) => SETTLE.includes(x))) settling.push(k);
  }
  every(settling, 4, 'settling in for the night');
  const hungry = [];
  const missed = [];
  for (let k = 0; k < n; k++) {
    if (!ok(k)) continue;
    const t = ticks[k];
    const keys = byQ.get(t.action.shadow.survival.q).keys;
    if (t.food != null && t.food <= 6 && isDayTime(t)) hungry.push(k);
    if (['eat', 'hunt', 'harvest', 'pickup'].some((x) => keys.includes(x)) && !['shelter', 'forage', 'survival'].includes(t.action.layer)) missed.push(k);
  }
  every(missed, 5, 'food in reach, and the body did something else');
  every(hungry, 5, 'hungry by day');
  const well = [];
  for (let k = 0; k < n; k += 40) if (ok(k) && !/lost|DIED/.test(followed(ticks, k)) && ticks[k].food >= 14) well.push(k);
  every(well, 4, 'an ordinary moment that went well');
  return picked.sort((a, b) => a.i - b.i).map((m, id) => {
    const t = ticks[m.i];
    const sh = t.action.shadow.survival;
    const q = byQ.get(sh.q);
    return { id: id + 1, i: m.i, ts: t.ts, kind: m.kind, q: sh.q, question: q, chose: sh.pick, p: sh.p, did: t.action, followed: followed(ticks, m.i) };
  });
}

function actWords(a) {
  return `${a.type}${a.at ? ` ${a.at}` : ''}${a.item ? ` ${a.item}` : ''}${a.target && a.target.name ? ` ${a.target.name}` : ''} (by ${a.layer || '?'})`;
}

function momentText(m) {
  const q = m.question;
  const menu = q.keys.map((k, n) => `"${k}" = ${q.acts[n]}`).join('; ');
  return [
    `#${m.id} [${m.kind}] at ${m.ts}`,
    `  What the layer was told: ${q.situation}`,
    `  Its menu: ${menu}`,
    `  It chose: "${m.chose}"${m.p != null ? ` (${Math.round(m.p * 100)}% sure)` : ''}`,
    `  What the body actually did: ${actWords(m.did)}`,
    `  Over the next 2 minutes: ${m.followed}`,
  ].join('\n');
}

function teacherPrompt(layer, job, moments) {
  return [
    `You are teaching one layer of MindBot, a creature living in a small Minecraft world. Its behaviour comes from a stack of layers; this one is ${layer.toUpperCase()}, a small language model. Its job, in its own words: "${job}"`,
    'Each moment below shows what the layer was told, its menu (the only things it could choose), what it chose, what the body actually did (other layers may have acted), and what followed over the next two minutes.',
    'For each moment, give one verdict:',
    '  - "right": its choice was right here.',
    '  - "should have": it should have chosen another option, which you name. It must be one of that moment\'s menu keys, exactly as written.',
    '  - "uncertain": you cannot tell. A bad outcome does not by itself mean a bad choice, and a good one does not prove it was right. Say "uncertain" whenever the evidence is thin.',
    'Judge by the creature\'s good: stay alive and unhurt, be fed, carry food into the night, be closed in at night. What followed is evidence for you, but the layer will only ever see what it was told at that moment, so name a choice that was sensible from what it knew.',
    'Your verdicts become training examples. Whether a retrained layer is kept is decided by how the creature fares afterwards, not by you.',
    '',
    ...moments.map(momentText),
    '',
    'Reply with JSON only: [{"id": 1, "verdict": "right" | "should have" | "uncertain", "should": "<a menu key, for right and should have>", "why": "<one sentence>"}, ...], one entry per moment.',
  ].join('\n');
}

function parseVerdicts(text) {
  const raw = String(text || '');
  const s = raw.indexOf('['); const e = raw.lastIndexOf(']');
  if (s < 0 || e <= s) return [];
  try { const v = JSON.parse(raw.slice(s, e + 1)); return Array.isArray(v) ? v : []; } catch (_) { return []; }
}

/** A verdict made checkable: { verdict, should } with "should" on that moment's menu, else uncertain. */
function check(v, m) {
  if (!v || !VERDICTS.includes(v.verdict) || v.verdict === 'uncertain') return { verdict: 'uncertain', should: null, why: v && v.why };
  const should = v.verdict === 'right' ? (v.should || m.chose) : v.should;
  if (!m.question.keys.includes(should)) return { verdict: 'uncertain', should: null, why: `not on its menu: ${should}`, offMenu: true };
  return { verdict: should === m.chose ? 'right' : 'should have', should, why: v.why || '' };
}

const shuffled = (xs, seed) => {
  const a = xs.slice(); let s = seed;
  for (let k = a.length - 1; k > 0; k--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
  return a;
};

/**
 * teach({ layer, ticks, questions, ask, day, mcDayOf, dry }) -> { moments, prompts, verdicts, rows, tally }
 * ask(prompt) -> Promise<{ text, by }>. Pure apart from ask.
 */
async function teach({ layer = 'survival', ticks, questions, ask, day = null, mcDayOf = () => null, dry = false, endAt = ticks.length }) {
  const { JOB } = require('../brain/modelLayers');
  const byQ = new Map(questions.filter((q) => q.layer === layer).map((q) => [q.ts, q]));
  if (layer !== 'survival') throw new Error(`no moments chosen for ${layer} yet`);
  const moments = survivalMoments(ticks, byQ, { endAt });
  const prompts = [teacherPrompt(layer, JOB[layer], moments), teacherPrompt(layer, JOB[layer], shuffled(moments, 7))];
  if (dry || !moments.length) return { moments, prompts, verdicts: [], rows: [], tally: { moments: moments.length } };
  const passes = [];
  for (const prompt of prompts) {
    const reply = await ask(prompt);
    passes.push({ by: reply && reply.by, got: new Map(parseVerdicts(reply && reply.text).map((v) => [Number(v.id), v])) });
  }
  const verdicts = moments.map((m) => {
    const a = check(passes[0].got.get(m.id), m);
    const b = check(passes[1].got.get(m.id), m);
    const agreed = a.verdict !== 'uncertain' && a.should === b.should && a.verdict === b.verdict;
    return { id: m.id, ts: m.ts, q: m.q, kind: m.kind, chose: m.chose, did: actWords(m.did), followed: m.followed, passes: [a, b], by: passes.map((x) => x.by),
      verdict: agreed ? a.verdict : 'uncertain', should: agreed ? a.should : null, why: agreed ? a.why : (a.verdict === 'uncertain' && b.verdict === 'uncertain' ? 'uncertain both times' : 'the two passes disagreed') };
  });
  const rows = verdicts.filter((v) => v.should).map((v) => {
    const q = byQ.get(v.q); // the question as the layer saw it: nothing from after
    return { id: `teacher-${day || 'day'}-${v.id}`, ts: v.ts, day, mcDay: mcDayOf(v.ts), job: q.job, situation: q.situation, memories: q.memories || [], keys: q.keys, acts: q.acts,
      label: v.should, why: v.why, source: 'teacher', verdict: v.verdict, by: v.by[0] };
  });
  const tally = { moments: moments.length, right: verdicts.filter((v) => v.verdict === 'right').length, shouldHave: verdicts.filter((v) => v.verdict === 'should have').length,
    uncertain: verdicts.filter((v) => v.verdict === 'uncertain').length, offMenu: verdicts.reduce((s, v) => s + v.passes.filter((x) => x.offMenu).length, 0) };
  return { moments, prompts, verdicts, rows, tally };
}

function report(layer, day, out) {
  const lines = [`# What the teacher taught ${layer}, ${day}`, '', `${out.tally.moments} moments: ${out.tally.right} right, ${out.tally.shouldHave} should have chosen otherwise, ${out.tally.uncertain} uncertain or disagreed${out.tally.offMenu ? ` (${out.tally.offMenu} answers named something off the menu)` : ''}.`, ''];
  for (const v of out.verdicts) {
    lines.push(`- **#${v.id} ${v.kind}** (${v.ts.slice(11, 19)}): chose "${v.chose}"; the body did ${v.did}. → **${v.verdict}${v.should && v.verdict !== 'right' ? `: "${v.should}"` : ''}**. ${v.why || ''}`);
    lines.push(`  - What followed: ${v.followed}`);
  }
  return lines.join('\n') + '\n';
}

const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const MIN_TICKS = 100; // fewer new ticks than this: nothing worth teaching yet

/**
 * nightlyTeach({ layer, logs, ask, now, train, vaultPath, mcDayOf }) -> { layer, skipped? | tally, rowsFile, trained }
 * The moments since the last teaching (logs/layers/teacher/<layer>-state.json), judged
 * and kept. The last 2 minutes wait for next time: what followed them isn't in yet.
 */
async function nightlyTeach({ layer = 'survival', logs = path.join(ROOT, 'logs'), ask, now = new Date(), train = false, vaultPath = null, mcDayOf = () => null, embed = null }) {
  const out = path.join(logs, 'layers', 'teacher');
  const stateFile = path.join(out, `${layer}-state.json`);
  let last = null;
  try { last = JSON.parse(fs.readFileSync(stateFile, 'utf8')).lastTs || null; } catch (_) { /* first night */ }
  const days = [];
  for (let d = new Date(last ? Date.parse(last) : now.getTime()); localDate(d) <= localDate(now); d = new Date(d.getTime() + 86400000)) days.push(localDate(d));
  if (!days.includes(localDate(now))) days.push(localDate(now));
  const ticks = days.flatMap((d) => readJsonl(path.join(logs, `ticks-${d}.jsonl`))).filter((t) => t.action && (!last || t.ts > last)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const questions = days.flatMap((d) => readJsonl(path.join(logs, `questions-${d}.jsonl`)));
  const endAt = ticks.length - AFTER;
  if (endAt < MIN_TICKS) return { layer, skipped: `only ${Math.max(0, endAt)} new ticks to teach from` };
  const run = `${localDate(now)}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const r = await teach({ layer, ticks, questions, ask, day: run, mcDayOf, endAt });
  if (r.moments.length && !r.verdicts.some((v) => v.passes.some((x) => x.verdict !== 'uncertain' || x.why))) {
    return { layer, skipped: 'the teacher gave no verdicts (not answering?): these moments wait for next time', tally: r.tally };
  }
  // Lessons from the notes written since the last teaching (learn/lessons.js): one thing
  // watched or told, applied by the teacher to similar moments of the last three days.
  let L = { lessons: [], rows: [], tally: { notes: 0, lessons: 0, rows: 0 } };
  try {
    const { lessonsFromNotes, notesSince } = require('./lessons');
    const { conversationNote } = require('./lessons');
    const talk = conversationNote(logs, last, now);
    const notes = notesSince(vaultPath, last).concat(talk ? [talk] : []);
    const pool = [];
    const poolTicks = [];
    for (let k = 2; k >= 0; k--) {
      const d = localDate(new Date(now.getTime() - k * 86400000));
      pool.push(...readJsonl(path.join(logs, `questions-${d}.jsonl`)));
      poolTicks.push(...readJsonl(path.join(logs, `ticks-${d}.jsonl`)));
    }
    const { refusedIndex } = require('./lessons');
    L = await lessonsFromNotes({ layer, notes, questions: pool, ask, embed, day: run, mcDayOf, refused: refusedIndex(poolTicks) });
  } catch (err) { L.error = err.message; }
  r.rows = r.rows.concat(L.rows);
  r.tally.lessons = L.tally.lessons;
  r.tally.lessonRows = L.tally.rows;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `verdicts-${run}.jsonl`), r.verdicts.map((v) => JSON.stringify(v)).join('\n') + (r.verdicts.length ? '\n' : ''));
  const rowsFile = path.join(out, `${layer}-rows-${run}.jsonl`);
  fs.writeFileSync(rowsFile, r.rows.map((x) => JSON.stringify(x)).join('\n') + (r.rows.length ? '\n' : ''));
  const md = `${report(layer, run, r)}\n${require('./lessons').lessonsReport(L)}\n`;
  if (L.lessons.length) fs.writeFileSync(path.join(out, `lessons-${run}.jsonl`), L.lessons.map((x) => JSON.stringify(x)).join('\n') + '\n');
  fs.appendFileSync(path.join(out, `${layer}-${localDate(now)}.md`), md + '\n');
  try { require('../vault/labNotes').appendLab(vaultPath, 'Teacher', md.replace(/^# /, '## ')); } catch (_) { /* no vault: logs/ has it */ }
  // The fast path: each checked lesson also becomes a note the layer reads in its questions
  // (vault/lessonStore.js), so it helps from now on, before any weight write.
  r.tally.lessonNotes = 0;
  for (const l of L.lessons) {
    try { if (require('../vault/lessonStore').writeLesson(vaultPath, { layer, ...l }, { now })) r.tally.lessonNotes++; } catch (_) { /* the rows still carry it */ }
  }
  // Closing the loop (off until TEACHER_TRAIN=on): the agreed rows go where the nightly write reads them.
  let trained = false;
  if (train && r.rows.length) {
    const write = path.join(logs, 'layers', 'write');
    fs.mkdirSync(write, { recursive: true });
    fs.writeFileSync(path.join(write, `${layer}-rows-teacher-${run}.jsonl`), r.rows.map((x) => JSON.stringify(x)).join('\n') + '\n');
    trained = true;
  }
  fs.writeFileSync(stateFile, JSON.stringify({ lastTs: ticks[endAt - 1].ts, ran: now.toISOString(), tally: r.tally }));
  return { layer, tally: r.tally, rowsFile, trained, by: r.verdicts[0] && r.verdicts[0].by };
}

/**
 * mcDayIndex() -> (ts) => Minecraft day | null, for a tick's time OR a question's (q) time.
 * A lesson row carries its question's time, which no tick has: until 2026-11-20 every lesson
 * row the nightly teacher made had no day, and the write (which needs one) dropped them all.
 * A question is on the day of the tick that used its answer, else of the last tick before it.
 */
function mcDayIndex(ticks = null) {
  const { splitDays, readTicks } = require('../tools/days');
  const mc = new Map();
  const times = [];
  splitDays(ticks || readTicks()).forEach((d, k) => {
    for (const t of d) {
      mc.set(t.ts, k + 1);
      times.push([Date.parse(t.ts), k + 1]);
      const sh = t.action && t.action.shadow;
      for (const a of Object.values(sh || {})) if (a && a.q && !mc.has(a.q)) mc.set(a.q, k + 1);
    }
  });
  times.sort((a, b) => a[0] - b[0]);
  return (ts) => {
    if (mc.has(ts)) return mc.get(ts);
    const at = Date.parse(ts);
    let lo = 0; let hi = times.length - 1; let found = null;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (times[m][0] <= at) { found = times[m]; lo = m + 1; } else hi = m - 1; }
    return found && at - found[0] <= 5 * 60 * 1000 ? found[1] : null; // the bot was away longer: no day
  };
}

/** Fill in the Minecraft day of rows written without one (logs/layers/write/<layer>-rows-teacher-*.jsonl). */
function fillDays({ logs = path.join(ROOT, 'logs'), mcDayOf = mcDayIndex() } = {}) {
  const dir = path.join(logs, 'layers', 'write');
  const out = { files: 0, filled: 0, still: 0 };
  for (const f of fs.readdirSync(dir).filter((x) => /-rows-teacher-.*\.jsonl$/.test(x))) {
    const rows = readJsonl(path.join(dir, f));
    let changed = 0;
    for (const r of rows) {
      if (r.mcDay) continue;
      const d = mcDayOf(r.ts);
      if (d) { r.mcDay = d; changed++; } else out.still++;
    }
    if (changed) { fs.writeFileSync(path.join(dir, f), rows.map((x) => JSON.stringify(x)).join('\n') + '\n'); out.files++; out.filled += changed; }
  }
  return out;
}

const LOCK_MS = 45 * 60 * 1000; // a teacher run older than this is taken to have died

/**
 * The night's teaching in its OWN process (node teacher.js --nightly --layers survival
 * [--train] [--write survival] [--endpoint url]), started detached by the bot's sleep
 * (startNightlyTeacher): a reconnect of the bot no longer kills it mid-run (2026-11-19:
 * the connection reset seconds after the teacher started, and the night's teaching was lost).
 * A lock keeps two from running at once. In the loop's order, the weight write starts after it.
 */
async function nightly({ layers, train, write, endpoint, logs = path.join(ROOT, 'logs'), ask, runWrite = null, vaultPath = process.env.VAULT_PATH || null, now = () => new Date() }) {
  const lock = path.join(logs, 'layers', 'teacher', 'nightly.lock');
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  try {
    const held = JSON.parse(fs.readFileSync(lock, 'utf8'));
    if (now().getTime() - Date.parse(held.ts) < LOCK_MS) return { skipped: `another teacher is running (pid ${held.pid}, since ${held.ts})` };
  } catch (_) { /* no lock */ }
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, ts: now().toISOString() }));
  const results = [];
  try {
    let mcDayOf = () => null;
    try { mcDayOf = mcDayIndex(); } catch (_) { /* none */ }
    for (const layer of layers) {
      try {
        let embed = null;
        try { const m = (process.env.EMBED_MODEL || '').trim(); if (m) embed = require('../vault/memory').ollamaEmbedder({ model: m }); } catch (_) { /* shared words instead */ }
        const r = await nightlyTeach({ layer, logs, ask, train, vaultPath, now: now(), mcDayOf, embed });
        results.push(r);
        console.log(`[teacher] ${r.skipped ? `${layer}: ${r.skipped}` : `${layer}: ${r.tally.moments} moments, ${r.tally.right} right, ${r.tally.shouldHave} corrected, ${r.tally.uncertain} uncertain; ${r.tally.lessons || 0} lesson(s) from notes, applied to ${r.tally.lessonRows || 0} moments${r.trained ? '; rows go to the weight write' : ' (not trained on: TEACHER_TRAIN is off)'}`}`);
      } catch (err) { results.push({ layer, error: err.message }); console.log(`[teacher] ${layer} failed: ${err.message}`); }
    }
    if (write && write.length) {
      const rs = await (runWrite || require('./nightlyWrite').runNightlyWrite)({ layers: write, endpoint });
      for (const r of rs) console.log(`[teacher] then the weight write: ${r.error ? `${r.layer} failed: ${r.error}` : `${r.layer} labelled, writing in its own process (log ${r.log})`}`);
      results.push({ write: rs });
    }
  } finally {
    try { fs.unlinkSync(lock); } catch (_) { /* gone */ }
  }
  return { results };
}

/** From the bot's sleep: start the night's teaching (and then the write) detached. Returns { pid, log }. */
function startNightlyTeacher({ layers, train = false, write = [], endpoint, spawnImpl = require('child_process').spawn, logs = path.join(ROOT, 'logs'), now = new Date() }) {
  const dir = path.join(logs, 'layers', 'teacher');
  fs.mkdirSync(dir, { recursive: true });
  const log = path.join(dir, `nightly-${localDate(now)}.log`);
  const fd = fs.openSync(log, 'a');
  const args = [__filename, '--nightly', '--layers', layers.join(','), ...(train ? ['--train'] : []), ...(write.length ? ['--write', write.join(',')] : []), ...(endpoint ? ['--endpoint', endpoint] : [])];
  try {
    const p = spawnImpl(process.execPath, args, { cwd: ROOT, detached: true, windowsHide: true, stdio: ['ignore', fd, fd] });
    if (p && typeof p.unref === 'function') p.unref(); // survives the bot reconnecting
    return { pid: p && p.pid, log };
  } finally {
    try { fs.closeSync(fd); } catch (_) { /* fine */ }
  }
}

async function main() {
  require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env') });
  const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
  if (process.argv.includes('--fill-days')) { console.log(JSON.stringify(fillDays())); return; }
  if (process.argv.includes('--nightly')) {
    const { loadBrainMap } = require('../brain/brainMap');
    const { claudeProvider } = require('../brain/providers');
    const opus = claudeProvider({ model: loadBrainMap().hippocampus.model || 'opus', timeoutMs: 300000 }); // Opus only: no fallback teacher
    console.log(`[teacher] ${new Date().toISOString()} nightly run (pid ${process.pid})`);
    const r = await nightly({ layers: (arg('layers', 'survival') || '').split(',').filter(Boolean), train: process.argv.includes('--train'),
      write: (arg('write', '') || '').split(',').filter(Boolean), endpoint: arg('endpoint', 'http://127.0.0.1:3010'), ask: (p) => opus.ask(p) });
    if (r.skipped) console.log(`[teacher] ${r.skipped}`);
    return;
  }
  const layer = arg('layer', 'survival');
  const days = (arg('days', '') || '').split(',').filter(Boolean);
  const logs = arg('logs', path.join(ROOT, 'logs'));
  const out = arg('out', path.join(logs, 'layers', 'teacher'));
  const dry = process.argv.includes('--dry');
  const { loadBrainMap } = require('../brain/brainMap');
  const { claudeProvider } = require('../brain/providers');
  // Opus and only Opus: no fallback to a local model (a different teacher would teach something else).
  const provider = claudeProvider({ model: loadBrainMap().hippocampus.model || 'opus', timeoutMs: 300000 });
  const { splitDays, readTicks } = require('../tools/days');
  const mc = new Map();
  try { splitDays(readTicks()).forEach((d, k) => { for (const t of d) mc.set(t.ts, k + 1); }); } catch (_) { /* no Minecraft days */ }
  fs.mkdirSync(out, { recursive: true });
  for (const day of days) {
    const ticks = readJsonl(path.join(logs, `ticks-${day}.jsonl`)).filter((t) => t.action);
    const questions = readJsonl(path.join(logs, `questions-${day}.jsonl`));
    const r = await teach({ layer, ticks, questions, day, dry, ask: (p) => provider.ask(p), mcDayOf: (ts) => mc.get(ts) || null });
    if (dry) {
      console.log(`[teacher] ${layer} ${day}: ${r.moments.length} moments (dry: Opus not asked)\n`);
      console.log(r.prompts[0]);
      continue;
    }
    fs.writeFileSync(path.join(out, `verdicts-${day}.jsonl`), r.verdicts.map((v) => JSON.stringify(v)).join('\n') + (r.verdicts.length ? '\n' : ''));
    fs.writeFileSync(path.join(out, `${layer}-rows-${day}.jsonl`), r.rows.map((x) => JSON.stringify(x)).join('\n') + (r.rows.length ? '\n' : ''));
    fs.writeFileSync(path.join(out, `${layer}-${day}.md`), report(layer, day, r));
    console.log(`[teacher] ${layer} ${day}: ${JSON.stringify(r.tally)} -> ${out}`);
  }
}

if (require.main === module) main().catch((err) => { console.error(err); process.exit(1); });
module.exports = { mcDayIndex, fillDays, teach, nightlyTeach, nightly, startNightlyTeacher, survivalMoments, followed, teacherPrompt, parseVerdicts, check, report, MIN_TICKS, AFTER };
