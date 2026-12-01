# SDC design (written 2026-12-01 ~16:35Z, before any SDC model data)

## 1. One bounded sandbox dream cycle
1. **Experience:** S1 acts on lava training fields LA and LB.
2. **Replay and returns:** returns are computed, then the pre-fit support gate runs.
3. **One fit:** candidate D1 is trained from S1's exact bytes.
4. **Immutable candidate:** its sha is recorded and the served copy is verified.
5. **Fresh paired gameplay** of D1 against S1:
   - new skill on unseen lava fields LT/LU;
   - old skill on unseen hazard-free fields QG (open) and QH (pillars).
6. **One score.**
7. **Sandbox KEEP or REJECT.**

The orchestrator is `run_sdc.js`. It is a single owner (a pid lock), resumable (`state.json`), and appends an event log (`events.jsonl`). It refuses to run if any frozen code or input sha has changed, and it never writes a live pointer.

## 2. Roles and authority
- **Roles:** only the Survival view (`survivala`) is trained. Gather v5+a0 and Make a0 are not trained, and their files in the sandbox code copy are unchanged.
- **Arena control is not creature authority.** Every arena decision is the served model's argmax (in evaluation) or a sample from its rot distribution (in collection), plus 30 % logged uniform exploration during collection only. Arena control is reported as arena control.
- **Whole-creature integration is not run in this cycle.** Its prerequisite, a validated native 3-D interface and motor fidelity, failed earlier (learned-avoidance-integration gate A: 89 % of S1's steps were unexecutable in 3-D terrain). Unless this cycle KEEPs *and* that fidelity is validated, the > 70 % whole-creature authority goal is reported as NOT TESTED.

## 3. Environment (`make_sdcenv.py` → `sdcenv.js`; fixtures in `sdcenv.test.js`, 8/8)
- The frozen SC environment with additive edits.
- **Lava pits:** 1×1 lava sources at Y−1, density 0.08, inside a 61×61 field.
- **Layouts** (seeds disjoint; centres at least 61 blocks from every earlier layout):
  - LA, LB: training;
  - LC: development;
  - LT, LU: held-out new-skill test;
  - QG (open), QH (pillars 0.22, seed 85): fresh retention test.
- **Observation superset.** The situation text adds these sentences only when true, so hazard-free text is byte-identical to S1's interface (verified on 960 logged SP5 steps):
  - "Lava is in my path within 2 blocks to the …";
  - "I am in lava.";
  - "I am on fire.".
- **Assistance (identical in every arm, disclosed):**
  - teleport to the start, heal and saturation at each reset;
  - a burning body is first dipped in a far water cell until the server reports Fire ≤ 0;
  - after a death, the episode waits for the respawn;
  - one zombie at a set bearing and distance;
  - the start and zombie cells are made solid for the episode.
- **No help during an episode:** no rescues, detours, flee rules or forced acts.

## 4. Development stages (DEV layout LC only; never trained on or scored)
- **Physical probe** (`jobs_sdc.js probe`):
  - forced acts, 5 × 4 starts;
  - 16 uniform-random episodes with no model.
  - It is an engineering check that flagged moves really reach lava and cost health, and that bodies leave pits. Its acts are not policy decisions.
- **Need check** (`dev_need.js`, rule fixed here): S1 greedy, 16 LC episodes. **NEEDED** if any of:
  - (a) at least 10 % of S1's moves in lava-decision states go into a flagged direction;
  - (b) lava contact on at least 5 % of steps;
  - (c) at least 2 of 16 deaths.
  
  If not NEEDED: STOP this target before any collection.

## 5. Experience and replay
- **Collection:** 160 episodes (LA/LB alternating), 4 jobs of 40.
  - S1 samples its rot read-out; 30 % uniform exploration is logged with `explored` and the behaviour prob.
  - The provenance check runs on every step.
- **Reward:** r_t = −(HP lost in the step, measured from the bot's health events) − 20 × died_t.
- **Returns:** γ 0.8, TD(λ 0.95), 3 V rounds. Truncation at step 20 is censored (never a regression row); death is terminal.
- **Baseline:** state value V(obs2 + steps remaining). It is 5-fold cross-fitted over TRAIN episodes; DEV uses the mean of the fold models.
- **Split:** episode index % 4 == 3 gives DEV (40 episodes); the other 120 are TRAIN.
- **Pre-fit gate:** G1–G5 of SA amendment A1, every threshold unchanged (see `gate_sdc.py`). If not GO: STOP, no fit, no amendment.

## 6. The one fit (`train_sdc.py`)
- D1 = S1's LoRA continued, with the same recipe as SC/S4: lr 2e-4, batch 8, 300 steps, seed 0, clip 1, final step kept, 45-min cap.
- **Each batch:**
  - 4 NEW rows: TRAIN rows drawn ∝ ρ·w, with loss −log π(a_executed|s);
  - 4 OLD rows: S1's own SP3 states, with cross-entropy to S1's own pre-fit rot probabilities.
- **Validity** (implementation, not skill): sha changed; finite; gradient on all 300 steps; mean TV against S1 on DEV new rows > 0.01.

## 7. Test and decision (`score_sdc.js`, the SC rule unchanged except for layouts)
**Units and design**
- 48 independent base clusters per test; each base plus its 180° twin is one cluster.
- ABBA blocks; D1 and S1 run on identical scenarios.
- Argmax only; provenance is checked on every step.

**Primary outcome:** HP lost per 10-s episode.

**New skill: LEARNED** requires all of:
- at least 39 clusters;
- mean D1 − S1 < 0, with one-sided sign-flip p < 0.05;
- deaths D1 ≤ S1;
- still share D1 ≤ S1 + 0.05.

**Retention (δ = 1.5):**
- RETAINED = at least 38 clusters, upper 95 % bound < 1.5, deaths guard and still guard;
- NOT RETAINED = lower bound > 1.5;
- otherwise INCONCLUSIVE.

**Decision:** KEEP only if LEARNED and RETAINED, else REJECT.
- KEEP writes only `sandbox/sdc/dream/sandbox-survival-current.json`, with S1 as the rollback.
- Nothing is ever promoted live.

**Power.** SC's paired cluster SD on fire fields was about 5.7 HP, so 48 clusters detect about 2.4 HP at 80 %. A lava-aware policy that avoids even one lava entry per few episodes should exceed that. If the true effect is smaller, the verdict will be NOT LEARNED and is reported as such.

## 8. Budget
| Item | Planned | Cap |
|---|---|---|
| Probe and need check | ≈ 15 gameplay-min | — |
| Collection | ≈ 60 min | 4 h |
| Fit | ≈ 17 GPU-min | 60 |
| Tests | ≈ 2 h | 4 h |
