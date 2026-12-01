# Survival AWR (SA): design

## What was read
- **Paper.** Peng, Kumar, Zhang and Levine 2019, arXiv:1910.00177 **v3** (HTML full text). Sections read:
  - §3.1: derivation, Eqs. 3–10. The target is π\*(a|s) ∝ μ(a|s)·exp(A/β), projected by weighted maximum likelihood.
  - §3.2 and App. B: off-policy replay over a mixture of past policies, Eqs. 40–57, with a single mean V fitted to the buffer's returns.
  - §3.3 and App. C: TD(λ) returns with λ = 0.95; β = 0.05; w_max = 20; 200 value and 1,000 policy steps per iteration; a 50k FIFO buffer; batch 256.
  - §5: Gym and LunarLander results; ablations showing that replay and the baseline are "the most crucial"; motion imitation; static datasets.
  - App. D: learning curves.
  - The paper has no β sweep and no w_max ablation.
- **Prior records:**
  - the SC, SCO and loop-rethink results;
  - SP3, SP4, SP4E and SP5 (memory and verdict files);
  - `train_s4.py`, `train_s3.py`, `adapter_learn.py`, `sp3lib.py` and `sclib.py`.

## Objective as designed (AWR-inspired; deviations listed)
| Element | This design | Paper |
|---|---|---|
| Value | State-only V(s): an MLP over the 13 S1/SC observation inputs plus a truncation clock. 5-fold **cross-fitted** over train episodes (amendment A1) | One V, fitted on the buffer |
| Return | TD(λ = 0.95), γ = 0.8, bootstrapped from the previous V, 3 rounds. The 20-step time limit is truncation (the last step is censored and only bootstraps). Death is terminal | TD(λ = 0.95), γ not stated |
| Reward | −(server-confirmed HP lost in the step). Nothing else: no stillness bonus, no hand-written fire penalty | Task reward |
| Weight | w = min(exp(A/β), 20); β = SD of the train advantages (declared scale rule, because HP returns are not on the paper's scale) | β = 0.05, w_max = 20 |
| Behaviour | μ = 0.7·S1 rot sample + 0.3 logged uniform exploration. Every executed act and its μ-probability are logged | Mixture of past policies |
| Importance ratio | ρ = π_S1(a\|s)/μ(a\|s), bounded to [0, 1.43], so the target is π\* ∝ π_S1·exp(A/β). This keeps the trust region around the **parent**, not around the exploration-mixed behaviour | None (target relative to μ) |
| Policy step | **Planned, never run:** weighted log-likelihood of the **executed** act only, through S1's rotation read-out, on S1's LoRA | Weighted MLE, an MLP policy |
| Iterations | One (offline; there are no new samples between fits) | Many |
| Old replay | **Planned:** S1's own SP3 training states with S1's own rot distribution as the target (a parent-anchor, KL-style). AWR-weighting the a0-era old data would pull S1 back toward a0, because the target is anchored to the behaviour policy | All buffer data, weighted |

The final result was named **AWR-inspired, single-iteration, offline**.

## What actually changes vs earlier losses
| Run | Policy loss | Target source | Shift on new-skill states |
|---|---|---|---|
| SP3/SP4 S2, SC S4 (`train_s4.py`) | CE to softmax(−critic/1) over **all 5 acts** | A learned critic's **predictions** for unexecuted acts | SC: 0.368 vs S1 0.392 flagged, i.e. **−0.03** |
| SP5 S3 (`train_s3.py`) | CE to a **one-hot** critic argmin | Critic predictions | Agreement 0.635 → 0.648 |
| Gather lr1 / `adapter_learn.py` | −log P(right act) or (r − b)-weighted likelihood with **one constant** b | Observed outcome; a constant baseline made every dig negative | — |
| **SA (this run)** | exp(A/β)-weighted likelihood of the **executed act only** | **Observed** discounted damage return minus a **state** V | Train **−0.088**, dev −0.094 (gate A1) |

AWR does move the target about three times further than the critic soft target did, and it uses only observed outcomes. It still asks for less than the declared 0.10.

## Skill choice (evidence, CPU, S1's own logged experience)
- **Obstacles: rejected.**
  - Data: S1's sp4 collect2 and S2's sp5 collect.
  - On uniform-exploration moves, a blocked move costs the same 4-step damage as a free one overall.
  - With the zombie more than 3 blocks away, a blocked move costs **less**: H4 −0.39 [−0.75, −0.02], H8 −1.16 [−1.99, −0.32].
  - So a damage-grounded return would reward walking into walls (a disguised pause).
- **Fire: chosen,** conditional on the gate.
  - It is the only hazard with a validated causal damage signal (SC signal gate VALID; horizon probe).
  - 160 episodes of S1's own experience exist, with full behaviour probabilities.
