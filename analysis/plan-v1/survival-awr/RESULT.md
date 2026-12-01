# MindBot — Survival AWR: RESULT (2026-12-01 15:31Z → about 15:55Z)

**Session:** "MindBot — Survival AWR 2026-12-01" (sole owner).
- Worktree `.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`. Not merged, not pushed.
- Records: `analysis/plan-v1/survival-awr/`. Data: `sandbox/sa/`.

## Headline
- **New skill learned: NOT TESTED. No candidate was trained.** The predeclared pre-fit support gate failed twice: the original run and one declared amendment. Under the rules committed beforehand, the line STOPPED.
- **Old-skill retention:** not tested (no candidate exists).
- **Arena, full creature, > 70 % model control:** none run. Control was not measured and remains a separate open mission gate.
- **Safety:** nothing live touched; no gameplay; no GPU.
- **Lineage:**
  - Parent S1 is unchanged: `sandbox/sp4/frozen/S1-survival-sp3-a1.pt`, sha 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c.
  - There is no candidate sha.
  - S4 d7d3be47… and C3 2006f1a5… are preserved.
- **Data exercised:**
  - S1's own fire-field experience `sandbox/sc/collect/collect-all.jsonl`, sha 03a0ecd6…: 160 episodes, 3,086 steps, split 120 train / 40 dev.
  - The obstacle data `sandbox/sp4/collect2` (ae5c890f…) and `sandbox/sp5/collect` (1d7cdb8d…) were used for skill choice only.

## What the blocker is (exercised, discriminating)
**Objective (AWR-inspired, single offline iteration):**
- State-only V(s), 5-fold cross-fitted.
- TD(λ = 0.95), γ = 0.8 returns of −(server-confirmed HP lost). Truncation is censored; death is terminal.
- w = min(exp(A/β), 20), with β = SD of the train advantages (1.86).
- Importance ratio π_S1/μ, so the target is π_S1·exp(A/β).
- Only executed acts would be regressed.
- Provenance is clean: every step was served by S1, and the logged behaviour prob equals 0.7·S1 + 0.3 uniform on all 3,086 steps.

**Result:** on the 1,502 train states where some moves are fire-flagged and some are free, the AWR target lowers the flagged-move mass only from 0.291 to 0.203. That is a shift of **−0.088** (dev −0.094), and the gate required ≤ −0.10.

On dev uniform-exploration moves, the advantage of a flagged move minus a free move is **−0.53 HP, CI [−1.08, +0.07]**. That is not separable once V is honestly cross-fitted.

**Why:** the per-move fire consequence (about 1–1.5 HP over 4 steps) is small next to zombie-driven return noise. A target this close to S1 predicts about 1–1.6 HP per episode of benefit (descriptive arithmetic), below the roughly 2.8 HP that a 48-cluster gameplay test can detect.

AWR does move the target about three times further than SC's critic soft targets did (−0.03). The limit is in the scenario's consequence-to-noise ratio, not in AWR or LoRA.

**Skill choice: obstacles were rejected first, on evidence.** In S1's own randomized moves, walking into a block costs **less** damage when the zombie is far: H8 −1.16 [−1.99, −0.32]. A damage return would therefore reward walking into walls.

## Disclosed deviation
Run 1 failed:
- G2: dev R² −0.37, from in-sample overfitting of V;
- G4: −0.078.

It is preserved as `sandbox/sa/feasibility-run1-FAILED.json`. One amendment (cross-fitted, smaller V; gates unchanged) was committed before re-running (d47ccaf). It was declared in advance as the last one.

## Compute
- About 25 min of CPU audit and engineering, plus 2 gate runs of about 10 s each.
- 0 GPU minutes. 0 gameplay minutes.
- Fixtures 9/9 (censoring, bootstrap, death, discount, clipping, attribution, cross-fit isolation, split).

## State
- No process, lock or port is held.
- The stale scheduled tasks (Deep Dream, SP1, SP2, SP2D, v117) have no next run and are deferred, not touched.
- The Gather refit is deferred. Live pointers are Survival a0, Gather v5+a0, Make a0 (unchanged); live is down and was not revived.

## ONE next mission-level decision (user)
Choose one:
- **(a)** Stop the arena second-Survival-skill line, with S1 as the Survival result, and turn to the creature-level blocker: native 3-D interface and > 70 % authority.
- **(b)** Authorise one new scenario chosen for a dominant act-consequence, screened first with this same CPU target-shift gate (`feasibility_a1.py`) on a small S1 collection before any GPU or evaluation spend. Examples:
  - escaping a dig-down pit;
  - water or drowning;
  - fall edges, which are known live traps.

END_SURVIVAL_AWR_RESULT
