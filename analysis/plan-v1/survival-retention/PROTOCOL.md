# SR: one Survival-only learning increment (hand-over near wood) with zombie retention — bounded sandbox study

**Authorization.** User brief `C:/Users/hrisch/Documents/mindbot-survival-retention-mission-20261206.md` (12-06).
- Sandbox only. No live change, restart, pointer edit, promotion, push, publication or Codex.
- GPU: at most 120 minutes per fit and 360 in total for this study (smoke counted).
- Owner: this Claude Code session. Worktree `.claude/worktrees/survival-retention`, branch `claude/survival-retention` (cut from PR's terminal
  commit `4ebe4b3`), folder `analysis/plan-v1/survival-retention/`.
- Own resources: `sandbox/sr-arr` (MC 25780, RCON 25790, service 3086, `sr-arr.lock`), `sandbox/sr-ret` (arena 25784/25794, service
  3088, `sr-ret.lock`), `logs/layers/write/write.lock` only while the fit runs (by "survival-retention").
- Ownership check 12-07 00:36Z: no java or node processes; GPU idle (desktop apps only); no `write.lock`; only python processes are the
  user's Hermes tools (24908 gateway, 50796 helper), left alone. PR and DR released their resources (their reports, re-checked).
- Every earlier study's files, verdicts, worlds and checkpoints are read only. Nothing in another worktree is changed.

## 1. Parent and why (verified evidence, before any SR outcome)

| Candidate parent | Zombie field (DR/PR, survival s) | Arena (S1 rule) | Wood |
|---|---|---|---|
| p0 (Survival mc3 `e2c85d3c`, Gather empty) | 31.4 (DR evalA), 30.3 (evalB), 30.0 (PR) | mc3 RETAINED vs S1 (MC, 9393) | floor (0–1 log / 40) |
| d3 (dream update of p0) | 30.7 (vs p0 +0.08, RETAINED) | RETAINED vs s1 and p0 | floor |
| d2 | 24.9–26.3, NOT RETAINED vs p0 twice | RETAINED vs mc3, INCONCLUSIVE vs s1 | BETTER (+0.525, +0.625) |
| **c0** (Survival = mc3 byte-identical, Gather = d2's) | 26.1 (PR; Z1 vs p0 INCONCLUSIVE, −3.4 s, identical Survival weights) | = mc3 by weight identity | 1 log / 40 |

No checkpoint is globally strongest. The strongest *verified* zombie Survival weights are mc3 (p0; d3 is a non-different descendant).
**Parent = c0**: it serves exactly mc3's Survival file, and its co-acting Gather is d2's wood Gather. The new behaviour (below) is a Survival
decision whose consequence depends on which Gather then acts, so the parent must carry the Gather the hand-over would hand to.
Only the Survival adapter is trained; Gather (d2) and Make (a0) stay frozen and enabled.

## 2. The new behaviour: Survival hands the turn over near wood (chosen on development evidence)

**Behaviour.** In a no-threat state with wood within 4 blocks, Survival chooses its own menu option `nothing` (yield), so that Gather (and
then Make) act on that tick through the unchanged arbitration. The option is on Survival's menu at every tick; executing it is a genuine
model choice. There is no router, no hand-written wood rule and no skill-specific override. Gather's subsequent choices (e.g. dig log) are
d2's frozen weights; Make's crafting is a0's.

**Why this and not the alternatives (prior evidence):**
- *Fall:* not learnable on this body so far (FALL, MC 3 cycles, R1: harm unchanged; stale-observation and path causes). Not chosen again.
- *Food/eating:* eat-feasibility F1 .475 / F2 .610 failed; 90-s daytime arranged episodes give no hunger opportunity.
- *Hazards (lava/cobweb):* SDC: lava not needed, cobweb failed physical support.
- *Zombie escape:* that is the prior skill (retention target); all arms die in the field, so escape is not measurable as a new skill here.
- *Hand-over near wood:* PR's post-hoc diagnosis (descriptive) showed d2's wood gain needs a Survival hand-over that mc3's Survival never
  executes as argmax (0 of 171 near-wood questions in c0 vs 80 of 474 in d2). In c0's own sampled experience (PR col4, development data,
  already consumed by PR's Gather fits, never a test set), Survival `nothing` with wood ≤ 4 blocks was followed by **0.43 logs per row
  (n 14), harm 0.57 HP**, against 0.036 logs and 0.96 HP for its other choices (n 223). So the opportunity is real, the act is
  model-selectable, the consequence is measured by the server, and the parent does not already do it.

**Risk stated in advance.** Survival-only updates have cost zombie seconds before (d2 −5.1/−5.2 s, r3 −6.2 s vs p0). The zombie field also
has wood in view. A yield under threat could cost survival. The retention test below is therefore co-primary.

## 3. Body and engineering (identical in every arm; never credited to learning)

- `sr_arr.js` = PR's runner (`pr_arr.js`) derived by `make_sr.js` with asserted substitutions (home, ports, lineage file only).
- Agent tree `62b2d427…` (= PR = DR, checked at copy and setup): DR's threat repair (`MINDBOT_ASK_FRESH_THREAT`), ask-fresh, idle fix,
  scan-all, Gather ground words, mobs summoned after join, the same ARM_ENV in every arm. Scenarios: DR's `scen_dr.js` (T mesas with trees,
  V unseen ridges, Z 2-zombie field). 90-s episodes, daytime, easy. No help, rescue, teleport, heal or item by the runner.
- Snapshots in collection only; dreams rebuilt from snapshots (DR method).
- Pilot (`plans/pilot.json`, seeds srp01 T, srp02 Z, creature c0): engineering only, never scored (§8).

## 4. Cycle 5 (a genuinely new practice cycle)

1. **col5:** c0 plays 24 NEW T episodes (`src501–24`; train 01–18, dev 19–24), sampling its own distribution (`SURVIVAL_SAMPLE`,
   `GATHER_SAMPLE`), with snapshots. NO-GO (technical) if fewer than 18 complete.
2. **Dream d5:** states from col5 train by GD's rule (`states_gd.select`, unchanged), **20 wood + 4 other**, rebuilt from snapshots,
   H = 10 s, every menu option forced once and measured by RCON (Survival `nothing` = Survival yields 10 s and Gather/Make act by their own
   policy; disclosed counterfactual semantics). Imagined outcomes are never used: every dream value is a measured server outcome.
3. **Rows c5** (`rows_sr.js`): real rows by GD's frozen `realRows` from **c0's own episodes only** (PR col4 + SR col5); dream rows by GD's
   frozen `dreamRows` (exact-fidelity rule) from PR d4 + SR d5 (both c0 states). Critic: Q(role, class, woodBucket) with buckets w4 / wfar /
   wnone from the question's own words, n ≥ 10, else Q(role, class), else role mean. Objective y = harm + 20·death − 0.1·moved − 3·logs (GD).
4. **ONE fit** (`train_sr.py 5 D c0 s5`, generated by `make_sr_train.py` from PR's trainer; diff in `train_sr.diff`): **Survival-only**;
   Gather loaded frozen (file and sha carried). 300 steps, lr 1e-4, seed 305, β 2. Per step: 3 real Survival rows + 3 dream Survival rows
   (drawn ∝ TV(p_parent, target) + 0.01) + 1 Survival anchor (FALL's F1 natural / S1-arena questions) + 1 **threat anchor** (Survival
   questions with a hostile in view from PR evalP Z episodes of C0/P0 — the same mc3 Survival file; seeds pz01–08 train, pz09–12 dev; only
   the questions are used, never an outcome), both anchors distilled to the parent c0's own probabilities.
   Targets: p_parent · exp(−value/β). There is **no offline efficacy gate**. Integrity (all required to register): Survival sha changed;
   Gather unchanged (file sha equal AND max TV < 1e-3 on Gather dev + Gather natural-anchor dev questions); all values finite; a gradient
   on every step; ≤ 120 GPU-min. At least 20 valid Survival dream rows, else no fit (NO-GO). A failed fit registers nothing and the study
   stops before evalS (NO-GO, technical). Reported, never gating: dev TV to target, Survival argmax-`nothing` share and `nothing` mass on
   dev questions with wood ≤ 4 and no hostile (parent vs candidate), threat-anchor dev TV vs parent (mean and max), Gather isolation.

## 5. Registered evaluation `evalS` (fresh seeds; one plan, scored once by `score_sr.js`)

- Arms: **C0** = c0 (parent), **S5** = s5 (candidate), **D2** = d2 (earlier reference: the creature that learned the hand-over with
  both adapters), and on Z only **A0** = a0g (untrained adapters; discrimination check). Argmax, no sampling, no snapshots.
- Seeds: T 30 (`srt01–30`), V 10 (`srv01–10`, unseen family), Z 14 (`srz01–14`). 176 episodes. Arm order rotated over permutations.
- Failures stay in the ledger and are never replayed; a seed loses only the affected pair.
- evalS outcomes are never used to fit or select anything.

## 6. Tests, rules and summaries (`score_sr.js`; DR's frozen per-episode measures and rules unchanged)

**Wood** (logs mined per episode, T+V pairs, ≥ 34 pairs; BETTER needs CI lower > 0, sign-flip p2 < .05, and guards authority > .70,
deaths ≤ +2, harm CI upper < 4 HP; WORSE if CI upper < 0):
- **W1 S5 − C0 (PRIMARY: is the new behaviour's consequence present?)**; W2 S5 − D2 (descriptive; KEPT if CI lower > −0.25);
  W3 D2 − C0 (replication).

**Zombie** (survival seconds on Z, ≥ 10 pairs, validity check; RETAINED if CI lower > −8 s; NOT RETAINED if CI upper < 0; else
INCONCLUSIVE; flag *significantly shorter* when CI upper < 0):
- **Z1 S5 − C0 (PRIMARY retention vs the unchanged parent)**; Z2 S5 − D2; **Z3 C0 − A0 (discrimination: must have CI lower > 0, else
  the zombie retention is UNINFORMATIVE)**; Z4 D2 − C0 (replication).
- Deaths have been at a floor (every zombie episode died in DR and PR). This compares survival time, not escape.

**Predeclared summaries.**
- NEW BEHAVIOUR (S5): GAIN SHOWN if W1 BETTER; GAIN NOT ESTABLISHED if a guard fails; WORSE if W1 WORSE; else NO CLEAR DIFFERENCE.
- RETENTION vs parent: RETAINED; NOT RETAINED (significantly shorter); INCONCLUSIVE; or UNINFORMATIVE (validity/discrimination).
- STACKING: SHOWN only if GAIN SHOWN and RETAINED and S5 all-tick authority > .70.
- An interval spanning 0 is not evidence of no effect or of equivalence.

**Power (stated before outcomes).** W1: if S5 matched d2's wood effect (+0.525..+0.625 logs/ep, SD ≈ 1.24), 40 pairs give ≈ 74–83 %
power; a smaller hand-over effect is underpowered. Z1 (n 14, SD ≈ 7 s): P(RETAINED | true 0) ≈ 0.97; a true −5 s loss would be called
NOT RETAINED only ≈ 50 % of the time.

**Reported beside every result (never gating):** all-tick decision authority (strictly > .70 required by the mission) and effective
authority, aggregate and per episode (count ≤ .70); provenance shares over ALL ticks (model_fresh argmax, reused, tie, idle, hand
categories, unknown); role ticks (Survival / Gather / Make); logs, picked, planks (Make), harm, deaths, cells, stillness; T and V
separately; the Survival hand-over measure per arm from the question logs (served argmax `nothing` on Survival questions with wood ≤ 4 and no
hostile; and under threat).

## 7. Arena retention (the earlier narrow S1-arena skill)

After scoring: `sr_ret.js` (S1's own Survival-only arena harness, rule verbatim: DELTA 1.5 HP, tq95 cluster CI, support 38, deaths and
stillness guards) **s5 vs mc3** (the parent's Survival file), new layout seed **7373**. The arena loads Survival only.

## 8. Stops and limits

- STOP files: `sandbox/sr-arr/STOP` (runner, before next unit), `STOP-SR` (orchestrator, before next step).
- Stops: agent-tree or adapter sha mismatch; service not confirming the arm; held `write.lock`; > 8 consecutive technical failures (runner);
  col5 < 18 ok; fit not registered; GPU budget (no fit if > 240 GPU-min used).
- No second fit, no sweep, no change of goals after outcomes.

## 9. Missing controls (stated in advance)

- **No replay-only control** (one fit only). Whether dreams were needed is not tested here.
- **No natural-world, night, food or shelter test** (arranged 90-s daytime fields only). Natural-world transfer is untested.
- **No escape test** (zombie deaths at floor).
- Gather and Make are enabled and act, but are **not trained** here; their contribution is reported, not credited to this update.
- The critic's wood buckets are an evidence-led design choice targeting the stated behaviour (disclosed); they shape the value of
  existing menu options, they add no act and never choose.
- Threat anchors reuse questions (not outcomes) from PR's completed, scored evaluation episodes; they are not this study's test set.

## 10. Engineering checks before freezing (never scored)

- **Setup** 12-07 00:49Z: agent tree `62b2d427bc11` (= PR = DR); arena harness setup fidelity 24/24 oldT jobs byte-equal to SP4E at seed 6262.
- **Pilot** (`plans/pilot.json`, 00:49–00:59Z): 2/2 episodes ok. The service log shows c0 served as `survival-mc-mc3.pt` + `gather-gd-d2.pt`
  (on gather-v5). T srp01: 90 s, no death. Z srp02: died at 17 s. Game outcomes not scored. Seeds srp01–02 consumed.
- **Trainer smoke** (12-07 01:01–01:37Z; `GD_SMOKE=1 train_sr.py 99 D c0 smokes`, 10 steps, on a COPY of PR's cycle-4 rows at `sr-arr/fit/c99`
  — all-lineage rows, class critic, i.e. not this study's rows; nothing registered or served): integrity PASS (Survival sha changed; Gather
  file sha equal and max TV 0.0 on 162 Gather questions; finite; gradient on all 10 steps). Data: 219 train / 100 dev threat anchors found.
  After 10 steps: Survival-anchor dev TV vs parent .048, threat-anchor dev TV .090 (max .139), Survival `nothing` mass with wood ≤ 4 on dev
  .093 → .128. GPU 35.4 min (model load + 1,119 parent anchor probabilities cached in `sr-arr/fit/anchor-cache-c0.json`, reused by the
  real fit + targets for 2,846 rows). Counted in the 360-min budget. The early anchor drift is reported here as a known risk; the frozen
  fit settings are not changed because of it.
