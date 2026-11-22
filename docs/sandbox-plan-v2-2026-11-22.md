# Sandbox trial v2: does the learned Survival feed and keep the creature alive better? (pre-registration)

Written 2026-11-22 about 07:45 UTC, after v1 was stopped and before any v2 episode ran. v1, why it stopped and its episodes are in `docs/sandbox-plan-2026-11-22.md`.

## What changes from v1, and why

v1 had two flaws, both independent of which arm was ahead:
1. **The primary measure rewarded dying.** A respawn refills the food bar, so the hand-written arm's 10.3 came from dying.
2. **The start left no food in reach.** Starving, underground at y −24, carrying none: neither arm could eat without dying first.

So v2 changes three things:
- **Start.** Same world snapshot and the same creature (its real inventory, food 0, health 9.5). After it joins, it is teleported to `-157.6 71 634.4`: the grass by its bed, where pigs and a cow grazed in v1 episode 1. The time is set to 1000 (morning).
- **Episode length.** 20 minutes. That is about 10 minutes of day, a full night, and dawn.
- **Primary measure: `fedAlive`.** The mean food bar (0–20) over the episode's ticks, with every tick from the first death onward counted as 0. A dead creature is not fed, and the respawn's full bar is not food it found.
  - The first death is timed by the runner from the bot's death event, at 5-second resolution.
  - If that is missing, the project's respawn rule is used: health ≤ 6, then a tick without health or at 20.

Everything else is the same as v1:
- **The arms.** H is the hand-written layers acting, with Survival in shadow on v17. L is the learned Survival (r8replay, act scoring) acting, on the sandbox-only view of the model service.
- **Held equal in both arms:** `DECISION_MODE=rules` (no Claude), no writes, `EXPLORE=0`, weather clear.
- **Order and size:** H L L H ×4, 16 episodes, 8 per arm. **The number is fixed. There is no stopping early on a good or bad result.**
- **The real creature stays paused,** for RAM and so no hourly write pauses the model mid-episode. The runner restarts it when the trial ends (`--restore-real`).

## Decided before running

- **Success for mission point 3:** both of these must hold.
  - The 95% bootstrap interval of L − H in `fedAlive` (resampling episodes within each arm) lies above 0.
  - L does not die significantly more. A one-sided permutation test on deaths per episode with p < 0.05 counts as a failure.
- **Secondary, reported whatever they show:**
  - eats while alive;
  - minutes to the first death (20 if none);
  - share of episodes survived;
  - mean health while alive;
  - hunting ticks;
  - the v1 measures (mean food bar, eats, night shelter);
  - in L, the share of ticks Survival's pick acted.
- **Exclusions:** only for infrastructure failures, each listed with its reason. These are:
  - the server failed to start;
  - the bot never connected;
  - the teleport was not confirmed;
  - in L, the model service was unreachable for more than 10% of ticks.
- **Smoke test first (not counted), 5 minutes per arm.** It checks only that:
  - the teleport lands on the surface;
  - ticks are written;
  - L's Survival answers with `r8replay`.

  Who eats in the smoke test is not a reason to change the plan.

## Limits known in advance

- **One fixed start.** One place, one hunger state and one model candidate. A pass means "better from this start", not better everywhere.
- **Not all randomness is controlled.** Mob spawns and animal wandering differ between episodes. That is what the 8 episodes per arm are for.
- **L also loses the hand-written Shelter and Forage** while Survival has a fresh answer. The comparison is the learned layer against the two hand-written layers it replaces, which is the decision a deployment would face.

## Log

- **07:28–07:39 UTC, smoke test (not counted), 5 minutes per arm.**
  - **The teleport landed.** The creature appeared at (-160.6, 72, 635.5) in the morning, with pigs 3 blocks away and a cow 9 blocks away. There were no errors.
  - **L:** 181 ticks, 0 deaths, 6 eats, first eat at 3.6 min, fedAlive 4.26.
    - Survival answered on 88% of ticks with patch `r8replay` (mean p 0.73) and acted on 74%.
    - Picks: hunt ("swing") 127, look for food 3, place above 3.
  - **H:** 180 ticks, 0 deaths, 7 eats, first eat at 0.7 min, fedAlive 10.33.
  - **Food really is in reach now,** and both arms eat. H was faster in the smoke test. As decided above, that does not change the plan.
- **About 07:40 UTC, the counted run started:** `--v2 --run --restore-real`, 16 episodes of 20 minutes. Expected to end about 14:00 UTC, after which the real creature restarts.
- **07:55 UTC, exploratory measures added** after the smoke test and before any counted result was seen (only episode 1 was running). These are not part of the verdict.
  - **Why:** in the smoke test, L ate every time it carried meat, but it took longer to pick meat up. It never chose "pickup", and the survive reflex interrupted it with "return inside" 18 times, against once in H.
  - **What is counted, per arm, over all 16 episodes, from the logs after the run:**
    - pickups;
    - "return inside" interruptions;
    - ticks spent hungry while carrying food.
