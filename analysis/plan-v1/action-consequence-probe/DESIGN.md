# Action-consequence probe: design

**Brief:** `C:/Users/hrisch/Documents/mindbot-action-consequence-probe-execution-20261129.md`.

**Purpose.** Separate two explanations for the native 3-D STOP (B3(c), dev p = 0.373; preserved as is):
- the body's actions have no detectable physical effect on harm; or
- the observational 6-s per-decision signal misses an effect that exists.

**Scope.** Sandbox only. Forced actions here are DIAGNOSTIC interventions. They are not training labels, not a controller, not a learned skill, and not evidence of model authority. No model is asked, no weights change, and nothing live changes.

## 1. Inspection of the existing signal (from code and raw collection data, before any probe outcome)
`rows.js`, `n3d.js`, actions.js `nativeStep`; collection in `sandbox/n3d/collect`, 100 encounters.

**Attribution.** A row = one executed native answer.
- Its cost = health lost from its first execution to +6 s, in the same encounter (a death counts the remaining health).
- The act itself lasts 0.65 s (0.5 s walk + 150 ms settle). The median gap between native executions is 1.5 s.

**Overlapping windows.**
- A 6-s window contains on average 2.88 further executed ticks (median 3).
- The scored act is the same act on only 16.1 % of the window's later ticks.
- Consecutive rows' windows overlap, so rows are not independent.

**Delay.**
- The median time from encounter start to the first hit is 10.5 s (25 %/75 %: 7.1 / 21.6 s; 80 of 100 encounters hit).
- The median time to death is 26.6 s (25 % 20.8 s; 62 deaths).
- So a 6-s window starting early sees no harm whatever the act, and later windows are dominated by contact already made.

**Enemy height.** In D (shaft) starts the zombie stands 3 blocks above; walls block all walks (A3 probes).

**Physical movement.**
- 28.6 % of executed walks were blocked.
- Climb lifted the body on 3.9 % of calls.

## 2. Body and menu for the probe (menu version "probe N2", sandbox only)
**Existing N1 primitives:**
- `nativeStep` stay / walk along an axis;
- `stepUp` (climb, facing a set axis).

**New primitive `nativeSprint`** (claude/native3d 8376c4c):
- sprint + forward + jump along a FIXED world axis that the caller names, for 1 s;
- truthful measured result, like `nativeStep` (fixture 8 RED→GREEN).
- It never chooses a direction. N1's model menu is unchanged.

**Existing attack `swingAt`:**
- swings at the named creature if within 3.5 blocks, otherwise sets a pathfinder approach goal;
- target = the nearest zombie (the existing primitive's own target rule);
- it uses whatever item the creature's body already holds (world-snapshot player data; logged). No items are given.

## 3. Forced-action intervention
**Body.** A raw mineflayer bot named MindBot (the creature's player data) driven by the creature's own executor (claude/native3d actions.js), in a copy of the n3d world snapshot.
- Night held (18000), natural spawning off, keepInventory, immediate respawn.
- No other creature reflexes run. The same applies in every arm (disclosed).

**Starts.**
- main: seed 5101, 28 starts, L/D balanced per pair, inside the same 52-block area as collection.
- dev: seed 5001, 2 starts, for body checks only; never scored.

**Matched start.**
1. The body is spread to the start point. For D, a 3-deep shaft is dug and the body stands at its bottom.
2. The zombie's surface point is fixed once per start.
3. The terrain box (±10 blocks, −4 to +10 in height) is saved with `/clone` to a forceloaded store 400 blocks east.

**Each trial** (every arm, same start):
1. Kill hostiles and items, then restore the terrain from the store.
2. Teleport the body to the exact start, facing 0.
3. Clear effects, then instant health and saturation.
4. Check: at the start (≤ 0.5 blocks off) and health ≥ 19.9; otherwise the trial is invalid.
5. Summon the zombie at the recorded point.
6. 20 s of forced action.

There is no rescue during a trial. A death ends the forced action and is the outcome.

**Arms (6; order shuffled per start from the seed):**

| Arm | Forced action |
|---|---|
| stay | `nativeStep stay` each slot |
| walkAway | `nativeStep` along the fixed axis most opposite the zombie's start offset |
| sprintAway | `nativeSprint` along the same axis |
| sprintPerp | `nativeSprint` along one perpendicular axis (seeded per start) |
| attack | `swingAt` the nearest zombie each slot |
| climb | face the away axis, `stepUp` each slot |

- The axes are fixed from the start geometry and never re-aimed during the trial. This makes them diagnostic world-direction interventions, not a flee policy.
- **Cadence:** one forced call per 1.5-s slot (the creature's median decision gap). Whatever the primitive leaves running continues until the next call; the attack approach goal persists.

**Recorded per trial:**
- server health events (client `health` packets), death time, start health;
- zombie health at start and end;
- every call's result (ok, moved, dy, blocked, text);
- per-slot server positions of body and zombie, and body health;
- errors, held item.

**Dev phase only:** server displacement around every call and zombie health around every swing, to check false success (never scored).

**Budget:** main stops before a new start once 88 min have passed in its run (brief: ≤ 90 min real gameplay in total, ≤ 60 CPU-min).

## 4. Outcomes (fixed before main)
- **Short:** health lost in the first 6 s (the original endpoint).
- **Long:** health lost in the first 20 s.
  - Justification from the collection data above: 20 s covers 75 % of first hits (21.6 s) and ends at about the 25th percentile of death times (20.8 s). It captures delayed contact while most trials are still alive.
- **Loss rule:** sum of health decreases; a death counts the health before it; nothing after a death counts.

## 5. Analysis (`acp_score.js`; one score on main)
**Unit.** The start, kept only if all 6 arms are valid.
- **Support:** ≥ 20 complete starts, else INCONCLUSIVE.
- Trials and ticks are never treated as independent across starts.

**Primary analysis (20 s).** For each of the 5 non-stay arms, the paired difference (arm − stay) per start:
- mean and bootstrap 95 % CI (10,000 resamples of starts, seed 777);
- two-sided sign-flip p (100,000 draws, seed 424242);
- Holm across the 5 arms at α = .05.
- **CAUSAL EFFECT DETECTED (20 s)** = at least one arm Holm-significant.

**Secondary analysis (6 s):** the same contrasts at 6 s, with Holm.

**Old-statistic check.** The native B3(c) statistic Σ n_a (mean_a − mean_start)², with arm labels permuted within each start (10,000 permutations, seed 1301), at 6 s and at 20 s. This shows whether the old per-action statistic detects action differences when actions are randomized and sustained.

**Old observational estimator (declared approximation, descriptive).** The predicted diluted effect = the 6-s sustained effect × 0.161, which is the scored act's share of an old 6-s window.

**ACTIONABLE (only gate for proposing a learning attempt)**, for some arm:
- a Holm-significant REDUCTION at 20 s;
- a mean reduction ≥ 2.0 health (one heart);
- the arm is physically available: for walk and sprint, ≥ 50 % of calls truthfully ok (moved ≥ 0.3); for attack, the zombie lost health in ≥ 50 % of trials; for climb, at least one real step-up in ≥ 50 % of trials. Attack's and climb's own "ok" is inflated (dev check), so it is not used.

Even then, no fit is made under this brief.

**Verdict labels:**
- ACTIONABLE CAUSAL EFFECT;
- CAUSAL EFFECT DETECTED, NOT ACTIONABLE BY RULE;
- NO EFFECT DEMONSTRATED AT THIS POWER (with each arm's CI and 80 % minimum detectable effect; not proof of no effect);
- INCONCLUSIVE (support).

**Also reported:** per-arm deaths, first-hit times, the share of calls with ok, movement per call, blocked share, step-ups, damage dealt and zombies killed, trapped share (pre-death displacement ≤ 1 block), and L/D splits.

## 6. Stops
- **Operational:** if a phase errors out, rerun it once (finished starts are kept; an interrupted start is redone in full). A second failure gives INCONCLUSIVE.
- **Harm:** deaths are the measured outcome in a sandbox with immediate respawn. There is no live body and no persistent cost. The run stops on the budget, on operational failure, or if over 20 % of trials are invalid (then INCONCLUSIVE).
- **No retuning** of arms, horizons or thresholds after main starts. No winning arm is picked after the fact beyond the frozen Holm/ACTIONABLE rule.

## 6b. Dev body check (seed 5001, 2 starts, 03:03–03:08Z; `sandbox/acp/dev`; never scored). Findings fixed in the scorer before the freeze:
- **Walk and sprint are truthful:** the motor measure matched server displacement on every call (e.g. sprint 4.64 vs 4.69 server). In the D shaft every walk and sprint was blocked; on L, sprints moved up to 5.5 blocks per call when open.
- **Attack (existing `swingAt`, bare fist: the creature's body holds nothing):** it reports ok both while "closing in" and on swings that do not land (11 of 14 and 10 of 14 swings lowered zombie health; about 13 of 20 zombie health removed in 20 s). Its ok is therefore false-success-prone, and availability uses damage dealt instead.
- **Climb:** "ok" includes digging progress; 4 real step-ups on L, 0 in the shaft ("no solid block ahead"). Availability uses real step-ups.
- **Zombie placement** (same spreadplayers rule as the collection) can put the zombie on high ground 6–10 blocks above the body. With the body standing still the zombie never engaged in 20 s (stay = 0 damage in both dev starts); movement drew it in. Real game behaviour, identical across arms, disclosed; not changed.
- **Health lost is GROSS** (the sum of decreases, as in `rows.js`): with saturation regeneration it can exceed 20 in 20 s.

## 7. In parallel
The Gather eligibility and attribution feasibility check (≤ 30 CPU-min, existing logs, read-only) is in `gather-feasibility.md`.
