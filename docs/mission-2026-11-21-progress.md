# Mission 2026-11-21: progress record

Brief: `C:/Users/hrisch/Documents/minecraft-agent-progress-brief-20261121.md`, received about 17:25 UTC. The goal is real, verified progress on cumulative learning. The budget is about 8 hours, so the mission ends by about 01:30 UTC on 2026-11-22. This file is the durable log; times are UTC.

## Checkpoint at the start (17:27 UTC)

- **Repo:** main checkout `C:/Users/hrisch/Documents/minecraft-mind`, branch `mindbot-phase2` at 298a18e. Work happens in the worktree branch `claude/blissful-herschel-b129a7`, merged into `mindbot-phase2` and never pushed.
- **Changes that were not mine, left untouched:** `docs/results-days.md` (modified) and `windows/deepdream-once.bat` (untracked).
- **Live pointer:** `logs/layers/patches/survival-current.json` points to v17, with stack [6, 8, 14, 17]. Every `survival-v<N>.pt` file holds the cumulative stack up to N.
- **Shadow-only:**
  - Survival v17 (on Qwen2.5-3B-Instruct, 4-bit), Gather v5, and Make and Shelter (no patch).
  - The hand-written stack decides: survive, then make, shelter, gather, forage, wander.
- **Loop:** each in-game sleep runs the teacher, then a weight write about once an hour, at roughly :35 to :05. The write pauses the model service on port 3010, which takes about 8.7 GB of the 12 GB GPU.
- **The write's evaluation, as defined:** it compares the candidate with the live layer on the 3 newest Minecraft days. Different writes test on different days.

## Diagnoses (verified against the artifacts)

1. **No comparison on the same cases.** The gate compares a candidate with the previous live layer on that write's own 3 days, so it cannot show net progress over the unedited model. At v17's acceptance, on days 215–217:

   | Model | Score |
   |---|---|
   | v17 | 0.417 |
   | v14 (live before) | 0.385 |
   | unedited | 0.426 |

   *Fixed:* `agent/src/cortex/cumulative_eval.py` now scores every version on one frozen, untouched set (see Results).
2. **The labels are a near-deterministic table, and the language-model layer is far below it.** Each experience label is the best act of a coarse situation group (time of day, hunger, shelter, carrying food, health, enemy near). On the frozen set (days 219–227, 184 cases), with no model involved:

   | Predictor | Balanced score |
   |---|---|
   | Group-majority table from days 160–217 | 0.761 |
   | What the hand-written body did | 0.478 |
   | Always "hunt" | 0.143 |
   | Survival (the write's held-out checks today) | about 0.35–0.45 |

   The bottleneck is how the layer learns: the data is learnable, and the table clears the 0.7 handover bar.
3. **Disconnects at sleep.** The bot was kicked at most sleeps today ("disconnect.timeout", "ECONNABORTED", 17 agent starts on 2026-11-21).
   - *Cause:* the sleep's route-B retraining fits each hand-written layer synchronously. Measured offline on 137k ticks, forage takes 16.3 s and wander 6.2 s, back to back. That holds the node event loop past the server's 30 s keep-alive.
   - *Fixed:* `agent/src/learn/nightly.js` yields to the loop before each fit. A stub test showed a worst event-loop gap of 416 ms, against about 800 ms without the yield.
   - It goes live at the next agent restart.
4. **Starvation from the restock lagging.** The top-up size comes from fully scored past days, so at 16:37 it added only 3 cows to the 3 left while the bot starved (day 226: hungry 92%).
   - *Fixed:* `agent/src/brain/restock.js` brings each kind back up to a floor of 8. This is scaffolding: it is logged in each world event's `why` and `floor`, and it is not learned skill. Tested against a fake RCON (cow had 3: added 5).
   - It goes live at the next agent restart.
   - The night-time "shelter: idle" while starving is the designed night policy, which the experience labels support ("stay" at night: 1.0). It was left unchanged.

## Results

(filled in as they come)

## Changes (commits on `claude/blissful-herschel-b129a7`, merged into `mindbot-phase2`)

- `nightly.js`: yield between fits.
- `cumulative_eval.py`: the same-cases evaluation.
- `pausedEval.js`: runs a GPU evaluation under the write lock with the service paused. `nightlyWrite.js` now exports `live` and `run` for it.
- `restock.js`: the food floor.

## Jobs and watchers

- `ba8rwvvf8` (started 17:33): waits for the 17:35 write to finish, then runs `node agent/src/tools/pausedEval.js -- cumulative_eval.py --from-day 218 --to-day 227 --seeds 3 --tag first`. It stops by about 19:35 at the latest.
