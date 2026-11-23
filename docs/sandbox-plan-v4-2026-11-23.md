# Sandbox trial v4: the reach fix (pre-registration)

Written 2026-11-23 about 01:53 UTC, after v3 finished and was diagnosed, before any v4 episode ran. It replaces the dusk-prep draft (`docs/sandbox-plan-v4-2026-11-22.md`), which failed its own check 0 (see "Why not dusk prep").

**What v4 tests:** v3's split (learned Survival by day, hand-written Shelter and Forage from dusk to dawn), with **one change**. The learned layer is offered only prey and food drops the body can actually reach inside the world border, as the hand-written hunt already is.

**Honesty labels, decided now:**
- **The reach fix is engineering, not help.** It removes options the body cannot finish (prey at the border's edge, which the border reflex always pulls it away from). The hand-written arm has had this filter since 2026-11-16. Nothing is added to what the learned layer decides among; nothing hand-written decides for it.
- **The night stays hand-written, as in v3.** That is hand-written assistance, and a v4 pass would still say so: "learned by day, hand-written night."
- **The model is not retrained.** It is the same r8replay patch as v2 and v3.

## Why

v3 did not pass (`docs/sandbox-plan-v3-2026-11-22.md`): fedAlive L − H −1.61 (−4.22 to +1.05); deaths p = 0.61. The diagnosis (D1–D3, same doc; `docs/results/v3/diagnosis-v3.json`) found one L-specific defect:
- Half of L's swing ticks (50%) were within 8 blocks of the border, against 32% for H.
- L's chase was cut by the border reflex 819 times (68 per episode) against 284 (24 per episode). Episode 22, the worst L day without a death, had 223.
- L landed a smaller share of swings (0.40 vs 0.49) and starved more (0.156 vs 0.063 of ticks, interval above 0), mostly by day after its first meal.
- Within L, food gained per 100 swings tracked fedAlive (Spearman 0.73).
- **The cause is in the code.** `decision/reflexes.js` filters prey and meat with `reachable` (more than `PREY_BORDER_MARGIN` = 6 blocks inside the border). `brain/modelLayers.js` builds Survival's "hunt" and "pickup" options without that filter.

## Why not dusk prep

The draft's hypothesis was that L reaches dusk short of blocks. Check 0 says no: placeable blocks at dusk were 0–2 in every episode of both arms (median L 0, H 1; within 2, which the draft set as the rejection rule). Food and health at dusk were similar, and night deaths were 7 (L) vs 9 (H). The dusk-prep code stays in `layers.js` behind `SURVIVAL_DUSKPREP` (unset, inert) and is not used in v4.

## Arms

- **H, as in v2 and v3:** `SURVIVAL_MODE=shadow`.
- **L, as in v3 plus one switch:** `SURVIVAL_MODE=on`, sandbox view r8replay, act scoring, `SURVIVAL_NIGHT=hand`, **`SURVIVAL_REACH=border`**.
  - With the switch, `modelLayers.js` offers "hunt" only for prey, and "pickup" only for food drops, that `reachable()` accepts. Everything else is as in v3.
  - Unset, as in the real creature, nothing changes.
- **Unchanged from v3:** the snapshot restored each episode; the teleport to `-157.6 71 634.4` at time 1000; 20-minute episodes; no Claude, no writes, `EXPLORE=0`; r8replay.
- **Runner:** `node src/tools/sandboxRun.js --v4 --run`, which writes `episodes-v4.jsonl`, `report-v4.md` and `episodes/v4-NN-ARM`.

## Size and order

**24 episodes, 12 per arm, H L L H ×6. The number is fixed, with no early stop.** This is v3's size. It takes about 8.2 hours, and the real creature is paused for it.

## Decided before running

- **Primary, unchanged from v2 and v3:** fedAlive, the food bar with every tick from the first death counted as 0, all counted episodes.
  - **Success for point 3:** the 95% bootstrap interval of L − H lies above 0, **and** L does not die significantly more (one-sided permutation test; p < 0.05 counts as failure).
- **Mechanism, secondary (the fix should show here first):**
  - swing followed by return-inside per episode (`swingToReturnInside`): predicted L ≤ H, against v3's 68 vs 24;
  - share of swings that land (`swungShare`): predicted L ≥ H;
  - starving share: predicted L − H interval includes or falls below 0 (v3: +0.093, above 0).
- **Other secondary measures, reported whatever they show:** eats while alive, deaths, minutes alive, night sheltered share, hunting ticks, Survival acted share, mean p, and the D1–D3 measures re-run with `v3Diagnose.js` on the v4 logs.
- **Exclusions:** infrastructure failures only, as in v3 (server didn't start; bot never connected; teleport not confirmed; model service unreachable for more than 10% of L ticks).
  - Server lag and timeout kicks do not exclude. Any episode with a "Can't keep up" warning or a kick is flagged, and the result is also given without the flagged episodes, labelled as a sensitivity check.
- **Machine load:** no other CPU or GPU jobs from these sessions while it runs. The other session agreed to stay idle.

## Wiring check first (not counted)

One smoke episode per arm, 12 minutes each, from time 1000, so a full daytime of hunting is covered. It checks only that the switch is wired:
- **No errors,** and in L, Survival answers and acts as in v3.
- **The fix shows in L's chase-and-pull-back count:**
  - **Stop and look for the bug:** 34 or more (half of v3 L's per-episode mean, scaled to 20 minutes, i.e. 20 or more in 12 minutes).
  - **Proceed to the counted run:** below that.
  - A single episode is noisy, so this is a wiring check, not evidence of an effect. Its numbers are reported but never counted.

## If it passes

It means: from this start, with its options matching what its body can do, the learned day layer plus the hand-written night feeds the creature better than the hand-written layers alone, without dying more. That is the evidence point 3 asks for, labelled "learned by day, hand-written night."

Nothing reaches the real creature without the user's approval, a watched trial and a stop rule. The reach fix itself (an engineering fix with no learning in it) would be proposed for the real creature separately.

## If it fails

Report it plainly with the mechanism measures. If the loop is gone but feeding does not improve, the learned picks themselves are the limit, not the options. The next step is then more and better experience (the night-teaching write with fresh days), not more rules.

## The long-term goal, unchanged

Cumulative learning from experience, retention, and better play **without permanent added assistance**. The hand-written night is a scaffold for this test. It comes off once a write teaches night shelter from the creature's own days and a retention test shows the day skills are kept (the night-teaching write).

## Log

- **About 01:53 UTC:** pre-registration written; the code change and runner are committed with it before the wiring check.
- **Before the wiring check:** `node src/simulate.js` in `sandbox/agent` has one failure ("skill feeds back into the decision prompt"). The v3 code gives the same single failure, so it predates this change and is unrelated to it. The code is copied into `sandbox/agent` (`layers.js`, `modelLayers.js`, `reflexes.js`) and the runner into the main checkout's `agent/src/tools/sandboxRun.js`, the copy that runs the sandbox.
- **01:55–02:20 UTC, wiring check (not counted), 12 minutes per arm from time 1000:**
  - **L:** 16 chase-then-pull-back events (below the stop threshold of 20; v3 L averaged about 41 per 12 minutes). Swings landing 0.47. Survival answered 0.95 and acted 0.44. 13 meals, no deaths, no errors, no lag or kicks.
  - **H:** ran normally (1 death, 7 meals), no errors.
  - **Verdict:** the switch is wired. Proceed to the counted run. These numbers are never counted.
