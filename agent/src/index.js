// Entry point: connect to a real Minecraft Java Edition server and start thinking.
const mineflayer = require('mineflayer');
const { pathfinder, Movements } = require('mineflayer-pathfinder');
const config = require('./config');
const Drives = require('./drives/drives');
const { tick, getFoundingGoal } = require('./loop');
const { createLlmDecide } = require('./decision/llmDecide');
const { createClaudeCodeDecide } = require('./decision/claudeCodeDecide');
const { createDreamer } = require('./reflection/dream');
const { createChatChannel } = require('./perception/chatChannel');
const { attachObserver } = require('./observation/liveObserver');
const { attachWorldBorder } = require('./perception/worldBorder');
const { createBodyJournal } = require('./reflection/bodyJournal');
const { loadBrainMap, regionProvider, describe: describeBrain } = require('./brain/brainMap');
const { textAsk, localProvider } = require('./brain/providers');
const { createBlackboard } = require('./brain/blackboard');
const { createAmygdala, createInnerVoice, createRumination } = require('./brain/regions');
const { createArbiter } = require('./brain/arbiter');
const { createLayerStack, learnedLoader } = require('./brain/layers');
const { createNarrator } = require('./brain/narrator');
const { toAction } = require('./decision/llmDecide');
const { onExperience } = require('./vault/experienceLog');
const { ensureInheritance } = require('./vault/inheritance');
const { createReflexes } = require('./decision/reflexes');
const { createRcon } = require('./brain/rcon');
const path = require('path');
const { createWorldGrowth, advancementsFile, earnedAdvancements } = require('./brain/worldGrowth');
const { createPlanRunner } = require('./brain/planRunner');

// The brain map (agent/brain-map.json): which mind runs each brain region.
const brain = loadBrainMap();
const claudeMode = config.decisionMode === 'claude-code';
// MIND=layers: the behaviour stack decides by day; Claude only dreams.
const layersMode = config.mind === 'layers';
// OWN_LIFE=on (mission plan, docs/mission-plan-deadline-2026-11-29.md, 11-25): it learns from nothing but its own
// life. No Claude dream notes, no Opus review or teacher, no Claude narration; sleep (consolidation, forgetting) and
// the nightly own-outcome weight write still run every dawn. Unset: unchanged.
const ownLife = layersMode && (process.env.OWN_LIFE || '').trim().toLowerCase() === 'on';

// The blackboard every region reads and writes, all at once (brain/blackboard.js).
// It also writes logs/brain-live.json every second for the brain view.
const blackboard = createBlackboard({ logDir: config.decisionLogDir });

// Phase 2: born knowing the basics (Inheritance/ notes), survival reflexes,
// and a world border that grows as it thrives (docs/design-born-knowing.md).
const nature = brain.nature || {};
if (nature.bornKnowing) {
  const added = ensureInheritance(config.vaultPath);
  if (added.length) console.log(`[mind] Born knowing: wrote ${added.join(', ')} into Inheritance/.`);
}
const reflexes = nature.reflexes ? createReflexes() : null;
const growth = nature.growth && config.rcon.password
  ? createWorldGrowth({
    vaultPath: config.vaultPath,
    rcon: createRcon({ port: config.rcon.port, password: config.rcon.password }),
    startSize: nature.startBorder || 128,
    fixed: Number(nature.fixedBorder) || null, // a controlled experiment: the world held at this size
    center: Array.isArray(nature.fixedCenter) ? nature.fixedCenter.map(Number) : null, // ... around this point (the village)
    // The world grows for real advancements (the server's own record of them),
    // not for surviving nights. SERVER_DIR overrides the repo's server/ folder.
    readEarned: () => {
      const serverDir = (process.env.SERVER_DIR || '').trim() || path.resolve(__dirname, '..', '..', 'server');
      const file = advancementsFile(serverDir, config.username);
      return file ? earnedAdvancements(file) : null;
    },
  })
  : null;
if (growth) growth.hold().catch(() => {});
// A small held world gets the whole night's monsters inside it: keep them to nature.hostileCap.
if (nature.fixedBorder && nature.hostileCap && config.rcon.password) {
  require('./brain/thinMobs').startThinning({ rcon: createRcon({ port: config.rcon.port, password: config.rcon.password }),
    center: nature.fixedCenter || [0, 0], size: nature.fixedBorder, cap: nature.hostileCap });
  console.log(`[world] night kept to ${nature.hostileCap} hostiles inside the border`);
}
if (nature.growth && !growth) console.log('[mind] World growth is on but RCON_PASSWORD is not set in agent/.env: the border will not grow.');
blackboard.start();
onExperience((title) => blackboard.fire('temporal', `remembered: ${title}`));

// Claude decision layers: 'llm' calls the API each tick; 'claude-code' shells
// out to the Claude Code CLI (account login, no API key) with a throttle.
const llmDecideFn = layersMode
  ? undefined
  : config.decisionMode === 'llm'
    ? createLlmDecide({ apiKey: config.anthropicKey, model: config.llmModel, vaultPath: config.vaultPath })
    : claudeMode
      ? createClaudeCodeDecide({
        model: brain.cortex.model,
        vaultPath: config.vaultPath,
        minIntervalMs: config.llmMinIntervalMs,
        // Claude's chosen course of action stands until it is asked again (only
        // real danger breaks it), so a plan like "hit the pig until it falls"
        // isn't stomped by instinct's wandering seconds later.
        holdMs: config.llmMinIntervalMs,
        logDir: config.decisionLogDir,
        onThink: (stage, info) => {
          if (stage === 'asking') {
            blackboard.fire('thalamus', 'passed the latest signals from the rest of the mind up to the cortex');
            blackboard.fire('frontal', `deliberating (${info.model})…`);
            blackboard.fire('callosum', `cortex → claude:${info.model}`);
          }
        },
      })
      : undefined;

// The arbiter: each tick the body acts on brainstem emergencies first, then
// Claude's plan, then the inner voice's fresh urge, then plain instinct.
// Plans (docs/design-plans-and-skills.md): dreamed goals come with a program
// of the body's own primitives and a test; the runner carries one across ticks.
const planRunner = (claudeMode || layersMode) && nature.plans !== false
  ? createPlanRunner({ vaultPath: config.vaultPath, logDir: config.decisionLogDir, blackboard })
  : null;
// MIND=layers with Claude available: Claude narrates (the stream of thought)
// but never decides (brain/narrator.js).
const narrator = layersMode && claudeMode && !ownLife
  ? createNarrator({ provider: regionProvider(brain, 'cortex', { timeoutMs: 60000 }), blackboard, logDir: config.decisionLogDir })
  : null;
// Stage 6: Make, Shelter and Gather as language models (4B/3B/2B), each
// reading its own top memories (embedding retrieval) and scoring its menu.
const modelLayers = layersMode && (config.upperLayers !== 'off' || Object.values(config.layerModes).some((m) => m !== 'off')) ? (() => {
  const { createModelLayers } = require('./brain/modelLayers');
  const { createMemory, ollamaEmbedder } = require('./vault/memory');
  const model = (process.env.EMBED_MODEL || '').trim();
  const memory = createMemory({
    vaultPath: config.vaultPath,
    embed: model ? ollamaEmbedder({ model }) : null,
    cacheFile: model ? path.resolve(__dirname, '..', '..', 'logs', 'memory-embeddings.json') : null,
  });
  try { memory.refresh(); } catch (_) { /* empty vault */ }
  setInterval(() => { try { memory.refresh(); } catch (_) { /* next time */ } }, 5 * 60 * 1000).unref();
  const { appendJsonLine } = require('./decision/decisionLog');
  return createModelLayers({
    endpoint: `http://127.0.0.1:${config.cortexPort}`, memory, mode: config.upperLayers,
    // OWN_LIFE: recall only what it lived (Experiences and the Gists sleep folds them into), no Claude-written notes.
    memoryKinds: ownLife ? ['experience', 'gist'] : null,
    modes: config.layerModes, gatherRule: config.gatherRule, explore: config.explore,
    // Every question the model layers are asked (logs/questions-<date>.jsonl), for nightly learning.
    logQuestion: config.decisionLogDir ? (q) => appendJsonLine(config.decisionLogDir, 'questions', q) : null,
  });
})() : null;
// The last nightly weight write's verdict, per layer (it runs on its own, so a
// restart doesn't lose it: logs/layers/patches/<layer>-v<N>.json).
if (layersMode && (process.env.NIGHTLY_WRITE || '').trim()) {
  const { lastResult } = require('./learn/nightlyWrite');
  for (const l of process.env.NIGHTLY_WRITE.split(',').map((x) => x.trim()).filter(Boolean)) {
    const r = lastResult(l);
    console.log(`[mind] Nightly weight write (${l}): ${r ? `last v${r.version ?? '?'} ${r.passed ? 'SERVED' : 'not served'}: ${r.reason || r.skipped || ''}` : 'none yet'}`);
  }
}
const layerStack = layersMode ? createLayerStack({
  planRunner, blackboard,
  learned: learnedLoader(path.resolve(__dirname, '..', '..', 'logs', 'layers')),
  learnedMode: config.learnedLayers,
  modelLayers,
  stack: config.stack,
}) : null;
// Talking with people in chat (brain/conversation.js): MindBot answers, and asks a
// nearby person about what went wrong; an answer to its question is kept with the
// question as one memory, for the teacher's lessons. Never moves the body. CONVERSE=off to stop.
const conversation = layersMode && claudeMode && !ownLife && (process.env.CONVERSE || 'on').trim().toLowerCase() !== 'off' ? (() => {
  const { createConversation } = require('./brain/conversation');
  const { logExperience } = require('./vault/experienceLog');
  const { appendJsonLine } = require('./decision/decisionLog');
  return createConversation({
    provider: regionProvider(brain, 'cortex', { timeoutMs: 60000 }),
    sendChat: (t) => { try { bot.chat(t); console.log(`[chat] MindBot: ${t}`); } catch (_) { /* not connected */ } },
    writeNote: (n) => logExperience(config.vaultPath, { title: n.title, timestamp: n.timestamp, involves: n.involves, causes: [], deltas: {}, valenceBand: 'neutral', body: n.body }),
    log: (e) => { if (config.decisionLogDir) appendJsonLine(config.decisionLogDir, 'conversation', e); },
  });
})() : null;
const stackDecide = layersMode ? (narrator ? narrator.narrated(layerStack) : layerStack) : null;
const decideFn = layersMode
  ? (conversation ? async (drives, o) => { const a = await stackDecide(drives, o); try { conversation.observe(o, a, drives); } catch (_) { /* talk must never stop the body */ } return a; } : stackDecide)
  : claudeMode && llmDecideFn
    ? createArbiter({ decide: llmDecideFn, blackboard, toAction, planRunner })
    : llmDecideFn;
if (layersMode) console.log(`[mind] MIND=layers: the behaviour stack decides (survive > make > shelter > gather > forage > wander); ${ownLife ? 'OWN_LIFE: no Claude dreams, review, teacher or narration; it learns only from its own outcomes' : `Claude ${narrator ? 'narrates and dreams, but never decides' : 'only dreams'}`}. Learned layers: ${config.learnedLayers}. Model layers: ${(config.stack === 'three' ? ['survival', 'make', 'gather'] : ['make', 'shelter', 'gather']).map((l) => `${l} ${config.layerModes[l] || config.upperLayers}`).join(', ')}${config.stack === 'three' ? ' (STACK=three: Survival stands in for Shelter and Forage)' : ''}${config.gatherRule ? '' : '; the Gather day/no-hostile rule OFF'}${Object.values(config.layerModes).includes('on') ? `; exploring ${Math.round(config.explore * 100)}%` : ''}.`);

// Always-on regions on the local model, each its own loop (brain/regions.js).
const localMind = brain.local && brain.local.model
  ? localProvider({ model: brain.local.model, host: brain.local.host, timeoutMs: 60000 })
  : null;
const alwaysOn = claudeMode && !layersMode && localMind ? [
  createAmygdala({ provider: localMind, blackboard, vaultPath: config.vaultPath, everyMs: brain.amygdala.everyMs }),
  createInnerVoice({ provider: localMind, blackboard, vaultPath: config.vaultPath, everyMs: brain.innerVoice.everyMs }),
  createRumination({ provider: localMind, blackboard, vaultPath: config.vaultPath, everyMs: brain.rumination.everyMs }),
] : [];

// Dreaming (hippocampus): a background reflection pass over the vault,
// triggered by surviving a night (and optionally DREAM_INTERVAL_MS) once
// enough new experiences have piled up. Runs on whichever mind the brain map
// says — Claude when awake, the local model when Claude is resting.
const dreamProvider = claudeMode ? regionProvider(brain, 'hippocampus', { timeoutMs: 90000 }) : null;
// Stage 5 (MIND=layers): every sleep, Opus reviews each learned layer's day,
// then the layers are retrained and gated (learn/nightly.js). The time of the
// last review survives restarts (logs/layers/last-review.json).
const nightly = layersMode && (dreamProvider || ownLife) && config.learnedLayers !== 'off' ? (() => {
  const { nightlyLearning } = require('./learn/nightly');
  const trainer = require('./tools/trainLayers');
  const { readTicks } = require('./tools/days');
  const fs = require('fs');
  const lastFile = path.join(trainer.DIR, 'last-review.json');
  // Stage 5b: route B (Opus's corrections + retraining) and route A (Opus
  // edits the weights directly) alternate, night by night.
  const { ollamaEmbedder } = require('./vault/memory');
  const embed = (process.env.EMBED_MODEL || '').trim() ? ollamaEmbedder({ model: process.env.EMBED_MODEL.trim() }) : null;
  const gate = (layer, model, result) => {
    const { held } = trainer.splitExamples(layer, readTicks().filter((t) => t.action && t.action.layer));
    if (held.length < trainer.MIN_HELD) { result.reason = `not enough held-out examples to test on (${held.length})`; return result; }
    return trainer.gateModel(layer, held, model, result);
  };
  return async () => {
    let last = {};
    try { last = JSON.parse(fs.readFileSync(lastFile, 'utf8')); } catch (_) { /* first night */ }
    const since = last.ts ? new Date(last.ts) : null;
    const nights = Number(last.nights) || 0;
    const route = nights % 2 === 1 ? 'edit' : 'train';
    const now = new Date();
    const summary = await nightlyLearning({
      ticks: readTicks().filter((t) => t.action && t.action.layer), since, provider: ownLife ? null : dreamProvider, dir: trainer.DIR,
      vaultPath: config.vaultPath, fitLayer: (process.env.FIT_OFF_LOOP || 'on') === 'off' ? trainer.fitLayer : require('./tools/fitWorker').fitLayerOffLoop, save: trainer.save, gate, route, embed,
      learned: layerStack ? learnedLoader(trainer.DIR) : () => ({}), now,
    });
    // The model layers' nightly weight write (learn/nightlyWrite.js), in the
    // background: the day's outcomes written into a layer's weights, gated,
    // and applied by the model service if it passed. NIGHTLY_WRITE=gather turns it on.
    const { due: writeDue } = require('./learn/nightlyWrite');
    const mcDay = require('./tools/days').splitDays(readTicks()).length;
    const every = Math.max(1, Number(process.env.WRITE_EVERY || 3));
    const writeLayers = (process.env.NIGHTLY_WRITE || '').split(',').map((x) => x.trim()).filter(Boolean)
      .filter((l) => writeDue(l, mcDay, every)); // every WRITE_EVERY Minecraft days
    // The teacher (docs/design-three-layers-and-a-teacher.md): TEACHER=survival has Opus
    // judge the moments since the last teaching, in ITS OWN process (a reconnect of the bot
    // used to kill it mid-run), which then starts the write: the loop's order is kept, the
    // layer acts -> what happened -> the teacher's verdicts -> rows (only with
    // TEACHER_TRAIN=on) -> the write -> the gate.
    const teachLayers = ownLife ? [] : (process.env.TEACHER || '').split(',').map((x) => x.trim()).filter(Boolean);
    const endpoint = `http://127.0.0.1:${config.cortexPort}`;
    if (teachLayers.length) {
      try {
        const { startNightlyTeacher } = require('./learn/teacher');
        const train = (process.env.TEACHER_TRAIN || 'off').trim().toLowerCase() === 'on';
        const t = startNightlyTeacher({ layers: teachLayers, train, write: writeLayers, endpoint });
        const text = `${teachLayers.join(', ')}: judging in its own process${writeLayers.length ? `, then the weight write (${writeLayers.join(', ')})` : ''} (log ${path.relative(path.resolve(__dirname, '..', '..'), t.log)})`;
        console.log(`[sleep] teacher: ${text}`);
        blackboard.fire('hippocampus', `teacher: ${text}`);
      } catch (err) { console.log(`[sleep] teacher failed to start: ${err.message}`); }
    } else if (writeLayers.length) {
      const { runNightlyWrite } = require('./learn/nightlyWrite');
      runNightlyWrite({ layers: writeLayers, endpoint }).then((rs) => {
        for (const r of rs) {
          const text = r.error ? `${r.layer || ''} write failed: ${r.error}` : `${r.layer}: labelled; writing and gating in its own process (log ${path.relative(path.resolve(__dirname, '..', '..'), r.log)})`;
          console.log(`[sleep] weight write: ${text}`);
          blackboard.fire('hippocampus', `weight write: ${text}`);
        }
      }).catch((err) => console.log(`[sleep] weight write failed: ${err.message}`));
    }
    fs.mkdirSync(trainer.DIR, { recursive: true });
    if (summary.reviewed || !since) fs.writeFileSync(lastFile, JSON.stringify({ ts: now.toISOString(), nights: summary.reviewed ? nights + 1 : nights }));
    return summary;
  };
})() : null;
// v1.10 (2026-11-26): the adapter dream starts at the dawn edge itself (createDreamer onDayBreak), before the old
// sleep. That sleep blocks the event loop for about a minute at dawn, the server drops the bot and the process restarts
// before the end of nightly(), so a spawn placed there never ran (no dream since the Stage 1 switch).
function startAdapterDream() {
    const fs = require('fs');
    const now = new Date();
    // Plan v1 (docs/plan-v1.md section 3): NIGHTLY_DREAM=on runs the adapter dream (learn/adapterDream.js) for the
    // three layers once per real night (local 00:00-07:00) and at most once per 20 h, in its own detached process.
    if ((process.env.NIGHTLY_DREAM || '').trim().toLowerCase() === 'on') {
      try {
        const dreamDir = path.resolve(__dirname, '..', '..', 'logs', 'layers', 'dream');
        const stampFile = path.join(dreamDir, 'last-dream.json');
        let lastDream = 0; try { lastDream = Date.parse(JSON.parse(fs.readFileSync(stampFile, 'utf8')).ts) || 0; } catch (_) { /* never */ }
        const hour = now.getHours();
        if (hour < 7 && now.getTime() - lastDream > 20 * 3600 * 1000) {
          fs.mkdirSync(dreamDir, { recursive: true });
          fs.writeFileSync(stampFile, JSON.stringify({ ts: now.toISOString() }));
          const { spawn } = require('child_process');
          const logFile = path.join(dreamDir, `runner-${now.toISOString().slice(0, 10)}.log`);
          const fd = fs.openSync(logFile, 'a');
          const args = [path.join(__dirname, 'learn', 'adapterDream.js'), '--mode', (process.env.DREAM_GPU || 'paused').trim(), '--layers', (process.env.DREAM_LAYERS || 'survival,gather,make').trim()];
          const p = spawn(process.execPath, args, { cwd: path.resolve(__dirname, '..', '..'), env: process.env, detached: true, windowsHide: true, stdio: ['ignore', fd, fd] });
          p.unref(); fs.closeSync(fd);
          console.log(`[sleep] nightly dream started (pid ${p.pid}, log ${path.relative(path.resolve(__dirname, '..', '..'), logFile)})`);
          blackboard.fire('hippocampus', 'nightly dream: the three layers learn from their own day');
        }
      } catch (err) { console.log(`[sleep] nightly dream failed to start: ${err.message}`); }
    }
}
const dreamer = dreamProvider || ownLife
  ? createDreamer({
    vaultPath: config.vaultPath,
    provider: dreamProvider,
    // OWN_LIFE: never enough for a written dream, so every dawn is sleep + the own-outcome write only.
    intervalMs: ownLife ? 0 : config.dreamIntervalMs,
    minNewExperiences: ownLife ? Infinity : (brain.hippocampus.minNewExperiences || 0),
    logDir: config.decisionLogDir,
    // Day or night as last seen, kept across restarts: a reconnect at dawn still wakes it.
    lightFile: config.decisionLogDir ? path.join(config.decisionLogDir, 'last-light.json') : null,
    nightly,
    onDayBreak: layersMode ? startAdapterDream : null,
    onSleep: (s) => {
      if (s.replayed != null) {
        blackboard.fire('hippocampus', `slept: replayed ${s.replayed} links, ${s.links} kept, ${s.pruned} faded`);
        console.log(`[sleep] replayed ${s.replayed} links, kept ${s.links}, ${s.pruned} faded${s.prunedLinks.length ? ` (e.g. ${s.prunedLinks.slice(0, 3).join('; ')})` : ''}`);
      }
      if (s.memory) console.log(`[sleep] memory: ${s.memory.live} live Experiences, ${s.memory.archived} folded into gists and archived${s.memory.gists.length ? ` (${s.memory.gists.slice(0, 4).join('; ')})` : ''}`);
      if (s.learning) {
        const L = s.learning;
        console.log(`[sleep] learning (route ${L.route === 'edit' ? 'A: Opus edits weights' : 'B: retraining'}): ${L.error ? `failed (${L.error})` : `${L.reviewed ? `Opus reviewed ${L.reviewedTicks} ticks (${Object.entries(L.corrections || {}).map(([k, v]) => `${k} ${v} corrections`).join(', ')})` : 'no review'}; ${(L.results || []).map((r) => `${r.layer} ${r.passed ? `v${r.version} SERVED` : 'not served'}`).join(', ')}`}`);
        blackboard.fire('hippocampus', `learned: ${(L.results || []).map((r) => `${r.layer} ${r.passed ? 'served' : 'kept hand-written'}`).join(', ')}`);
      }
    },
    onDream: ({ by, written }) => blackboard.fire('hippocampus',
      `dreamed (${by}): ${written.map((w) => w.title).join('; ') || 'nothing new'}`),
  })
  : undefined;

console.log(`[mind] Connecting to ${config.host}:${config.port} as ${config.username}...`);

const bot = mineflayer.createBot({
  host: config.host,
  port: config.port,
  username: config.username,
  version: config.version, // undefined = auto-detect
  auth: config.auth, // 'offline' or 'microsoft' (device-code sign-in)
});

bot.loadPlugin(pathfinder);
// Feel the world border (the server sends it on join): the brainstem keeps
// the body inside it.
attachWorldBorder(bot);

// The ears: in-game chat (and whispers) flow into the mind as perception.
// Henry's words are guidance the agent weighs, never commands it obeys.
const chat = createChatChannel({ selfName: config.username });
bot.on('chat', (username, message) => {
  if (username === bot.username) return; // its own voice is not news
  chat.hear(username, message);
  console.log(`[chat] ${username}: ${message}`);
  if (conversation) { try { conversation.heard(username, message); } catch (_) { /* never stop the ears */ } }
});
bot.on('whisper', (username, message) => {
  if (username === bot.username) return;
  chat.hear(username, message);
  console.log(`[whisper] ${username}: ${message}`);
});

// Learning by watching: the observer sits beside the loop, turning other
// beings' actions into beliefs (theory of mind) and goals to learn for itself
// — every one serving [[Live A Good Life]]. It decides what's worth watching
// with OMNI-style interestingness and reads intent MindForge-style. In
// claude-code mode it uses the brain map's social region for both (rare,
// background, non-blocking); otherwise it runs on pure heuristics. Attach
// here so its blockUpdate listener is live from connection.
const socialProvider = claudeMode ? regionProvider(brain, 'social', { timeoutMs: 60000 }) : null;
const watchAsk = socialProvider ? textAsk(socialProvider, { json: true }) : undefined;
const observer = attachObserver(bot, {
  vaultPath: config.vaultPath,
  moiAsk: watchAsk,
  tomAsk: watchAsk,
});

// The body's journal: every tick to logs/ticks-*.jsonl, deaths and graded
// nights to the vault as Experiences (reflection/bodyJournal.js).
const journal = createBodyJournal({
  vaultPath: config.vaultPath,
  logDir: config.decisionLogDir,
  onNight: growth ? (report, now) => growth.onNight(report, now) : null,
});
// Gather own-consequence attribution (SANDBOX ONLY, GATHER_OUTCOME=on; analysis/plan-v1/gather-own-consequence): observes
// Gather-won attempts and their server-confirmed outcomes into logs/gather-attempts-*.jsonl. Never decides. Unset: absent.
const gocRcon = (process.env.GATHER_OUTCOME || '').trim().toLowerCase() === 'on' && config.rcon.password ? createRcon({ port: config.rcon.port, password: config.rcon.password }) : null;
const gatherOutcome = (process.env.GATHER_OUTCOME || '').trim().toLowerCase() === 'on' ? require('./brain/gatherOutcome').createGatherOutcome({
  bot,
  // the server's own block state at a suspected break (sandbox RCON); unknown without RCON
  serverCheck: gocRcon ? async (p) => { const out = String(await gocRcon.command(`execute if block ${Math.floor(p.x)} ${Math.floor(p.y)} ${Math.floor(p.z)} minecraft:air`)); return /passed/i.test(out) ? true : /failed/i.test(out) ? false : null; } : null,
  write: (r) => { try { const day = new Date().toISOString().slice(0, 10); require('fs').appendFileSync(require('path').join(config.decisionLogDir, `gather-attempts-${day}.jsonl`), JSON.stringify(r) + '\n'); } catch (_) { /* never */ } },
}) : null;
// Plan v1.1: the server's own death line ("MindBot was slain by Zombie") goes into the death record as heard.
bot.on('messagestr', (m) => {
  try {
    const t = String(m || '');
    if (bot.username && t.startsWith(`${bot.username} `) && /(was|died|drowned|fell|starved|burned|blew up|hit the ground|suffocated|withered|froze|tried to swim|walked into|went up in flames|experienced kinetic)/.test(t)) journal.noteDeathMessage(t);
  } catch (_) { /* never break the mind */ }
});
bot.on('death', () => {
  console.log('[mind] Died.');
  journal.noteDeath(new Date());
  if (planRunner) planRunner.noteDeath();
});

bot.once('spawn', () => {
  console.log('[mind] Spawned. Vault:', config.vaultPath);
  const goal = getFoundingGoal(config.vaultPath);
  if (goal) console.log(`[mind] Founding goal: ${goal}`);
  console.log(`[mind] Decision mode: ${config.decisionMode}`);
  if (claudeMode) {
    console.log(`[mind] Brain map: ${describeBrain(brain)}`);
    if (!brain.local.model) console.log('[mind] No local model set (LOCAL_MODEL / brain-map.json): when Claude rests, dreaming waits.');
    console.log(`[mind] Nature: born knowing ${nature.bornKnowing ? 'on' : 'off'} · reflexes ${reflexes ? 'on' : 'off'} · world growth ${growth ? (nature.fixedBorder ? `held at ${nature.fixedBorder} blocks (a controlled experiment)` : `on (${growth.state().size} blocks, grows on new advancements)`) : 'off'} · plans ${planRunner ? 'on' : 'off'}`);
    console.log(`[mind] Decision log: ${config.decisionLogDir || 'off'}`);
  }

  // Optional first-person view in the browser (VIEWER_PORT in .env).
  if (config.viewerPort) {
    try {
      // Import the web viewer submodule directly: the package's main entry
      // also loads the headless renderer, which demands the native 'canvas'
      // module we don't need.
      let viewer;
      try {
        viewer = require('prismarine-viewer/lib/mineflayer');
      } catch (_) {
        ({ mineflayer: viewer } = require('prismarine-viewer'));
      }
      viewer(bot, { port: config.viewerPort, firstPerson: true });
      console.log(`[mind] Bot's-eye view: http://localhost:${config.viewerPort}`);
    } catch (err) {
      console.error('[mind] Viewer failed to start (npm install first?):', err.message);
    }
  }
  bot.pathfinder.setMovements(new Movements(bot));

  const drives = new Drives();
  let thinking = false;
  // The always-on regions start with the body; they rest whenever it isn't ticking.
  for (const region of alwaysOn) region.start();
  if (alwaysOn.length) console.log(`[mind] Always-on regions firing on ${brain.local.model}: ${alwaysOn.map((r) => r.name).join(', ')}`);

  setInterval(async () => {
    if (thinking) return; // don't overlap slow ticks
    thinking = true;
    try {
      const summary = await tick(bot, drives, config.vaultPath, { decide: decideFn, dreamer, chat, observer, journal, blackboard, reflexes, planRunner, bornKnowing: !!nature.bornKnowing, gatherOutcome });
      const d = summary.drives;
      const act = summary.action;
      const res = act.result && act.result.ok === false ? ` (couldn't: ${act.result.reason})` : '';
      console.log(
        `[tick] ${act.layer ? `${act.layer}: ` : ''}${act.type}${act.at ? ` ${act.at}` : ''}${act.item ? ` ${act.item}` : ''}${res} | hunger ${Math.round(d.hunger)} fear ${Math.round(d.fear)} ` +
        `curiosity ${Math.round(d.curiosity)} | ${summary.results.length} encounters` +
        (summary.newConceptCount ? ` (${summary.newConceptCount} new)` : '') +
        (summary.action.plan ? ` | plan "${summary.action.plan}" step ${summary.action.planStep + 1}` : '') +
        (summary.action.thought ? ` | "${summary.action.thought}"` : '') +
        (summary.action.say ? ` | says: "${summary.action.say}"` : '')
      );
    } catch (err) {
      // One bad tick must never kill the process.
      console.error('[tick error]', err.message);
    } finally {
      thinking = false;
    }
  }, config.tickIntervalMs);
});

bot.on('kicked', (reason) => console.error('[mind] Kicked:', reason));
bot.on('error', (err) => console.error('[mind] Error:', err.message));
bot.on('end', () => {
  console.error('[mind] Disconnected.');
  process.exit(1);
});
