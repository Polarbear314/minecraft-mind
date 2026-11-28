# SP2 status (current-scope record; protocol PROTOCOL-SP2.md, frozen before any SP2 run)

## 2026-11-28 08:30Z: Stage A VALID (physical controllability), pipeline launched
- **Prep:** world prepared at 08:11Z (superflat night arena; layout B 862 pillars), checked by block queries. Smoke episode at 08:12Z.
- **Disclosed concurrency:** prepare, the smoke episode and the probes (08:11–08:28Z) ran on SP2's own server and ports while sky run 5 was playing on its own (12 cores). Sky is suspended at its run-5 boundary.
- **Probes:** 50 forced-action episodes, engineering controls only, never training or test data. Report: `sandbox/sp2/probe-report.json`.
  - **Motor:** every walk action moves 2.10–2.13 blocks per 0.5 s step in its own direction, by the server's own position reading; ≥ 1 block on 99–100 % of steps. "stay" moves 0.44 per step (knockback).
  - **Layout A damage by zombie bearing** (2 repeats each): "stay" 22.5 every time. Walking toward the zombie 2.5–7.5. The other walks mostly 0.
  - **Layout B:** pillars block most directions (10–19 still steps of 20). Damage 0–22.5 depending on the direction.
  - **Criteria:** c1 motor ✔, c2 best action depends on the situation ✔, c3 something beats stay at every bearing ✔.
- **Honest qualification:** in open ground the decisive choice is mostly "move, and not toward the zombie". Layout B adds blocked directions that must be avoided.

## 2026-11-28 09:02Z: Stage B done (collection + ONE training); Stage C evaluation running
- **Sky:** suspended at the run-5 boundary (run 5 recorded at 08:40:19Z; 5/8 runs; status `suspended`, no verdict).
- **Collection:** `collect-1`, 08:29–09:01Z under the "MindBot SP2" task.
  - 160 episodes, uniform-random behaviour (probability 0.2 logged each step), 3,200 transitions.
  - Mean damage 8.89 per 10 s episode; 0 deaths; a zombie present in every episode.
  - Data sha256 5df3dc33c026….
- **Training:** `train.py`, seed 0, 09:01Z, a few seconds on CPU.
  - Rows: 2,400 train / 800 validation (by episode). Validation MSE 0.0789 → 0.0253 after 96 epochs (early stop).
  - Weight change |ΔW| = 215. init sha f8d5e99a… (as frozen); trained 3150ffff….
  - Greedy choice on validation states: stay 75, +x 157, −x 111, +z 226, −z 231.
- **Evaluation:** 8 ABBA blocks, 80 episodes, from 09:01Z.
- **Stage D:** protocol and runner committed at 08:33Z, before any D data. It runs only on a C PASS.

## 2026-11-28 09:19Z: Stage C scored once: FAIL (still-share guard); primary strongly significant
- **40 valid pairs, frozen rule:**
  - Primary: mean paired damage trained − initial = **−2.84** (sd 4.32, approx. 95 % CI −4.18 to −1.50), sign-flip **p = 0.000045** ✔. 19 better, 1 worse, 20 tied.
  - Deaths 0 vs 0 ✔.
  - **Still share 0.403 vs 0.258 + 0.05 ✘**. **Verdict FAIL.**
- **Arms:**

  | | Trained | Initial |
  |---|---|---|
  | mean damage per 10 s | 1.89 | 4.73 |
  | zero-damage episodes | 33/40 | 19/40 |
  | distance moved per episode | 20.1 | 27.1 |
  | stay share | 0.29 | 0.001 |

- **By layout:** A −2.13 (9 better / 0 worse); B −3.56 (10 / 1). Base scenarios −3.32, rotated twins −2.37 (not memorising one direction).
- **Why the guard failed (diagnostic, not a re-score):**
  - 210 of the trained arm's 232 "stay" steps came with the zombie ≥ 6 blocks away, and took 1.5 damage in total. This is low-cost waiting at a distance, not hidden harm.
  - It also kept walking into pillars: 172 blocked moves, 168 of them with the blocked flag set, against 205 / 200 for the initial network. **It did not learn to use the blocked flags.**
  - 302 of its 322 still steps were in layout B.
- **Lead decision, evidence-logged at 09:20Z:** run Stage D as an **exploratory test after a C FAIL**, not as the confirmation its protocol foresaw.
  - C's verdict stays FAIL.
  - D keeps its own frozen fresh evaluation and the same rule, including the still guard.
  - Reason: C's primary shows real, significant damage reduction learned from all outcomes. The user's open question is whether Qwen itself can learn, and enough time remains.
  - The D result will be reported as exploratory.

## 2026-11-28 10:25Z: FINAL. Stage D (exploratory Qwen) scored once: FAIL; sky released
- **Collection:** Qwen a0 own collection, 120 episodes (09:21–09:51Z; one RCON timeout at 09:34Z resumed). Mean damage 14.69 per episode, worse than random (8.89).
- **Labels:** 593 outcome-relative rows (447 train / 146 held; 30 % explored), sha f83b6a71….
- **ONE adapter:** 09:52–10:02Z, under `write.lock` by sp2, released.
  - sha b0c10ebd…; norm 1.76; KL 0.0032.
  - Offline held-out balanced 0.196 → 0.187 (A1 ✘); stay recall 0.478 → 0.
- **Fresh evaluation:** 32 pairs (seed 707).
  - Candidate 5.76 vs a0 6.95 mean damage. Paired −1.19 (CI −4.34 to +1.96), p = 0.238 ✘. Deaths ✔, still ✔. **FAIL.**
  - The candidate chose +z on 100 % of decisions (a0: −x 81 %). It replaced one fixed habit with another, with no situation dependence.
- **Sky:** suspension released at 10:25:20Z (kept as `sky-suspend-released-*`); resumes at run 6.
- **Report:** `C:/Users/hrisch/Documents/mindbot-engineering-learning-result-20261128.md`.
