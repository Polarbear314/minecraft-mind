# Native 3-D own-experience learning: protocol (brief sections B and C)

**Status:** FROZEN 2026-11-30 (see `PROTOCOL-FROZEN.json`), after the A6 gate passed on diag2 and before any collection. Frozen after the A6 gate and before any collection data exists.
- No training outcome selects anything in sections C/D.
- One fit, one final score.

## B1. Arms and fixed parts
- **Parent P** = frozen S1 (view `survivals1`).
- **Descendant N1** = ONE LoRA update continued from S1 (view `survivaln1`; same adapter file format, rank and targets as S1; nothing about the architecture changed).
- **Same in every arm:** claude/native3d agent code, interface N1, isolated service :3016 (Gather v5+a0, Make a0 byte copies), M controller (no programmed exploration in evaluation), zombie-only flee release, curriculum (`n3d.js`), world snapshot, vault.

## B2. Collection (real own-action experience; parent P only)
- **Train:** 8 jobs × 10 encounters (seed 3201).
- **Dev:** 2 jobs × 10 encounters (seed 3301).
- **Behaviour:**
  - native threat answers are P's OWN-distribution samples (`model_sample`), plus 10 % logged uniform exploration (`explored`), behaviour probability logged;
  - all other roles and decisions are as in evaluation.
- **≤ 3 gameplay-hours.**
- **Rows** (`rows.js`): every native answer that the body executed inside an encounter window.
  - Outcome = health lost from its first execution to +6 s (a death counts the remaining health), within the encounter.
  - Excluded only for invalid provenance (never executed, or outside an encounter); the counts are reported.
  - **No outcome filter:** harmed, unharmed and explored rows all stay.

## B3. Signal validity on DEV data (before fitting; otherwise STOP, no fit)
- **(a)** ≥ 200 dev rows and ≥ 500 train rows.
- **(b)** In ≥ 30 % of dev encounters the within-encounter cost varies.
- **(c)** Action identity explains cost within encounters. Statistic = Σ_enc Σ_a n_a(mean_a − mean_enc)², compared with 2,000 within-encounter permutations of the act labels (seed 1301); p < 0.05.

## B4. The ONE update (`train_n1.py`; script sha frozen at freeze)
- **NEW, advantage-weighted regression on the executed act:**
  - A = (encounter mean cost) − (row cost);
  - w = exp(min(A/β, ln 20)), β = 1.0 damage point, normalised to mean 1;
  - loss = w · −log p(executed act | native prompt, one random cyclic rotation of the 6-act menu).
  - Behaviour probabilities are logged; no importance correction is applied (disclosed: AWR is used as an off-policy-tolerant regression).
- **OLD replay:** S1's own SP3 training rows (921 rows, episodes q000–q089), with their original soft targets, under S1's original arena interface; 50/50 per batch.
- **Config:** AdamW lr 2e-4, batch 8, 300 steps, seed 0, clip 1.0, final step kept, ≤ 45 min (within the ≤ 1 GPU-hour budget).
- **Human-designed objective** (stated and frozen): avoid losing health over the next 6 s. No stagnation shaping, no reward variants.
- **Saved:** adapter file, sha, parent sha, data sha, script sha, loss curve, weight statistics.
- **Gate G1:** the weights moved (sha ≠ S1, mean TV on dev states > 0.01) and losses are finite. Otherwise STOP.

## C1. Fresh native test (paired; never used before; seed 3401)
- **Design:** 60 encounter starts in 6 blocks of 10. Each block is run once by P and once by N1 on the same starts and the same restored world. Arms argmax (no sampling, no exploration).
- **Job order (ABBA):** P1 N1 · N2 P2 · P3 N3 · N4 P4 · P5 N5 · N6 P6.
- **Primary endpoint:** health lost per 60 s encounter (deaths count the loss to 0). Paired difference N1 − P per start. One-sided sign-flip test (200,000 draws, seed 424242).
- **NATIVE LEARNED** = mean < 0 and p < 0.05, with guards:
  - N1 deaths ≤ P deaths;
  - N1 native execution ≥ 50 % of its zombie ticks;
  - N1 trapped-encounter share ≤ P's + 0.10, where trapped = the server-measured displacement from the start never exceeded 1 block before the encounter's first death (or its end, if no death); post-respawn positions are excluded.
- **Support:** ≥ 50 valid pairs (both arms ran the start with no harness error), else INCONCLUSIVE.
- **Precision (declared):** with 60 pairs the minimum detectable paired effect at 80 % power is ≈ 0.33 SD of the paired differences. A smaller true effect may be missed, and a null is "not demonstrated at this power".
- **Disclosed limits:** all starts share one world snapshot and a 52-block-wide area; encounters are independent in position, bearing, distance, condition (L/D) and game randomness only.

## C2. Fresh old-skill retention (S1's ORIGINAL arena interface; no replay rows)
- **Setting:** SP4 flat world, layouts QA open + QB pillars (.22), new seed 7373, 32 base clusters + 180°-rotated twins = 64 scenarios.
- **Arms:** P (S1) vs N1, both through the original arena prompt and `rot` read-out on :3016 (views `survivals1` / `survivaln1`), greedy, no exploration, the SP4 body and assistance.
- **Blocks:** 8 blocks of 8, ABBA.
- **Rule (SP4 `score_s2.js`, unchanged):**
  - RETAINED = ≥ 26 of 32 clusters valid, AND the upper one-sided 95 % bound of mean(N1 − S1) damage < δ = 1.5, AND deaths not worse;
  - NOT RETAINED = the lower bound > δ;
  - otherwise INCONCLUSIVE.

## C3. Authority and three roles (full-agent acceptance, reported separately)
- **N1 model share** = (model_argmax + model_valid_argmax + model_sample) / ALL ticks inside its evaluation encounter windows. It must be > 0.70 in every N1 job AND pooled.
- **Reported:** every category share, Gather/Make offers and executions, wander reasons, native blocked-choice share, climb success.

## C4. Stops and verdicts
- **Operational:** a job with a harness error may be rerun once; a second failure ends the run INCONCLUSIVE.
- **Harm stop** (checked after each completed P/N1 block pair): N1 deaths exceed P deaths by ≥ 5 → safety FAIL.
- **No early scoring:** one final score after all 12 native jobs and the 16 retention jobs.
- **Verdicts:**
  1. experience → rows → changed weights → served/executed (verified with counts and shas);
  2. native learned improvement vs P;
  3. retention;
  4. full-agent acceptance (> 70 %, usefulness, safety).
- A narrow learning gain is kept separate from a failed acceptance gate.
- **No live deployment** under any outcome.
