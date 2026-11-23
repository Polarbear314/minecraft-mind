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

### R1. Every version on the same untouched cases (18:29–18:39 UTC, 9.6 GPU-minutes)

**Command:**

```
node agent/src/tools/pausedEval.js -- cumulative_eval.py --from-day 218 --to-day 227 --seeds 3 --tag first
```

**Artifacts:**
- frozen set `logs/layers/eval/survival-eval-218-227.json`: 183 cases from days 219–227, sha 9156a1081fe4e59d, every case snapshotted;
- report `logs/layers/eval/survival-eval-218-227-first.{json,md}`, plus per-case picks.

**The first frozen set kept ids only, and 5 of its 184 cases vanished within the hour.** The labeller rewrites its rows at every write. That set is kept as `-ids-only-v1.json` and was never scored. The frozen set now stores the cases themselves.

**Scores:** balanced accuracy over 6 answers. The intervals come from a bootstrap that resamples clusters of day × situation group, paired against the unedited model.

| Condition | Balanced | 95% interval | vs unedited | 95% interval of the difference |
|---|---|---|---|---|
| lookup table (group majority, days 162–217) | 0.711 | 0.61–0.77 | +0.198 | −0.002 to +0.356 |
| body (what the hand-written layers did) | 0.389 | 0.31–0.52 | −0.086 | −0.29 to +0.11 |
| **unedited** | **0.472** | 0.37–0.63 | — | — |
| v6 | 0.472 | | +0.007 | −0.05 to +0.10 |
| v8 | 0.465 | | −0.008 | −0.10 to +0.07 |
| v14 | 0.455 | | −0.019 | −0.11 to +0.06 |
| **v17 (live)** | **0.495** | 0.39–0.65 | +0.021 | −0.048 to +0.098 (P(better) 0.72) |
| random noise of v17's size, 3 seeds | 0.462–0.481 | | −0.007 to +0.009 | |
| v17 with its columns shuffled | 0.264 | | −0.228 | −0.36 to −0.12 |

**Conclusion (negative): no net cumulative gain over the unedited model is shown.**
- The lineage v6 → v8 → v14 → v17 stays within about ±0.02 of the unedited model on untouched days. v17 is the best, with +0.021, but its interval spans zero.
- The per-write gate gains (+0.03 to +0.07, each on its own 3 days) do not carry over as net progress.
- The edits are not inert: shuffling v17's columns drops it to 0.26. They are tuned so as not to move things much.
- The lookup table, with no language model at all, is about 0.2 higher. So the data supports far more than the layer has learned.

### R2. One edit taught on every answer at once (19:31–19:57 UTC, 25.7 GPU-minutes)

**Question:** is the hourly write's narrow regime the bottleneck (H1), or the edit itself (H2)? Everything else stayed the same: layer, 256 columns, solver and KL guard. Only the regime changed: own rows from days 162–217, 40 per answer (26 for "place above"), all 7 answers in one edit, teacher target 0.85 on the right answer. Every 4th row was held out as validation (177 rows) to choose the setting.

**Command:**

```
node agent/src/tools/pausedEval.js -- capacity_probe.py --last 217 --per 40 --cols 256 --base unedited --tag full256
```

**Artifact:** `logs/layers/eval/survival-probe-full256.json`

| Setting | Plain KL | Validation | Frozen (183) | vs unedited (95%) |
|---|---|---|---|---|
| unedited | — | 0.343 | 0.472 | — |
| lam 10, dose 1 (chosen on validation) | 0.0007 | 0.306 | 0.322 | −0.157 (−0.311 to −0.012) |
| lam 10, dose 2 | 0.0028 | 0.210 | 0.101 | −0.385 |
| lam 10, dose 4 | 0.0137 | 0.219 | 0.177 | −0.311 |
| lam 1, dose 1 | 0.0114 | 0.196 | 0.196 | −0.274 |
| lam 1 dose 2, lam 10 dose 8 | over the 0.03 guard | | | refused |

**Conclusion (negative): H1 is falsified in this form.**
- Teaching every answer at once with this edit makes Survival worse, significantly so on the frozen set.
- It is also worse on its own validation rows from the teaching days, so the failure is not a shift between days.
- The stronger the dose, the worse the score. The edit's targets (a change at the answer position, solved per example and menu order) do not combine into a weight change that generalises.
- So the hourly write's near-zero net effect (R1) is not mainly a matter of it being too narrow. The way the edit is built is the bottleneck. R3 asks where the information is lost.

### R3. Where is the table's information lost? (20:00–20:08 UTC, 7.1 GPU-minutes)

**Method:** linear softmax classifiers, class-balanced, with L2 chosen on validation rows (every 4th teaching row). They are taught on 1,404 own rows from days 162–217 and predict the best act among those on the menu. Each is scored once on the frozen set.

**Command:**

```
node agent/src/tools/pausedEval.js -- linear_probe.py --tag first
```

**Artifact:** `logs/layers/eval/survival-linear-first.json`

| What the classifier sees | Validation | Frozen | 95% interval | Frozen by answer (dig below / eat / hunt / look for food / nothing / stay) |
|---|---|---|---|---|
| the situation group (39 one-hot features) | 0.813 | **0.868** | 0.72–0.94 | 0.86 / 1.0 / 1.0 / 0.85 / 0.5 / 1.0 |
| words of the situation text (424) | 0.685 | **0.643** | 0.50–0.72 | 0.77 / 1.0 / 0.89 / 0.08 / 0.38 / 0.75 |
| hidden state after layer 34, the edited layer (2048) | 0.635 | **0.558** | 0.45–0.63 | 0.49 / 0.67 / 0.83 / 0.38 / 0.44 / 0.54 |
| final hidden state (2048) | 0.639 | **0.569** | 0.46–0.64 | 0.51 / 0.67 / 0.87 / 0.31 / 0.50 / 0.56 |
| *(the unedited model's own answer, R1)* | | *0.472* | | |

**Conclusion:**
- The information is lost in two places.
  1. *The prompt's wording:* the words score 0.24 below the group (interval −0.40 to −0.06). "look for food" falls to 0.08: the label depends on whether food is carried, and the text only lists the inventory item by item.
  2. *The model's reading:* the hidden state at the answer position loses a further 0.08 or so.
- Even a perfect linear readout at the edited layer reaches only about 0.56. So no edit at this layer and position, from this prompt, can be expected to reach the 0.7 handover bar.
- It does leave room of about +0.09 over the unedited model. R4 tests whether a better-fitted edit can claim that room.
- **Implication for step 4 (room to grow):** widening the edit will not raise this ceiling. What will raise it is the input (stating the situation's features plainly in the prompt) or a readout that is learned directly. Those are representation changes, and they must be labelled as such, not as learned skill.

### R4. The same patch, fitted by gradient descent (letter read-out)

**What changed:** only how dW is found. The patch format is the same as the write's (layer 34 down_proj, 256 columns, applied at every position), and so is the plain-English KL guard. dW is now fitted by Adam on the class-balanced cross-entropy of the right act's letter, plus a drift penalty (β = 1). The epoch is chosen on validation, and every epoch is scored on the frozen set.

**Script:** `agent/src/cortex/grad_edit.py`. **Artifacts:** `logs/layers/eval/survival-grad-<tag>.{json,pt}`. The `.pt` files are candidates only and are not deployed.

| Run | Change | Train loss by epoch | Plain KL | Chosen (validation) | Frozen | vs unedited (95%) |
|---|---|---|---|---|---|---|
| r4a | lr 1e-3 | 1.94 / 2.14 / 1.89 | 0.006–0.010 | epoch 3 | 0.444 | −0.025 (−0.109 to +0.059) |
| r4b | lr 1e-4; answers with fewer than 10 rows left out | 1.88 / 1.64 / 1.61 | 0.0003 | epoch 2 | 0.451 | −0.023 (−0.074 to +0.027) |

- **r4a was invalid because of my bug.** Three single-row answers (pickup, place ahead, place behind) got about 140 times the class weight and swamped the gradient, so it never fitted. The fix leaves out answers with fewer than 10 rows, as the write does.
- **r4b underfits.** Its loss stays near chance for about 5 options (ln 5 ≈ 1.61), and its drift is tiny. At this learning rate the edit is too small to fit even the teaching rows.
| r4c (21:42–22:06) | lr 1e-3, with the fix | 1.82 / 1.66 / 1.66 | 0.0014–0.0018 | epoch 3 | 0.430 | **−0.045 (−0.098 to −0.003)** |

- r4c ran after the 21:41 live write; the 20:10 and 20:37 write attempts had been skipped while my evaluations held the lock.

**Conclusion (negative): fitting the patch by gradient descent does not rescue it.**
- At both learning rates the class-balanced training loss stalls near chance for about 5 options (ln 5 ≈ 1.61). The patch cannot even fit the teaching rows.
- R3 showed that the hidden state does carry the right *act* (a readout gets 0.56–0.64).
- **The likely mechanism:** Survival answers with a *letter*, and the menu order is shuffled per question. An additive change at layer 34 has to turn "which act" into "which letter", and that binding is done afterwards by the last layer's attention over the menu. A patch at one layer, the same at every position, can move letter preferences in general, but it cannot carry out that question-specific binding.
- This is consistent with R1 (the write's gains do not carry over) and R2 (broad edits make things worse).

**r4d, the mechanism test (23:02–23:22 UTC, 20.4 GPU-minutes):** `grad_edit.py --natural-order --epochs 3 --lr 1e-3 --tag r4d`. Every menu is shown in the order the bot builds it, for teaching and scoring alike, so "dig below" is always A.

| | Train loss by epoch | Validation | Frozen | vs unedited, same order (95%) |
|---|---|---|---|---|
| unedited, natural order | — | 0.456 | 0.501 | — |
| epoch 1 / 2 / 3 | 1.63 / 1.47 / 1.42 | 0.497 / 0.494 / **0.514** | 0.494 / 0.443 / **0.579** | epoch 3 (chosen): +0.053 (−0.121 to +0.167), P(better) 0.82 |

- **The binding hypothesis is supported.** With fixed letters the same patch fits: the loss falls well below the 1.66 plateau of the shuffled runs.
- **The frozen gain is not established.** The interval spans zero, and the score swings from epoch to epoch (0.494, then 0.443, then 0.579).
- **Caveat:** this does not match the live service, which averages two shuffled orders. Natural-order scoring would be a change to how Survival answers, and needs approval.
- **r4e (00:01–00:38 UTC, 37.5 GPU-minutes):** the same run for 6 epochs.
  - Train loss by epoch: 1.70 / 1.45 / 1.40 / 1.40 / 1.29 / 1.24.
  - Validation by epoch: 0.456 / 0.476 / 0.386 / 0.470 / **0.528** / 0.467.
  - Frozen by epoch: 0.527 / 0.542 / 0.427 / 0.474 / **0.641** / 0.526.
  - **Chosen on validation:** epoch 5, frozen 0.641 against 0.501 for the unedited model in the same order. The difference is +0.105 (95% interval −0.081 to +0.228, P(better) 0.90). Plain KL is 0.003.
  - **Reading:** the fit keeps improving with more steps. Six of the seven validation-chosen-or-later points sit above the unedited model. But the scores are unstable from epoch to epoch ("dig below" swings between 0.0 and 0.51), and the interval still spans zero.
  - So the binding diagnosis holds, and the gain is suggestive, not established.

**Next justified change (not done tonight):** score each act directly, by the likelihood of the act's text or a yes/no per act, instead of a shuffled letter. Then an edit's job no longer depends on the menu order. This changes how Survival answers (`layer_service.prompt_for`), so it needs its own baseline and the user's approval before it goes live.

### R5. Stating the situation plainly in the prompt (22:08–22:17 UTC, 8.6 GPU-minutes)

**What changed:** every situation gets one more sentence, the coarse group in `learn/experience.js`'s own words, for example "In short: by day, hungry, out in the open, carrying no food." The group is built only from what the body could feel at that moment, so it is a change to the input, not leakage from outcomes.

**Command:**

```
node agent/src/tools/pausedEval.js -- linear_probe.py --facts --tag facts
```

**Artifact:** `logs/layers/eval/survival-linear-facts.json`. The teaching set has 1,389 rows here, not 1,404, because the labeller rewrote some rows between runs. The frozen snapshot is unchanged.

| Frozen balanced score | Without the line (R1/R3) | With the line |
|---|---|---|
| the unedited model's own answer | 0.472 | 0.436 |
| readout of the hidden state after layer 34 | 0.558 | 0.553 |
| readout of the final hidden state | 0.569 | 0.636 |
| words of the situation | 0.643 | 0.661 |

**Conclusion:**
- Telling the model the situation plainly does not make it choose better.
- The information does reach its final state: the final readout rises by 0.07, but not at layer 34.
- **The gap is in the model's policy, not its perception.** Its prior about what to do when hungry or in the open at night differs from what the creature's own outcomes say. That is what learning from experience has to change. It also rules out a prompt-only fix that would be passed off as learning.

### R6. Act scoring, then the same patch fitted by gradient descent (2026-11-22 00:45–01:19 UTC, 33 GPU-minutes)

**What changed:** each act is scored by the mean log-probability of its own words as the answer, after a prompt that lists the acts as plain bullets (`act_scoring.py`). There are no letters, so an edit that favours "eat when hungry" carries over between menus. A selftest runs before every job and compares the cached batch with full-sequence scoring; the worst gap was 0.0006. The patch has the deployed form (layer 34 `down_proj`, 256 columns), is fitted with Adam (lr 1e-3, β·KL with β = 1) on days 162–217, and the epoch is chosen on validation.

**Command:** `node agent/src/tools/pausedEval.js -- grad_edit.py --act --epochs 3 --lr 1e-3 --beta 1.0 --tag r6act`

**Artifacts:** `logs/layers/eval/survival-grad-r6act.{json,pt}` (a candidate, not deployed).

| Version | Validation | Frozen days 219–227 |
|---|---|---|
| Unedited, act scoring | 0.373 | 0.449 (with letters: 0.472) |
| Epoch 1 | 0.686 | 0.625 |
| **Epoch 2 (chosen on validation)** | **0.705** | **0.638** |
| Epoch 3 | 0.652 | 0.539 |
| Control: random edit of the same norm (seeds 0 and 1) | — | 0.462 / 0.462 |
| Control: chosen edit with its columns shuffled | — | 0.508 |

- **Chosen edit vs unedited:** +0.135, 95% interval (−0.091, +0.305), P(better) 0.87. Plain KL 0.005.
- **Frozen score per answer at epoch 2:** eat 1.0, hunt 0.89, look for food 0.77, dig below 0.65, stay 0.52, nothing 0.0.

**Reading:**
- The largest gain yet, and the controls point the right way: a random edit of the same size does nothing, and shuffling the columns loses most of the gain.
- The interval still spans zero, epoch 3 overfits, and "nothing" is never chosen.
- **Suggestive, not established.** Validation passed 0.7, but the frozen days did not.

### R7. Do successive writes accumulate? (01:21–02:02 UTC, 41 GPU-minutes)

**Design:** teaching days 162–217 are split into 3 consecutive blocks, taken as successive nights. One edit with act scoring is taught block after block, 2 epochs each, with no replay of earlier blocks. Columns are chosen on block 1 only.

After every write the script measures:
- the frozen days 219–227;
- each block's own held-out rows (every 4th row, never taught, spread over answers);
- plain KL.

A joint edit taught on all blocks with the same number of epochs is the non-sequential reference.

**Command:** `node agent/src/tools/pausedEval.js -- sequential_edit.py --act --blocks 3 --epochs 2 --lr 1e-3 --beta 1.0 --tag r7act`

**Artifacts:** `logs/layers/eval/survival-seq-r7act.{json,pt}` (a candidate, not deployed).

| Stage | Frozen | vs unedited (95%), P(better) | Block 1 held-out (162–180) | Block 2 (181–198) | Block 3 (199–217) | KL |
|---|---|---|---|---|---|---|
| Unedited | 0.449 | — | 0.395 | 0.357 | 0.352 | 0 |
| After write 1 | 0.565 | +0.077 (−0.116, 0.216), 0.79 | 0.603 | 0.485 | 0.498 | 0.015 |
| After write 2 | 0.606 | +0.099 (−0.095, 0.238), 0.80 | 0.632 | 0.469 | 0.517 | 0.004 |
| After write 3 | 0.582 | +0.083 (−0.116, 0.227), 0.78 | 0.632 | 0.551 | 0.505 | 0.005 |
| Joint (all blocks, same epochs) | 0.650 | +0.142 (−0.059, 0.279), 0.91 | 0.636 | 0.583 | 0.543 | 0.003 |

Block sizes (teach/held): 658/88, 361/74, 389/73. Frozen n = 183.

**Reading:**
- **Retention holds.** Block 1's held-out score never falls after later writes (0.603, then 0.632, then 0.632). Block 2 rises after write 3. There is no sign of forgetting.
- **Accumulation is partial.**
  - The frozen score rises from write 1 to write 2 (0.565 to 0.606), then slips at write 3 (0.582).
  - Every stage is above unedited, but every interval spans zero.
  - The block taught last (block 3) gains least from its own write (0.517 to 0.505).
- **Sequential trails joint by 0.07 on the frozen days** (0.582 vs 0.650). Learning night by night without replay costs part of the gain, even though it does not forget.
- **Honest status of mission points 1–2:**
  - every learned edit beats unedited by point estimate on untouched days, with controls flat;
  - no stage has an interval that excludes zero;
  - none reaches 0.7 on the frozen days.
  - Point 3 (letting Survival act) stays closed.

**Next justified steps:**
1. **Power.** The frozen set (183 cases, clustered by day × group) is the bottleneck for the intervals. Confirm r6act/r7act on fresh future days ≥ 228 as they arrive, scored once, without choosing on them.
2. **Close the sequential–joint gap** with a small replay of earlier blocks' rows each night. Also a lower learning rate for later writes, since block 3 barely moved.
3. **Live shadow:** `layer_service.py` has an `ACT_SCORING=survival` switch, committed but not deployed. Turning it on changes only the shadow answer and the logs. It needs the matching write path (act-scored `grad_edit`) before the live pointer can use these patches.

### R8. The same sequential writes, with a small replay (02:06–02:52 UTC, 45 GPU-minutes)

**One change from R7:** each later night also re-teaches a random sample of earlier nights' teaching rows, half the size of that night's own rows: 180 rows at write 2 and 194 at write 3. Held-out rows are never replayed. The command is the R7 command plus `--replay 0.5 --tag r8replay`.

**Artifacts:** `logs/layers/eval/survival-seq-r8replay.{json,pt}` (a candidate, not deployed).

**Check:** write 1 has nothing earlier to replay, and it reproduced R7's write 1 exactly (frozen 0.565, held-out 0.603/0.485/0.498). So the two runs differ only after write 1.

| Stage | Frozen | vs unedited (95%), P(better) | Block 1 held-out | Block 2 | Block 3 | KL |
|---|---|---|---|---|---|---|
| Unedited | 0.449 | — | 0.395 | 0.357 | 0.352 | 0 |
| After write 1 | 0.565 | +0.077 (−0.116, 0.216), 0.79 | 0.603 | 0.485 | 0.498 | 0.016 |
| After write 2 | 0.626 | +0.121 (−0.089, 0.272), 0.85 | 0.625 | 0.583 | 0.488 | 0.003 |
| After write 3 | **0.661** | +0.155 (−0.063, 0.308), 0.92 | 0.659 | 0.555 | 0.590 | 0.019 |
| Joint (all blocks, same epochs) | 0.647 | +0.145 (−0.072, 0.304), 0.90 | 0.647 | 0.605 | 0.517 | 0.003 |

**Reading:**
- **With replay, the gains now stack.** The frozen score rises at every write (0.565, then 0.626, then 0.661), against R7's rise and slip (0.565, 0.606, 0.582).
- **The sequential edit matches teaching everything at once** (0.661 vs 0.647), so the R7 gap was the lack of replay.
- **Each night now learns from its own write.** Block 2 rises at write 2 (0.469 in R7, 0.583 here), and block 3 rises at write 3 (0.505 in R7, 0.590 here).
- **Forgetting stays small.** Block 1 rises over every write. Block 2 drops 0.03 at write 3, which is within noise for 74 rows.
- **It is not yet significant.** The final write has an 0.92 chance of beating unedited, but its interval still spans zero (−0.063, +0.308). It is still below 0.7 on the frozen days. Plain KL at write 3 is 0.019, higher than the other stages but under the 0.03 limit.

**Status of mission point 2:** this is the first run in which successive edits stack gains without forgetting. On this frozen set the evidence is suggestive, not established. Next: confirm on fresh days ≥ 228, scored once, before any claim or deployment.

### R9. Confirmation on fresh days, pre-registered (written before the run, 2026-11-22)

**Why:** R6–R8 were all scored on days 219–227, and act scoring and replay were chosen after seeing those scores. A fair final exam has to use days no version was taught, chosen or looked at on.

**Fresh set:** days 228 to the newest day with experience rows (253 at writing), about 211 rows before deduplication. It is frozen with every case snapshotted, the same way as the 219–227 set (`cumulative_eval.frozen_cases`). Candidates are scored exactly as saved, and nothing is fitted.

**Decided before the run:**
- **Primary test:** r8replay's final sequential write vs the unedited model, both with act scoring. **Success means the 95% interval of the paired difference lies above zero.** The clustered bootstrap is the same as before (day × group, 2,000 resamples).
- **Secondary:**
  - whether r8replay reaches 0.70 balanced;
  - r6act and r7act vs unedited;
  - controls of r8replay's size (random, 2 seeds; columns shuffled), which should stay near unedited;
  - the legacy letter read-out (unedited and live v17) and the no-model references, for context.
- **Run once.** Whatever the result, it is reported as is. If the primary test fails, the claim stays "suggestive"; it is not rescued by re-picking days or candidates.

**Command:** `node agent/src/tools/pausedEval.js -- confirm_eval.py --from-day 228 --tag r9`

**Result (05:02–05:13 UTC, 10.6 GPU-minutes; run once):**
- **Fresh set:** 210 cases from days 228–253, frozen as `logs/layers/eval/survival-eval-228-253.json` (sha 27b155ef0e46a3c1).
- **Report:** `survival-confirm-228-253-r9.json`.
- **Selftest:** worst gap 0.0075.

| Condition | Balanced (7 answers) | 95% interval | vs unedited, act (95%) | P(better) | Balanced without "place above" (6) |
|---|---|---|---|---|---|
| no model: lookup table (days < 228) | 0.614 | 0.46–0.78 | +0.194 (0.017, 0.38) | 0.99 | 0.692 |
| no model: body (hand-written layers) | 0.390 | | +0.016 | 0.53 | 0.431 |
| unedited, letters | 0.338 | | −0.074 | | 0.394 |
| live v17, letters | 0.372 | | −0.056 | | 0.387 |
| **unedited, act scoring** | **0.409** | 0.35–0.52 | — | — | 0.477 |
| r6act (one edit) | 0.699 | 0.56–0.75 | +0.250 (0.074, 0.344) | 0.99 | 0.648 |
| r7act (sequential, no replay) | 0.648 | 0.51–0.70 | +0.202 (0.034, 0.291) | 0.98 | 0.589 |
| **r8replay (sequential + replay), PRIMARY** | **0.720** | 0.53–0.78 | **+0.255 (0.059, 0.375)** | **0.993** | **0.698** |
| control: random of r8's norm, seed 0 / 1 | 0.400 / 0.391 | | −0.013 / −0.022 | | 0.467 / 0.456 |
| control: r8 columns shuffled | 0.278 | | −0.169 (−0.30, −0.07) | | 0.324 |

**r8 per answer:** dig below 0.50, eat 1.00, hunt 0.86, look for food 0.87, nothing 0.00, place above 0.86, stay 0.96. Unedited with act scoring: 0.03, 0.00, 0.82, 0.60, 0.41, 0.00, 1.00.

**Verdict on the pre-registered test: PASSED.** On 210 fresh moments no version had seen, r8replay beats the unedited model by +0.255, and the 95% interval (+0.059, +0.375) lies above zero. All three learned edits clear zero, and the controls sit at or below unedited. The ordering from R7/R8 replicates: replay > one edit > no replay.

**Honest limits:**
- **"Nothing" is never chosen** by any edit (0.00). The edits learn to act, not to wait.
- **Small classes:** "eat" (8 cases) and "place above" (7) carry full weight in the balanced score. Without "place above" the gain is still about +0.22 (0.698 vs 0.477), but r8 sits right at 0.70 instead of above it.
- **0.70 is reached once, on one evaluation.** The mission's bar for letting Survival act is 0.70 *held over several writes*, so this opens the sandbox step, not live control.
- These are offline choices scored against labels from the creature's own outcomes. Whether better choices mean better survival in play is mission point 3, still to test.

**Status:**
- **Mission point 1 (learns from its own experience): confirmed out of sample**, with intervals and controls.
- **Point 2 (accumulates and retains):** sequential writes with replay are the best of the three on fresh days, and R8 showed retention per block. The confirmation covers the end state, not each intermediate write.

### R10. Sandbox: does the learned Survival play better? (mission point 3, 2026-11-22)

Plans and full results: `docs/sandbox-plan-2026-11-22.md` (v1) and `docs/sandbox-plan-v2-2026-11-22.md` (v2). Both were pre-registered before they ran.

- **v1 was stopped after 3 episodes and not concluded.**
  - Its primary measure (mean food bar) rewarded dying, because a respawn refills the bar.
  - Its start (starving, underground) left no food in reach.
  - Learned episodes: alive 25 of 25 minutes, never ate. Hand-written episode: died at minute 4, then ate after respawning.
- **v2.** Start on the surface by the bed in the morning, with animals in reach. 16 episodes of 20 minutes, H L L H ×4. Primary measure: fedAlive (the food bar, counted as 0 after the first death).
- **Result: NOT PASSED.**
  - fedAlive: L 10.42 vs H 11.15, −0.73 (−3.44 to 2.06).
  - Deaths: L 5 vs H 2, p = 0.26, so not significantly worse.
- **The learned layer forages better:**
  - eats +2.9 (0.1 to 5.6);
  - hunting +104 ticks;
  - hungry while carrying food: 20 ticks vs 312 (exploratory).
- **It shelters worse:**
  - night share enclosed 0.46 vs 0.78 (−0.62 to −0.00);
  - all 7 deaths came while fleeing a mob, nearly all at night.
- **Why:** it replaces the hand-written Shelter, whose dig-in-and-stay night routine r8replay only partly learned.
- **Verdict for point 3:** better choices on logged moments (R9) did not yet become better play overall.
- **Next, not run:**
  - a split handover (learned food choices, hand-written night shelter), pre-registered;
  - teach night-shelter moments in the next sequential write.
- **r8replay stays sandbox-only.**

### R11. Sandbox v3: split handover (mission point 3, 2026-11-22/23)

Plan and results: `docs/sandbox-plan-v3-2026-11-22.md`; raw outputs preserved in `docs/results/v3/`.

- **Design:** learned Survival (r8replay) by day, hand-written Shelter and Forage from dusk to dawn (`SURVIVAL_NIGHT=hand`). 24 episodes, H L L H ×6, 17:36–01:45 UTC.
- **Result: NOT PASSED** (primary, all 24 episodes): fedAlive L 8.45 vs H 10.05, −1.61 (−4.22 to +1.05). Deaths 0.58 vs 0.83 per episode, p = 0.61 (L not worse).
- **Fault, flagged not excluded:** episode 7 (L) had server lag and two timeout kicks; the only faulty episode. Without it (secondary), L − H is about −1.0, interval still includes 0.
- **The split did what it was built for at night** (night sheltered 0.74 vs 0.73; deaths fewer), **but L no longer fed better by day:** eats while alive −0.83, starving share +0.093 (interval above 0), hunting +79 ticks.
- **Diagnosis D1–D3** (`agent/src/tools/v3Diagnose.js`):
  - D1: dusk readiness was not L-specific (blocks at dusk 0–2 in all 24 episodes). The dusk-prep idea was dropped.
  - D2: L's hunts were cut by the border reflex 68 times per episode vs 24; half its swing ticks were within 8 blocks of the border (H 32%). Cause in the code: the learned layer's options lacked the hand-written hunt's `reachable` filter (2026-11-16 fix).
  - D3: night starvation only in one episode; L's extra starvation came by day after failed hunts.
- **Classification:** an engineering defect in the options offered, not a learning failure and not a reason for added hand-written help.

### R12. Sandbox v4: the reach fix (mission point 3, 2026-11-23)

Plan: `docs/sandbox-plan-v4-2026-11-23.md`, pre-registered and committed before running.

- **One change from v3:** `SURVIVAL_REACH=border` offers the learned layer only prey and food drops reachable inside the border, the same filter the hand-written hunt has. Engineering parity, not assistance. The hand-written night remains (assistance, labelled).
- **Same primary rule as v2 and v3**, all episodes primary; lag and kicks flagged with a separate sensitivity check, never excluded.
- **Wiring check (not counted), 01:55–02:20 UTC:** L chase/pull-back 16 in 12 minutes (stop threshold 20; v3 L about 41). No errors.
- **Counted run:** started 02:21 UTC, 24 episodes, expected to end about 10:30 UTC. Real creature paused (saved and stopped cleanly at about 01:54 UTC).
- **Long-term path, unchanged:** remove the hand-written night by teaching it from the creature's own days (a sequential write with replay), and show retention of the day skill. Added assistance is a test scaffold, not the goal.
- **Pause:** 04:23–07:38 UTC, at the user's request, between episodes 6 and 7. No episode was cut, and conditions are identical per episode. Ended 13:46 UTC.
- **Result: NOT PASSED** (all 24 episodes, 0 excluded, no lag or kicks).
  - fedAlive: L 9.24 vs H 10.19, −0.95 (−3.17 to +1.57).
  - Deaths: 8 vs 5, p = 0.20.
- **The fix worked:**
  - the border loop is gone (swing then return-inside 11 vs 18 per episode; v3 was 68 vs 24);
  - starving is equal (+0.006);
  - **the learned day now out-feeds the hand-written one:** eats +3.4 (1.3 to 5.5), mean food +1.7 (0.4 to 3.0), food at dusk 15.3 vs 11.8.
- **The loss is at night, under the same hand-written night rules:**
  - all 13 deaths were at night, and L's came earlier;
  - night sheltered 0.74 vs 0.92 (−0.37 to −0.03);
  - 3 L episodes were never enclosed, against 0 for H;
  - flee share 11% vs 3%.
  - The cause of the bad handover after a learned day is not established (position at dusk is the likeliest candidate).
- **Verdict for point 3:** the learned day is better at the skill it was taught (feeding), but the whole day isn't better yet. The next step is to teach the night (R13) and test without the hand-written night, rather than add more dusk rules.

### R13–R14. A fourth write on new days (mission point 2, 2026-11-23)

Plan and results: `docs/write-r13-plan-2026-11-23.md`, pre-registered before each run, each run once. Outputs are in `docs/results/r13/` and `docs/results/r14/`. Script: `agent/src/cortex/continue_edit.py`.

- **Design.** Continue r8replay's edit with a fourth write on the creature's own days 228–253: 153 teaching rows, 41 held out, replay 0.5. Measure retention on the frozen days 219–227 and on blocks 1–3's held-out rows, and learning on block 4's held-out rows.
- **R13 (lr 1e-3, R8's settings): FAILED.**
  - Frozen 0.661 → 0.547, −0.121 (−0.175 to −0.061).
  - Blocks 1–3 −0.052. The new days were not learned (0.619 → 0.597).
- **R14 (lr 1e-4, the one change named beforehand): FAILED.**
  - Frozen −0.056 (−0.104 to −0.006).
  - Blocks 1–3 kept (+0.026). The new days were still not learned (0.602).
- **Point 2, stated honestly:**
  - three sequential writes with replay accumulate without forgetting (R8, R9);
  - a fourth, small, lopsided block did not add the night skill and cost some old skill, at both rates;
  - continuing accumulation is not shown.
- **Next:** a larger fresh block (350 rows or more) from the restarted creature, then score once on days ≥ 254. No sandbox test of a learned night until a write passes.

### R15b. A fourth write that met its rules (mission point 2, 2026-11-23 evening)

Plan and results: `docs/write-r13-plan-2026-11-23.md` (R15 and R15b sections). Outputs are in `docs/results/r15b/`.

- **Why it could run tonight.** After the rescue, the creature logged about 400 own rows in three hours (days 279–286).
- **R15 stopped at sanity stop 1 before any score.** Live relabelling had moved blocks 1–3 by up to 15 rows.
- **R15b: the same run on a frozen copy of the row files.**
  - **Settings:** block 4 is days 279–286 (298 teaching rows, 53 held out), replay 1.0, lr 1e-4.
- **R15b result: PASSED all four pre-registered rules.**

  | Rule | Result |
  |---|---|
  | Frozen days | +0.011 (−0.037 to +0.079) |
  | Blocks 1–3 | −0.004 |
  | Block 4 held-out | +0.163 |
  | KL | 0.003 |

- **Caveats, stated with it:**
  - **Third attempt.** R13 and R14 failed first.
  - **Narrow gain.** The block-4 gain is mostly "pickup" (4 rows); without it, +0.017.
  - **Night not taught.** Night answers didn't move.
  - **Days 228–253, which neither edit was taught:**
    - vs unedited: +0.258 (+0.069 to +0.375);
    - vs r8replay: −0.038 (−0.131 to +0.011), with "dig below" 7/8 → 5/8.
- **Point 2 now reads:** four sequential writes. The fourth kept the old skill on the frozen days and added a little; this was shown once. Night-after-night accumulation of the night skill is still not shown.
- **Next:** the fresh-day test on days ≥ 287, scored once, after the creature plays again. Nothing is deployed.

### Sandbox v4b: v4 with the hand-written night's bugs fixed (mission point 3, running)

Plan: `docs/sandbox-plan-v4b-2026-11-23.md`.

- **Reading v4's 13 night deaths tick by tick** found two bugs in the hand-written Shelter that killed only the learned arm. The learned day ends where it was hunting:
  - **Drownings:** 3 L, 0 H. The dig-in dug down beside water, and the body hand-broke stone underwater until it died.
  - **The ladder loop:** a carried ladder counted as a wall, placed 54 times in one night, and the body was never enclosed.
- **Fix (commit efd3209):**
  - New affordances `wet` and `waterBeside`.
  - Shelter won't dig down beside water.
  - Only solid, full blocks count as walls.
  - Simulate tests were added; only the pre-existing failure remains.
- **The run.** The real creature was paused at 17:21 UTC. The wiring check was clean. The counted run started at 18:07 UTC: 24 episodes with v4's rules, ending about 02:20 UTC.
- **Honest label:** the third run of this question, after fixes aimed at v4's failures.

### Live: the real creature was stuck at bedrock (found and fixed 2026-11-23)

- **Found** when restarting the real creature at 14:04 UTC after v4. It sat at y −61 (bedrock), with food 0 and health 9.5. "seekFood" did nothing in a one-block shaft.
- **The logs show it was stuck since about 13:00 UTC on 2026-11-22,** before the v3 pause.
  - The hand-written Shelter dug in a few blocks deeper each night (850 "dig below" acts that afternoon, y −24 to −61).
  - Stone mined by hand drops nothing, so it never had blocks, and the day's climb-out needs blocks.
- **Consequence for data:** days ≥ 254 so far come mostly from a stuck, starving body (21 rows: 13 "look for food", 8 "dig below"). They are poor material for the fresh-day test until it plays normally again.
- **Rescue (operator, logged):** RCON teleport to the bed area `-157.6 71 634.4` at in-game morning, 14:22 UTC (`logs/rescue-2026-11-23.js`). It went straight to hunting.
- **Fix** (`decision/reflexes.js`, commit be0d890, merged; agent restarted at 14:23 UTC):
  - In a closed shaft with no roof and nothing to roof it, Shelter now waits instead of digging deeper.
  - A simulate.js test was added. The suite has only its pre-existing failure ("skill feeds back into the decision prompt").
  - Hand-written code only; no model change.

### Live checks after the 18:29 agent restart (yield and food-floor fixes)

- **Sleeps:** two route-B sleeps since the restart (agent log lines 31274 and 33226). Neither had a disconnect. Earlier today, 10 of the 17 sleeps logged before the restart were followed within 4 lines by `ECONNABORTED` or `disconnect.timeout`. Two clean sleeps out of two is encouraging but not conclusive: at the old rate it would happen by chance about 17% of the time. More sleeps will settle it.
- **Update at 22:30 UTC:** all 4 route-B sleeps since the restart were clean (0 of 4, against 10 of 17 before). The sleep fix holds.
- **A second kind of disconnect remains:** the agent restarted 4 times after 18:29. Each time the server logged "lost connection: Timed out" (local 14:36, 15:09, 16:28, 16:48 = 19:36, 20:09, 21:28, 21:48 UTC).
  - All 4 fall in windows when the model service was paused: a write (21:13–21:41) or my evaluations (19:30–19:57, 20:00–20:10, 21:42–22:06). None came at a sleep.
  - **Likely cause (supported, not proven):** memory pressure. The machine has 15.9 GB of RAM, with 2.2 GB free at 22:30. The Minecraft server's Java process was down to 0.78 GB resident, which means it was paged out. Each paused job loads its own copy of the model through system RAM.
  - The server logged "Can't keep up! … 4145ms behind" 4 s after the 15:09 timeout.
  - The morning's 9 timeouts also came about once an hour, in step with the writes.
  - *Not fixed tonight.* Options: run writes and evaluations with less host RAM (load straight to the GPU, a smaller process), or pause the bot's connection for the duration of a pause. My evaluations added to these pauses, so I spaced the later runs after the live writes.
- **Gameplay, before and after the restart** (agent log; counted from `[tick]` lines and `[mind] Died`):

  | Period | Ticks | Hunger ≥ 60 | Deaths per 1,000 ticks |
  |---|---|---|---|
  | 2026-11-20 | 52,502 | 48% | 1.22 |
  | 11-21, before the 18:29 restart | 29,784 | 25% | 1.14 |
  | 11-21, after the restart (to 22:30) | 8,686 | 32% | 0.81 |

  **The food floor has not measurably reduced hunger.** Animals have stayed at 5 or more of each kind since it began: restocks at 18:58 (+5/+5), 19:54 (+10/+10), 20:54 (+3/+3) and 22:10 (+3/+3). So the remaining hunger is a matter of the hand-written policy, for example "shelter: idle" while starving at night, not of food being scarce. The drop in deaths is too small to call. This is scaffolding in either case, not learned behaviour.
- **Restock:** 18:58:47 `"floor":8`. The bot had 5 cows and 6 pigs and got 5 of each, logged as "at least 8 of each".

### R15b. Fresh-day score (point 2's deciding test) (run once, 22:51–23:00 UTC)

**The run:**
- One run, exit 0, 7.2 minutes.
- Frozen set: `logs/layers/eval/survival-eval-287-302.json`, ids sha 0fb7b37299cf6105. It holds 157 cases from days 287–302, all from the restarted creature, with the poor periods left out.
  - Answers: hunt 46, stay 34, eat 25, nothing 22, dig below 18, look for food 7, pickup 3, place above 2.
  - "Balanced" covers the six answers with 5 or more cases.
- Report: `logs/layers/eval/survival-confirm-287-302-r15b-fresh.json`. Log: `logs/layers/eval/r15b-fresh.out`. Both are copied into `docs/results/r15b/`.

| | Balanced (95% CI) | vs unedited (act) |
|---|---|---|
| unedited (act scoring) | 0.325 (0.28–0.40) | — |
| r8replay (3 writes) | 0.498 (0.36–0.67) | +0.161 (+0.023 to +0.302) |
| **R15b (4th write)** | **0.447 (0.36–0.58)** | **+0.118 (+0.029 to +0.215), P(better) 0.993** |
| random control, seed 0 / seed 1 | 0.325 / 0.318 | +0.000 / −0.008 |
| r8replay with columns shuffled | 0.359 | +0.026 (−0.089 to +0.123) |
| group-majority table (no model) | 0.730 | +0.408 |
| what the body did | 0.367 | +0.056 |

- **PRIMARY, R15b − unedited: +0.118 (95% CI +0.029 to +0.215). The interval lies above 0, so it PASSES the pre-registered rule.** The learning written into the model held on days no version had seen, and the controls stay near the unedited model.
- **SECONDARY, R15b − r8replay: −0.043 (−0.099 to +0.021), P(better) 0.12.** The point estimate is more than 0.03 below r8replay, so retention is **not clean** by the rule written beforehand, and the fourth write added nothing over the third on fresh days. The interval includes 0, so it is not clear forgetting either.
  - Where it lost: "dig below" 0.67 → 0.33 (as on days 228–253: 7/8 → 5/8) and "hunt" 0.83 → 0.76. Where it gained: "stay" 0.62 → 0.71.
  - "Look for food" and "nothing" are 0 for both.
- **Plainly:**
  - Point 2's "accumulate" holds in the sense that learning from the creature's own experience, written in over four writes with replay, beats the unedited model on fresh days.
  - The fourth write did not add to the third, and retention by the 0.03 rule was missed by its point estimate.
  - Both learned versions sit far below 0.70 and far below a plain lookup of what worked by situation (0.730).
- **Caveats:**
  - This was R15b's third attempt (R13 and R14 failed; R15 stopped).
  - Six poor periods were removed before scoring, all listed above beforehand.
  - The night was not taught.
- **Nothing deployed.** The model service came back as before (live Survival v25, sandbox view r8replay). The night fixes are still on branch `night-fixes-v4b`, waiting for the user's decision.

- v4b (sandbox) was stopped at 18:25 UTC by the user's decision (learning only), not because of any outcome; see `docs/sandbox-plan-v4b-2026-11-23.md`.


## Changes (commits on `claude/blissful-herschel-b129a7`, merged into `mindbot-phase2`)

- `nightly.js`: yield between fits.
- `cumulative_eval.py`: the same-cases evaluation.
- `pausedEval.js`: runs a GPU evaluation under the write lock with the service paused. `nightlyWrite.js` now exports `live` and `run` for it.
- `restock.js`: the food floor.

## Jobs and watchers

- `ba8rwvvf8` (started 17:33): waited for the 17:51 write. Its run at 18:25 stopped safely before scoring, because the frozen ids had vanished; it is finished.
- **Agent restart, 18:28:49:** stopped node pid 44080. The start-agent.ps1 loop restarted it at 18:29:04 with the yield and food-floor fixes.
- `bomfg69rj`: ran R1 (above) and is finished.
- `bulmm9h40` (started 18:42): waits for the next write, then runs `node agent/src/tools/pausedEval.js -- capacity_probe.py --last 217 --per 40 --cols 256 --base unedited --tag full256`, about 20 GPU-minutes. It holds the write lock, so a write that falls due meanwhile is skipped and logged. It stops by about 20:45 at the latest.
- `bg1eb34s5` (2026-11-22 00:45–02:02 UTC): ran R6 and then R7 under `pausedEval.js`. Both finished with exit 0. Writes that fell due in those windows were skipped by the write lock.
- `b1pgo35rn` (02:06–02:52 UTC): ran R8 under `pausedEval.js`, exit 0. All jobs, the agent and the server were then stopped at the user's request (about 02:55 UTC).
- **Restart 2026-11-22 ~04:57 UTC** (user: "continue where we left off"): server, model service and agent restarted from `windows/`. `br3d3kebd` (05:02–05:13 UTC) ran R9, exit 0.
