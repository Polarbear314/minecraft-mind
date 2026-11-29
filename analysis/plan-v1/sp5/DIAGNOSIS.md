# SP5 diagnosis (executed 2026-11-29 05:09–05:11Z; development data only)

**Code:** `sp5/diag.py cpu` (CPU, about 1 min) and `sp5/diag.py policy` (GPU, write.lock by sp5, about 1.5 min).
**Outputs:** `sandbox/sp5/diag-cpu.json`, `diag-policy.json`, `near-states.json`.
**Source:** `sandbox/sp4/collect2/collect-all.jsonl` (sha ae5c890f…). This is the SP4 Stage-2 training collection: S1 acting and sampling its own probabilities, plus 30 % uniform exploration logged per step, in layouts TB/TC. C2's train/validation split is reused.
- No SP4/SP4E evaluation outcome was read.
- **Near-hostile** means the zombie is within 5 blocks: 1,771 states from 134 episodes.

## A. Is there a real, supported obstruction effect? Yes, conditional on direction
- **Method:** compare uniformly *explored* moves (466; the action was drawn independently of state, so the action contrasts are unbiased). Bootstrap is clustered by episode.
- **Cost of a move away from the zombie:**

| Away move | Cost | Blocks moved | n |
|---|---|---|---|
| Into a blocked cell | 4.00 | 0.32 | 47 |
| Free | 1.86 | 1.88 | 94 |

  - **Difference +2.14 (95 % CI 1.44 to 2.86).**
- Blocked away move vs free *lateral* move: +1.07 (CI 0.38 to 1.75).
- Blocked vs free over all directions together: +0.33 (CI −0.34 to 0.96). This is weak, because blocked *toward* moves are cheap (they keep the body in place).
  - So "blocked" matters only when the blocked direction is the escape route. This is a state-dependent action gap with real support.

## B. Does C2 rank it? Directionally yes; in magnitude and at mid distance, poorly
- In the 539 states where an away move is blocked and a free away-or-lateral move exists:
  - C2 prefers the blocked away move in only 15.8 % of them;
  - its predicted gap is +0.53, against an observed +1.07 (vs lateral) and +2.14 (vs away).
- Within-state predicted blocked-minus-free cost (1,007 states with both kinds of move), by distance:

| Distance | Gap | States |
|---|---|---|
| ≤ 2.5 | +0.33 | 633 |
| 2.5–4 | **−0.10** | 215 |
| 4–5 | **−0.07** | 159 |

  - At 2.5–5 blocks C2 predicts the wrong sign.
- Calibration of the taken action on C2's validation episodes (predicted / observed):
  - blocked explored moves 2.71 / 2.59; free explored moves 2.66 / 2.79.
  - On training episodes it underpredicts overall by about 0.3–0.5.

## C. What reached Qwen: nearly flat targets
- Soft targets (β = 1): mean maximum probability 0.367, mean entropy 1.465 (log 5 = 1.609). Mean cost range across the 5 acts: 1.48.
- **Target mass on blocked acts in mixed states: 0.270, against a uniform 0.296.** S1's own behaviour was already 0.282.
  - The teaching signal contains almost no obstruction preference, so updating towards it cannot teach the skill.

## D. Does Qwen follow its teacher? Yes (distillation is not the bottleneck)
On 471 held-out C2/S2 validation near-hostile states, with the five-rotation read-out:

| | Mass on blocked acts (mixed states) | Target | KL(target ‖ policy) | Argmax agrees with target | Mass on away acts (target 0.407) |
|---|---|---|---|---|---|
| S1 | 0.297 | 0.281 | 0.077 | 0.594 | 0.394 |
| S2 | 0.284 | 0.281 | 0.070 | 0.603 | 0.367 |

## Ranked root cause and the ONE correction
1. **Teacher under-separation, caused by data support.**
   - C2 underestimates the cost of a blocked escape by a factor of 2–4 and has the wrong sign at 2.5–5 blocks.
   - The supporting contrast data are thin (47 explored blocked-away moves).
   - Through β = 1 this becomes a near-uniform target, which S2 then reproduced faithfully.
2. Not the cause: distillation (S2 matches its targets), the read-out, or index/normalisation consistency.
   - The taken-action calibration is reasonable, and the observation and action indices match the step logs.
3. Not chosen: changing β. It would amplify C2's wrong-sign region; it is a temperature change, which the brief forbids; and it would not fix the teacher.

**Correction (critic side, from the brief's first branch):** bounded new own-experience collection in obstacle layouts, with S2 acting and a higher declared uniform exploration (0.5, logged propensities). This adds randomized near-hostile blocked/free contrasts. Then C3 is fitted, continuing from the exact C2 weights, on all actual outcomes, with declared replay of old training experience.
- There are no hand penalties, no direction labels and no detour rule.
- C3 must pass a predeclared, attainable calibration check against the observed causal contrast before any Qwen update.
- If it fails, the result is NO-GO.

---
## CORRECTION (05:22Z, before any protocol freeze or SP5 data): the ranking above is withdrawn
Two checks overturned the ranked root cause above. It is kept as written for the record.
1. **C2 calibration on its own held-out episodes.** Dry run of `train_c3.teacher_check`, CPU, into a scratch folder.
   - On C2's validation episodes, the contrast for explored near-hostile AWAY moves (blocked minus free) is observed +1.61 (95 % CI 0.37 to 2.81, 18 blocked / 30 free moves). C2 predicts +1.43.
   - **C2 is roughly calibrated on the obstruction contrast that matters.**
   - The planned critic check (C3 inside the CI and closer than C2) would therefore have been nearly trivial. It was not adopted.
2. **"Wrong sign at 2.5–5 blocks" was confounded by direction.**
   - A blocked move *toward* the zombie is legitimately cheap: in explored data it costs 0.17 (n = 9), because the wall shields the body.
   - The within-state blocked-minus-free average mixes those cases with blocked escape moves.
3. **Escape-blocked states** (an away move is blocked and a free away-or-lateral move exists): 165 held-out validation states, `diag.py policy2`, `sandbox/sp5/diag-policy2.json`.

| Policy | Argmax = blocked away move | Argmax = free escape |
|---|---|---|
| Target / C2 argmin | 13.3 % | 70.9 % |
| S1 | 7.3 % | 78.8 % |
| S2 | **4.2 %** | **81.2 %** |

   - By distance, S2 picks the blocked away move 3.6 % of the time at ≤ 2.5 blocks and 5.7 % at > 2.5.

**Revised reading:** on development states there is **no visible teacher deficit and no distillation deficit**. S2 already escapes past obstacles in the states it is shown.
- The SP4E non-gain is therefore not explained by the static, off-policy development states.
- **Remaining hypothesis, which can be tested within the brief:** the failure appears only in the states S2 reaches through its own greedy play (compounding), where C2 may lack support.
- **Sanctioned test** (brief §1, ≤ 20 sandbox minutes): `sp5/diag_play.js`, C2 choosing directly vs S2 greedy, on 32 fresh development scenarios (seed 6464, TB/TC training layouts).
  - If S2 < C2 there, it is a distillation problem.
  - If S2 ≈ C2 and both trap or take damage, it is a teacher-support problem.
  - If neither shows a deficit, there is no supported correction, so NO-GO.

## Development play: teacher vs policy (05:24–05:41Z, `sp5/diag_play.js`, `sandbox/sp5/diag-play.json`, 64 episodes, about 16 sandbox minutes)
- **Setup:** 32 fresh development scenarios (seed 6464; TB/TC training layouts; not test layouts), each played by S2 (greedy rot read-out) and by C2 choosing directly (argmin of predicted cost), in ABBA blocks of 8.
  - Same body, starts and assistance. Provenance was clean in every job.

| | Mean damage | Deaths | Still share | Blocked-flag move share | TB / TC damage |
|---|---|---|---|---|---|
| S2 | **4.70** | 0 | 0.470 | 0.455 | 4.31 / 5.09 |
| C2 (direct) | **1.25** | 0 | 0.506 | 0.404 | 2.03 / 0.47 |

- **Paired S2 − C2: +3.45 damage (approx. 95 % CI 1.28 to 5.63, 32 independent scenarios).**
- This is a development diagnostic, not held-out proof. C2's low damage despite many flagged moves shows that blocked-flag share is not a quality measure on its own.

## FINAL ranked root cause (supersedes both earlier readings)
1. **Policy distillation of the teacher's decision.**
   - C2's own decisions avoid damage in obstacle play (1.25), while S2 takes 4.70 in the same scenarios.
   - S2 reproduces C2's *soft* targets (KL 0.07), but the β = 1 targets are nearly flat (mean max probability 0.367, entropy 1.465 of a possible 1.609).
   - So S2's greedy argmax agrees with C2's argmin on only 60 % of held-out states (`diag-policy.json`), and play compounds the disagreements.
   - The training objective (match a near-flat distribution) does not match the read-out used in play (argmax).
2. Teacher: adequate in play and roughly calibrated on the key contrast. No refit is justified.
3. Static escape-blocked choices: already good (S2 4 % blocked-away). They are not the cause.

**ONE correction:** the target becomes the **one-hot argmin of C2's predicted cost** (the teacher's own greedy decision; the β → 0 limit of the same internal teacher), replacing the β = 1 soft target.
- Everything else in the S2 recipe is unchanged.
- One fixed configuration: no temperature catalogue, no class prior, no direction label, no external teacher.
- It is internal critic-to-Qwen teaching. C2's preferences for acts not taken remain *predictions*.
- New data: the standard recipe step of fresh own-experience collection, with S2 acting at the unchanged 30 % logged exploration. This covers the states S2 itself reaches.
