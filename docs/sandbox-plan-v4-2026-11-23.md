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
- **02:21 UTC: counted run started** (by the monitoring session).
- **04:23 UTC: paused at the user's request** (to free the PC) right after episode 6 finished. The runner was stopped before episode 7 began, so no episode was cut short. The model service was stopped too.
- **07:38 UTC: resumed** at episode 7, after the model service restarted with the same patches (survival 21, sandbox r8replay).
  - **Disclosure:** episodes 7–24 ran about 3 hours after 1–6. In-game conditions were identical: the snapshot is restored, the start teleport is the same, and the game time is set each episode.
- **13:46 UTC: all 24 done.** From here on, analysis by the session the user put in charge overnight.

## Result (all 24 episodes, 0 excluded, 0 flagged)

Raw outputs are preserved in `docs/results/v4/`: `report-v4.md`, `episodes-v4.jsonl`, `run-v4.log` and `diagnosis-v4.json`. No episode had a "Can't keep up" warning or a kick, so there is no sensitivity check to give.

**Primary: NOT PASSED.**
- fedAlive: L 9.24 vs H 10.19, a difference of −0.95 (−3.17 to +1.57).
- Deaths: L 8 vs H 5 (0.67 vs 0.42 per episode). One-sided p = 0.20, so L did not die significantly more.

**Mechanism (pre-registered predictions):**

| Measure | Predicted | H | L | L − H (95%) | Held? |
|---|---|---|---|---|---|
| swing then return-inside, per episode | L ≤ H | 18.3 | 11.3 | −7.0 (−15.9 to +1.6) | **yes**: v3 was 68 vs 24, and the loop is gone |
| share of swings that land | L ≥ H | 0.535 | 0.510 | −0.025 (−0.094 to +0.033) | not shown: about equal, within noise |
| starving share | interval includes or falls below 0 | 0.060 | 0.066 | +0.006 (−0.028 to +0.045) | **yes**: v3's +0.093 is gone |

**By day, the learned layer now feeds the body better, with intervals that clear 0:**
- eats +3.4 (1.3 to 5.5);
- mean food bar +1.7 (0.4 to 3.0);
- food gained per 100 swings 3.5 vs 1.9;
- food bar at dusk 15.3 vs 11.8.

**At night, it loses that and more.** The night rules are the same hand-written ones in both arms.
- **All 13 deaths came at night** (L 8, H 5), and L's came earlier in the night: time of day about 12,300–20,000, against about 19,000–21,600 for H.
- Minutes alive −3.2 (−5.4 to −0.8). Night sheltered share 0.74 vs 0.92 (−0.37 to −0.03).
- **3 L episodes were never enclosed at night** (3, 10, 11), and all three died. H was enclosed in every episode.
- At night L fled 11% of ticks, against 3% for H.
- **Blocks don't explain it:** L carried 0 blocks at dusk in 9 of 12 episodes and H 1–2. But within L, deaths came with and without blocks (5 of 9 with 0, 3 of 3 with ≥ 1).
- **Distance from the start at dusk was similar** between arms.
- **Cause not established:** the same hand-written night does worse after the learned day. The likeliest candidates are where the learned day leaves the body at dusk (terrain to dig into, nearby mobs) and hunting later into the afternoon. It is not settled by these logs.

**Meaning for point 3.** The reach fix worked as engineering. The learned layer's day is now clearly better than the hand-written one at feeding. But the whole day, scored by fedAlive, is not better, because the handover to the hand-written night fails more often after a learned day. More hand-written rules for dusk would be assistance, not learning.

**The next step** follows the pre-registered "if it fails" line: teach the night from the creature's own days (R13, `docs/write-r13-plan-2026-11-23.md`). Then a sandbox test **without** the hand-written night, so the learned layer owns the whole day including its own handover.

**Labels:** the reach fix is engineering parity; the hand-written night is assistance; r8replay was not retrained. Credit: the monitoring session wrote the v4 pre-registration, the fix and the wiring check. The analysis above is by the overnight session.
