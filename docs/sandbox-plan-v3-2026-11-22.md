# Sandbox trial v3: the split handover (pre-registration)

Written 2026-11-22 about 13:30 UTC, before any v3 episode ran.

## Why

v2 (`docs/sandbox-plan-v2-2026-11-22.md`) did not pass. The learned Survival (r8replay) foraged better:
- eats while alive +2.9 (0.1 to 5.6);
- rarely hungry while carrying food.

But it sheltered worse at night (enclosed 0.46 vs 0.78) and died 5 times to H's 2, so fedAlive came out even.

The mission's handover plan already says to keep the hand-written layers as a safety net. v3 tests exactly that split:
- **by day**, the learned layer chooses;
- **from dusk to dawn**, the hand-written Shelter and Forage keep the body, as in today's creature.

## Arms

- **H (hand-written, as in v2):** `SURVIVAL_MODE=shadow`.
- **L (split handover):** v2's L arm (`SURVIVAL_MODE=on`, sandbox view r8replay, act scoring) plus `SURVIVAL_NIGHT=hand`.
  - From dusk to dawn, as defined by the hand-written Shelter's own `isEvening` (night, or time of day 12000–23000), Survival has no say. The six-layer stack acts exactly as in H.
  - Survival's answer is still logged, marked `nightHand`.
  - The switch is in `agent/src/brain/layers.js`. Unset, as in the real creature, nothing changes.
- **Unchanged from v2:**
  - the snapshot, the teleport to `-157.6 71 634.4` and time 1000;
  - 20-minute episodes;
  - no Claude, no writes, `EXPLORE=0`;
  - r8replay itself, which is not retrained.

## Size and order

**24 episodes, 12 per arm, H L L H ×6. The number is fixed, with no early stop.**

The size comes from v2:
- the per-episode SD of fedAlive was 1.8 (H) and 3.9 (L, mostly from deaths);
- L's episodes without a death averaged 13.8, against H's 11.9.

If the split removes L's extra night deaths, a difference near +2 is plausible. The no-death figure is optimistic, because it selects the episodes that went well. With 8 per arm the interval would be about ±2, so 12 per arm is used. The run takes about 8.2 hours. The real creature is paused for it, as in v1 and v2.

## Decided before running

- **Primary, as in v2:** fedAlive, the food bar with every tick from the first death counted as 0.
  - **Success for point 3:** the 95% bootstrap interval of L − H in fedAlive lies above 0, **and** L does not die significantly more (a one-sided permutation test, p < 0.05, counts as a failure).
- **Secondary, reported whatever they show:**
  - eats while alive;
  - deaths;
  - minutes alive;
  - share of the night sheltered;
  - hunting ticks;
  - in L, the share of ticks Survival's pick acted (expected to be lower than v2's 0.72, since it is off at night);
  - the exploratory v2 counts (pickups, "return inside" interruptions, hungry-while-carrying ticks), computed the same way.
- **Exclusions:** only for infrastructure failures, as in v2.
- **Smoke test first (not counted).** It is 5 minutes per arm, with time set to 12500 so the night switch is visible. It checks only that, in L:
  - ticks carry `nightHand` at night;
  - the hand-written Shelter acts at night;
  - Survival acts again once the night ends. To check this, a second smoke episode starts at time 1000, and the switch must not fire by day.

## If it passes

It means that, from this start, the learned Survival by day plus the hand-written night feeds the creature better than today's hand-written layers, without dying more. That is the evidence point 3 asks for before anything reaches the real creature.

Even then, the real creature would get it only:
- with the user's approval;
- in a watched trial with the same split;
- with a stop rule.

## Limits known in advance

- One start and one model candidate.
- The split uses a hand-written rule (Shelter's dusk-to-dawn definition), not anything learned. It shows what the learned layer adds by day, not that it can run a whole day.

## Log

- **13:20–17:13 UTC:** the real creature ran, and its own hourly writes reached live pointer v21 (shadow only). The last write, 16:42–17:12, was allowed to finish.
- **17:14 UTC, the real creature paused.** The supervisor windows (`start-server.ps1` and `start-agent.ps1` restart in a loop) were stopped first. The bot was then stopped, followed by RCON `save-all flush` and `stop`. Port 25565 was confirmed closed.
- **17:15–17:35 UTC, smoke test (not counted):**
  - **Time 12500:**
    - In L, the hand-written Shelter acted from dusk, used the bed and slept through the night. Then Survival (r8replay) acted by day on 137 ticks.
    - H stayed in its shelter all 184 night ticks.
  - **Time 1000:** in L the switch never fired, and Survival acted on 105 of 143 ticks. H's hand-written Forage acted.
  - No errors. H's shadow model is now v21, which has no effect on behaviour.
- **About 17:36 UTC, the counted run started:** `--v3 --run`, 24 episodes of 20 minutes, expected to end about 01:50 UTC. The runner no longer restarts the real creature itself, because that failed in v2. It is restarted by hand afterwards.
- **19:42–19:53 UTC, a tooling fault in episode 7 (L):** the server fell 8–12 s behind ("Can't keep up!" ×4) and kicked the bot for timeout twice. Only 449 ticks were recorded. No pre-registered exclusion applies, so the episode stays in the primary result; the sensitivity check below leaves it out. It is the only episode with any lag or kick.
- **01:45 UTC, the run finished:** all 24 episodes. Real creature restarted by hand about 01:50 UTC (port 25565 open, bot spawned).

## Result: NOT PASSED

Primary (all 24 episodes, as pre-registered; `docs/results/v3/report-v3.md`):

| | H (hand-written) | L (learned by day, hand-written night) | L − H, 95% interval |
|---|---|---|---|
| fedAlive | 10.05 | 8.45 | **−1.61 (−4.22 to +1.05)** |
| deaths per episode | 0.83 | 0.58 | −0.25 (−1.25 to +0.50) |
| eats while alive | 9.75 | 8.92 | −0.83 (−3.08 to +1.50) |
| hunting ticks | 187 | 266 | **+79 (+32 to +130)** |
| starving share | 0.063 | 0.156 | **+0.093 (+0.015 to +0.193)** |
| night sheltered share | 0.73 | 0.74 | +0.01 |
| Survival acted (L) | 0 | 0.35 | |

Deaths, one-sided permutation test that L dies more: p = 0.61. The interval of the primary includes 0, so the rule is not met.

**Sensitivity (secondary, not the verdict):**
- Without episode 7 (unpaired, 11 L vs 12 H): L fedAlive 9.03; L − H about −1.0, interval includes 0.
- Without block 2 (episodes 5–8, matched): the gap stays near zero to negative, interval includes 0.

## Diagnosis D1–D3 (after the run; `agent/src/tools/v3Diagnose.js`, output `docs/results/v3/diagnosis-v3.json`)

- **D1, ready at dusk? Not L-specific.** Placeable blocks at dusk were 0–2 in *every* episode of *both* arms (mean L 0.42, H 0.75; under 8 in 12/12 and 12/12). Food and health at dusk were similar (L 12.7 / 14.1, H 13.6 / 15.4). Night deaths: L 7, H 9 (H also 1 by day). The v4 draft's dusk-prep hypothesis fails its own check 0 (medians within 2), so dusk prep is dropped from v4.
- **D2, hunts that fail? Yes, L-specific.** L swung 266 ticks per episode vs 187, but landed a hit on a smaller share (0.40 vs 0.49). Half of L's swing ticks (50%) were within 8 blocks of the world border, against 32% for H. L's chase was cut by the border reflex (swingAt followed by returnInside) 819 times in total vs 284 (68 vs 24 per episode; episode 22: 223). Within L, food gained per 100 swings tracks fedAlive (Spearman 0.73), and landed share does too (0.56).
- **Cause found in the code:** the hand-written hunt only targets prey and meat more than 6 blocks inside the border (`reachable`, `PREY_BORDER_MARGIN` in `decision/reflexes.js`, a fix from 2026-11-16 for exactly this loop). The learned Survival layer's options (`brain/modelLayers.js`) never got that filter, so it is offered prey at the border's edge and the chase loops.
- **D3, starving at night? Only once.** Night ticks at food 0: L 8% (all from episode 23, which reached dusk at food 0), H 0%. L's extra starvation is mostly by day after the first meal (2–10 minutes in: L 301 ticks, H 6) and carries no food (L carried none at dusk in 9 of 12 episodes, H in 3 of 12). This fits D2: failed hunts leave it without a reserve.

**Classification:** the D2 defect is an engineering bug (the learned layer is offered actions the body cannot finish), not a lack of learning and not a reason to add hand-written help. Fixing it gives the learned layer the same option set the hand-written one already has. Next: `docs/sandbox-plan-v4-2026-11-23.md`.
