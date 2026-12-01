# Branch rules after the CD score (written 05:55Z, while the diagnostic runs; no CD outcome has been seen)

During the run, only the runner's progress lines were seen. Block 1 printed one job mean per arm in the progress state, and I saw it before writing this file: 8 episodes each, S1 8.75 vs c3 11.88. Those values are one block of 12, are not scored, and do not enter any rule here. There is no interim stopping.

## A. TRANSFER-GO (USEFUL and mean ≤ −2.0 HP) → ONE candidate S5, pre-specified now
**Evidence for the mechanism:**
- **S4:** the soft target asked for about a 0.03 shift on fire states, and S4 spent its update on hazard-free states (narrowing toward +z).
- **SP5:** one-hot targets on all states moved argmax agreement only from 0.635 to 0.648.
- Both failures dilute the gradient over states where the target already equals the parent.

**S5 = S1 continued (exact bytes), with:**
- **Targets.** One-hot C3 argmin, only on SC training states (FA/FB, non-dev) where C3's argmin differs from S1's own argmax and C3's predicted margin, cost(S1 argmax) − cost(C3 argmin), is ≥ 0.5 HP. These are the decision-changing states.
- **Anchor.** 50/50 replay of S1's own SP3 training states. Their targets are **S1's own current probabilities** (self-distillation), to hold the old skill, instead of critic targets.
- **Training.** Same LoRA, lr 2e-4, batch 8, seed 0, 300 steps, under `write.lock`, ≤ 45 GPU-min.

**Pre-fit gates (offline, development only):**
- ≥ 200 decision-changing training states;
- on those states, the target's argmax-into-fire share must be at least 0.10 below S1's.
- If either fails, STOP, no fit.

**Post-fit implementation validity (development only):**
- sha changed and probabilities finite;
- dev argmax agreement with C3 on decision-changing dev states rises by ≥ 0.10;
- on SP3 old-val states, argmax agreement S5 vs S1 is ≥ 0.80.
- If any fails, STOP with no evaluation, reported as NOT LEARNED (fit did not transfer).

**Fresh evaluation:** the SC frozen design and statistics, unchanged:
- new fire fields FV, FW and fresh hazard-free QG (open), QH (pillars .22), at new centres with new seeds;
- 48 clusters each, twins, ABBA blocks;
- S5 vs S1;
- LEARNED / RETAINED as in SC, δ 1.5.

That evaluation protocol is frozen in its own file before the fit.

## B. USEFUL with mean > −2.0, NOT USEFUL, or INCONCLUSIVE → no transfer of C3
Per the brief, the C3 transfer branch stops. The alternatives were examined before the outcome:
1. **A longer critic horizon** is refuted by the offline probe: the flagged-move penalty does not grow beyond H = 4.
2. **A different learned teacher** needs a demonstrably better learned policy. No other candidate exists: C3 is the only critic with fire inputs, and C1/C2 never saw fire.
3. **Direct own-outcome policy improvement without a critic** (advantage-weighted on S1's taken actions, observed outcomes) is not supported:
   - the per-move fire effect is about +1–1.5 HP against an episode-damage SD of about 5;
   - the closest precedent (loop-rethink lr1, outcome-weighted update) failed through baseline defects;
   - its signal-to-noise does not support a single 300-step fit with a ≥ 1.8 HP detectable effect.
4. **Sharper or focused distillation of a critic that is not better than S1** cannot produce a better student by construction.

**→ STOP** with the discriminating diagnostic result. No GPU fit and no further gameplay. Then write the final report.

If the result is **USEFUL with a mean between −2.0 and 0**:
- report that the critic holds a modest but real advantage;
- name the larger held-out design that a transfer test would need (about 80+ clusters for a 1.4 HP effect at 80 % power) as the next user decision;
- do not run it tonight. It is outside the frozen single-candidate design and the evaluation budget.
