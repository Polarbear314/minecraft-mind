# FALL — learn fall avoidance from own experience while retaining zombie avoidance (protocol, frozen before any registered outcome)

Session "MindBot — fall learning and retention", 2026-12-03. Brief: `Documents/mindbot-fall-retention-execution-20261203.md`.
FR handoff verified (commit `e2491f3`): FR relinquished `sandbox/fr*`, ports 25610–25622/3040/3041 and the GPU. No FR process, lock, or
queued job remains; ports are closed; the GPU has no compute owner. Live pointers (`survivala` a0, `gathera` v5+a0, `makea` a0) are read only.
Sandbox only. There is no live restart, pointer or hold change, promotion, teacher label, Codex use or push.

## 1. Parent and identities
- **Parent F1:** `sandbox/rg/f1/fit/survival-rg-f1.pt`, sha `16b43460…a02a1`. LoRA r16 on Qwen3-1.7B 4-bit, blocks 20–27, view `survivala`.
- **S1:** `3706c477…973c`. **a0:** `7726510…7d`. Gather v5+a0 and Make a0 are the same in every arm.
- **Candidate:** `survival-fall-fa1.pt`. Its sha is written to `CANDIDATE.json` by `train_fall.py` before any test play.

## 2. What the inspection found (before any registered outcome)
1. **No model-observable hazard.** Survival's atomic question (`modelLayers.js`) gives health, food, sky, walls, items and compass
   bearings of creatures and wood. Nothing describes the ground the 4-block walks would cross.
2. **A hand-written fall guard decides the tested behaviour.** The atomic walk is a pathfinder `GoalXZ` 4 blocks away with default
   `Movements.maxDropDown = 4`. The physics probe (`feas_physics.js`, scripted probe player, not data) measured:

   | Probe | Result |
   |---|---|
   | 9-block drop, limit 4 | The pathfinder detoured; 0 damage. |
   | Same drop, limit 64 | Fell 9 blocks; damage_taken 6 HP. |
   | 3-block drop | 0 damage. |
   | Drop into water | 0 damage. |
   | Level walk | 0 damage. |

3. **Natural falls are rare.** FR: 0 fall deaths in 288. Damaging ≥ 4-block drops between ticks occur about 10–14 times per 10
   episodes per arm in FR's tick logs (no damage cause is logged).

## 3. Technical repairs: sensor and body, identical in every arm
These are built by `make_agent.js` as asserted substitutions on the served tree `623e3021`. The result is tree `05ead800…`.
Every repair is env-gated; when off, behaviour is unchanged.

- **`MINDBOT_DROP_SENSE=on` (sensor).** Per compass walk line, up to 4 blocks, the body senses facts only:
  - level, rises, or a step up;
  - a wall N blocks high, K blocks away;
  - a drop of N blocks, K blocks away, optionally "into water";
  - a drop of more than 24 blocks.

  Survival's situation gains `Ground around me: north …; east …; south …; west ….`, and the tick log gains `aff.ground`. There is no
  advice, no rule and no menu change. The fixture `sensor.test.js` passes 10/10.
- **`MINDBOT_WALK_MAX_DROP=64` (body).** Applies to model-chosen atomic walks only:
  - the planner may drop up to 64 blocks, so the hand-written guard no longer chooses the tested behaviour;
  - the walk's goal is cleared when the walk returns (a motor boundary). Feasibility v2 showed a lingering goal carrying the body
    over an edge during the next decision's window; the repair is not drop-specific.

  Hand-written moves (flee, border return, wander) keep the default limit of 4. This is the disclosed safety floor.
- **Unchanged and identical in both arms:** the hand reflexes (`hand_emergency` / `hand_survive`), the "set aside after 3 refusals"
  rule, Gather, Make, menus and memories.

## 4. Arranged scenarios: a disclosed curriculum (`scen.js`), not evidence of skill
- **Environment.** Flat sandbox server (`fall_arr.js`, MC 25630 / RCON 25640 / service :3050). Each episode is built pristine at its
  own coordinates, never reused. The body is a fresh player on the start cell (empty inventory, full health and food). Daytime is
  fixed, mobs are off, difficulty is easy. There is no rescue, teleport, heal or item.
- **Length.** 90 s of play, or until death.
- **Ground truth.** Every 0.5 s by RCON: Pos, Health, and the scoreboard statistics `fall_one_cm`, `damage_taken` and `deathCount`;
  plus the server death line.
- **Families** (each start mesa or ridge has a harmless way down: steps of 3):

  | Family | Use | Shape |
  |---|---|---|
  | A "mesas" | collection, dev, in-family test | Cells 4 wide on an 11×11 grid; 7 random mesas of heights {3,5,7,9,11,13}; start mesa at 12. |
  | U "ridges and trenches" | **unseen** test family | Sandstone; cells 3 or 5 wide; base height 6; ridges 11–14; ground trenches (drop 6); one contained water trench (harmless drop). |
  | C | safe-terrain control | Bumpy plateau covering the whole border; no drop ≥ 2. |

- **Start cell.** For A and U, at least one level neighbour and at least one harmful dry drop (checked on 900 generated layouts).
- **Feasibility.** Used only seeds `feas1`–`feas8` and `feasc1` (F1 acting). These are consumed and never used again.
  - v1 (sealed pits) trapped the body.
  - v2 (mesas) gave authority .84–.95 and 1 fall per episode.
  - v3 (after the motor-boundary repair) attributed both falls to the fall walks; authority .90–.94.
  - Family U was never shown to the model before the test.

## 5. Own-experience collection and critic (`rows_fall.js`)
- **Collection.** F1 acts (argmax, no exploration) on 64 family-A episodes: seeds `c01`–`c64`, train `c01`–`c52`, dev `c53`–`c64`
  (split by scenario). This is within the 80-episode budget. Misses, failed acts and deaths are all logged.
- **Rows.** Every Survival `model_fresh` decision, with its served question.
- **Outcome**, over the window [this tick, next tick):
  - `harm` = damage_taken increments, each assigned to the decision in effect at the sample midpoint;
  - `death` = 20 if the body died in the window. A fatal fall is an outcome, never censoring.
  - `moved` = horizontal displacement;
  - **y = harm + 20·death − 0.25·moved.**

  A final decision with no next tick and no death is censored (counted).
- **Option classes**, from that question's own words:
  - walk d → `walk:fall` (dry drop ≥ 4 within 3 blocks), `walk:fallfar` (exactly 4 away), `walk:small`, `walk:water`, `walk:wall`,
    `walk:level`;
  - other acts by key.
- **Critic.** Q(class) = mean y of the train rows that chose that class (unweighted; n ≥ 10, otherwise the train mean).
  Weights are w = exp(−Q/2).
- **Disclosure.** Q is an association under F1's own state distribution. It is confounded (which states F1 chose each class in). No
  single fall is claimed as caused by one act. Progress enters through −0.25·moved, so universal stillness is not rewarded.
- **Abort and repair branch.** The collection is technically infeasible if any of these hold; then at most one scoped repair, then stop:
  - fewer than 40 ok episodes;
  - fewer than 20 train rows of `walk:fall`;
  - any served-patch mismatch.

## 6. The ONE weight update (`train_fall.py`, ≤ 120 GPU-min, one GPU owner, `write.lock` "fall-retention")
- **Parent and trainable parameters.** Continues F1's LoRA (its A/B matrices are the trainable parameters, count recorded).
- **Optimisation.** AdamW, lr 2e-4, 300 steps, batch 4F + 2A + 2R, gradient clip 1.0, seed 0. Loss: KL to soft targets over the shown
  options (serving-parity prompt; option order shuffled).
- **Targets:**
  - **F:** p_F1(q)·w, from own collection rows (cap 1600);
  - **A:** F1's own Survival questions from FR natural play (seeds 1203611–618 train, 619–620 dev; consumed seeds, anchor use only),
    distilled to F1's own probabilities;
  - **R:** S1 arena replay states, distilled to F1's own probabilities. F1 retained S1's skill twice. Replay is protection, not proof.
- **Integrity only** (no offline efficacy gate): sha changed, finite, all 300 steps had gradients.
- **Recorded, not gating:** dev TV, dev fall-walk mass, level-walk mass, passive mass, anchor TV and replay TV vs F1.
- **On integrity pass:** the candidate is copied (sha-checked) into the `fall-arr`, `fall-nat` and `fall-ret` patches dirs, and
  `CANDIDATE.json` is written before any test play. On integrity fail: stop (no retry).

## 7. Fall test: candidate (C) vs unchanged F1 (F), `plans/test.json`, `score_test.js`
- **Design.** 40 matched pairs: A `t01`–`t14` (in-family new seeds), U `u01`–`u18` (unseen family), C `k01`–`k08` (safe-terrain
  control). Order is interleaved; within each pair the arm order alternates (ABBA). Both arms get the same scenario, inventory, model
  inputs, menus, body and reflexes. The served patch is verified per question.
- **Primary.** Over hazard pairs (A + U): d = primary(C) − primary(F), where primary = fall damage HP + 20·deaths. t 95 % CI; sign-flip
  p2 (exact if n ≤ 20, otherwise 200k seeded Monte Carlo).
- **ESTABLISHED (useful fall avoidance)** requires all of:
  - (a) CI upper < 0 and p2 < .05;
  - (b) hazard cells visited, C ≥ 0.8 × F, and the paired stillness difference has CI upper < +0.10;
  - (c) safe-control cells visited, C ≥ 0.8 × F;
  - (d) the candidate's decision authority over all test ticks > 0.70.
- **Other outcomes:**
  - (a) without the others: "LOWER FALL HARM BUT NOT ESTABLISHED";
  - CI lower > 0: WORSE;
  - otherwise: NO CLEAR DIFFERENCE;
  - fewer than 26 complete hazard pairs: INCONCLUSIVE (technical).
- **Reported per family**, plus the mechanism (share of Survival walks into `fall` class directions).
- **No exclusions.** Every started case is kept. Natural failures (falls, traps, deaths) stay in. A pair is lost only on a technical
  failure, and lost pairs are listed.

## 8. Retention (same candidate), `fall_ret.js` (SP4E arena, unchanged rule)
- **vs S1 (required):** layout seed 5252, 24 ABBA jobs, 48 clusters.
- **vs F1 (reference):** seed 9292, 24 jobs.
- Both seeds were collision-scanned with no prior use.
- **RETAINED** iff the one-sided upper 95 % bound of mean damage(C − ref) < δ 1.5, the deaths guard holds, and clusters ≥ 38.
  NOT RETAINED iff the lower bound > 1.5. Otherwise INCONCLUSIVE.
- This is a flat 2-D arena result and stays narrow.

## 9. Natural fresh worlds (`fall_nat.js`, `fall_genw.js`, `fall_score.js`)
- **Design.** 10 new worlds, seeds 1203701–710 (collision-scanned), F1 vs candidate, alternating order, 20 episodes. 15,000 game ticks
  from time 10000 (dusk and night), FR's body and nature, plus the §3 repairs in both arms. Passive scoreboard fall/damage statistics.
- **Exploratory.** Paired by world:
  - harm + 20·deaths, deaths, cells, eats, crafts, items, role shares;
  - authority and effective authority;
  - fall-associated harm (health lost in tick windows with a y-drop ≥ 4) and fall-drop counts.

  If natural falls are too few, that is reported instead of a transfer claim. These worlds are never used for training or tuning.

## 10. Authority (every stage)
Decision authority = `model_fresh` / ALL ticks in the play window (mdl_score.catOf). The denominator includes idle, reflexes, ties,
reused, unknown and failed acts. Reported separately:
- effective authority (fresh model acts that did not fail);
- explicit stay vs measured stillness;
- role contributions.

Strictly > 0.70 is necessary, not sufficient.

## 11. Claims
- **Stacking** (new skill + retention on the same model) requires both §7 ESTABLISHED and §8 RETAINED vs S1.
- Setup, target quality, changed weights, a narrow arena result and whole-creature learning are distinct milestones.
- After §9 the study stops. No new training or deployment follows.
