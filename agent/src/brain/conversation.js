// Talking with people in the game's chat (MIND=layers): MindBot answers what is said to
// it, and asks the people near it questions when something is worth asking about. Like
// the narrator, it never moves the body: the behaviour stack does that, and what is said
// reaches the mind only as memory (so the learning experiment stays clean).
//
// What it is for (docs/design-three-layers-and-a-teacher.md, "lessons from experience"):
// when it asks a question and the person answers, the question and the answer are kept
// together as ONE Experience note ("I asked GiantAxe619 how to get food when starving;
// they said: hunt a pig"), so the teacher can read the lesson whole at dawn and apply it
// to the moments it fits.
//
// It asks only with a person within reach, at most every ASK_EVERY_MS, and only about
// something that happened: an act it had to give up on, a death, a long hunger, or
// something it watched them do.
const { situationWords } = require('./narrator');

const ASK_EVERY_MS = 4 * 60 * 1000;
const ANSWER_WITHIN_MS = 3 * 60 * 1000;
const MIN_GAP_MS = 3000; // between two things it says
const NEAR = 16;
const MAX_SAY = 200;
const HISTORY = 8;

const actWords = (a) => `${a.type}${a.at ? ` ${a.at}` : ''}${a.item ? ` ${a.item}` : ''}${a.target && a.target.name ? ` ${a.target.name}` : a.target === 'bed' ? ' bed' : ''}`
  + (a.result && a.result.ok === false ? ` (couldn't: ${a.result.reason})` : '');
const clean = (t) => String(t || '').replace(/^["'\s]+|["'\s]+$/g, '').replace(/\s+/g, ' ').slice(0, MAX_SAY);

function replyPrompt({ player, message, situation, recent, history }) {
  return [
    `You are MindBot, a creature living in a small Minecraft world, talking with ${player} in the game's chat.`,
    'Speak in the first person, plainly and briefly: one or two short sentences, under 200 characters. You do not steer your body from here (it moves by itself); you can say what you are doing, what you remember, how you feel, and ask.',
    'If they explain how to do something, say back in your own words what you understood, and ask about anything unclear. Be honest: never claim you did or will do something you cannot know.',
    `Right now: ${situation}`,
    `What my body has just been doing (oldest first): ${recent.join('; ') || 'nothing yet'}.`,
    history.length ? `The conversation so far:\n${history.map((h) => `${h.who}: ${h.text}`).join('\n')}` : '',
    `${player} just said: "${message}"`,
    'Reply with your words only.',
  ].filter(Boolean).join('\n');
}

function questionPrompt({ player, topic, situation, recent }) {
  return [
    `You are MindBot, a creature living in a small Minecraft world. ${player} is nearby, and you can learn from them.`,
    `Something just happened that you would like to do better: ${topic}.`,
    `Right now: ${situation}`,
    `What my body has just been doing (oldest first): ${recent.join('; ') || 'nothing yet'}.`,
    `Ask ${player} ONE short question (under 120 characters), in the first person, that would help you do better next time. Plain words, no greeting.`,
    'Reply with the question only.',
  ].join('\n');
}

/**
 * createConversation({ provider, sendChat, writeNote, log, now, askEveryMs })
 *   .observe(o, action, drives)   once per tick (after the decision)
 *   .heard(username, message)     for every chat line from someone else
 * provider.ask(prompt) -> { text }; sendChat(text); writeNote({ title, involves, body, timestamp }).
 */
function createConversation({ provider, sendChat, writeNote = () => {}, log = () => {}, now = () => Date.now(), askEveryMs = ASK_EVERY_MS }) {
  const recent = [];
  const history = [];
  let last = { o: null, drives: null };
  let pending = null; // { player, text, at, topic }
  let lastAsked = 0;
  let lastSaid = 0;
  let busy = false;
  let topic = null; // what happened worth asking about: { text, at }
  let starving = 0;
  let wasHealth = null;

  const say = (text, kind, extra = {}) => {
    const t = clean(text);
    if (!t) return null;
    sendChat(t);
    lastSaid = now();
    history.push({ who: 'MindBot', text: t });
    while (history.length > HISTORY) history.shift();
    try { log({ ts: new Date(now()).toISOString(), kind, said: t, ...extra }); } catch (_) { /* a log only */ }
    return t;
  };
  const players = (o) => (o && o.nearbyEntities || []).filter((e) => e.isPlayer && (e.distance == null || e.distance <= NEAR));

  function observe(o, action, drives) {
    last = { o, drives };
    if (action) { recent.push(action); while (recent.length > 6) recent.shift(); }
    // Something worth asking about.
    if (action && action.setAside && action.setAside.length) topic = { text: `I kept trying to "${action.setAside[0]}" and it never worked, so I gave up on it for a while`, at: now() };
    if (wasHealth != null && wasHealth <= 6 && o.health === 20) topic = { text: 'I just died', at: now() };
    wasHealth = o.health;
    starving = o.food != null && o.food <= 3 ? starving + 1 : 0;
    if (starving === 60) topic = { text: 'I have been starving for a while and could not find food', at: now() };
    maybeAsk(o);
  }

  function maybeAsk(o) {
    const near = players(o);
    if (!near.length || !topic || busy || pending || now() - lastAsked < askEveryMs || now() - lastSaid < MIN_GAP_MS) return;
    if (now() - topic.at > 2 * 60 * 1000) { topic = null; return; } // old news
    const player = near[0].username || near[0].name;
    const about = topic.text;
    topic = null;
    busy = true;
    lastAsked = now();
    Promise.resolve()
      .then(() => provider.ask(questionPrompt({ player, topic: about, situation: situationWords(o, last.drives), recent: recent.map(actWords) })))
      .then((reply) => {
        const q = say(reply && reply.text, 'question', { to: player, about });
        if (q) pending = { player, text: q, at: now(), topic: about };
      })
      .catch(() => {})
      .finally(() => { busy = false; });
  }

  function heard(username, message) {
    const text = String(message || '').trim();
    if (!text) return;
    history.push({ who: username, text });
    while (history.length > HISTORY) history.shift();
    // An answer to its question: kept with the question, as one memory the teacher can read whole.
    if (pending && pending.player === username && now() - pending.at <= ANSWER_WITHIN_MS) {
      try {
        writeNote({ title: `Asked ${username} ${pending.text.slice(0, 50)}`, involves: [username], timestamp: new Date(now()),
          body: `Something had happened: ${pending.topic}. I asked ${username}: "${pending.text}" ${username} answered: "${text}"` });
      } catch (_) { /* the chat note still keeps what was said */ }
      try { log({ ts: new Date(now()).toISOString(), kind: 'answer', from: username, question: pending.text, answer: text }); } catch (_) { /* log only */ }
      pending = null;
    }
    if (busy) return;
    busy = true;
    const o = last.o;
    Promise.resolve()
      .then(() => provider.ask(replyPrompt({ player: username, message: text, situation: o ? situationWords(o, last.drives) : 'I am not sure where I am yet.', recent: recent.map(actWords), history: history.slice(0, -1) })))
      .then((reply) => { say(reply && reply.text, 'reply', { to: username, heard: text }); })
      .catch(() => {})
      .finally(() => { busy = false; });
  }

  return { observe, heard, _state: () => ({ pending, lastAsked, topic, history: history.slice() }) };
}

module.exports = { createConversation, replyPrompt, questionPrompt };
