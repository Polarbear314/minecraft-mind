# SP3: one state-conditioned correction for Qwen on the SP2 neutral body (frozen 2026-11-28 ~17:45Z, before any SP3 candidate training or gameplay)

Brief: `C:/Users/hrisch/Documents/mindbot-state-conditioned-learning-execution-20261128.md`.
- All SP2 records (A, B, C, D) are DEVELOPMENT data for SP3.
- The SP2 C still-guard FAIL, the SP2 D FAIL, SP1's FAIL and the morning report stay as they are.

## A. Diagnostic findings, measured before this protocol
Files: `sandbox/sp3/diag-labels.json`, `replay.json`, `fit-sanity.json`.

**1. The served path is consistent.**
- The Python port reproduces all 2,400 logged SP2D situations exactly (`test_sp3.py`, 7/7 pass), and the east/west signs are correct.
- Distinct states render as distinct text.
- One traced transition (q000 t4) replays the logged letter probabilities exactly.
- Training (`steer_trial.prompt`) and serving (`layer_service.prompt_for`) build the same prompt.
- The only difference: training shuffles the menu letters on every step, while serving uses one fixed menu (A = stay, B = +x, C = −x, D = +z, E = −z).

**2. Read-out defect: the answer is driven by letter position, not the situation.** This comes from 64 development states plus their 180° mirrors, each scored with 5 cyclic menu rotations.

| | Qwen a0 | SP2D candidate a1 |
|---|---|---|
| mean probability of letters A–E | .10 .08 **.61** .17 .03 | .23 .20 .07 **.32** .19 |
| best act agrees across rotations (chance 0.20) | 0.31 | — |
| served choice | — | +z (letter D) in 128/128 |
| best act after averaging out letters | — | −x in 121/128 |
| changes with the mirror (mirrored / same / other) | — | 0 / 57 / 7 (mean TV 0.07) |

- a0's "81 % west" in SP2D was largely a letter-C preference.
- The candidate learned one global act preference (−x, the most common label). Combined with the fixed menu's letter bias, that became "always +z".

**3. Label defect: the binary rows carry almost no state-conditional information.**
- In all 8 layout × bearing families, the most common SP2D kept label is −x (30–43 %). This follows the behaviour policy: rows were kept roughly in proportion to how often a0 took each act.
- So even a perfect learner of those rows would be a fixed −x policy.
- The real outcomes do differ by state. Measured mean 4-step cost is lowest for the "away" act when the zombie is to the +x, −x or +z, and for −x (a side step) when it is to the −z.

**4. Diagnostic fit: the loss can represent state-dependent choices.**
- Setup: 24 own-experience rows; target per bearing = the act with the lowest measured cost; 150 steps of the SP2D loss. This replays its own training examples, so it tests representability, not held-out learning.
- With letters averaged out, accuracy went from 1/24 to 17/24 across 3 distinct target acts. The probability of the target rose from about 0.13 to 0.51–0.82 in all four bearings.
- Through the fixed served menu, accuracy only went from 12/24 to 13/24.
- Conclusion: the loss and the adapter can learn situational choices, but (a) the binary targets lack conditional information, and (b) the fixed-menu read-out hides what was learned.

## B. The ONE learning correction and the shared interface
**Learning correction: replace binary row selection with a state-conditioned target over all 5 acts at every eligible own-experience state.**
- Target: π*(a|s) = softmax over a of (−Ĉ(s,a)/β), with β = 1.0 damage point (the same unit as SP2D's threshold; fixed, no sweep).
- Ĉ is the frozen SP2 learned critic, `sandbox/sp2/weights/trained.json` (sha 3150ffff…): the small MLP fitted on 160 uniform-random-behaviour episodes, predicting real 4-step damage × 1/10. It is not refit.
- Loss: cross-entropy Σ_a π*(a|s) · (−log p_θ(a | s, menu)), with the menu order shuffled uniformly for each example (as in SP2D).
- **Disclosed teaching mechanism:**
  - This is internal critic-to-policy distillation: a Boltzmann policy over a learned critic.
  - It is not AWR (Peng et al. 2019), which weights logged actions by exp(A/β).
  - The critic's values for acts that were not taken are predictions, not observed counterfactuals.
  - There is no external teacher, hand-chosen direction, heuristic or class balancing.
  - The critic itself was learned only from the body's own random-behaviour outcomes.

**Support rule:**
- A state is eligible if a zombie is in sight and it has ≥ 20 critic-training neighbours: collect-1 steps with the same four blocked flags and |(dx, dz)/8| within an L2 distance of 0.10.
- The eligible share and the critic's per-act spread are logged.

**Interface, identical for every Qwen arm (a0, candidate and the control's latency call):**
- Served act probabilities = the mean over the 5 cyclic menu rotations of the letter probabilities, remapped to canonical acts. All 5 rotations run in one batched forward pass. Greedy argmax.
- Justification: findings A2 and A4. It is the same quantity the training loss optimises in expectation.
- This is disclosed as an interface change that comes with the correction. It is not a second learning recipe, and it changes nothing for the critic or the body.

## Data and training (one fixed configuration)
- **Training states:** SP2D collection episodes q000–q089 (Qwen a0's own experience: its sampled choices plus 30 % logged exploration).
- **Validation states:** q090–q119, offline only.
- **Configuration:** LoRA r16, α32, 8 blocks, the same base and targets as SP2D; AdamW, lr 2e-4, batch 8, 300 steps, seed 0. The final step is kept; there is no best-step selection.
- Runs under `logs/layers/write/write.lock` (by: sp3) and is killed at 45 GPU minutes.
- Output: `sandbox/sp3/adapters/survival-sp3-a1.pt`. It is never promoted, and the live service and live patches are never written.

**Offline gates (all three needed before any gameplay; otherwise STOP and report NO-GO):**
- G1: the weights moved (adapter norm > 0), and served probabilities differ from a0 on the validation states.
- G2: the sandbox service (port 3013, own code copy `sandbox/sp3/code`) reports the candidate patch through `/health` before every candidate block.
- G3: on validation states, the candidate's cross-entropy to π* is at least 10 % lower than a0's.

**Reported but not gating:** mirror sensitivity on the same 64 replay states as A2, and the served argmax distribution by bearing and layout.

## C. Fresh matched gameplay
- **Body and arena:** the same SP2 server, neutral motors, observation, facts in words and assistance (arranged reset: teleport, heal, one zombie). No rescues.
- **Scenarios:** seed 909, not used before. 64 scenarios: 32 per layout, 16 base plus each one's 180°-rotated twin.
- **Three arms:**
  - `init` = Qwen a0 (empty adapter), new interface, greedy;
  - `trained` = the SP3 candidate, new interface, greedy;
  - `ctrl` = an action-frequency-matched, state-independent control.
- **The control:** it samples acts independently from the candidate's served argmax distribution on validation states q090–q119, measured offline before any gameplay. Its random generator is seeded per scenario. It still calls the service for the same decision latency and ignores the answer.
- **Order:** 8 blocks of 8 scenarios, with the arm order per block cycling through the 6 permutations of the three arms.

**Scoring (once; `score_sp3.js`; refuses a second score):**
- **Primary:** trained vs init, with the frozen SP2 rule (`score.js`): ≥ 30 valid pairs; mean paired damage < 0 with one-sided sign-flip p < 0.05; deaths not worse; still share ≤ init + 0.05.
- **Secondary (situational evidence):** trained vs ctrl, with the same test.

**Classification:**
- **Qwen learned a situational choice:** primary PASS, secondary p < 0.05 with mean < 0, AND the candidate's choice changes under the mirror in ≥ 32 of the 64 replay states (fewer than 32 "same").
- **A fixed or marginal policy improved:** primary significant but the secondary or mirror test fails.
- **No reliable effect:** support met but the primary is not significant.
- **Insufficient support:** fewer than 30 valid pairs.
- A still- or death-guard failure is reported separately, as in SP2, and makes the primary verdict FAIL.

**Power, declared before opening any result:**
- SP2D's paired SD was 9.1 damage, so 64 pairs give an SE of about 1.14. That detects a true mean difference of about 2.9 damage at 80 % power (one-sided α 0.05).
- Smaller true effects may be missed. A null result is then "no reliable effect at this power", not proof of no effect.
- **Budget:** 192 episodes at about 15–20 s each ≈ 50–65 min, plus service and reload time, within the ≤ 2-hour sandbox cap. No extension or second candidate.

## Claims and limits
- One isolated neutral task. Nothing about the live creature, retention or transfer.
- No deployment. Live Survival a0, Gather v5+a0 and Make a0 are unchanged.
- The critic-to-policy teaching is reported as such: if the candidate passes, the policy is Qwen's own weights but the targets came from the learned critic.

## Addendum 2026-11-28 18:10Z: engineering defect, voided episodes, rerun of the same frozen jobs (before any scoring)
- **The defect:** my SP3 edit to `sp2env.js` placed the control block between `else if (qwen)` and `else c = choose(...)`. On every non-control step, the critic fallback (no weights, so all-zero costs, so "stay") overwrote Qwen's answer.
- **What was affected:** the first job (eval-00-init, 8 episodes) and 1 episode of eval-01-trained. In these, no Qwen choice ever acted: every step was the fallback "stay".
- **Handling:**
  - These episodes contain no information about candidate vs a0. They are moved to `sandbox/sp3/eval-void-1801Z-decision-bug/` and never scored.
  - Fix: one `decide()` function, guarded by `decide.test.js` (7 checks, which failed before the fix), and a provenance check in `sp3.js` after every job.
  - The same frozen 24 job files (seed 909) are rerun from the start. Design, arms and scoring rule are unchanged.
