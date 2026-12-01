# SC protocol: S1 → S4 hazard-aware evasion, with retention (frozen before any SC model collection)

Design: `DESIGN.md`. Evidence and amendments: `RETROSPECTIVE.md`. Everything runs in the sandbox (`sandbox/sc`, MC 25572/25582, service :3018). Nothing live is touched.

## 1. Identities (verified by the runner before every stage)
| Item | Value |
|---|---|
| Parent | S1 `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` sha 3706c477…, and the served copy `sandbox/sc/code/logs/layers/patches/survival-sp4-S1.pt` (same sha) |
| Critic parent | C1 `sandbox/sp4/frozen/C1-critic-trained.json` sha 3150ffff… |
| Service | `sandbox/sc/code/agent/src/cortex/layer_service.py` sha 4eca88fc… (rot read-out), layer `gather`, view `survivala` |

- **Code:** the shas of `scenv.js`, `jobs_sc.js`, `run_sc.js`, `train_c3sc.py`, `train_s4.py`, `sclib.py`, `signal_sc.js` and `score_sc.js` are recorded in `sandbox/sc/PROTOCOL-SC-FROZEN.json`.
- The runner refuses to continue if any of them changes.

## 2. Data, splits and support
**Collection** (`jobs_sc.js collect`, seed 6161):
- 160 episodes on the training fire fields FA and FB (alternating), 4 jobs × 40.
- S1 samples its own rot distribution, with ε = 0.3 logged uniform exploration.
- Every step is logged: served patch, probabilities, exploration flag, observation, fire flags, server Fire ticks before and after the step, damage, and server-confirmed position.

**Splits.** C3's 25 % validation episodes (episode-level, seed 0) are the **dev** set.
- Dev episodes are used only for the signal gate and offline reports.
- They never enter S4's training rows.
- Held-out layouts FT, FU, QE and QF, and their seeds 7171 and 7575, are never touched before evaluation.
- The dev layout FC carries only the physical probe and the need check (`sandbox/sc/dev`), and is never trained on.

**Replay.**
- C3 replays all C1 rows (SP2 collect-1).
- S4 replays S1's own SP3 training states (q000–q089), with situations byte-identical to S1's interface. The batch share is 50/50, as in SP4 S2.

**Support.** S2's rule, unchanged: ≥ 20 rows in C3's data pool with the same blocked flags and a zombie offset within 0.1 (obs units).

## 3. Objective and credit (disclosed)
**C3:**
- C1 continued, with zero-initialised fire and burning inputs; it starts identical to C1 (asserted).
- MSE to the **real** 4-step damage that followed each executed step, on all steps (harmed and unharmed), with no labels.

**Signal gate**, run once on dev before any policy fit (`signal_sc.js`):
- Uses uniform-exploration moves only.
- VALID if there are ≥ 20 flagged and ≥ 20 free moves, and the episode-cluster bootstrap 95 % CI of the 4-step damage difference (flagged − free) has its lower bound above 0.
- **INVALID → STOP:** no S4, and the result is reported.

**S4 target:** π*(a|s) = softmax(−C3(s,a)/1.0) over all 5 acts. Cross-entropy, with the menu shuffled per example.
- This is internal critic-to-policy distillation (the SP3/SP4 path).
- C3's values for untaken acts are predictions, not observed counterfactuals.
- No external teacher, Claude labels or hand-chosen directions are used.

**S4 configuration:** LoRA continued from S1's exact weights; lr 2e-4, batch 8, 300 steps, seed 0, final step kept; ≤ 45 GPU minutes under `write.lock` (by survival-cumulative).

**Implementation validity only:** sha changed, finite probabilities, gradient on all steps, mean TV vs S1 on dev > 0.01. There is no cross-entropy gate. **Failure → STOP.**

## 4. Held-out evaluation (fresh; ABBA blocks of 8; S4 = `trained`, S1 = `init`; greedy; ε = 0)
- **New skill:** fresh fire fields FT and FU (seed 7171). 48 independent base scenarios, each with a 180° twin, giving 96 scenarios per arm.
- **Old skill / retention:** fresh hazard-free QE (open) and QF (pillars .22) (seed 7575), 48 clusters × 2. The situations are byte-identical to S1's original interface (`scenv.test.js`).
- **Provenance**, required on every eval step: Qwen probabilities present, served patch equals the arm's checkpoint, no critic costs, no control, no exploration, no forced act. Episode counts must match.
- **Scoring:** once (`score_sc.js`, which refuses a second score and fails loudly on zero matched files). Statistics as in SP5:
  - one-sided sign-flip on cluster means;
  - **LEARNED** = ≥ 39 clusters, mean S4 − S1 damage < 0, p < 0.05, deaths S4 ≤ S1, and still share ≤ S1 + 0.05;
  - **RETAINED** = ≥ 38 clusters, upper 95 % < δ 1.5, and deaths not worse;
  - **NOT RETAINED** = lower 95 % > 1.5.
  - Primary outcome: total real damage per 10-s episode. Fire contact, ignitions, moves into flagged directions and moves toward the zombie are descriptive only.
- **Power (declared):** using SP5's cluster SD of about 4.5–5, 48 clusters give an SE of about 0.7. The detectable mean difference is about 1.8 damage at 80 % (one-sided α .05). A smaller true effect may be missed, and a null result is then "not detected at this power".

## 5. Budget, stops and the single branch after scoring
**Budget:**
- Collection: about 1 gameplay-hour (cap 4).
- C3: CPU.
- S4: ≤ 45 GPU minutes (cap 60).
- Evaluation: 384 episodes, about 2 gameplay-hours (cap 4).

**Stops:**
- any provenance, identity or frozen-code failure;
- 3 runner errors;
- signal INVALID;
- validity failure;
- a duplicate runner (pid lock).

There is no automatic redo, no variant, no second candidate and no rescoring.

**After scoring:**
- **PASS (a)+(b):** one bounded full-creature step (§ DESIGN 4(c)) under its own protocol, written before it is run. If it is not practical within budget, it is reported as NOT TESTED.
- **FAIL or INCONCLUSIVE:** stop. Report the diagnosis and one next decision.

S1, S2, S3, C1, C2 and every earlier verdict stay unchanged.

## 6. Dev records made before this freeze (not held out)
- **Ordinary-fire probe** (`sandbox/sc/probe-fire-v0`): flags were truthful but the cost was weak (0.6 HP), which led to the switch to soul fire.
- **Soul-fire probe** (`sandbox/sc/probe`).
- **S1 need check** (`sandbox/sc/dev/need-check.json`, rule in `dev_need.js`): the route continues only if S1 walks into flagged directions on ≥ 15 % of its moves and averages ≥ 1 fire-contact step per episode.
- **Fixtures:** `scenv.test.js` 6/6, `test_sclib.py` 400/400, `sc_pipeline.test.js` 13/13. The C3 and S4 builders were preflighted on v0 probe data, in scratch only. That preflight found and fixed the over-strict support rule.
