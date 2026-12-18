---
title: "Can a Minecraft creature learn from its own experience? A lab report on MindBot"
subtitle: "minecraft-mind project · 22 November 2026 (written about 19:45 UTC, while sandbox trial v3 was still running)"
---

# Abstract

This report asks whether MindBot, a creature that lives in a Minecraft world, can learn from its own experience, and whether what it learns makes it play better. The creature's survival decisions are partly made by a small language model, Qwen2.5-3B, whose behaviour is changed by a small weight patch written while the creature sleeps; the patch is trained on moments from the creature's own life, each labelled with the act that its own past outcomes showed to work best. The learned layer was first tested offline on frozen moments it had never seen, and then in a sandbox copy of the world against the hand-written layers that control the creature today. In a pre-registered test on 210 fresh moments, the patch trained over three successive nights with replay (r8replay) reached a balanced accuracy of 0.720 against 0.409 for the unedited model, a difference of +0.255 with a 95% interval of +0.059 to +0.375, while random and shuffled control patches did nothing. In the sandbox, trial v1 was stopped for a design flaw and not concluded, and trial v2 did not pass: the learned layer foraged better but sheltered worse at night, and its primary score was no better (−0.73, interval −3.44 to 2.06). Trial v3, a split handover, is interim at 6 of 24 episodes and supports no verdict. The creature therefore shows clear signs of learning from experience in the choices it makes on logged moments, but better play in the world has not yet been shown.

# Introduction

MindBot is an agent, meaning a program that perceives a world and acts in it, that plays Minecraft as a single creature. It senses its surroundings, health, food bar and the time of day, and on every tick (one decision step) it does one thing: hunts, eats, digs, walks or stays put. Its body is built in the style of Rodney Brooks's subsumption architecture, in which behaviour comes from a stack of layers, each competent at one job, where a higher-priority layer can suppress the ones below it and the first layer that speaks gets the body. Some of MindBot's layers are hand-written rules. Others are small language models, asked a plain-English question about the situation and scored on which act they prefer.

The project's central question is whether such a creature can learn from its own experience rather than from rules its builders wrote. A creature that only follows hand-written rules is exactly as good as its authors' foresight; one that changes its behaviour according to what has actually happened to it can, in principle, discover things its authors did not know. It is also easy to fool oneself here, since a model can appear to improve because the test resembled the training or the world was quietly made easier. The project therefore set itself four aims. The first is to show that the creature learns from its own experience. The second is to show that lessons from successive nights accumulate and are retained, without earlier ones being forgotten. The third is to show that it plays better: once the learned layer scores at least 0.7 on validation, it may act, first in a sandbox copy of the world, and it should then keep the creature fed and alive better than the hand-written layers do. The fourth is to do all of this honestly and safely, which means pre-registering tests (writing down the test and its pass rule before seeing any result), reporting failures as plainly as successes, and keeping anything unproven away from the real creature.

# Methods

## The creature and its three-layer stack

The agreed architecture, approved on 19 November 2026 and recorded in the design document, simplifies an older six-layer stack into three model layers standing on a wired reflex floor (Figure 1). At the bottom, the Survive reflexes are hand-wired and never learn; they flee a nearby monster, avoid lava and drops and eat when the creature is about to starve, because these responses cannot wait for a model's answer. Above the floor sits Survival, which keeps the creature alive, fed and closed in at night, taking over from the old hand-written Shelter and Forage layers. Above it are Exploration, which goes places and collects resources, and Creation, which crafts and carries out plans. Priority runs from the reflex floor to Survival, then Creation, then Exploration, and nothing above Survival may override it. The three-layer stack is switched on but built in steps. Step 1, Survival, is built. Steps 2 and 3 are not; until they are, the Gather model and the hand-written Wander layer stand in for Exploration, and the Make model for Creation. The old hand-written layers remain in the code as a fallback.

On the real creature, Survival runs in shadow mode: the model is asked on every tick and its answer is logged, but the hand-written Shelter and Forage layers move the body. They also act whenever Survival answers "nothing" or cannot be reached, and, in the learned arm of sandbox trial v3, from dusk to dawn.

![**Figure 1.** MindBot's learning agent. The upper part shows the subsumption stack that acts by day. The creature's senses (blocks and items, animals and monsters, health and food, time of day, shelter and what it carries) feed a stack whose layers suppress those below them, so that the first layer to speak controls the body for that tick. At the bottom is Survive, the hand-wired reflex floor, which flees and eats when starving and never learns. Above it is Survival, the one model layer built so far (step 1): Qwen2.5-3B with a weight patch at layer 34, which stands in for the old Shelter and Forage layers and chooses among acts by scoring each act's own words; on the real creature it runs version 21 in shadow, while in the sandbox the r8replay patch acts. Above Survival, drawn dashed because they are planned rather than built, are Exploration (step 2, for which the Gather model and Wander stand in today) and Creation (step 3, for which the Make model stands in). To the right, the hand-written fallback, the old Shelter and Forage layers, acts whenever Survival is in shadow, says "nothing" or is unreachable, and in trial v3 also at night. The lower part shows the sleep-time loop through which the creature learns from its own experience: every tick is logged with its situation, its act and what followed; each moment is labelled with the act that worked best in that kind of moment, judged only by the creature's own outcomes; a new patch is written on top of the live one, replaying earlier nights; and a gate lets the new patch serve only if it beats the live layer on held-out days, otherwise keeping it on disk.](images/lab-report-agent.svg)

## The learned Survival layer

Survival is built on Qwen2.5-3B-Instruct, a three-billion-parameter open language model, run in compressed 4-bit form. At each moment it is shown the situation in words and a menu of acts, which in the experiments reported here were dig below, eat, hunt, look for food, nothing, place above and stay. Learning does not retrain the whole model. Instead a small weight patch, meaning a set of changes added to a few of the model's numbers, is written on top of it: the patch touches 256 columns of one matrix (the `down_proj` projection) in layer 34 of the network. Patches stack, so each new version contains every accepted patch before it. At the time of writing the real creature's live pointer is version 21, built from the stack 6, 8, 14, 17 and 21, and it is used in shadow only.

How the model answers turned out to matter as much as how it is patched. Originally Survival answered with a letter from a menu shuffled for each question. Experiment R4 showed that a patch cannot learn this way. Even fitted directly by gradient descent (repeatedly nudging its numbers in the direction that reduces error), its training loss stalled near chance, about 1.61 for five options, and it scored 0.430 on the frozen test set against the unedited model's 0.472, a difference of −0.045 (95% interval −0.098 to −0.003). The likely reason is that one additive change at one layer would have to translate "which act" into "which letter" afresh for each shuffled menu. With the menu held in a fixed order (R4d and R4e) the same patch did fit, supporting that explanation. From R6 onward, therefore, each act is scored by the mean log-probability of its own words, that is, by how naturally the model would say that act as its answer. A lesson such as "eat when hungry" then carries over between menus.

## Labels from the creature's own outcomes, and gated writes

The lesson comes from the creature's own logged history, not from a person or a larger model telling it the right answer. Every tick is logged with what the creature sensed, did and what followed. The value of each moment is computed from what happened to the body over the following minutes: dying costs 10, each health point lost costs 1, each food point gained earns 0.5, food picked up earns 0.25, a night spent closed in earns 2 and one spent in the open costs 2, and ending up starving costs 2. Credit is discounted with distance in time, halving about every three minutes, so that a dusk spent without food can be blamed for a starving night. Moments are then grouped by what the body could feel (day, dusk or night; health; food bar; food carried; sheltered or open; a monster near), and a moment's label is the act that did better in its group, by at least one point and over at least five tries. These numbers say what is good for a living thing; none of them says which act brings it about. That has to be inferred from the creature's own variety of behaviour in similar moments.

On the real creature, a write runs about once an hour while the model service is paused. It trains a candidate patch on the labelled moments, and a gate lets the candidate go live only if it beats the live layer on held-out days (days it was not taught on) on its targeted answers without making other answers worse by more than a small margin. Separately, offline experiments R1 to R9 fitted patches by gradient descent on days 162 to 217 and tested them on frozen sets of days.

## The offline evaluation design

Offline evaluation asked a narrow question: on moments the model has never seen, does it choose the act the creature's own outcomes say was best? The test sets were frozen, meaning every case was copied and fixed before any version was scored. The main score is balanced accuracy, the average over acts of the share of each act's cases chosen correctly, so that a common act such as "stay" cannot dominate. Uncertainty was estimated with a clustered bootstrap: the test cases were resampled 2,000 times in clusters of day by situation group, so that near-duplicate moments from the same stretch of play do not count as independent evidence, and every comparison with the unedited model was paired on the same cases. Controls were scored alongside every candidate: a random patch of the same size, and the learned patch with its columns shuffled, both of which should not help if the gain is real. Two predictors with no language model at all were also scored for context: a lookup table giving the most common label for each situation group, and what the hand-written layers actually did.

The decisive test, R9, was pre-registered. It used fresh days 228 to 253, which no version had been taught on, chosen on or looked at. Its primary test was r8replay against the unedited model, both with act scoring, and success was defined as the 95% interval of the paired difference lying entirely above zero. It was to be run once and reported as it came out.

## The sandbox A/B design

To test whether better choices lead to better play, a copy of the world and creature ran on a separate server while the real creature was paused, so the trial could write nothing to the real world, logs or memory. Each trial compared two arms. In arm H, the hand-written layers acted with Survival in shadow, as on the real creature today. In arm L, the learned Survival layer with the r8replay patch and act scoring acted. Both arms ran with no calls to Claude, no weight writes, exploration switched off and clear weather. Episodes were run in the order H L L H, repeated, so that slow drift such as machine load fell evenly on both arms, and the number of episodes was fixed in advance, with no stopping early on a good or bad result.

From trial v2 onward the primary measure was fedAlive: the mean food bar, on Minecraft's 0 to 20 scale, over the episode's ticks, with every tick after the first death counted as zero. A dead creature is not fed, and a respawn's full bar is not food it found. The pre-registered pass rule required two things: the 95% bootstrap interval of the L minus H difference in fedAlive, resampling episodes within each arm, had to lie above zero, and L must not die significantly more than H, where a one-sided permutation test (which asks how often a difference this large would arise if the arm labels were shuffled at random) giving p below 0.05 would count as failure.

# Results

## Offline learning and retention (R8 and R9)

Experiment R8 asked whether successive nightly writes accumulate. The teaching days were split into three blocks treated as successive nights, and one patch was taught block after block, each later night also replaying a sample of earlier nights' moments half the size of that night's own. On the frozen days 219 to 227 the score rose at every write, from 0.449 unedited to 0.565, 0.626 and 0.661, whereas without replay (R7) it rose and then slipped (0.565, 0.606, 0.582). Block 1's own held-out score never fell. The final write's interval still spanned zero on this set, so R8 alone was suggestive, not conclusive.

| R8 stage (frozen days 219–227) | Score | vs unedited (95% interval) | Block 1 held-out |
|---|---|---|---|
| Unedited | 0.449 | — | 0.395 |
| After write 1 | 0.565 | +0.077 (−0.116 to 0.216) | 0.603 |
| After write 2 | 0.626 | +0.121 (−0.089 to 0.272) | 0.625 |
| After write 3 | 0.661 | +0.155 (−0.063 to 0.308) | 0.659 |
| Joint (all blocks at once) | 0.647 | +0.145 (−0.072 to 0.304) | 0.647 |

: Table 1. R8, sequential writes with replay, scored on frozen days 219–227 (source: mission progress record, R8).

The pre-registered confirmation, R9, was run once on 210 fresh moments from days 228 to 253. r8replay scored 0.720 balanced accuracy over seven answers, against 0.409 for the unedited model with the same act scoring: a paired difference of +0.255 (95% interval +0.059 to +0.375). The pre-registered test therefore passed. The other two learned patches also cleared zero, in the same order as before (replay, then one edit, then no replay), while the random and shuffled controls stayed at or below the unedited model.

| R9 condition (fresh days 228–253, 210 cases) | Balanced accuracy | vs unedited (95% interval) |
|---|---|---|
| Unedited model, act scoring | 0.409 | — |
| r8replay (sequential with replay), primary | 0.720 | +0.255 (+0.059 to +0.375) |
| r6act (one edit) | 0.699 | +0.250 (+0.074 to +0.344) |
| r7act (sequential, no replay) | 0.648 | +0.202 (+0.034 to +0.291) |
| Control: random patch, seed 0 / seed 1 | 0.400 / 0.391 | −0.013 / −0.022 |
| Control: r8replay columns shuffled | 0.278 | −0.169 (−0.30 to −0.07) |
| No model: lookup table | 0.614 | +0.194 (+0.017 to +0.38) |

: Table 2. R9, pre-registered confirmation on fresh days 228–253, run once (source: mission progress record, R9).

Per answer, r8replay chose dig below correctly 0.50 of the time, eat 1.00, hunt 0.86, look for food 0.87, nothing 0.00, place above 0.86 and stay 0.96. "Nothing" was never chosen by any learned patch. "Eat" and "place above" rested on only 8 and 7 cases, and without "place above" r8replay scored 0.698, just under the 0.7 bar.

## Sandbox trial v1

Trial v1 started from the real creature's saved state: food 0, health 9.5, underground at height −24, carrying no food, with the plain mean food bar as its primary measure. It was stopped after three counted episodes and not concluded, by agreement after episode 2, because of a design flaw that held whichever arm was ahead: a respawn refills the food bar to 20, so the measure rewarded dying, and from that start neither arm could reach food without dying first. The hand-written episode died at minute 4, respawned at its bed and then ate; both learned episodes stayed alive for all 25 minutes and never ate. A fourth episode was stopped about three minutes in and not counted.

| v1 episode | Arm | Mean food bar | Deaths | Eats | Survival's pick acted |
|---|---|---|---|---|---|
| 1 | H | 10.33 | 1 | 4 (all after respawn) | – |
| 2 | L | 0.00 | 0 | 0 | 0.96 |
| 3 | L | 0.00 | 0 | 0 | 0.95 |

: Table 3. Sandbox trial v1, all counted episodes (source: sandbox plan v1).

What v1 shows is limited: the learned layer can drive the body and keep it alive while starving underground, for 50 minutes without a death, but nothing about whether it feeds the creature better.

## Sandbox trial v2

Trial v2 fixed both flaws. The creature was teleported to the grass beside its bed in the morning, with animals in reach, and fedAlive became the primary measure. Sixteen 20-minute episodes were run, eight per arm, and none were excluded. The pre-registered verdict was not passed. The learned arm's fedAlive was 10.42 against 11.15 for the hand-written arm, a difference of −0.73 with a 95% interval of −3.44 to 2.06. It died five times in total against two, which was not significantly more (one-sided permutation p = 0.26).

| v2 measure (mean per episode) | H | L | L − H (95% interval) |
|---|---|---|---|
| fedAlive (primary) | 11.15 | 10.42 | −0.73 (−3.44 to 2.06) |
| Deaths | 0.25 (2 in all) | 0.63 (5 in all) | permutation p = 0.26 |
| Eats while alive | 10.1 | 13.0 | +2.9 (0.1 to 5.6) |
| Hunting ticks | 176 | 280 | +104 (60 to 147) |
| Share of night ticks sheltered | 0.78 | 0.46 | −0.32 (−0.62 to −0.00) |
| Episodes survived whole | 6 of 8 | 4 of 8 | −0.25 (−0.63 to 0.25) |
| Minutes alive | 19.1 | 17.9 | −1.2 (−3.3 to 1.0) |
| Ticks hungry while carrying food (exploratory) | 312 | 20 | not tested |

: Table 4. Sandbox trial v2, 16 episodes, 8 per arm, 0 excluded (sources: sandbox plan v2 and sandbox/report-v2.md).

The secondary measures explain the null result. The learned layer was a better forager: it hunted more, ate about three more times per episode while alive, and was almost never hungry while carrying food. It was also a worse shelterer: it spent less of the night enclosed, and at night it chose "stay" on 53% of night ticks and "dig" on 19%, against the hand-written arm's 90% of night ticks idle in its dug shelter. All seven deaths across both arms came while the creature was fleeing a monster, and all but one at night. The extra meals and the extra deaths roughly cancelled on the primary measure. The night-time measures were secondary, uncorrected for multiple comparisons, and their intervals only just exclude zero.

## Sandbox trial v3 (interim)

Trial v3 tests a split handover, pre-registered after v2. In arm L, the learned Survival acts by day, while from dusk to dawn, as defined by the hand-written Shelter's own rule, the hand-written layers keep the body exactly as in arm H. Everything else is as in v2, but the trial is larger: 24 episodes, 12 per arm, in the order H L L H repeated six times, with the same pass rule. It began at about 17:36 UTC and was expected to end at about 01:50 UTC on 23 November. Four short smoke-test episodes, run beforehand to check the setup, are excluded here.

**This section is interim. At the time of writing, 6 of 24 episodes had finished and episode 7 was running. No verdict is drawn, and these figures may change completely.**

| v3 episode | Arm | fedAlive | Deaths | Eats while alive | Minutes alive | Night share sheltered | Survival's pick acted |
|---|---|---|---|---|---|---|---|
| 1 | H | 4.79 | 5 | 10 | 9.4 | 0.215 | – |
| 2 | L | 10.875 | 1 | 11 | 16.1 | 0.741 | 0.367 |
| 3 | L | 11.202 | 0 | 10 | 20 | 1.0 | 0.289 |
| 4 | H | 11.169 | 0 | 10 | 20 | 1.0 | – |
| 5 | H | 10.849 | 0 | 9 | 20 | 0.867 | – |
| 6 | L | 6.117 | 1 | 8 | 14.2 | 0.5 | 0.234 |

: Table 5. Sandbox trial v3, interim: counted episodes finished at the time of writing (source: sandbox/episodes-v3.jsonl).

After three episodes per arm, arm H's mean fedAlive was 8.94 and arm L's 9.40. Arm H's five deaths all fell in episode 1, and its other two episodes (11.17 and 10.85) sit level with L's two best. Arm L's two deaths came at minutes 16.1 and 14.2, which on the plan's description of a 20-minute episode as about ten minutes of day followed by a full night would fall in the night portion, when the hand-written layers had the body; this timing is read from the episode clock, not from a logged time of day. Both arms averaged 9.7 meals while alive. With three episodes per arm, no interval is meaningful.

## The live hourly writes

On the real creature, gated writes continued during the day using the older write method, not the r8replay procedure. Version 21 was accepted at 14:12 UTC: on held-out days 263 to 265 its targeted answers (dig below and look for food) rose from 0.375 to 0.438, and all answers together scored 0.375 against 0.357 for the previous live version and 0.321 for the unedited model, on 56 moments. The three writes after it were all refused. Version 22 (15:12 UTC) left its targets unchanged at 0.25. Version 23 (16:12 UTC) left its targets at 0.0 and lowered the overall score from 0.268 to 0.25. At 17:10 UTC no candidate setting beat the live layer on validation (live version 21 scored 0.313; candidates 0.302 to 0.315), so none was tested on held-out days. The pointer stayed at version 21.

| Write (UTC) | Targets | Targets before → after | All answers, live → candidate | Outcome |
|---|---|---|---|---|
| v21, 14:12 | dig below, look for food | 0.375 → 0.438 | 0.357 → 0.375 | accepted |
| v22, 15:12 | dig below, hunt | 0.25 → 0.25 | 0.357 → 0.375 | refused |
| v23, 16:12 | dig below, look for food | 0.0 → 0.0 | 0.268 → 0.25 | refused |
| 17:10 | dig below, look for food | not tested | validation: live 0.313, candidates 0.302–0.315 | refused |

: Table 6. The real creature's live hourly writes on 22 November (sources: survival-ledger.jsonl and nightly-runner-2026-11-22.log).

# Discussion

The question this report set out to answer has two halves, and the evidence treats them very differently. The first half is whether the creature chooses better on logged moments after learning from its own experience. Here the evidence is good. On 210 fresh moments no version had been taught on or tuned against, a patch trained only on the creature's own labelled days beat the unedited model by +0.255, with an interval clear of zero, in a test whose pass rule was written before it ran. The controls point to a real effect: a random patch of the same size did nothing, and scrambling the learned patch's columns made it worse than nothing, so the specific learned numbers carry the gain. The night-by-night experiment adds evidence for accumulation and retention, and the replay patch again beat the no-replay patch on fresh days. The lessons also showed up in the body where they were strong: in v2 the learned layer ate more often and almost never stayed hungry while carrying food, exactly what its training moments rewarded.

Several considerations temper this. The labels come from a coarse table of situation groups, and a lookup table with no model scored 0.614 on the fresh days, so much of what the model "learned" is that table. The patch never learned to wait, scoring zero on "nothing", and 0.720 clears the 0.7 bar only once, on one evaluation, and not at all once the seven-case "place above" class is set aside (0.698). The mission's bar is 0.7 held over several writes. Accumulation was confirmed at the end state, not write by write on fresh data. And the creature's own hourly writes, which use an older method, have stalled: the last three were refused, and version 21's lead over the unedited model rests on 56 moments.

The second half is whether learning makes the creature play better in the world, and so far the answer is no. Trial v1 could not say, because of its design. Trial v2 did not pass: the meals the learned layer gained by foraging well were offset by deaths it suffered by sheltering badly. This is an instructive failure. A layer that chooses better on average can still play worse if its remaining errors fall on the moments that matter most, and night shelter, which the hand-written layer did reliably and the learned layer only partly learned, is such a moment. Trial v3 separates the two by keeping the hand-written night, but with three episodes per arm it says nothing yet. In short, the creature shows signs of learning from experience in what it chooses, while better play has not been shown.

# Limitations

All sandbox trials used one starting place, one hunger state and one candidate patch, so even a pass would mean "better from this start" rather than better in general. The samples are small, eight episodes per arm in v2 and twelve planned in v3, and because deaths are rare the deaths test has little power to detect a real difference. The shelter and night measures reported for v2 are secondary and were not corrected for multiple comparisons. The v3 split depends on a hand-written definition of night taken from the old Shelter layer, so v3 cannot show that the learned layer can run a whole day. The world contains scaffolding that is not learned skill: a food floor restocks each animal kind to at least eight in the real world, and the number of hostile monsters is held at ten, both of which shape what the creature experiences. The offline scores measure choices against labels derived from past outcomes; whether those choices lead to better outcomes is what the sandbox must test. Finally, the project runs two learning paths: the strong offline result comes from the gradient-fitted, act-scored r8replay procedure, while the real creature's hourly writes still use the older method, so the offline success has not yet been wired into the live loop.

# Current work and future directions

At the time of writing, sandbox trial v3 is running with the real creature paused, and is expected to finish all 24 episodes at about 01:50 UTC on 23 November; its pre-registered verdict will be reported as it comes out, pass or fail. The real creature's Survival layer remains in shadow at version 21, and r8replay remains sandbox-only. The next learning experiment, R11, will teach the night: the next sequential write is to include night-shelter moments, such as "place above" and "stay" when enclosed, with replay of earlier nights, once enough fresh labelled moments exist, and then be confirmed on fresh days before going back to the sandbox. Alongside this, the 0.7 bar must be re-confirmed on newer fresh days so that it is shown to hold over several writes rather than once. Beyond Survival, the plan is to build the Exploration and Creation layers as steps 2 and 3 of the agreed architecture, so that every act belongs to a learner and outcomes can be credited to a model rather than to a hand-written layer. No learned layer will act on the real creature unless a sandbox trial passes its pre-registered test; even then it would do so only with the user's approval, in a watched trial using the same split as the sandbox, and under a stop rule.

# References to project files

- `docs/lab-report-interim-2026-11-22.md` (keen-ardinghelli worktree): the interim report rewritten here.
- `docs/design-three-layers-and-a-teacher.md`: the agreed three-layer architecture, labelling and write design.
- `docs/mission-2026-11-21-progress.md`: offline experiments R1 to R10.
- `docs/sandbox-plan-2026-11-22.md`: sandbox trial v1, pre-registration and results.
- `docs/sandbox-plan-v2-2026-11-22.md`: sandbox trial v2, pre-registration and results.
- `docs/sandbox-plan-v3-2026-11-22.md` (blissful-herschel worktree): sandbox trial v3, pre-registration and log.
- `sandbox/report-v2.md` and `sandbox/episodes-v2.jsonl`: v2 per-episode results.
- `sandbox/episodes-v3.jsonl` and `sandbox/run-v3.log`: interim v3 data.
- `logs/layers/write/survival-ledger.jsonl` and `logs/layers/write/nightly-runner-2026-11-22.log`: the live hourly writes.
- `logs/layers/patches/survival-current.json`: the current live patch.
- `docs/images/lab-report-agent.svg` (keen-ardinghelli worktree): Figure 1.
