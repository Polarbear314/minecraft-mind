# MindBot action-consequence probe: result (2026-11-30)

**Brief:** `C:/Users/hrisch/Documents/mindbot-action-consequence-probe-execution-20261129.md`.

**Verdict (frozen rule, one score at 04:16:09Z):** **CAUSAL EFFECT DETECTED, NOT ACTIONABLE BY RULE.**
- The body's choice of action does change harm.
- The only effects demonstrated **increase** harm (attack; sprinting at 6 s).
- No arm significantly reduces harm compared with standing still.
- No learning attempt is proposed, and no fit was made.

**Gather feasibility (parallel, read-only): NOT JUSTIFIED.**

**Nothing live changed:**
- No training, no teacher, no sweeps.
- Survival a0, Gather v5+a0, Make a0, their holds and the promotion pause are untouched.

## 1. What ran
**Inspection** (DESIGN.md §1), from code and the native collection data. The old observational 6-s signal is weak by construction:
- The scored act fills only 16.1 % of its 6-s window (2.88 further ticks on average).
- Windows overlap.
- The median first hit comes at 10.5 s, so early windows see no harm whatever the act.

**New neutral primitive `nativeSprint`** (claude/native3d 8376c4c, unmerged):
- sprints 1 s along a caller-named world axis;
- truthful moved/blocked result;
- fixture RED→GREEN.
The N1 model menu is unchanged.

**Design** (frozen 03:09:54Z in `DESIGN-FROZEN.json`, before any main outcome; the shas were re-verified at scoring):

| Item | Setting |
|---|---|
| Body | Raw MindBot body driven by the creature's executor, in an n3d world-snapshot copy |
| Conditions | Night, no natural spawns |
| Starts | 28 matched starts (seed 5101; L/D balanced) |
| Restore | Terrain restored with `/clone` before every trial; exact teleport; full health |
| Zombie | Summoned at a fixed recorded point |
| Arms | 6 forced diagnostic arms, shuffled order: stay, walkAway, sprintAway, sprintPerp, attack (existing `swingAt`, bare fist), climb (`stepUp`) |
| Cadence and length | One call per 1.5 s; 20 s per trial |
| Outcomes | Gross health lost at 6 s (the original endpoint) and 20 s (the one longer endpoint, justified in advance: it covers 75 % of first hits and is about the 25th percentile of death times) |

**Dev body check** (2 starts, never scored) fixed two things before the freeze:
- Attack's and climb's own "ok" is inflated, so availability uses damage dealt and real step-ups instead.
- Zombies on high ground did not engage a still body (disclosed, not changed).

**Main run** (03:10–04:16Z):
- 66 gameplay-minutes; budget ≤ 90.
- 168 trials, 0 crashes.
- 32 trials were invalid: 38 error flags: 28 "not at start" and 10 "health at start below 19.9"; some trials had both. That is **19.0 %**, just under the 20 % stop.
- 7 starts were incomplete, leaving **21 complete starts**; support needs ≥ 20.

**CPU** was well under 60 min (the scorer takes about 1 min).

## 2. Results: 21 complete starts, paired arm − stay

**Per arm:**

| Arm | Mean loss 6 s | Mean loss 20 s | Deaths ≤ 20 s | No hit by 20 s | Exec share | Blocked calls |
|---|---|---|---|---|---|---|
| stay | 1.07 | 10.43 | 4 | 12 | 1.00 | 0 |
| walkAway | 2.12 | 12.18 | 4 | 8 | 0.31 | 69 % |
| sprintAway | 3.31 | 14.02 | 4 | 6 | 0.19 | 81 % |
| sprintPerp | 3.48 | 12.60 | 3 | 6 | 0.22 | 78 % |
| attack | 4.81 | **21.00** | 5 | 3 | 0.86 (zombie hurt) | n/a |
| climb | 0.60 | 9.91 | 1 | 11 | 0.43 (real step-up) | n/a |

**Contrasts against stay** (bootstrap CI over starts; sign-flip p; Holm over 5 arms):

| Arm | 20 s diff [95 % CI] | p | Holm | 6 s diff [95 % CI] | p | Holm |
|---|---|---|---|---|---|---|
| walkAway | +1.75 [−4.5, 8.0] | .59 | – | +1.05 [−0.7, 3.0] | .31 | – |
| sprintAway | +3.59 [−3.6, 10.6] | .34 | – | +2.24 [−0.05, 4.8] | .096 | – |
| sprintPerp | +2.17 [−4.3, 8.6] | .53 | – | **+2.40 [0.9, 4.3]** | .009 | ✔ |
| attack | **+10.57 [4.7, 16.8]** | .0034 | ✔ | **+3.74 [2.3, 5.3]** | .0002 | ✔ |
| climb | −0.52 [−3.8, 2.8] | .77 | – | −0.48 [−1.2, 0.0] | .50 | – |

**Minimum detectable effects (80 % power) at 20 s:** about 9–10 health for the moving arms and 4.8 for climb.

**Other facts:**
- L/D: in D (shaft) starts a still body took **0** damage in all 7 complete D starts. In L starts stay lost a mean of 15.6.
- The bare-fist attack removed about 9 of 20 zombie health on average and killed no zombie.
- Movement was mostly blocked by terrain: 69–81 % of walk and sprint calls failed the truthful ≥ 0.3-block test.

Per-start values are in `results/acp-verdict.json`; raw trials are in `sandbox/acp/main/trials.jsonl`.

## 3. The three separate answers
1. **Is there a detectable causal effect of action on harm?** **Yes**, at matched starts. The effect is that engaging or moving **adds** harm:
   - attack +10.6 health at 20 s;
   - attack +3.7 and sprintPerp +2.4 at 6 s.

   No arm demonstrably reduces harm relative to standing still. Climb's estimate is −0.5 (CI −3.8 to +2.8), and the CIs for the moving arms are wide.
   So the native STOP's first explanation ("actions have no detectable physical effect") is **rejected**.

2. **Does the old observational 6-s signal see it?**
   - **Probably not, and this is consistent with dilution.** The sustained 6-s effects (+1.0 to +3.7) shrink to a predicted 0.17–0.60 health once diluted to the scored act's 16 % share of an old window. That is the same size as the old per-act spread (±0.25, train p = .96).
   - Descriptively, the old dev means also had stay lowest (1.87).
   - This is a declared approximation, not a test.
   - **Defect, disclosed:** the frozen "old-statistic" omnibus check is **degenerate** in this design. Each start has exactly one trial per arm, so the within-start sum of squares cannot change when labels are permuted, and p = 1.000 by construction at both horizons. It is uninformative. It was found after scoring and was not replaced.

3. **Can a model learn it?** **Not tested and not proposed.**
   - The frozen ACTIONABLE gate needs a Holm-significant **reduction** of ≥ 2 health with ≥ 50 % execution. No arm meets it. The movement arms also fail on execution (0.19–0.31).
   - The only lever shown is "don't attack, don't run": restraint relative to stay. It is not a skill the current menu lacks (stay is already on N1), and stay's own benefit is not significant against walkAway or climb.

## 4. Confidence and limits
**Sample size and power.** 21 starts is a small sample. The moving-arm contrasts at 20 s are underpowered (MDE about 9 health), so a modest flee benefit on open ground is **not excluded**. It is just not demonstrated.

**Invalid-trial rate.** 19 % was close to the stop. Invalid trials clustered in 7 starts (restore or teleport misses on rough terrain), so the starts lost are not random; complete-start analysis may favour simpler terrain.

**Arms are diagnostics, not policies.**
- The axes were fixed at the start and never re-aimed.
- Attack used the bare fist (the creature's real body holds nothing; no items were given).
- Sprint and walk were mostly blocked by real terrain.

A smarter flee (re-aimed, path-aware) or an armed attack could behave differently; neither was tested.

**Zombie engagement.** Zombies on high ground often did not engage a still body (real game behaviour, the same for every arm). That inflates stay's advantage in a way specific to this placement rule.

**Retuning and scope.** Nothing was retuned after the freeze. The omnibus defect is reported as is. No live code, weights, world or config changed.

## 5. Gather feasibility (parallel, ≤ 30 CPU-min, read-only; `gather-feasibility.md`): NOT JUSTIFIED

**Data available (live v5+a0, 11-25 to 11-28):**
- 204,374 questions;
- 9,385 executed gather ticks (3,825 argmax, 3,392 explored, 2,168 hand);
- 7,111 distinct model-executed answers.

**Blockers:**
- **No Gather-owned outcome.** Only 479 of 5,013 targeted acts (9.6 %) gained their target within 10 s, and dig completion is not logged.
- **Restraint ("nothing") has no consequence of its own,** because another layer acts.
- **34 % of chosen acts never ran.**
- **The randomized exploration slice shows a tiny effect:** +0.78 pp (SE 0.22) on an inventory proxy.
- **Supply:** at most 3 train days and 1 dev day.
- **Live 11-29:** 0 Gather executions.
- **Writer hold:** the Gather writer is held.

No reserved evaluation was opened and nothing was trained.

## 6. ONE mission-level next decision
Survival iteration stops here, as the brief directs when the probe does not yield an actionable signal. It is the fourth Survival line ending upstream of learning. The current body's only demonstrated lever is to avoid engaging, and its escape moves are mostly blocked by terrain.

**Decision for the user:**

> Approve a small, live, logging-only Gather instrumentation step (no learning, no policy or weight change), then ≥ 2 fixed-policy live days?
> - log dig completion;
> - pre-register one Gather-owned outcome ("the targeted block's drop entered inventory within N s, with the stone→cobblestone mapping");
> - make the existing exploration slice actually execute.

**Why this decision.** It is the cheapest path to a role where own-experience learning has a measurable, attributable consequence. If those days still show no Gather-owned signal, the mission's learning claim cannot be supported on the current bodies, and that should be reported as the result.

This is a live change (logging) and a lead decision on the Gather hold, so it is the user's call.

END_ACTION_CONSEQUENCE_PROBE_RESULT
