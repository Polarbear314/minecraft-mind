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

## Results (07:39–13:06 UTC, 16 of 16 episodes, 0 excluded)

**Pre-registered verdict: NOT PASSED.** On the primary measure the learned Survival is no better than the hand-written layers. On deaths it is not significantly worse.

| Measure (mean per 20-min episode) | H, hand-written (8) | L, learned r8replay (8) | L − H | 95% interval |
|---|---|---|---|---|
| **fedAlive (primary)** | 11.15 | 10.42 | −0.73 | −3.44 to 2.06 |
| deaths | 0.25 (2 in all) | 0.63 (5 in all) | +0.38 | one-sided permutation p = 0.26 |
| eats while alive | 10.1 | 13.0 | +2.9 | 0.1 to 5.6 |
| hunting ticks | 176 | 280 | +104 | 60 to 147 |
| minutes to first eat | 1.4 | 1.4 | 0.0 | −0.6 to 0.7 |
| share of night ticks sheltered | 0.78 | 0.46 | −0.32 | −0.62 to −0.00 |
| episodes survived whole | 6 of 8 | 4 of 8 | −0.25 | −0.63 to 0.25 |
| minutes alive | 19.1 | 17.9 | −1.2 | −3.3 to 1.0 |
| mean health while alive | 13.4 | 12.3 | −1.2 | −3.8 to 1.6 |
| mean food bar (v1's measure, rewards dying) | 11.90 | 12.40 | +0.49 | −1.45 to 2.32 |
| Survival's pick acted (L) | – | 0.72 | | |

Per-episode figures are in `sandbox/report-v2.md` and `sandbox/episodes-v2.jsonl`.

**Exploratory** (named at 07:55 UTC, before any counted result was seen; not part of the verdict):

| Per episode | H | L |
|---|---|---|
| pickups | 61.0 | 10.0 |
| "return inside" reflex interruptions | 22.4 | 77.0 |
| ticks hungry (food ≤ 14) while carrying food | 312 | 20 |

**After the results** (not pre-registered): what each arm did at night, as a share of night ticks.
- **H:** shelter idle (stays in its dug shelter) 90%, flee 5%.
- **L:** Survival "stay" 53%, Survival "dig" 19%, flee 12%, wander 4%, Survival "place above" 4%.

All 7 deaths came while the creature was fleeing a mob, and all but one at night.

### What it means

- **The learned Survival is a better forager.**
  - It hunts more and eats more often while alive (+2.9 eats; the interval just clears zero).
  - It almost never stays hungry while carrying food: 20 ticks against 312.
  - These are the behaviours its training moments rewarded (R9: "eat" and "hunt" right).
- **It is a worse shelterer.**
  - It spends less of the night enclosed (0.46 against 0.78; the interval just clears zero).
  - It flees more at night, and it died 5 times to H's 2. The deaths difference is not significant (p = 0.26), but it points the same way.
  - **The cause:** in L, Survival replaces the hand-written Shelter. The hand-written Shelter's night routine (dig in, then stay) is something r8replay does only part of the time. R9 already flagged this: without "place above", r8 scores 0.698, and "nothing" is never chosen.
- **The net effect on the primary measure is about zero.** The extra meals are offset by more deaths.
- **This is the honest answer to point 3 for now.** A layer that chooses better on logged moments (R9) does not yet play better overall when it takes the body over. It helps where its teaching was strong (food) and hurts where the hand-written layer it replaced was strong (night shelter).

### Limits

- One start, one model candidate, 8 episodes per arm. Deaths are few, so the deaths test has little power.
- Night shelter was a secondary measure among several. Its interval only just excludes zero, so it should be confirmed, not taken as settled.
- None of the shelter and night readings in this section are corrected for multiple comparisons.

### Next, suggested (not run)

1. **A split handover.** The learned Survival chooses food acts, and the hand-written Shelter keeps the night (dig in and stay).
   - This is the natural "hand-written layers as a safety net" step from the mission's handover plan.
   - It would get its own pre-registration, with fedAlive as the primary measure and deaths as before.
2. **Teach the night.** The next sequential write should include night-shelter moments ("place above", "stay" when enclosed at night), with replay. Then re-confirm on fresh days, then sandbox again.
3. **Nothing goes to the real creature.** Point 3 has not passed, so per the plan r8replay stays sandbox-only.

**13:06 UTC:** the runner's automatic restart of the real creature did not stick. Its windows closed along with the runner's shell. At 13:07–13:08 the server and agent were started by hand from `windows/start-server.ps1` and `start-agent.ps1`. Confirmed ticking at 13:08 in its real saved state (underground, food 0) with the hand-written layers acting. The model service still shows `sandbox: r8replay`, which the real creature never asks.
