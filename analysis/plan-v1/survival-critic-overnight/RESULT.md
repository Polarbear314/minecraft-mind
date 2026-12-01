# Survival critic overnight: RESULT (2026-12-01, 05:26Z → about 07:05Z)

## Headline
- **No new Survival skill was demonstrated or retained tonight, and no model was trained.**
- The discriminating diagnostic ran to completion:
  - The learned critic C3, acting directly, did **not** hold a policy that is usefully better than S1 on fire/zombie situations.
  - Its 1.1 HP lower damage was not significant, and it came with standing still.
  - It walked into fire as often as S1.
- Under rules registered before the outcome, the C3-transfer branch stopped. No alternative route was supported, so no fit and no further gameplay were run.
- **Full creature and > 70 % model control: NOT TESTED.** Nothing ran in the creature.
- **Live:** nothing live was touched, restarted or deployed.

## Stage A: C3-direct vs S1 (frozen 05:48:03Z, commit 3fb208b; scored once 06:51:38Z)
**Design:**
- Sandbox `sandbox/sco` (a copy of `sandbox/sc`), dev layout FC, fresh starts (seed 8181).
- 48 independent clusters (base + 180° twin), 96 scenarios per arm.
- 12 ABBA blocks, 192 episodes, 0 errors, provenance clean on all 3,840 steps.
- **c3 arm:** the action is C3's own argmin of predicted 4-step damage, with no veto, rule, exploration or forcing.
  - S1 was queried at the same moment, so latency was matched, and its choice was logged as a shadow only.
  - Ties: 0.
- **S1 arm:** S1's greedy rot argmax.
- Both arms used the same served S1 bytes, body, arranged resets, cadence and exposure.

| | C3 direct | S1 |
|---|---|---|
| Mean damage / 10-s episode | **9.00** | **10.10** |
| Deaths | 0 | 0 |
| Still share (steps moved < 0.2) | 0.081 | 0.000 |
| Stays chosen | 347 / 1,920 steps (18 %) | 0 |
| Moves into fire-flagged directions | 288 of 1,573 moves (18.3 %) | 295 of 1,920 (15.4 %) |
| Into-flagged share, states with both flagged and free options (post-hoc) | 0.148 | 0.136 |
| Fire-contact steps / ignited steps | 446 / 300 | 555 / 415 |
| Moves toward the zombie | 34 | 6 |
| Agreement with S1's choice | 0.44 | — |

**Paired difference C3 − S1:**
- −1.10 HP per episode; cluster bootstrap 95 % CI **[−3.27, +1.15]**; one-sided sign-flip p = **0.17**.
- 26 clusters better, 21 worse, 1 tied (SD 7.9).

**Frozen verdict: NOT USEFUL.**
- The difference is not significant.
- The still guard failed (0.081 > 0 + 0.05). The point gain comes with inactivity.
- TRANSFER-GO = false.
- Verdict file `sandbox/sco/verdict-cd.json`, sha a67a57c56a35916985edeb2a07bcff12818e4a0f6bb3aca9c9261e5b6591aed9 (copy in this directory).

### What it establishes
On fresh FC starts in this arena, the critic's own decisions are **not a fire-avoiding policy**:
- it chooses flagged directions as often as S1;
- its small, non-significant damage edge comes from pausing and fewer burn steps, not from routing around fire;
- it also walks toward the zombie more often.

So the S4 failure was **not only** a critic-to-policy transmission problem. C3 itself did not encode a better fire policy. A stronger or sharper distillation of C3, such as the SP5-style one-hot targets, therefore has no demonstrated better policy to transmit.

This matches the pre-play facts recorded before any outcome:
- C3's fire inputs act mostly as a general "danger here" feature;
- the matched-act excess was only +0.69 HP;
- the prognosis was no large advantage.

### What it does not establish
- It does **not** show that C3 knows nothing. It learned that flagged moves cost more on average (4.70 vs 3.03 HP on dev), but not enough to change its argmin.
- It does **not** show that the fire skill is impossible for Qwen.
- It does **not** cover anything beyond the FC soul-fire arena, one critic and the 4-step horizon.
- The CI does not exclude a C3 benefit of up to about 3 HP. The verdict rests on the inactivity guard plus non-significance, not on a proven null.

## Branch taken (rules committed 05:55Z, before the score; commit 37ccd09, disclosure 58cb34f)
**Rule B: STOP.** No GPU fit, no S5, no held-out evaluation. The alternatives were examined before the outcome:
1. **Longer critic horizon: refuted by data.** On randomised moves, the flagged − free damage gap does not grow beyond 4 steps:
   - train: +1.53 → +1.36 → +1.10 → +0.38 at H = 4 / 8 / 12 / 16;
   - dev: similar.
   - Source: `horizon-probe.json`.
2. **Another learned teacher:** none exists with fire inputs.
3. **Critic-free outcome-weighted update:** the per-move fire effect is about 1–1.5 HP against an episode SD of 5–8, and the precedent (loop-rethink lr1) failed. This is not supported for one fit with a 1.8 HP detectable effect.
4. **Sharper distillation of a critic that is not better than S1:** cannot help by construction.

**Additional fact from the run:**
- S1 already avoids most fire zero-shot: it went into a flagged direction on only 13.6 % of states where a free option existed, while about 35 % of options are flagged.
- So the measurable headroom for a "fire skill" in this arena is smaller than the SC design assumed. That is a reason to stop, not to retune.

## Integrity
**Identities, verified by bytes before every job:**
- S1 3706c477… (frozen file = served copy in `sandbox/sco`);
- C3 2006f1a5…;
- service 4eca88fc…;
- `cdenv.js` 8993d61e…, generated from SC `scenv.js` ea8c5e86…, with only three additive edits (diff reviewed).

**Fixtures (17/17):**
- JS = Python = torch C3 costs, < 1e-4 on 300 dev states;
- provenance accept/reject cases;
- scorer verdicts on synthetic data;
- equivalence with the SC statistic;
- the zero-match guard;
- job structure.

**Smoke:** on training layout FA (not scored), before the freeze.

**Data:**
- `DATA-MANIFEST-CD.json` lists the sha and size of all 56 data files. The runner's output shas match; there are no zero-byte files.
- Data lives in `sandbox/sco` (diag, jobs-cd read-only, logs, state, fixtures, smoke, dev).

**Incidents:**
- My first smoke script hung, from a temporal-dead-zone bug. It was killed and fixed, and no data existed.
- `make_cdenv.py` needed a CRLF normalisation. Both happened before the freeze.

**Preserved:**
- S1, S4 (d7d3be47…), C1, C2, C3, S2, S3;
- every SC/SP verdict;
- `sandbox/sc`, which was copied, never written.

**Live and processes:**
- Live is untouched: the `survivala-current.json` live pointer is still a0. No restart, deploy, promotion or hold change, no Codex, no external teacher.
- No process, lock or port is left over. The GPU was used only by the S1 inference service during play, which is one owner.

**Elapsed:**
- about 22 min of takeover and engineering;
- about 63 min of diagnostic play (05:48–06:51Z);
- 0 GPU training minutes.

## Next decision (user)
The fire-hazard second-skill line has now failed at the teacher itself. Choose one:
- **(a)** Stop the second-Survival-skill line in this arena, with S1 as the Survival result, and return to the creature-integration blocker (native 3-D interface / > 70 % authority).
- **(b)** Choose a different second skill with larger, more action-specific consequences. Run the critic-direct check as a cheap pre-gate **before** any collection-to-fit spend, adding the check used here: does the critic's argmin beat the parent?
