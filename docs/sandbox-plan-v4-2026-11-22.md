# Sandbox trial v4: dusk prep plus the split handover (pre-registration, draft)

> **Superseded 2026-11-23 before any v4 episode ran.** Check 0 rejected the dusk-prep hypothesis (blocks at dusk 0–2 in every episode of both arms). The final v4 is `docs/sandbox-plan-v4-2026-11-23.md` (the reach fix). This draft is kept as written.

Drafted 2026-11-22 about 21:30 UTC, while v3 was still running (no v4 episode has run). It is not final until the v3 write-up and **check 0** below are done. Any change after that is recorded in "Changes before running", with its reason, before the first counted episode.

**Honesty label:** v4 tests *learned by day + hand-written dusk prep and night*. It is not pure learning. It asks whether the learned day layer adds anything once the hand-written rules take care of getting ready for the night.

## Why

v3 interim (episodes 1–10, seen before this draft; the final v3 result is in `docs/sandbox-plan-v3-2026-11-22.md`):
- L's deaths came nearly all after dusk, under the hand-written Shelter (L 4 deaths across 4 of 5 L episodes at 21:15 UTC).
- **Episode 6 (L):** at dusk it had 4 walls, no roof, **0 blocks** carried and no way to dig below. It idled ("nothing to seal with") and was killed.
- **Episode 7 (L):** it went into the night at 9.5 health. A server lag also kicked it twice (tooling fault; see the v3 doc).

**Hypothesis:** the hand-written Gather keeps about 8 placeable blocks (`ENOUGH_BLOCKS`) by day, so the hand-written Shelter can seal. The learned Survival layer forages well but doesn't keep that reserve, so it reaches dusk unprepared. The problem is preparation, not the night rules.

## Check 0 (before this is final)

From `sandbox/logs/ticks-*.jsonl` for all 24 v3 episodes, H vs L, at the first tick at or after dusk (`isEvening`):
- placeable blocks carried (`affordances.placeable` counted in the inventory);
- food and health;
- ticks from dusk to the first `affordances.enclosed`.

**If L is not short on blocks** (its median at dusk is within 2 of H's, or at 8 or more), the reserve hypothesis is wrong. Dusk prep is then changed to what the data shows (for example food or health, or position), or v4 is dropped. Either way the change is recorded below before running.

## Arms

- **H (hand-written, as in v2 and v3):** `SURVIVAL_MODE=shadow`.
- **L:** v3's L arm (`SURVIVAL_MODE=on`, sandbox view r8replay, act scoring, `SURVIVAL_NIGHT=hand`) plus `SURVIVAL_DUSKPREP=hand`.
  - **The dusk-prep window:** by day, time of day from `DUSK − 2400` up to `DUSK`, which is 9400–11800. That is 2 minutes of game time before the hand-written Shelter's `isEvening`.
  - **In the window, before Survival's pick:**
    1. If fewer than `ENOUGH_BLOCKS` (8) placeable blocks are carried, and no hostile is within 8 and health is above 10, it digs a side block. This is the hand-written Gather's own rule.
    2. Otherwise, if food is below 18 and it carries food, it eats.
    3. Otherwise Survival's learned pick acts as in v3.
  - Survive's reflexes still come first.
  - Prep ticks are logged with `shadow.survival.duskPrep`. They are **not** counted as Survival acting (`survivalActed`), and they are counted separately (`duskPrepTicks`).
  - The switch is in `agent/src/brain/layers.js`. Unset, as in the real creature, nothing changes.
- **Unchanged from v3:**
  - the snapshot, the teleport to `-157.6 71 634.4`, time 1000;
  - 20-minute episodes;
  - no Claude, no writes, `EXPLORE=0`;
  - r8replay, not retrained.
- **Runner:** `node src/tools/sandboxRun.js --v4 --run`. It writes `episodes-v4.jsonl`, `report-v4.md` and `episodes/v4-NN-ARM`.

## Size and order

**24 episodes, 12 per arm, H L L H ×6. The number is fixed, with no early stop.** This is v3's size, for the same power reason (v2's SDs; see the v3 doc). It takes about 8.2 hours, and the real creature is paused for it.

## Decided before running

- **Primary (as in v2 and v3):** fedAlive.
  - **Success for point 3:** the 95% bootstrap interval of L − H lies above 0, **and** L does not die significantly more (one-sided permutation test, p < 0.05 counts as failure).
- **Secondary, reported whatever they show:**
  - eats while alive, deaths, minutes alive, share of the night sheltered, hunting ticks;
  - Survival acted share;
  - `duskPrepTicks`;
  - the exploratory counts from v2;
  - check 0's dusk measures, repeated for v4: blocks, food and health at dusk, and time to enclosed.
- **Exclusions:** only for infrastructure failures, as in v2 and v3:
  - the server failed to start;
  - the bot never connected;
  - the teleport was not confirmed;
  - in L, the model service was unreachable for more than 10% of ticks.
  - **Server lag and timeout kicks do not exclude.** An episode with any "Can't keep up" warning or kick is flagged, and the result is also reported without the flagged episodes, labelled as a sensitivity check. This is set now because of v3 episode 7.
- **Machine load:** no other CPU or GPU jobs from these sessions while it runs.
- **Smoke test first (not counted), 5 minutes per arm, time set to 9000.** It checks only that, in L:
  - ticks carry `duskPrep` in the window and not before it;
  - prep digs or eats happen;
  - from dusk on, ticks carry `nightHand` as in v3.

## If it passes

It means: from this start, the learned day layer plus hand-written dusk prep and night feeds the creature better than the hand-written layers alone, without dying more. That still isn't pure learning. The follow-up is to teach dusk prep and night shelter in the R11 write, then run the A/B test **without** the dusk-prep rule. v4's result is the bar that has to match.

Nothing reaches the real creature without the user's approval, a watched trial and a stop rule.

## If it fails

Report it plainly. If L still dies more at night despite prep, the night itself (the hand-written Shelter with the learned layer's day position) is the next thing to look at, not more rules.

## Limits known in advance

- One start and one model candidate.
- Hand-written rules now cover dusk and night. The learned part is the day before the window.
- The window and thresholds (2400 ticks, 8 blocks, food 18) were picked from the v3 interim and the existing constants, not tuned.

## Changes before running

(none yet)

## Log

(none yet)
