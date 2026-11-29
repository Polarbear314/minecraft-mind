# SP4E: exploratory fixed-candidate gameplay evaluation of S2 vs S1 (amendment to SP4 Stage 2)

**Status label:** EXPLORATORY FIXED-CANDIDATE EVALUATION, an eligibility amendment made after offline inspection.
- Authorised by `C:/Users/hrisch/Documents/mindbot-fixed-S2-gameplay-retention-authorization-20261128.md` (user delegated the lead decision).
- **The original SP4 Stage 2 NO-GO stays immutable.** `sandbox/sp4/state2.json` keeps `failed: "NO-GO: …G3_ceNewVal:false"`, and `PROTOCOL-SP4.md`, the SP4 result report and the gate output are unchanged.
- The decision to play S2 at all is post hoc, made after seeing the offline results. The gameplay criteria and the evaluation scenarios are prospective: they were registered at 21:48Z on 11-28 and never played (audit below).

## 1. Why G3 was a specification defect (diagnostic only, not evidence of gain)
- For a target distribution t and a prediction p: CE(t, p) = H(t) + KL(t‖p) ≥ H(t). Equality holds only when p = t.
- On the exact 260 S2 new-validation rows that G3 used (same `train_s2.build`, C2 teacher, β = 1, support rule, per-row mean), `sp4e/audit.py` finds:
  - mean target entropy H = **1.4595** (rows range 1.156–1.607; log 5 = 1.609).
  - G3 threshold = 0.9 × CE(S1) = 0.9 × 1.5242 = **1.3718**, which is below H. **No predictor could pass G3.**
- KL to the targets: S1 0.0647, S2 0.0541.
  - No KL gate is introduced. A relative gate on a near-zero KL would be arbitrary.
- Fixtures (target = prediction, uniform, wrong prediction, uniform/uniform) check CE = H + KL with the gate's own `ce()` function.
- **Correction to the SP4 report:** it gave the entropy as "≈ 1.52". The exact value is 1.4595. The conclusion (gate unreachable) is unchanged.

## 2. Fixed candidate, no optimisation
- Hashes are read back in `sandbox/sp4e/audit.json` and checked again before every job by `run_e.js`:
  - S1 = `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` 3706c477…, which is also the served copy in `sandbox/sp4/code/logs/layers/patches/`.
  - S2 = `sandbox/sp4/s2/survival-sp4-S2.pt` 424e332d…, plus its served copy. S2's parent is S1, and its teacher is C2 891502b6… (parent C1 3150ffff…).
  - Collection ae5c890f…. The served `layer_service.py` contains the five-rotation `choose_by_rot` read-out.
- No fitting, temperature, checkpoint selection, replay change or sweep.

## 3. Untouched audit (03:18Z, 11-29), result: untouched
- No `newT-*`/`oldT-*` jobs had been written.
- No `sandbox/sp4/eval2/` and no `verdict-stage2.json` exist.
- `state2.json` has no evaluation keys.
- No episode anywhere under `sandbox/sp4` used layouts TD, TE, QA or QB.
- S2 was never served by the sp4 service.

## 4. Evaluation (unchanged from PROTOCOL-SP4.md Stage 2)
- **Jobs:** generated once by the unchanged `jobs_s2.js eval` definition into `sandbox/sp4e/jobs/`, hashed and made read-only.
  - The only code edit is an output-directory environment override, `SP4_JOBS2`. The pre-edit file sha was 52473b7f…; the post-edit sha is 2db2fb3a….
  - Arms: trained = S2 and init = S1, in ABBA blocks of 8, with the same rot read-out, body, observation, arranged starts and flat sandbox world.
- **NEW SKILL:** TD pillars and TE walls; 32 base clusters plus twins (seed 6161).
  - LEARNED = at least 26 clusters, paired cluster mean of S2 − S1 below 0 with one-sided sign-flip p < 0.05, deaths not worse, and still share ≤ S1 + 0.05.
  - Blocked-move share is reported.
- **RETENTION:** QA open and QB pillars; 48 base clusters plus twins (seed 6262).
  - Margin δ = 1.5 damage per 10 s.
  - RETAINED = at least 38 clusters, upper one-sided 95 % bound < δ, and deaths not worse.
  - NOT RETAINED = lower one-sided 95 % bound > δ. Otherwise INCONCLUSIVE.
- **Score:** `score_s2.js` scores once, after all 40 jobs, into `sandbox/sp4e/verdict-stage2.json`.
  - All episodes count; nothing is excluded after the fact. Twins are not treated as independent units.
- **Canonical execution check (per job):**
  - every step has Qwen probabilities, no critic costs, no frequency control and no forced act;
  - the served patch version equals the arm's patch (S1/S2);
  - the episode count matches the job.
  - Any failure stops the run.
- **Interrupted job:** its partial output is moved aside as `partial-*`, kept, and the whole job is rerun. This is reported.
- **Fixtures:** `sp4e/run_e.test.js` passes 8/8.
- **Budget:** about 40 jobs × 140 s ≈ 95 min, within the 2.5 gameplay-hour cap.
- **No live changes:** no live service, world or hold is touched, and there are no rescues. The alert-only monitor stays on.

## 5. Branches
- **Both gates pass:** go to the already-approved Stage 3 (full-creature sandbox integration) in `mindbot-transfer-retention-integration-execution-20261128.md`. Its protocol is frozen before any Stage 3 outcomes.
- **Otherwise:** keep S1 and S2, stop, and report the single next decision.
- No retraining and no rescoring.
