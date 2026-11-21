# Three layers and a teacher

*From a conversation on 2026-11-19, after the dig-at-air fix. Two decisions: simplify the stack to three model layers on a wired reflex floor, and let a larger model teach them from their own experiences.*

*Status: approved 2026-11-19. Step 1a in part built (below); nothing switched on live.*

**Step 1a, first part, built (2026-11-19).**
- *Survival* (`brain/modelLayers.js`):
  - **Menu:** Shelter's acts (dig below, roof over, wall a side, bed, stay) and Forage's (eat, pick up food, harvest, hunt, look for food), plus "nothing".
  - **Model:** asked on Shelter's model in the service (`SERVICE`, so no service change), every tick, with its own job text and what lies on the ground.
- *The stack* (`brain/layers.js`): `STACK=three` in `agent/.env` (default `six`, unchanged).
  - **With an answer that acts** (`SURVIVAL_MODE=on`): Survival stands in for Shelter and Forage, above Make. "Nothing" means the others act; the hand-written Forage no longer covers for it.
  - **In shadow, or with the service down:** the six-layer stack acts as before.
  - **Below it:** the reflex floor (Survive) is unchanged, so it still eats when starving and flees.
  - **Logging:** each tick logs `shadow.survival` with its pick, the hand-written key and `q`.
  - **Shelter's own model** isn't asked in this mode.
- *Starter rows* (`learn/starter.js`, `npm run starter -- --layer survival --days <dates>`): from shadow days, each Survival question exactly once (paired by `q`), labelled with what the hand-written Shelter or Forage did, else "nothing". The output is `logs/layers/write/survival-rows-<day>.jsonl`, in the nightly write's row format.
- `npm run sim`: 8 new checks.

**Built next (2026-11-19): the write and the service take Survival.**
- *Many answers* (`cortex/nightly_write.py --layer survival`):
  - every layer but Gather learns the exact act;
  - rows are grouped by act, and each act with at least 10 learning rows is taught (120 teacher rows shared between them), validated (25 each) and tested (40 each);
  - the gate's balanced accuracy is the mean over those acts;
  - a setting may not lower any act's validation probability by more than 0.02;
  - rarer acts wait until they have rows enough.
  - Gather's write is unchanged (checked on synthetic rows: the same 50/50 and 100/100 samples).
- *Views in the model service* (`cortex/layer_service.py`): a request names the model (`layer`) and the view (`view`). Survival's patches (`survival-*` in `logs/layers/patches/`) act only on Survival's questions to Shelter's model (checked on a toy model on the CPU). Takes effect at the service's next restart; until then Survival is answered unpatched, which is all shadow needs.

**The scoreboard (2026-11-19).** `npm run days` gains Survival's measures:
- per day: night deaths, health lost, night ticks out in the open with a hostile within 8 blocks, food carried and the food bar at dusk, and Survival's own record (asked, agrees with the hand-written layers, acted, patch);
- a phase table: before Survival / shadow / on, averaged over full days. A day that changed phase part-way counts as "mixed" and is left out.

*Baseline*, the 20 Minecraft days before Survival (days 78–98):
- 0.4 deaths a day, but only 0.1 at night;
- 9.1 health lost a day;
- 78% of each night closed in (on 4 nights, 0%);
- 0.4 night ticks exposed to a hostile;
- **0.1 food carried at dusk**, and the food bar at 6.6 of 20.

**Shelter works; food is the weak point:** the bot goes into almost every night with no food and a low bar. So the teacher's first lessons for Survival are likely about food, not walls.

**The teacher, built (2026-11-19).** `learn/teacher.js` (`npm run teacher -- --layer survival --days <dates> [--dry]`).
- *Moments:* up to 30 per day, at most one per 10 ticks, each with its logged question (matched by `q`):
  - shortly before each death, and just before each loss of 4+ health;
  - each dusk (time 11500 and 12600);
  - food in reach while another layer had the body;
  - hungry by day;
  - a few ordinary moments that went well.
- *What Opus sees per moment:* what the layer was told, its menu, what it chose, what the body actually did, and what followed over the next 2 minutes.
- *Asking:* Opus is asked through `claude -p` with no local fallback, twice, the moments in a different order. A verdict is kept only if both passes agree and it names a key on that moment's menu; otherwise it is uncertain.
- *Output* (in `logs/layers/teacher/`, NOT where the write reads):
  - `verdicts-<day>.jsonl`: every moment and both passes;
  - `<layer>-rows-<day>.jsonl`: the agreed verdicts as rows, each the question as the layer saw it;
  - `<layer>-<day>.md`: to read.
- *First dry run* (15 minutes of shadow): 9 moments. For example, food bar 0/20 with a pig 6 blocks away: Survival chose "look for food" while Gather dug a block, and "hunt" was on the menu.
- `npm run sim`: 4 new checks.

**The loop, wired into the bot's sleep (2026-11-19).** At each Minecraft night's sleep, after the stage 5 review, in the loop's order:
1. **The teacher.** With `TEACHER=survival`, Opus judges the moments since the last teaching (`logs/layers/teacher/survival-state.json`).
   - The last 2 minutes wait for the next night, since what followed them isn't in yet.
   - Only Opus answers, never a local fallback. If it gives no verdicts, those moments wait too.
   - Verdicts and rows go to `logs/layers/teacher/`; a summary is appended to the vault's `Lab/Teacher` note.
2. **Rows to the write.** Only with `TEACHER_TRAIN=on` (off by default, until training on Opus's verdicts is cleared) do the agreed rows also go to `logs/layers/write/survival-rows-teacher-*.jsonl`, where the write reads them.
3. **The write**, which starts only after the teacher is done. With `NIGHTLY_WRITE=survival` it runs every `WRITE_EVERY` Minecraft days: `learn/starter.js` labels the shadow days, and `nightly_write.py` writes and gates the starter rows plus any teacher rows into Survival's own patch.
4. **The gate** keeps or refuses the patch, and the scoreboard (`npm run days`) shows how the creature fares.

`npm run sim`: 3 new checks.

**In its own process (2026-11-19).**
- *What happened before:* at its first dawn the teacher started inside the bot, and seconds later the connection to the server reset. The bot restarted, and the night's teaching was lost.
- *Now:* the sleep starts it detached (`teacher.js --nightly`, log in `logs/layers/teacher/nightly-<date>.log`). The weight write starts after it, in the same process.
- *A lock* (`nightly.lock`, 45 minutes) keeps two from running at once.
- *Also fixed:* the sleep now survives a restart, because the last day or night seen is kept in `logs/last-light.json` for 15 minutes.
- *First complete nightly run* (the 19:30 dawn): 30 moments, 8 right, 11 corrected, 11 uncertain.

**First starter write, dry run (2026-11-19).** From 6 Minecraft days of shadow (99–104): 2,969 starter rows, learning from days 99–101 and tested on days 102–104.
- *Only four acts had enough rows to teach:* stay, nothing, look for food, hunt.
- *It passed the gate,* agreeing with the hand-written layers' choices **38.8% → 43.1%** (balanced):
  - hunt 2.5% → 40%;
  - nothing 10% → 40%;
  - stay 55% → 60%;
  - look for food 87.5% → 32.5%.
- *Side effect:* plain KL 0.017. The chosen setting was lam 1, dose 1. It took 13 minutes.
- *It learned something real, but it is too weak to act.* It is not kept (dry run).
- *It needs the GPU to itself.* Beside the live model service (about 6.8 GB of 12) the 3B write ran out of memory, so the service was stopped for it (about 16 minutes; the bot ran on its hand-written layers meanwhile). Until that changes, Survival's write is run by hand, not with `NIGHTLY_WRITE`.

**Lessons from experience: teaching it by showing it (2026-11-19).** `learn/lessons.js`, run by the nightly teacher after the moments.
- *The idea:* a person shows the creature something once, or tells it. That becomes a memory note. The larger model turns that one experience into the dozens of examples a small model needs, by finding the moments in the layer's own recent life where the lesson applies.
- *Steps:*
  1. **Read:** the Experience notes written since the last teaching (things watched through `src/observation/`, things people said in chat, its own experiences). Opus picks out those that carry a lesson, as "in situations like WHEN, choose SHOULD", where SHOULD is one of the layer's own acts. Most notes carry none.
  2. **Find:** Survival's logged questions from the last three days whose menu had SHOULD, ranked by resemblance to WHEN (embeddings with `EMBED_MODEL`, else shared words). The top 24 are kept.
  3. **Check:** Opus reads each candidate as the layer saw it and says whether the lesson applies there. It is asked twice, in a different order, and only the moments both passes agree on become rows. Each row names its lesson and its note.
- *Output:* `logs/layers/teacher/lessons-<run>.jsonl`, the rows in the night's `survival-rows-<run>.jsonl`, and a "Lessons from notes" section in `Lab/Teacher`. Training on them waits on `TEACHER_TRAIN`, like the verdicts.
- *Open:* how reliably watching a person becomes a clear note. Telling it in chat certainly does ("GiantAxe619 said: ..."). Showing it depends on what the observer can see: placed and broken blocks, held items, pickups.
- `npm run sim`: 3 new checks.

**Switching Survival on (decided 2026-11-19).** `SURVIVAL_MODE=on` only when a starter write reaches **about 70% agreement** with the hand-written layers on held-out days (balanced over the acts it is taught). That is separate from the gate's +0.03, which only says a write is better than none. Below 70%, Survival would make the bot worse at staying fed and sheltered, and Step 1a's comparison would measure that, not the loop.

**Next, before Survival can act:**
1. **Run in shadow:** `MIND=layers`, `STACK=three`, `SURVIVAL_MODE=shadow` for about 10 Minecraft days.
2. **Build the starter rows:** `npm run starter -- --layer survival --days <dates>`.
3. **Write the starter patch,** by hand for now: restart the model service (so it knows views), then `python agent/src/cortex/nightly_write.py --layer survival --reload http://127.0.0.1:3010`. It is gated on the last 3 Minecraft days, against Survival unedited.
4. **Switch `SURVIVAL_MODE=on`** (Step 1a proper) and compare against the baseline.

## Why

The idea of MindBot is a simple loop:

1. small open models act;
2. what happens becomes experiences (notes and events);
3. a larger model reads those experiences and changes the small models' weights.

What we built for step 3 drifted from that. No larger model reads anything. A script stamps thousands of ticks mechanically (pack grew = good, hurt = bad, otherwise "nothing" one time in five), and the weights are fitted to the stamps. That was meant to keep learning honest. In practice the stamps couldn't tell a mistake from bad luck or a bug:
- 560 "went badly" rows were digs at air: a timing bug, fixed 2026-11-19 in `ba724da`;
- quiet afternoons were labelled "you should have done nothing";
- real harm is 1.3% of rows, so "nothing" was learned from quiet, not danger.

The fit check (2026-11-19) showed the result: Gather fits its teaching cases and does not carry them to new days.

This changes one principle of the nightly write: **outcomes become evidence for a teacher, not labels.** The model layers still learn only from what really happened to the creature, but a larger model decides what the lesson was. The older softmax layers already worked this way (stage 5: Opus reviews and corrections); this brings it to the language-model layers.

## The stack

Six layers today (Survive, Make, Shelter, Gather, Forage, Wander), three of them models. They become three model layers, by what each is *for*:

| Layer | Job | Takes over from | Model (as now) |
|---|---|---|---|
| **3 · Creation** | build, craft, carry out its own plans and goals | Make | Qwen3-4B |
| **2 · Exploration** | go places, find and collect resources | Wander, Gather | Qwen3-1.7B |
| **1 · Survival** | stay alive and fed; be closed in at night | Shelter, Forage, the slow half of Survive | Qwen2.5-3B |
| *floor · Reflexes* | instant, wired, not learned | the fast half of Survive | none |

**Why three:** every act then belongs to one learner. Today a hand-written layer acts on many ticks, so an outcome often can't be credited to any model, and when a model is unsure a hand-written layer covers for it, so it never meets the result of its own choice.

**The reflex floor** stays hand-wired, because it can't wait for an answer about a second old (the dig-at-air bug was exactly that lag):
- flee a hostile within reach;
- avoid lava and drops;
- step back inside the world border;
- get unstuck;
- eat when about to starve or to heal at low health.

When a reflex fires, the tick is logged as the reflex's, and the teacher reads it as "the floor took over".

**Who wins:**
1. A reflex, if one fires.
2. Survival, if it speaks. Nothing above it can override that: the 2026-11-17 lesson about Gather near zombies.
3. Otherwise Creation, then Exploration.

**Redirecting downward:** a higher layer guides a lower one through its question, not by seizing the body. When Creation needs something, it posts a want ("oak logs for a crafting table"); Exploration's question then includes "Creation wants: …", and Exploration decides. So "can redirect lower layers" never lets Creation override Survival.

**Menus** (each always ends with "nothing: not for me right now"):
- *Survival:* dig in below; roof over; wall an open side; go to the bed; stay closed in (evening or enclosed only); eat <food>; harvest a ripe crop; pick up food; hunt an animal in reach; go looking for food.
- *Exploration:* explore toward <direction or remembered place>; pick up <item>; break the <log>; break a block to carry; go to <thing in view>.
- *Creation:* go on with my plan; craft <item>; set the table down; want <resource> (posted to Exploration).

The old hand-written layers stay in the code as a **fallback only**: when the model service is down. They no longer act otherwise. Nothing is deleted.

## The loop, each night

```
the three layers act all day (questions logged, with the q stamp)
          ↓
experience notes + the logged questions, acts and what followed
          ↓
the teacher picks the moments that mattered and gives verdicts
          ↓
confident verdicts → training rows, in the layer's own question format
          ↓
nightly_write.py writes them into the weights (as now: stacked patch)
          ↓
gate against the live version; keep or roll back
          ↓
scoreboard over the following days, against a frozen baseline
```

The teacher supplies the judgment; the training step does the arithmetic. The teacher does not edit weights directly here (that stays the separate 7b question).

## The teacher

**Who:** Opus, as in the stage 5 reviews.

**What it reads**, per layer, per night: at most ~30 moments, chosen the FreeLAB way (as `learn/nightly.js` does now):
- *Survival:* each dusk (the last ~3 minutes before night), every time health dropped, every death, hungry stretches, and some nights that went well.
- *Exploration:* each trip out and what it came back with, ticks with nothing to do by day, and the times Creation's want went unmet.
- *Creation:* each plan run and how it ended, crafts that failed for lack of something.

For each moment it gets:
- the exact logged question (situation, memories, menu, the probabilities);
- what the layer chose;
- what followed over the next minutes: health, pack, enclosure, deaths;
- the experience notes written about that stretch.

**What it writes**, per moment:

```json
{ "layer": "survival", "q": "2026-11-20T18:02:11.400Z",
  "chose": "go looking for food",
  "verdict": "should have",            // or "right" or "uncertain"
  "should": "roof over",               // a key on that question's own menu
  "why": "dusk at tod 11900, open sky, 31 dirt carried; a zombie reached it 40 s later",
  "evidence": ["2026-11-20T18:02:50.900Z"] }
```

Rules the teacher is given, and that the code checks:
1. **Only the menu it had.** "should" must be on that question's menu. A lesson the layer couldn't act on becomes a note for the dream, not a row.
2. **"Uncertain" is a full answer.** A bad outcome doesn't prove a bad choice. It skips what it can't call.
3. **"Right" counts too.** Good choices are confirmed, so the layer isn't only ever told it was wrong.
4. **Asked twice.** Each moment is judged twice, independently. Only verdicts that agree become rows; disagreements count as uncertain.
5. **Hindsight stays with the teacher.** The teacher sees what came next. The training row is only the question as the layer saw it (the `q`-matched log line), never anything later.

Each night's verdicts are kept in `logs/layers/verdicts-<date>.jsonl` and summarised in the vault's `Lab/Night Reviews.md`, so a person can read what was taught and why.

## From verdicts to weights

- **Rows:** each agreed verdict is (exact logged question → target key: "should", or "chose" when right).
- **The write:** `cortex/nightly_write.py` unchanged in method: the closed-form solve into the second-to-last layer, built on the live patch, the setting chosen on validation. Only the source of targets changes (verdicts, not `learn/gatherLabels.js`).
- **Keeping what it knew:** every write also includes a sample of older verdict rows (as route B kept its own successes), so a new lesson can't quietly erase an old one.
- **The starting point:** before the teacher, each new layer is first taught what the hand-written layers it replaces would have done, from the logs (each tick's `hand` in the shadow entry, or rebuilt the way `gatherLabels.rebuildQuestion` does). It starts competent, and the teacher improves on that. Otherwise an untrained Survival model would die every night.

## Three checks

Each answers a different question, and each can fail on its own:

1. **Was the lesson real?**
   - The teacher's two passes agree.
   - The person reads a sample each week in `Lab/Night Reviews.md`.
   - The lessons that repeat across nights are the ones to trust.
2. **Did the write install it?** On the corrected questions themselves, the probability of the taught answer before and after. The gate also checks held-out verdicts from the days since the last write (must improve) and the older rows (must not drop by more than 0.02), and keeps the KL guard against the downloaded model.
3. **Did it help when the bot acted again?** The scoreboard, over days, against the frozen version.

## The scoreboard

Per Minecraft day, from `npm run days` (most of it is there already):

| Layer | Better means |
|---|---|
| Survival | fewer deaths; more of the night closed in; less damage; food carried at dusk |
| Exploration | more new ground covered; more resources carried home; Creation's wants met sooner |
| Creation | more crafts; more plans that pass their test |

Mistake rates on labels stop being the measure.

## Build order

**Step 0: baseline (now).** The current stack, with the dig-at-air fix, runs about 10 Minecraft days; the Gather nightly write is paused so the patch stays fixed. These numbers are what everything after must beat.

**Step 1: Survival, the first full loop.** Three phases, each about 10 or more Minecraft days, so the teacher's effect can be separated out:
- **1a.** Survival model on, with its starting point only (no teacher). Does it match the hand-written Shelter and Forage?
- **1b.** The teacher on. Do the scoreboard and the corrected questions improve over 1a?
- **1c.** Ablation: roll back to 1a's weights for a few days. Does the improvement go away?

*Done when* Survival beats the baseline on deaths and nights closed in, and 1c shows the teacher caused it.

### Step 1b's plan: four teachers, one editor

*Added 2026-11-19.* Before committing to Opus as the teacher, compare who should decide the targets. In every arm the same script makes the edit:
- the same closed-form solve (`cortex/nightly_write.py`), into the same layer, of the same model;
- on the same shadow days;
- the same moments, each with its exact logged question;
- the same gate.

Only the source of the targets differs:

| Arm | Who decides what Survival should have chosen | Built from |
|---|---|---|
| **Script** | Mechanical outcome labels: kept fed, unhurt, closed in at night = good; hurt, starving or out in the open at night = "should have done otherwise" | a new `learn/survivalLabels.js`, in the manner of `gatherLabels.js` |
| **Opus** | The teacher's agreed verdicts | `learn/teacher.js`, as built |
| **Laya** | Laya's decision head fitted on what actually happened, giving soft targets per act | `cortex/laya_teacher.py`, extended from Gather's two answers to Survival's menu |
| **Laya + Opus** | Laya fitted on the outcomes plus Opus's verdicts, weighted so they are a real voice | the same, with the verdicts in |

**Why it is worth running:** the 7b trial (`results-7b-trial.md`, on Gather) compared three of these arms and found that each lesson was written in faithfully. What differed was what each teacher taught:
- rule labels: 13 test cases right and 16 controls;
- Laya on outcomes: 15 and 6;
- Laya + 27 Opus corrections: 18 and 4.

Opus helped where it was heard, but 27 corrections against about 450 outcome rows was a small voice, and nobody tested how the creature then fared. This test fixes both.

**Judging it: never by one of the arms.** Opus can't judge, since it would favour its own arm.
1. **Offline, on held-out days.** All four patches are built from the same earlier days and scored on later days none of them saw:
   - **Labelled moments:** about 60 held-out moments that **the person running the experiment labels**, blind to which arm said what (a short page for it).
   - **Controls** with an obvious right answer: starving with food carried → eat; dusk in the open with blocks and a spot that holds one → roof over or dig in; closed in at night → stay; a hostile within reach → not "hunt".
   - **Side effects:** the plain-text KL against the downloaded model, and how often each patch changes a choice that was right before.
2. **Live, the top two only.** The two best patches alternate day by day (the model service reloads Survival's patch at dawn), so both meet the same world: the same nights, the same thinning food. They are compared on the scoreboard (deaths, night deaths, nights closed in, health lost, food at dusk) over about 10 Minecraft days each.

**The script arm, built (2026-11-19).** `learn/survivalLabels.js`. Its rows go to `logs/layers/arms/script/`, not where the write reads.
- *Rule:* one row per Survival question, labelled by what came of the moment:
  - *went well* (got food, or closed in for the night): the label is what Survival effectively chose;
  - *went badly* (died, lost 4+ health, a night in the open, or ended starving): the label is the remedy on that menu, by need. At dusk and at night the only food remedy is eating what it carries.
- *First run* on the first afternoon of shadow (1,392 questions): 639 rows, mostly "stay" (went well, 320) and "look for food" (by day, 188).
- *The first version taught "look for food" 411 times at night, while closed in and starving.* That is exactly the lesson a script can get wrong and a reader wouldn't: the rule had to be patched by hand. Keep that in mind when comparing the arms.
- `npm run sim`: 1 new check.

**The Laya arms, built (2026-11-19).** `cortex/laya_survival.py`, run in the Laya venv on the CPU by default, so the live model layers keep the GPU.
- *What it fits on:* `learn/survivalLabels.js --outcomes` writes one record per Survival question: what Survival effectively chose, and what came of it (went well, badly, or neither), with no label. A vega head fits on the moments that went well, labelled with that choice. That is outcomes only: none of the script's remedy rules, and nothing from a larger model.
- *Which acts it can learn:* only those with at least 20 such rows, capped at 150 each. On the first afternoon: stay 553, nothing 57, hunt 49, look for food 35.
- *Its output:* for every question, its probabilities over that question's own menu. The label is the top choice; `soft` keeps them all. Rows go to `logs/layers/arms/laya/`.
- *`--with-opus`:* adds the teacher's agreed verdicts to the fit, weighted to about a third of the fit rows, so they are a real voice. Rows go to `logs/layers/arms/laya-opus/`.

**What it needs before it runs:**
- the shadow days (collecting since 2026-11-19 17:56);
- a few nights of teacher verdicts (`TEACHER=survival`);
- `survivalLabels.js`;
- Survival's Laya head;
- the ~60 labelled moments;
- the terms check, since two arms train on Opus's output.

About a day of building.

**What would count as a result:**
- *Opus or Laya + Opus wins live:* the loop as designed. A larger model's judgment makes the edits worth having.
- *The script or Laya wins:* the creature's own outcomes teach as well as a larger model's reading of them, and the teacher's cost is not justified for Survival.
- *Nothing beats the starter patch (1a):* teaching a 3B model this way does not move its behaviour. See "If Step 1 shows no effect" below.

**Step 2: Exploration**, replacing Wander and Gather, the same three phases.
**Step 3: Creation**, replacing Make, with wants posted downward.

**If Step 1 shows no effect** after about 20 Minecraft days of 1b: that is a finding about teaching a 3B model this way, not a reason to add parts. The options then:
- a LoRA adapter instead of the closed-form patch;
- more and better-chosen moments;
- a bigger Survival model.

Try them one at a time.

## Lessons in two speeds (2026-11-20)

The first overnight run (Minecraft days 119-136) showed the weight write alone was too slow, and
found two faults that kept lessons out of it. The changes:

- **The fast path: lessons as notes.** Each lesson the teacher checks against real moments is
  also kept in `Lessons/` in the vault (`vault/lessonStore.js`), for its own layer only. Memory
  retrieval hands the best fitting one to the layer's question (it takes the last of the three
  places if no lesson made the top three on its own). The same lesson drawn again strengthens the
  old note instead of adding one: overnight "stay put once sealed in" was drawn 19 times. A
  lesson the teacher applied to no moment is not kept. `node src/vault/lessonStore.js` fills
  `Lessons/` from the lessons already drawn.
- **One note per title in retrieval.** The creature writes the same thought many times ("Seeking
  Food By Day Now Seems Mixed", stamped eight times overnight), and the copies filled whole
  questions. Retrieval now keeps the best of each title.
- **Lesson rows had no Minecraft day.** A lesson row carries its question's time, which no tick
  has, so every lesson row the nightly teacher made (346 overnight) had no day, and the write,
  which needs one, dropped them all. `mcDayIndex` (learn/teacher.js) now also knows each
  question's time, and `node src/learn/teacher.js --fill-days` mends the rows already written.
- **The write's "probability on the right answer" read "nothing".** For Survival it measured
  how much the layer leaned to "nothing" on every row, so choosing a setting by it (and the
  fairness check) was wrong. Fixed in `p_right`.
- **The slow path, one lesson at a time.** `nightly_write.py --layer survival --only eat,hunt`
  teaches only those answers (stacked on the live patch, like Gather's), still validates and
  tests every answer, and passes only if its own answers are picked right 0.03 more often on the
  held-out days and no answer falls by more than 0.02. It does not move the write's state on.
  The write already gives each answer an equal share of rows, so a flood of "stay" lessons can't
  drown the others.

## The write runs itself (2026-11-20)

With `NIGHTLY_WRITE=survival`, after the teacher's dawn run, every `WRITE_EVERY` (3) Minecraft
days: the day's starter rows are labelled, then a detached runner (`learn/nightlyWrite.js
--paused`) stops the model service, runs the write, and starts the service again (even if the
write failed), waiting until it answers. A patch that passed is current on disk and loads as the
service starts; a refused one is kept in `patches/runs/` and set aside. The bot plays on its
hand-written layers for those ~15 minutes. A lock keeps two writes from running at once. Its log:
`logs/layers/write/nightly-runner-<date>.log`.

Why 3 days: the gate tests on the days since the last write, and needs enough held-out moments
of each answer to tell 0.03 apart from noise (40 per answer). Three Minecraft days give Survival
about 2,000 questions and the teacher three dawn runs of verdicts and lessons; fewer would let the
gate pass or refuse on chance, more would slow the loop (3 days is about an hour).

## What changes in the existing work

- `learn/gatherLabels.js` no longer supplies targets; its outcome tally becomes part of the evidence the teacher reads.
- `brain/layers.js`: the order becomes reflexes, Survival, Creation, Exploration; the hand-written layers become the fallback.
- `brain/modelLayers.js`: three new menus and the want wire. Today's re-check against the current menu stays.
- New:
  - `learn/teacher.js`: picks the moments, asks the teacher, checks the verdicts;
  - `learn/starter.js`: builds the starting rows from the hand-written layers;
  - the verdict log;
  - scoreboard columns in `npm run days`.
- `npm run sim`: checks for each rule above (menu-only targets, agreement, no future in rows, Survival can't be overridden).

## Choices still open

- **Anthropic's terms.** The layers would train on Opus's verdicts. This was already open for stage 5 (`design-plasticity-and-a-learning-cortex.md`); it needs your check before Step 1b.
- **How many moments a night**, and whether the teacher reads every Minecraft night or every few.
- **Survival's model:** keep Shelter's Qwen2.5-3B (a research licence), or move all three to the Qwen3 family.
- **The reflex list:** whether eating when starving stays a reflex or becomes Survival's to learn.

## The write aims at the weak answers (2026-11-20)

Four automatic writes in a row were refused. Each pushed all of Survival's answers at once with
an equal share, so a gain on a rare answer (dig below, place above) cost a common one, and the
check refused it. The rare answers also had few examples: of 924 teacher rows, 669 were "stay",
16 "dig below" and 27 "place above".

Now each write picks its own targets (`--only auto`, `WRITE_TARGET=auto`, the default):

1. It scores the layer as it acts now on validation, per answer.
2. It takes the two weakest answers that score under 0.7, that the teacher or a lesson has
   named right at least 5 times, and that have 5 held-out moments to be tested on.
3. Only those are pushed. Forty moments of every other answer go into the solve with a zero
   change, so the edit is held away from what already works.
4. It passes if the targets rise by 0.03 on the held-out days and the layer as a whole falls
   by no more than 0.02. Like a full write, it moves the held-out days on.
5. An answer refused three times running is parked (logs/layers/write/survival-targets.json)
   until the teacher has named it 10 more times: too few examples, or a question that does not
   show what the answer needs. If nothing qualifies, the write is the full one.

The teacher also takes up to four "settling in for the night" moments a night (after dusk,
when dig below or place above is on the menu), so those answers gather rows faster.

### Learning without forgetting

The first targeted write lifted dig below 0.04 -> 0.36 and hunt 0.12 -> 0.40 on validation, and
took look for food 0.92 -> 0.12 and stay 0.64 -> 0.2 with it. Learning a new thing should not
undo an old one, so a targeted write now:

- holds 40 moments of every other answer still, each weighted by how much the layer's inner
  state there looks like a target moment's (0.25 far .. 1 nearest). The dusk "stay" moments
  that look like "dig below" are the ones the edit must tell apart, so they weigh most;
- tries holding at three strengths (1, 4, 16), each at three doses, and keeps the setting that
  lifts the targets most while no other answer loses more than 0.02 of its probability or
  0.08 of its right picks on validation. A small edit that keeps everything passes, and the
  next one builds on it.

On a made-up problem where targets and look-alikes share most of their state, the change at the
look-alikes fell from the same as the targets' (no holding) to a third of it (held at 16).

## Learning from what happened (2026-11-20)

Counting the rows Survival's weights were written from showed the project had drifted from
its aim: 27,177 copied the hand-written layers (starter), 971 were Opus's (teacher and
lessons), and none said what came of anything. The layer was learning to imitate, not from
its own life. Now its own experience is the signal, and the teacher fades.

**What happened** (learn/experience.js). For each moment Survival was asked about: what the
body did, and how life went over the next minute (two at dusk and at night), as one number.
Dying -10, each health point lost -1, each food point gained +0.5, food picked up +0.25 each,
a night closed in +2 (in the open -2), ending starving -2. These say what is good for a living
thing. None of them says which act brings it about.

**What worked here.** Moments are grouped by what the body could feel (day, dusk or night;
health; food bar; food carried; sealed, roofed or open; a hostile near). Back-to-back moments
doing the same thing are one try. Across every day so far, each act's tries in each group are
averaged, pulled towards the group's mean while few. A try's label is the act that did better
in its group by at least 1, with 5 tries behind it. If no act did better, the label is what the
body did, if it went fine. If it went badly and nothing is known to be better, there is no row.
The natural experiments are the body's own variety: the hand-written layers differ in like
moments, and it explores. First run, three days: 3,873 tries, 1,088 rows (620 "something else
did better here", 500 "it went fine"), 52 dig below and 47 place above against the teacher's 16
and 27.

**Findings become notes.** A clear finding (best act over 5 tries, ahead of the next by 2) is
kept in Lessons/ as "From Experience - ..." (source experience), rewritten each run and taken
down when the evidence no longer holds. So it reaches the layer's question the same day,
like Opus's lessons. The first: hungry with no food, by day or at dusk, hunting went better
than looking for food or doing nothing.

**The write** (nightly_write.py) teaches from these rows once they exist:
- the starter rows are no longer taught;
- the teacher's and lessons' rows are a fading share of each answer: half at the first such
  write, falling with each Minecraft day to none after 30 (`fadeFrom` in survival-state.json);
- validation and the held-out test use experience rows only. The question is no longer "does it
  agree with the labels" but "does it pick what worked for this body here";
- a rare answer has few tries in three days (digging in comes once a night), so each answer
  gets 8 to be tested on. If the held days are short, its latest earlier tries are held back
  from teaching;
- the targeted picker counts an answer's experience rows, not the teacher's.
`--from others` gives the old mix.

**The scoreboard** (logs/layers/scoreboard.jsonl, each run): deaths, health lost, share of
ticks hungry, and share of night ticks closed in, per Minecraft day. That is how we judge the
project, whatever any label says. On days 146-151 the bot was hungry 60-100% of the time.

**What the teacher still does.** It judges moments at dawn, its notes and lessons still reach
the question, and its rows fade from the weights. It is a scaffold, and what replaces it is the
body's own record.

**The limit.** Survival only watches, so the tries it learns from are the body's, not its own
picks. Learning by its own trial and error starts when it acts.

### Credit further back, fixed tests, a fixed world (2026-11-20, from the hide-and-seek paper)

Reading Baker et al., "Emergent Tool Use From Multi-Agent Autocurricula" (ICLR 2020), against
this design gave three changes:

- **Credit further back.** A moment's value was what happened in the next minute or two. Hunger
  kills slowly, so a dusk that went without food was never blamed for the starving night. Now
  each tick after a moment adds what happened on it, weighed down with distance: half every ~3
  minutes, up to ~10, and a death ends the try. With it, "look for food" by day fell to -8.6 and
  -13.6 against hunting's +2.0 and +0.6: wandering after food tends to end in harm a few minutes
  on.
- **Fixed tests** (logs/layers/write/survival-tests.json). The held-out score changes with
  whatever the last three days held (0.31, 0.57, 0.31). Six situations, made once from the
  evidence, of moments where another act did better: the five commonest, and the commonest at
  dusk or night. Eight moments each, never taught. Every write scores them before and after
  (survival-tests-history.jsonl), and that is the progress line.
- **A fixed world.** brain-map.json nature.fixedBorder: 128. The border is set back to 128 at
  start and held there; advancements are credited but grow nothing. The learning compares tries
  in like moments, and a world that doubled four times in three days (128 to 1024) kept changing
  what "like" means. Delete the setting to let it grow again.
- **The village, 75 blocks, fed on a clock** (later the same day). In the 128-block world the bot
  ran its food bar from 20 to 0 within the hour: passive animals hardly respawn, and it saw a pig
  or a cow only now and then. The world is now held at 75 blocks around the village
  (nature.fixedCenter [-192, 608], the server's own `locate`). It starts with 10 cows and 10
  pigs, and with each weight write (every 3 Minecraft days) 5 more of each are added at random
  spots inside the border (brain/restock.js, nature.restock), never past 30 of either. Every
  top-up is a line in logs/world-events.jsonl, so a better hunt can be told from a fuller world.
- **Fresh comparisons from the village experiment** (nature.experiment, from 2026-11-20 18:47 UTC,
  when the animals were added). Tries in the 1024- and 128-block worlds say little about this
  one, so only tries since then are compared. The write uses only rows since then, of every
  source. It waits for enough of them, rather than going back to copying the hand-written
  layers. The fixed tests from before were set aside (survival-tests-before.json), and new ones
  are made once the village has shown three situations where another act did better. The
  scoreboard keeps every day, so before and after can be compared.
- **Food that follows the bot.** The top-up keeps its own clock, once every 3 Minecraft days
  (a write that waits for rows is due again each dawn, and must not feed each time). Its size
  follows the scoreboard over the experiment's last 3 Minecraft days: hungry under 20% of the
  time, 3 of each (fewer); over 60%, 10 of each (more); else 5. The aim is a world where choosing
  well matters: when every act ends well there is nothing to learn, and nothing either when every
  act ends badly. The reason is logged with each top-up.
- **No pause for nothing.** Before the runner stops the live models, it asks each layer whether
  it has enough rows to write (nightly_write.py --check, no model loaded). A layer still waiting
  says so in the runner's log, and the models keep running.
- **Night danger kept steady** (nature.hostileCap: 10). Minecraft spawns no mob outside the world
  border, so the 75-block village got the whole night's monsters inside it: 71 hostiles on the
  first night (24 zombies, 20 skeletons, 21 creepers, 6 spiders), about 13 times the 128-block
  world's density. The bot respawned among them and died 10 times in Minecraft day 160. Now a
  keeper in the agent (brain/thinMobs.js) counts the hostiles inside the border every 20
  seconds. It removes those beyond 10, furthest from the bot first, so the danger near it stays.
  The thinning is logged hourly in logs/world-events.jsonl.
  Thinning alone could not hold it: the game refilled its quota within seconds (67, 16, 62, 71
  over half a minute). So the game's own mob spawning is off (gamerule doMobSpawning false), and
  at night the keeper brings the hostiles up to 10, two per pass, at random places inside the
  border. A mix like the game's: zombies, skeletons, spiders, creepers. By day the zombies and
  skeletons burn as ever. The animals come only from the top-up.

## The evidence ledger and the baselines (2026-11-21)

For the paper the loop must show not only that a write passed, but that it passed *because of* its ideas, and how the layer moves over many writes.

- **Ledger.** After every write `agent/src/cortex/ledger.py` rebuilds `logs/layers/write/<layer>-ledger.jsonl` from every write's own report (`logs/layers/patches/runs/`), current experiment only. It also rebuilds the vault note `Lab/<Layer> Evidence Ledger.md` with an SVG chart. Each row holds:
  - the verdict;
  - the targets' held-out score before and after;
  - all answers' held-out score (unedited, live, edited);
  - **served**: what the layer that serves afterwards scores, against the 0.7 handover bar;
  - the fixed tests;
  - the plain-English drift;
  - the teacher's share;
  - the baselines.
- **Baselines.** When a setting is chosen, four more edits are scored on the same held-out days. They use the same columns and strength, on top of the live patch:
  - *random*: noise of the same size;
  - *shuffled*: the same moments, with their target changes shuffled between them;
  - *no hold*: the targets taught without holding the other answers;
  - *teacher*: Opus's rows only, needing at least 10 of them.

  They cost about 2 minutes and decide nothing; the gate is unchanged. `--baselines off` turns them off.
- **Still to come, when the ledger warrants it:**
  - **Handover:** Survival acts once *served* holds at 0.7 or more over several writes, with the hand-written layers as a safety net. Days before and after the handover are logged apart.
  - **Room:** if the ledger plateaus, widen the edit, with more columns or a second layer.

## Method v2: choosing an edit that holds up over time (2026-11-21)

Under v1, the four writes after v8 (v9–v12) were all refused, and the baselines showed why. The setting chosen as best of about 8, on about 100 validation moments, did no better on the new days than noise of the same size. It was the luckiest fit to those moments, and the world kept shifting between hungry spells and plenty. In v10 the edit *without* holds lifted the food targets most.

v2 (`--method v2`, the default; `--method v1` replays the old rule) makes three changes:

- **More validation moments.** Validation uses 60 of the creature's own moments per answer, not 25.
- **Steady over time.** The validation moments are split in time into an older and a newer half. A setting must raise the targets over all of them and be worse in **neither** half. Of those, the one whose weaker half gains most is chosen.
- **Lighter holds.** A hold strength of 0.25 joins the menu (1, 4 and 16 remain), and the forgetting guard is unchanged.

The gate on the held-out days is unchanged. Every report and ledger row records its method, and the chart marks the switch.
- **Rollback.** A patch that passed can stop helping as the world changes. v8 passed on days 176–178, but on days 191–193 the unedited model scored 0.425 and v8 0.316. At each v2 write, the live patch is scored on the new held-out days beside the unedited model and each earlier version in its stack.
  - **When it fires:** if one of them beats the live patch by 0.03, and the same one beat it at the previous write too, it becomes live again before the write starts. Two writes in a row are needed, so one noisy stretch can't trigger it.
  - **What happens:** the write then builds on it, and the service is reloaded even if the write is refused.
  - **Nothing is deleted:** the old `<layer>-current.json` is kept as `<layer>-current-rolledback-<time>.json`.
  - **Control:** `--rollback off` turns it off.
