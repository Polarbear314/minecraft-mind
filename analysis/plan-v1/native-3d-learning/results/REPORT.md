# MindBot native 3-D own-experience learning: result (2026-11-30)

**Brief:** `C:/Users/hrisch/Documents/mindbot-native-3d-learning-execution-20261129.md`.
**Outcome:** STOPPED at the frozen signal-validity gate B3(c), before any fit.
- No candidate weights exist.
- No native test or retention gameplay was run.
- Nothing live changed: Survival a0, Gather v5+a0, Make a0, the holds and :3010 were untouched.

## What ran (all sandbox; `sandbox/n3d`, service :3016, ports 25569/25579)

### A. Preflight (PREFLIGHT.md; commits 6e98be9, 905c90e)

**Interface N1** (branch `claude/native3d`, eaf493d + 1dee2a4):
- factual zombie height and per-direction terrain kinds;
- 6 canonical acts (stay, ±x, ±z walks with jumping, climb);
- S1's job sentence, `rot` read-out.

**Truthful motor.** A walk reports ok only if the server-visible body moved ≥ 0.3 blocks.
- The false success was reproduced RED first.
- Fixtures 19/19 GREEN.
- With the flags off, decisions are identical on 400/400 ticks.

**Repair.** The set-aside rule shelved all native walks; native acts are now exempt (disclosed).

**A6 gate (diag2): VIABLE.**
- Native execution on 87.6 % of zombie-near ticks.
- 74 % of walks moved the body.
- All 6 acts were used.
- Health was lost in 9 of 10 encounters.
- S1 was served on every answer.

**Flee release.** Sandbox zombie-flee release only; it would have applied identically to both learned arms.

**Budget A** stayed within limits.

### B. Collection (PROTOCOL.md frozen 00:56:02Z; run 00:57–02:47Z ≈ 1.8 of 3 gameplay-hours)

**Design.** Parent S1 own-distribution samples plus 10 % logged uniform exploration, over 100 encounters (80 train / 20 dev).
- 0 harness errors in 10 jobs.

**Rows** (every executed native answer, with no outcome filter):
- 1,670 train and 370 dev rows (sha b4e392d7…, 79066750…).
- Excluded rows: 253 never executed, 11 outside an encounter.

**Outcomes:**
- Health was lost in 81 of 100 encounters, with 62 deaths.
- 41 % of train rows were followed by harm within 6 s.
- Mean 6-s cost was 2.50 health.

**Body:**
- 381 of 1,332 executed walks were blocked (28.6 %).
- Climb lifted the body only 19 times in 488 calls (3.9 %).

**Provenance over all 3,840 encounter ticks:**

| Category | Ticks | Share |
|---|---|---|
| model_sample | 1,844 | 48.0 % |
| model_argmax | 798 | 20.8 % |
| model_valid_argmax | 115 | 3.0 % |
| **Model total** | **2,757** | **71.8 %** |
| explored | 196 | 5.1 % |
| hand_wander_fallback | 533 | 13.9 % |
| hand_other | 182 | 4.7 % |
| hand_emergency | 149 | 3.9 % |
| tie | 19 | 0.5 % |
| hand_survive | 4 | 0.1 % |

Per-job model share ranged from 0.660 to 0.770; 4 of 10 jobs were below 0.70.

### B3. Signal validity on DEV (`results/signal.json`): INVALID → STOP (no fit)

| Gate | Result | Need |
|---|---|---|
| (a) counts | dev 370, train 1,670 | ≥ 200 / ≥ 500 ✔ |
| (b) cost varies within encounter | 14 of 18 dev encounters with rows | ≥ 30 % ✔ |
| (c) act identity explains cost within encounters | permutation p = **0.373** (2,000 perms, seed 1301) | p < 0.05 ✘ |

**Dev per-act mean 6-s cost:**

| Act | Rows | Mean cost |
|---|---|---|
| stay | 38 | 1.87 |
| climb | 91 | 2.18 |
| +z | 47 | 2.55 |
| −x | 77 | 2.59 |
| +x | 64 | 2.72 |
| −z | 53 | 3.26 |

These differences are not distinguishable from relabelling the acts within each encounter.

**Post-hoc, descriptive only** (`results/collection-describe.json`; it changes nothing):
- The same statistic on the 1,670 TRAIN rows gives p = 0.96 over 77 encounters.
- Per-act mean advantage lies within ±0.25 health.
- So the absence of a signal is not a small-dev power problem. On this body, in this setting, which single half-second act was executed does not measurably change the health lost over the next 6 s.
- What drives the outcome is the encounter as a whole: the zombie reaches the body in most encounters, whatever the act.

## Verdicts
1. **Experience → rows → weights → served/executed:**
   - experience → rows VERIFIED (counts and shas above);
   - rows → weights NOT DONE (the frozen gate stopped the fit);
   - served/executed descendant: none exists.
2. **Native learned improvement vs parent:** NOT TESTED. Stopped at B3; no descendant.
3. **Old-S1 retention:** NOT TESTED. There is no descendant; the 16 retention jobs are prepared and unused.
4. **Full-agent acceptance:** NOT TESTED as an evaluation.
   - **Authority:** the parent during collection made 71.8 % of decisions (pooled), but 4 of 10 jobs were below 70 % (hand wander fallback 13.9 %).
   - **Useful/safe:** 62 deaths in 100 arranged night encounters, which is not useful or safe gameplay for the parent here.
   - **Roles:** Gather v5+a0 and Make a0 stayed available and frozen; their offers and executions were not separately scored (no evaluation ran).

**Budgets used:**
- A: within limits.
- B: about 1.8 gameplay-hours; 0 GPU (no fit).
- C: 0 h.

## Disclosed limits and deviations
- **Climb is mostly unexecutable** (3.9 % lift). It stayed on the menu as frozen.
- **The 6-s horizon and per-act cost were frozen before collection**, so no horizon or reward variant was tried after seeing the data.
- **Dev had 18 of 20 encounters with rows.** Two encounters had no executed native answers; train had 7 such encounters out of 80.
- **The set-aside exemption and the zombie-flee release are sandbox-only** code on `claude/native3d`, which is not merged.

## Candidate line: ENDED
Per the brief, the S1 → N1 candidate line ends here. No second collection, fit, horizon change or reward change will be made.

## ONE next mission-level decision (for the user)
**Should the next Survival attempt first establish that the body can control the outcome?**

**Proposal.** Before any further learning, give the creature an act set whose choice measurably changes harm, for example:
- a sustained sprint away (zombies cannot outrun a sprinting player);
- or the existing attack/fight primitive.

Then run a short, declared contingency probe: the same B3(c) permutation test on fresh probe data, with no training. Learning resumes only if that probe passes.

**Why this decision.** Three consecutive Survival lines have now failed upstream of learning, each on body or interface validity rather than on the weights:
- the arena transfer;
- the integration's unexecutable steps;
- here, an act set that cannot change outcomes.

Changing the act set is an interface change that the brief does not authorise, so it is the user's call. The alternative is to pause Survival learning and put the next own-experience attempt into Gather, the one role whose restraint choice scored above chance earlier (v1.20 scorecard). It would still need its own contingency check.

END_NATIVE_3D_LEARNING_RESULT
