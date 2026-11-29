# SP5: ONE diagnosis-first obstacle attempt (S3 from S2), frozen before any SP5 collection, training or evaluation

**Authority:** `C:/Users/hrisch/Documents/mindbot-obstacle-diagnosis-learning-execution-20261129.md`.
- Preserved unchanged: SP4E (new skill NOT LEARNED / no demonstrated gain, p = .247; retention RETAINED; overall FAIL; eligibility amendment disclosed); S1, S2, C1, C2; every earlier test outcome and consumed test identity.
- Live Survival a0, Gather v5+a0, Make a0, the holds and the promotion pause are untouched. There are no rescues.

## 1. Diagnosis (executed; `DIAGNOSIS.md`; development data only)
- **Teacher vs policy in development play** (32 fresh development scenarios, seed 6464, on the TB/TC training layouts): C2 choosing directly took 1.25 mean damage, S2 greedy took 4.70.
  - Paired gap +3.45 (approx. CI 1.28 to 5.63).
- **Static checks:**
  - S2 matches C2's β = 1 soft targets (KL 0.07), but those targets are nearly flat (mean max probability 0.367).
  - S2's greedy argmax agrees with C2's argmin on only 60 % of held-out states.
  - C2 is roughly calibrated on the near-hostile blocked-escape contrast: predicted +1.43 vs observed +1.61.
- **Root cause:** distillation of the teacher's *decision* (the objective does not match the argmax read-out). It is not a teacher deficit.
- **Recorded, not hidden:** an earlier critic-side ranking was withdrawn at 05:22Z, before any freeze.

## 2. The one correction
- S3 is S2 (sha 424e332d…) continued with one change: the training target is the **one-hot argmin of C2's predicted 4-step cost** (C2 sha 891502b6…, unchanged), in place of the β = 1 soft target.
- Everything else is the SP3/SP4 recipe: `sp5/train_s3.py`.
  - Cross-entropy over all 5 acts, menu shuffled per example; five-rotation read-out; r16 / α32 / 8 blocks.
  - lr 2e-4, batch 8, 300 steps, seed 0, final step kept, 45-minute cap, one GPU owner (write.lock by sp5).
  - Support rule: ≥ 20 neighbours (within 0.10, same blocked pattern) in C2's training data.
- **Internal teaching, stated plainly:** C2's preference among acts not taken is a *prediction*. There is no external teacher, direction label, class prior, blocked-direction rule or detour.

## 3. Data
- **New own experience:** `jobs_s5.js collect`. 160 episodes (seed 7272) in training layouts TB/TC, alternating, 4 jobs of 40.
  - S2 acts, sampling its own rot read-out, with 30 % logged uniform exploration (the unchanged SP4 recipe; covers the states S2 itself reaches).
  - Provenance is checked per step: served patch = S2, Qwen probabilities present.
- **Splits:** 25 % of the new episodes are held out for validation (seed-0 shuffle).
- **Training batches:**
  - 50 % new training states;
  - 25 % SP4 Stage-2 collection states from S2's own training episodes (never its validation episodes);
  - 25 % S1's SP3 training states (q000–q089).
  - All targets come from C2's argmin. No evaluation or retention-test state is ever used.

## 4. Offline checks: implementation validity only (no CE gate)
- S3's sha differs from S2's; finite, normalised probabilities; nonzero gradients; mean TV against S2 on new validation > 0.01.
- **The correction acts as claimed:** on new-validation states, S3's argmax agrees with C2's argmin more often than S2's does. The attainable range is 0–1; S2 is about 0.60 on similar states.
- Any failure means STOP, with no evaluation.

## 5. Held-out evaluation: fresh, never used by any earlier set or by the diagnosis (`jobs_s5.js eval`; `make_sp5env.py`)
- **Layouts:** built in `sandbox/sp5`'s own copy of the flat world (`prepare3`, 05:16:21Z; sandbox/sp4 untouched). Cells:

| Test | Layout | Geometry | Cells |
|---|---|---|---|
| New skill | UF | pillars, density .30, seed 51, centre (1800, 600) | 1,149 |
| New skill | UG | walls, seed 52, centre (1800, −600) | 461 |
| Retention | QC | open, centre (0, 1200) | 0 |
| Retention | QD | pillars, .22, seed 53, centre (600, 1200) | 817 |

  - Random starts, bearings and zombie distances (3.5–7 blocks), so routes and threat bearings vary and no fixed turn solves the task.
- **Physical check first:** forced-action probes in UG (2 starts × 5 acts, server positions). Valid = free moves median ≥ 1 block and flagged moves median < 0.5. Otherwise STOP.
- **Arms:** trained = S3, init = its direct parent S2. S1 is a frozen reference only, not played and not an alternative parent.
  - Greedy rot read-out with ε = 0; same body, observation, interface, assistance and sandbox service. ABBA blocks of 8.
- **NEW SKILL (UF/UG):** 48 independent base clusters plus twins (seed 8181).
  - **LEARNED** = ≥ 39 clusters, cluster mean S3 − S2 < 0, one-sided sign-flip p < 0.05, deaths S3 ≤ S2, and still share S3 ≤ S2 + 0.05.
  - Still share counts steps with < 0.2 blocks of movement, including failed moves.
  - Blocked-flag choice share and failed-movement share are reported. A damage gain is not claimed as proof that S3 reads the blocked flags.
- **RETENTION (QC/QD):** 48 base clusters plus twins (seed 8282). Margin δ = 1.5 damage/10 s (unchanged from SP4).
  - **RETAINED** = ≥ 38 clusters, upper one-sided 95 % bound < δ, and deaths S3 ≤ S2.
  - **NOT RETAINED** = lower bound > δ. Otherwise **INCONCLUSIVE**.
- **Scoring:** `score_s5.js` scores once, after all 48 jobs, on all episodes. Twins are not independent units. No peeking and no replacement of bad trials.
  - Every job's served checkpoint, probabilities and canonical action are checked: no critic costs, no frequency control, no forced act, patch = arm.
- **Interrupted job:** the partial file is kept aside and the whole job is rerun.
- **Power:** with a cluster SD of about 5, SE ≈ 0.72, so the one-sided test detects about 1.3 damage. Retention passes when the true difference is ≤ about 0.5 at SD about 4.
- **Omitted:** a frequency/state-independent control (disclosed; not in budget).

## 6. Budget (measured basis: SP4/SP4E jobs ≈ 140 s per 8 episodes)
| Step | Estimate |
|---|---|
| Probe | ≈ 6 min |
| Collection | ≈ 43 min (cap 160 episodes) |
| S3 training | ≈ 15 min (cap 45 GPU min) |
| Evaluation (48 jobs, 384 episodes) | ≈ 112 min (cap 2.5 h) |

- Diagnosis used about 5 CPU minutes and about 16 sandbox minutes.

## 7. Branches
- **LEARNED and RETAINED:** go to the already-approved minimal full-creature SANDBOX stage (`mindbot-transfer-retention-integration-execution-20261128.md` Stage 3). Its own protocol is frozen before outcomes, and there is no live deployment.
- **Otherwise** (including INCONCLUSIVE or any STOP): stop this obstacle recipe, keep S1/S2/S3 and all outcomes, and return one mission-level decision. There is no third obstacle revision, no retraining and no rescoring.
