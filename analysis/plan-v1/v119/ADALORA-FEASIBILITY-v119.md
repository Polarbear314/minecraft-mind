# ADALORA-FEASIBILITY-v119: AdaLoRA on our adapter stack (feasibility, eligibility, status)

Written 2026-11-27 ~02:20Z. Authorization: `C:/Users/hrisch/Documents/mindbot-adalora-feasibility-and-conditional-ablation-20261126.md`.
This is ONE bounded extra hypothesis, not an architecture restart. No live change and no GPU use. The Gather hold,
Survival a0 and its pause, v1.15, the Make report and the sky stage are untouched.

## Status, kept separate
| | State |
|---|---|
| **Implementation (CPU prototype)** | READY. `agent/src/cortex/adalora.py`; `test_adalora.py` passes 23/23 on CPU, on fixtures only. |
| **Trainer integration** | NOT DONE. `adapter_learn.py` is unchanged; the change list is below. Untested on the 4-bit GPU stack. |
| **Matched offline comparison** | **BLOCKED.** No role meets the prerequisites (`adalora-eligibility.json`). No GPU minutes used. |
| **Training started** | None. |
| **Evaluated gain** | None. Nothing here is evidence of learning in the game. |

## What was read
- **The paper:** arXiv:2303.10512**v2** (ICLR 2023), from the local PDF, extracted to text.
  - Read in full: abstract; §2 background; §3 method (3.1 SVD adaptation, 3.2 importance and Algorithm 1, 3.3 budget
    scheduler); the §4 implementation details and baselines; §4.4 analysis (budget levels, pruned-LoRA comparison,
    importance variants, component ablation, Figure 3 rank distribution); §5 conclusion; Appendices A–H (schedule eq. 12,
    budget configs, hyper-parameters Tables 8/10/13, LoRA ablation, orthogonal regularization, training cost).
  - Skimmed: the §1 introduction and the §4.1–4.3 result tables. These are only the paper's own benchmark numbers;
    nothing is borrowed from them.
- **Reference code, fetched 2026-11-27:**
  - `QingruZhang/AdaLoRA` `loralib/loralib/adalora.py`, read in full: `SVDLinear`, `RankAllocator`, `compute_orth_regu`.
  - HF PEFT `tuners/adalora/{config,layer,model}.py`, skimmed: defaults and the schedule checks.
  - PEFT is not installed in `agent/.venv-laya`, and our stack is custom forward hooks on a 4-bit base. So the reference
    algorithm was ported onto our hooks instead of adding a second framework.
- **Reference details that differ from the paper's text** (we follow the code, and disclose it):
  - The orthogonality term is the un-squared Frobenius norm, averaged over matrices.
  - Scaling is alpha / initial rank, kept fixed.
  - Initialisation is E = 0 with P, Q ~ N(0, 0.02²). So at step 1 only E has a gradient (tested).
  - Importance is not updated in the final phase, which masks every step with frozen scores.
  - Masked triplets keep P and Q and can regrow between masks.

## Current allocation (confirmed from source and a real file)
- **Source:** `cortex/adapter.py`.
  - Rank 16, alpha 32, on q/k/v/o and gate/up/down in the last 8 blocks (20–27) of Qwen3-1.7B. The base is frozen and 4-bit.
  - That is 56 matrices and **4,980,736** parameters, matching `gather-a5.pt`.
- **Equal rank is not equal parameters.** Per matrix:
  - q/o: 65,536;
  - k/v: 49,152;
  - gate/up/down: 131,072.
  - MLP projections hold 63 % of the parameters.
  - Equal rank is not equal update size either.
- **No ablation has shown that uniform rank caused any of our failures.**
  - a3 trapped the body because of what its labels rewarded.
  - a101's held set was 19 repeated "nothing" moments.
  - Neither is an allocation problem.

## Proposed allocation (if a comparison ever becomes eligible)
- Start from rank r0 = 24 per matrix: 7,472,448 parameters allocated, 1.5× the final budget. **Peak memory exceeds the final active rank** (disclosed).
  - On top of the parameters come Adam's 2 states and the allocator's 2 importance averages: about 150 MB in fp32, small next to the 4-bit base.
- **Budget unit "params"** (disclosed adaptation):
  - Triplets are kept in score order while their cost (in + out + 1) fits the fixed-rank-16 LoRA's 4,980,736 parameters.
  - So the final active parameters are matched, with residual < 1 triplet (at most 8,193).
  - The paper's "rank" unit would leave FFN-heavy allocations with more parameters than LoRA. Matched parameters are still **not compute-matched**: the paper reports +11–16 % time, and ours is unmeasured.
- **Schedule for our 300 steps:**
  - warmup ti = 30, allocation 31–180 with a mask every 10 steps, fixed budget tf = 120 (steps 181–300);
  - beta1 = beta2 = 0.85, gamma = 0.1;
  - these are about the paper's proportions. A warmup that consumes the whole run is refused (tested).

## Loss-importance is not skill retention
- AdaLoRA's importance is |w · ∂L/∂w|, smoothed, for the **training loss it is given**.
  - It moves budget to the directions that loss depends on now.
  - It says nothing about usefulness in play, and has no term that protects earlier skills.
- **With our labels:**
  - Survival's labels have twice rewarded the wrong thing, so importance would concentrate capacity on that wrong signal.
  - Gather's labels are dominated by "nothing" and duplicates, so importance would follow the majority class.
- **What would actually show retention:** an across-update test. After a later UPDATED adapter of the same role,
  re-score the earlier skill's held days. Reloading identical weights after another role changes shows persistence,
  not resistance to forgetting.
- Allocation, gradient updates, task-data balance, objective validity and retention stay separate questions.

## Tests actually run (CPU, `agent/.venv-laya`, GPU hidden): 23/23 PASS
Tiny random Qwen3 fixtures only. These are algebra and unit tests, not Minecraft experience.
- **Base equivalence:** a fresh adapter (E = 0) leaves the output exactly unchanged.
- **Shapes:** one triplet per projection; shapes differ by projection.
- **Gradients:**
  - at init only E has a gradient;
  - autograd matches finite differences for Q, E and P (float64 fixture with Qwen3 projection shapes; Qwen3 itself
    runs softmax and RMSNorm in float32, which makes float64 finite differences meaningless);
  - the regularizer's gradient matches finite differences;
  - the regularizer is 0 for orthonormal P and Q.
- **Schedule:** matches eq. 12 exactly; it is monotone; masks fall at steps 40–180 every 10; a schedule with no allocation phase is refused.
- **Importance:** the EMA and uncertainty, and the triplet score (eq. 7–11), match hand-computed values.
- **Budget:**
  - rank budget exact (40 of 40);
  - with known injected gradients, the hot matrix keeps full rank and the allocation is non-uniform (ranks 1–6);
  - allocated vs active accounting;
  - the params budget lands at or below the LoRA count with residual < 1 triplet.
- **A 60-step run:** it contains warmup (6), allocation (30) and fixed (24) phases; the pattern is identical at every final-phase step; it ends at the target; the fixture loss falls from 1.12 to 0.66.
- **Inference and files:**
  - frozen-mask inference: values written into masked E change nothing;
  - save/load reproduces the output and the pattern;
  - export to the existing LoRA format loads in the unchanged `cortex/adapter.py`;
  - per-role gating: the survival view leaves the gather adapter inert, and the gather view lets the exported AdaLoRA adapter act;
  - restart: stopping at step 17 and resuming from saved adapter, optimizer and allocator state equals the uninterrupted run.
- **Real shapes:** the live base config (meta device, no weights) gives 4,980,736 LoRA r16 parameters.

## Compatible / incompatible / untested on our stack
- **Compatible (tested on CPU):**
  - the forward-hook application (same as `adapter.py`);
  - per-role files;
  - the service's gating, through `export_lora()` (pruned rows padded with zeros; no service change);
  - the frozen 4-bit base, since importance is computed only over adapter tensors.
- **Untested:**
  - the 4-bit CUDA forward/backward with the SVD hook;
  - real memory and wall time;
  - bitsandbytes dtype paths.
  - These need one GPU smoke run, which was not spent because the comparison is blocked.
- **Trainer changes needed** (opt-in, default unchanged), not made:
  1. `--adapter-kind adalora` builds `SVDAdapter` and a `RankAllocator` (params unit, target = LoRA count).
  2. Add `orth_reg` once per step.
  3. Call `update_and_mask(step)` after `opt.step()`, before the next `zero_grad`.
  4. Snapshot and restore tuples generically.
  5. **The same model selection in both arms:** best validation only among evaluations in the fixed-budget phase (steps 200/250/300). An earlier AdaLoRA checkpoint would be at a different budget.
  6. `freeze()` + `export_lora()`.
  7. A `--no-promote` flag and an isolated `--out`. Today the trainer itself writes `<layer>-adapter-current.json` when gates pass, so isolation must be explicit.
  8. Report accounting, peak memory and wall time.

## Eligibility (exact counts in `adalora-eligibility.json`): BLOCKED
| Role | First unmet prerequisite |
|---|---|
| **Survival** | Valid own-outcome labels: its outcome-credit signal is what v1.15 measures, and v1.15 is not scored (7 of 30 lives). Its rows also overlap reserved outcomes. |
| **Gather** | Held restraint support: 452 unique rows from **1** encounter (need 3). Gathering is met: 41 rows from 4 encounters. |
| **Make** | Data: 13 rows in total (need 30 + 30). |

**Gather is also structurally blocked on retention.** Its parent is the empty adapter, so retention is "not tested"
and cannot become testable until a learned Gather parent with held days exists, which the hold rules out. No fresh
hazard set has been frozen either. The consumed a101 confirmation cut is not reused.

## Next trigger
- No automatic recheck. The comparison may be reconsidered only when a role can meet every prerequisite:
  - Make reaches 30 training + 30 held rows; or
  - a recorded lead decision about Survival after the v1.15 verdict, under GO-NO-GO-v118.
- Even then, it is one single-seed exploratory pair (≤ 60 GPU min, under `write.lock`, outputs isolated, no promotion).
  A passed offline result would not be a retained gameplay benefit.

## Verdict on the system-rethink follow-up (2026-11-27 ~02:35Z)
**NOT endorsed as the basis for a redesign; no integrated AdaLoRA design is proposed.**
- The measured failures are label validity, opportunity, held-data support and untestable retention. None of them is
  rank allocation.
- Importance follows our questionable loss.
- AdaLoRA has no retention term.
- Full text: `C:/Users/hrisch/Documents/mindbot-adalora-claude-verdict.md`.
- The verdict would change only after a validated signal plus a gated fixed-LoRA candidate that shows a capacity-type limit.
