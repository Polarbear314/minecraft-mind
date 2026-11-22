# Sandbox trial: does the learned Survival play better? (mission point 3, plan and pre-registration)

Written 2026-11-22, before anything was built or run. The results go at the end of this file and in `docs/mission-2026-11-21-progress.md`.

## Question

R9 confirmed out of sample that r8replay chooses better than the unedited model on the creature's own moments: 0.720 vs 0.409 balanced on fresh days 228–253, interval above zero. Point 3 of the mission asks the next question: **when the learned Survival controls the body, does the creature stay fed and alive better than with the hand-written layers that control it today?** This is tested only in a copied world. The real creature never gets an unvalidated model.

## Two arms, the same world and the same starting moment

- **H (hand-written, today's behaviour):** `SURVIVAL_MODE=shadow`. The model is asked and logged, but the hand-written stack acts.
- **L (learned):** `SURVIVAL_MODE=on`, asked on a sandbox-only view of the model service that carries the r8replay patch with act scoring (`SURVIVAL_VIEW=sandbox`, `SURVIVAL_SCORING=act`). The reflexes below Survival (flee, avoid hazards, eat when starving or badly hurt) and the other layers are unchanged. This is the existing `on` mode, unchanged. Survival stands in for Shelter and Forage, so while it has a fresh answer those two hand-written layers are off. Where Survival says "nothing" or is unsure (p < 0.35), the layers below it (Make, Gather, Wander) act. If the smoke test shows Survival unsure on most ticks, that is reported and the trial does not start as planned.
- **Held the same in both arms:**
  - the stack (`STACK=three`, Gather on);
  - exploration off (`EXPLORE=0`), so L plays its own policy;
  - `DECISION_MODE=rules`, which means no Claude: no dreams, teacher or narrator, and no paid usage. With `MIND=layers` Claude never decides by day anyway;
  - no nightly write and no restock.

## Episodes

1. **Snapshot:** one copy of the real world `server/terrarium`, taken after a clean server stop. It keeps the creature's real position, inventory, hunger and the animals around it. It is kept unchanged in `sandbox/snapshot/`.
2. **Each episode:**
   - restore the snapshot into the sandbox server (port 25566, RCON 25576);
   - set the time to 11000 (late afternoon, so every episode includes a dusk and a full night) and clear weather with the weather cycle off;
   - start the bot as `MindBot`, so it is the same player data;
   - run for **25 minutes**, then stop the bot and the server cleanly.

   The world after each episode is kept, not deleted.
3. **Order:** H L L H, repeated 4 times, for **16 episodes (8 per arm)**, so slow drift such as machine load falls evenly on both arms. Each episode takes about 28 minutes, about 7.5 hours in all. **The number of episodes is fixed in advance.** There is no stopping early on a good result.
4. **The real creature is paused for the trial** (its agent and server stopped cleanly, world saved). This frees RAM, since earlier disconnects came from memory pressure. It also means no hourly write pauses the model service mid-episode. The real creature is restarted when the trial ends. The real world, logs and vault are never written by the sandbox: it runs from its own copy of the agent code with its own `logs/` and vault copy.

## Measures, per episode (from the sandbox's `ticks-*.jsonl` and the bot's log)

- **Primary: mean food bar (0–20) over the episode's ticks.** Survival's main job is keeping the body fed.
- **Secondary:**
  - deaths;
  - mean health;
  - share of ticks starving (food 0);
  - eats (rises in the food bar);
  - minutes to the first rise in the food bar;
  - share of night ticks with a roof or enclosed (shelter);
  - in L, the share of ticks Survival's own pick acted, and model-service errors.

**Decided before running:**
- **Success for point 3:** the 95% bootstrap interval (resampling episodes within each arm) of the L − H difference in mean food bar lies above zero, **and** L does not die significantly more than H (a one-sided permutation test, p < 0.05, would count as a failure).
- **Everything is reported** whatever the result. Episodes are excluded only if something outside the creature broke them: the server failed to start, the bot never connected, or the model service was unreachable for more than 10% of L's ticks. Any exclusion is listed with its reason.

## Smoke test first (not counted)

One short episode of each arm, 4 minutes each, checks that:
- the sandbox server starts and the bot connects;
- in L, Survival's answers carry `patch: r8replay` and `scoring: act`, and its pick acts;
- ticks are written to the sandbox logs, not the real ones.

Only then does the counted run start.

## Log

- **05:24–05:57 UTC:** a real nightly write (old method, refused as usual) was left to finish. The real agent and server were then stopped cleanly; the world is saved. The model service came back from the write's pause with the new `sandbox` view (patch r8replay).
- **Direct check of the service:** the same "very hungry, carrying cooked beef" question gave:
  - the real creature's view (v17, letters) "eat" 0.74, unchanged;
  - the sandbox view (r8replay, act scoring) "eat" 0.61;
  - v17 with act scoring and no r8 "stay" 0.37.
- **Setup (05:30):** `node agent/src/tools/sandboxRun.js --setup`. The snapshot is the real creature at food 0, health 9.5, underground at y −24, carrying no food.
- **Smoke test (05:58–06:07, not counted), 4 minutes per arm:**
  - L: 148 ticks; Survival answered with patch `r8replay` and acted on 79% of ticks (picks: stay 60, dig below 57, look for food 6).
  - H: 149 ticks; Survival in shadow (v17); the hand-written Shelter dug on 130 ticks.
  - Neither ate in 4 minutes.
  - The real `logs/ticks-*.jsonl` ends at 05:29, the real stop: nothing leaked.
- **Counted run started at about 06:08 UTC:** `--run --restore-real`, 16 episodes of 25 minutes. It ends about 13:50 UTC, then the real creature is restarted.
- **v1 stopped at 07:27 UTC, after 3 counted episodes, and not concluded.** Agreed with the user after episode 2. **Reason:** a flaw in the design, not the scores.
  - The primary measure (mean food bar) rewards dying, because a respawn refills the bar to 20.
  - From this starting point (starving, underground, no food in reach), neither arm could eat without first dying.
  - That holds whichever arm is ahead, so more episodes could not make the measure mean "fed better".

  **Episodes, all reported:**

  | # | Arm | Mean food | Deaths | Eats | Survival acted | What happened |
  |---|---|---|---|---|---|---|
  | 1 | H | 10.33 | 1 | 4 | – | Dug down. A mob killed it at minute 4. It respawned at its bed with a full bar, hunted pigs and ate. All 4 eats came after the respawn. |
  | 2 | L | 0.00 | 0 | 0 | 0.96 | Stayed alive all 25 min, starving at health 9.5. Picks: dig below, look for food, stay, roughly a third each. |
  | 3 | L | 0.00 | 0 | 0 | 0.95 | The same. |
  | 4 | H | – | – | – | – | Stopped about 3 minutes in. Not counted. Its world was not saved and is kept as `episodes/04-H/world-stopped-unsaved`. |

  **Rescored with the death-proof measure written for v2** (exploratory, decided after seeing v1): every arm's food bar counted while alive is 0. Neither arm ate while alive. Minutes alive: H 4; L 25 and 25.
- **What v1 does and does not show.**
  - It shows the learned Survival does act in the body and keeps it alive while starving underground: 0 deaths in 50 minutes, against 1 death in 25 minutes for H.
  - It does not show better feeding. The starting point left no food to find.
  - The death difference is one death, far too few to test.
- **Next:** v2 (`docs/sandbox-plan-v2-2026-11-22.md`) fixes both flaws. It was written before v2 ran.
