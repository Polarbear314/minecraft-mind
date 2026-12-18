# Interim lab report: can a Minecraft creature learn from its own experience?

*minecraft-mind, 2026-11-22, written about 19:20 UTC while sandbox trial v3 is still running. Every number below comes from a project file, named where it is used.*

## 1. Aim

We are building a Minecraft creature (a bot called MindBot) whose behaviour comes partly from hand-written rules and partly from a small language model. The mission has four points:

1. **Learn:** show the creature learns from its own experience, not from rules we wrote.
2. **Accumulate and retain:** show that lessons from successive nights add up, without forgetting earlier ones.
3. **Play better:** once the learned layer scores at least 0.7 on validation, let it act, first in a sandbox copy of the world, and show the creature survives and feeds itself better.
4. **Honestly and safely:** pre-register tests, report failures, and keep anything unproven away from the real creature.

The question this report answers: **so far, does it show signs of learning from experience, and does that learning make it play better?**

## 2. Methods

### 2.1 The creature

The body is a subsumption stack. The approved design (2026-11-19, `docs/design-three-layers-and-a-teacher.md`) is **three model layers on a wired reflex floor**: Survival, Exploration and Creation, above the Survive reflexes. It is switched on (`STACK=three`), but it is built in steps:

- **Step 1, Survival: built.** One model layer that stands in for the old Shelter and Forage.
- **Step 2, Exploration: not yet built.** The Gather model and Wander stand in for it.
- **Step 3, Creation: not yet built.** The Make model stands in for it.

The old hand-written layers stay in the code as a fallback. On the real creature Survival is in *shadow*: its answer is logged on every tick, but the hand-written Shelter and Forage act. They also act when Survival answers "nothing", and in v3's learned arm they act at night.

![MindBot's learning agent: the subsumption stack, the learned Survival model layer beside it, and the sleep-time loop that rewrites its weights from its own logged outcomes](images/lab-report-agent.svg)

### 2.2 The learned Survival layer

- **Model:** Qwen2.5-3B-Instruct (4-bit).
- **What it decides:** in each moment it picks one act from a menu: dig below, eat, hunt, look for food, nothing, place above, stay.
- **How it learns:** a small weight patch at layer 34 (`down_proj`, 256 columns) is written on top of the model. Patches stack, so each version holds everything before it. The live pointer is **v21**, stack [6, 8, 14, 17, 21] (`logs/layers/patches/survival-current.json`), shadow only.
- **How it answers (since R6):** each act is scored by the mean log-probability of the act's own words. The older method answered with a letter from a shuffled menu, and R4 showed a patch cannot learn that way: it would have to turn "which act" into "which letter" afresh for each question.

### 2.3 Learning from its own logged experience

1. Every tick the creature logs its situation and what it did.
2. Each moment is labelled with the act that, *in the creature's own past outcomes*, turned out best for that kind of situation (time of day, hunger, shelter, carrying food, health, enemy near).
3. A write trains a patch on these labelled moments. Hourly or nightly writes are gated: a candidate goes live only if it beats the live layer on held-out days, without making other answers worse.
4. Separately, offline experiments (R1–R9 in `docs/mission-2026-11-21-progress.md`) fitted the patch by gradient descent, taught it night by night, and tested it once on fresh days it had never seen. The best candidate is **r8replay**: three successive nightly writes, each replaying a sample of earlier nights' moments.

### 2.4 The sandbox A/B design

- A copy of the world and the creature runs on a separate server; the real creature is paused.
- **Arm H:** hand-written layers act, Survival in shadow.
- **Arm L:** the learned Survival (r8replay) acts.
- Episodes alternate H L L H to balance drift. The number of episodes is fixed in advance, with no stopping early on a good or bad result.
- No Claude, no weight writes, no exploration, clear weather, in both arms.
- **Primary measure (v2 and v3): fedAlive**, the mean food bar (0–20) over the episode, with every tick after the first death counted as 0. A dead creature is not fed.
- **Pass rule:** the 95% bootstrap interval of L − H in fedAlive lies above 0, **and** L does not die significantly more (one-sided permutation test, p < 0.05 counts as failure).

## 3. Results so far

### 3.1 Offline: does the layer choose better on moments it never saw? (R9, pre-registered)

210 fresh moments from days 228–253, frozen before scoring, run once (`docs/mission-2026-11-21-progress.md`, R9). Balanced accuracy over 7 answers:

| Condition | Score | vs unedited (95% interval) |
|---|---|---|
| unedited model, act scoring | 0.409 | — |
| **r8replay (sequential + replay)** | **0.720** | **+0.255 (+0.059 to +0.375)** |
| r6act (one edit) | 0.699 | +0.250 (+0.074 to +0.344) |
| r7act (sequential, no replay) | 0.648 | +0.202 (+0.034 to +0.291) |
| control: random patch of the same size | 0.400 / 0.391 | −0.013 / −0.022 |
| control: r8 columns shuffled | 0.278 | −0.169 |
| no model: lookup table | 0.614 | +0.194 |

**Pre-registered verdict: PASSED.** Limits: "nothing" is never chosen (0.00); "eat" (8 cases) and "place above" (7) are small classes; without "place above" r8 sits at 0.698.

### 3.2 Sandbox v1 — stopped, not concluded

Source: `docs/sandbox-plan-2026-11-22.md`. Start: starving, underground at y −24, no food in reach. Stopped after 3 counted episodes because the design was flawed, whichever arm led:

- The primary measure (mean food bar) **rewarded dying**: a respawn refills the bar.
- **No food was in reach**, so neither arm could eat without dying first.

| # | Arm | Mean food | Deaths | Eats |
|---|---|---|---|---|
| 1 | H | 10.33 | 1 | 4 (all after respawn) |
| 2 | L | 0.00 | 0 | 0 |
| 3 | L | 0.00 | 0 | 0 |

It shows the learned layer can drive the body and keep it alive (50 minutes, 0 deaths), not that it feeds it better.

### 3.3 Sandbox v2 — NOT PASSED

Source: `docs/sandbox-plan-v2-2026-11-22.md`. Start on the grass by the bed in the morning, animals in reach; 16 episodes of 20 minutes, 8 per arm, 0 excluded.

| Measure (per episode) | H | L | L − H (95% interval) |
|---|---|---|---|
| **fedAlive (primary)** | 11.15 | 10.42 | −0.73 (−3.44 to 2.06) |
| deaths | 2 in all | 5 in all | permutation p = 0.26 |
| eats while alive | 10.1 | 13.0 | +2.9 (0.1 to 5.6) |
| hunting ticks | 176 | 280 | +104 (60 to 147) |
| night share sheltered | 0.78 | 0.46 | −0.32 (−0.62 to −0.00) |
| episodes survived whole | 6 of 8 | 4 of 8 | |
| hungry while carrying food (exploratory) | 312 ticks | 20 ticks | |

**Reading:** the learned layer is a **better forager** and a **worse shelterer**. All 7 deaths came while fleeing a mob, all but one at night. It replaced the hand-written Shelter's dig-in-and-stay night routine, which r8replay only partly learned. The extra meals and the extra deaths roughly cancel.

### 3.4 Sandbox v3 — INTERIM AND INCONCLUSIVE (running now)

> **Warning: interim.** Only 5 of 24 pre-registered episodes are done. No verdict can be drawn, and none is drawn here. These numbers may change completely.

Source: plan `docs/sandbox-plan-v3-2026-11-22.md`; live data `sandbox/episodes-v3.jsonl` and `sandbox/run-v3.log` (the 4 smoke-test episodes are left out). Design: a **split handover**. In L, the learned Survival acts by day, and the hand-written Shelter and Forage keep the body from dusk to dawn (`SURVIVAL_NIGHT=hand`). 24 episodes, H L L H ×6, expected to end about 01:50 UTC.

| # | Arm | fedAlive | Deaths | Eats while alive | Minutes alive | Night sheltered | Survival acted |
|---|---|---|---|---|---|---|---|
| 1 | H | 4.79 | 5 | 10 | 9.4 | 0.215 | – |
| 2 | L | 10.875 | 1 | 11 | 16.1 | 0.741 | 0.367 |
| 3 | L | 11.202 | 0 | 10 | 20 | 1.0 | 0.289 |
| 4 | H | 11.169 | 0 | 10 | 20 | 1.0 | – |
| 5 | H | 10.849 | 0 | 9 | 20 | 0.867 | – |
| 6 | L | *running at time of writing* | | | | | |

So far: H mean fedAlive 8.94 (3 episodes, 5 deaths, all in episode 1); L mean 11.04 (2 episodes, 1 death). H's low mean comes from one bad episode; H's other two episodes (11.17, 10.85) are level with L's. With 2–3 episodes per arm no interval is meaningful.

### 3.5 The live hourly writes

The real creature's own gated writes (`logs/layers/write/survival-ledger.jsonl`, `nightly-runner-2026-11-22.log`) use the older patch method. Recent ones were all refused:

- v22 (15:12 UTC), targeted dig below / hunt: targets 0.25 → 0.25, not enough gain.
- v23 (16:12 UTC), targeted dig below / look for food: targets 0.0 → 0.0; all answers 0.268 → 0.25.
- the 17:10 UTC write, targeted dig below / look for food: no setting beat the live layer on validation (live v21 0.313; candidates 0.302–0.315), so it was not tested further.

The pointer stayed at v21, which on its acceptance scored 0.375 on held-out days against 0.321 for the unedited model (`survival-current.json`).

## 4. Does it show signs of learning from experience?

**Verdict: yes, offline, with good evidence. Not yet in play.**

**For:**
- On 210 fresh moments it had never seen, the patch trained only on the creature's own labelled days beats the unedited model by +0.255, with a 95% interval above zero (R9, pre-registered, run once).
- Controls behave as they should: a random patch of the same size does nothing (0.400 / 0.391 vs 0.409), and shuffling the learned patch's columns breaks it (0.278).
- Accumulation and retention: taught night by night with replay, the frozen score rose at every write (0.565 → 0.626 → 0.661, R8), earlier nights' held-out scores did not fall, and r8replay beat the no-replay version on fresh days (0.720 vs 0.648).
- The learned behaviour shows up in the body where its lessons were strong: in v2 it ate more (+2.9 meals, interval just above zero) and was almost never hungry while carrying food (20 vs 312 ticks).

**Against / not yet shown:**
- **Better play is not shown.** v2's primary measure did not pass (−0.73, interval −3.44 to 2.06); it died more (5 vs 2, not significant).
- It **never learned to wait** ("nothing" scores 0.00) and only partly learned night shelter, which cost it in v2.
- The score clears 0.7 **once**, on one evaluation; the mission's bar is 0.7 held over several writes.
- The **live hourly writes are stuck**: recent ones were refused, and v21's lead over unedited (0.375 vs 0.321) is on 56 moments.
- The labels come from a coarse situation table; a plain lookup table scores 0.614 with no model at all. The model beats it, but much of what is "learned" is that table.
- v3 is too early to say anything.

## 5. Limitations

- **One start, one candidate.** All sandbox trials use one place, one hunger state and the r8replay patch. A pass would mean "better from this start".
- **Small samples.** 8 episodes per arm in v2, 12 planned in v3; deaths are rare, so the deaths test has little power.
- **Uncorrected secondary measures.** The shelter and night readings in v2 are not corrected for multiple comparisons.
- **The v3 split is hand-written.** Night is defined by Shelter's own rule, so v3 tests what the learned layer adds by day, not whether it can run a whole day.
- **Scaffolding is present.** A food floor restocks animals to at least 8 of each kind in the real world; that is not learned skill.
- **Offline choices ≠ play.** R9 scores choices against labels from past outcomes; whether those choices lead to better outcomes is exactly what the sandbox tests.
- **Two learning paths.** The live hourly write and the offline r8replay method are different; the strong offline result has not yet been wired into the live write.

## 6. Next steps

1. **Let v3 finish** (24 episodes, about 01:50 UTC) and report its pre-registered verdict as is, pass or fail.
2. **R11, teach the night:** the next sequential write should include night-shelter moments ("place above", "stay" when enclosed), with replay, once enough fresh labelled moments exist. Then confirm on fresh days, then sandbox again.
3. **Re-confirm on newer fresh days** so the 0.7 bar is shown to hold over several writes, not once.
4. **Only if a sandbox trial passes:** a watched trial on the real creature, with the user's approval, the same split and a stop rule. Until then r8replay stays sandbox-only and the real creature's Survival stays in shadow.
