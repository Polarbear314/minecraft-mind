# MindBot Survival-first cumulative learning: RESULT (2026-12-01 01:15Z → 05:06Z)

**Session:** "MindBot — cumulative Survival" (sole mission owner).
- Worktree `.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`. Not merged, not pushed.
- Sandbox only (`sandbox/sc`).
- Nothing live was changed, restarted, promoted or deployed. Live is still down, untouched.

## Verdicts

| Milestone part | Result |
|---|---|
| **(a) Second Survival skill in a fresh matched test, S4 vs parent S1** | **NOT LEARNED**: −0.39 damage per 10-s episode [−2.04, +1.27], sign-flip p = 0.32, 48 clusters (24 better / 22 worse / 2 tied) |
| **(b) Old avoidance retained by the same updated lineage, behavioural test** | **INCONCLUSIVE**: +0.73 [one-sided 95 % bounds −0.33, +1.79], δ = 1.5. Deaths 0/0. Still share worse (0.272 vs 0.216) |
| **(c) Faithful full-creature integration** | **NOT RUN**: the frozen branch runs it only after (a) + (b) pass |
| **> 70 % genuine model control (full creature)** | **NOT MEASURED**: no creature run. Arena decisions are the served model's argmax on every step by construction, and are not reported as creature authority |

**The mission milestone was not achieved.** There is no cumulatively trained two-skill Survival lineage. S1 stays the best demonstrated Survival checkpoint. S4 is preserved and is not cleared for anything.

## What ran, in order (all checked against server-side records and logs)

### 1. Takeover verification (01:15Z)
- No MindBot, java or service process; GPU idle; no active write.lock; no scheduled task.
- Live pointers: Survival a0 7726510…, Gather v5 e04be66a… + a0, Make a0. Untouched.
- Lineage by bytes: S1 3706c477…, S2 424e332d…, S3 cbf46005…, C1 3150ffff…, C2 891502b6…, service 4eca88fc….

### 2. Retrospective and design (`analysis/plan-v1/survival-cumulative/RETROSPECTIVE.md`, `DESIGN.md`)
**Chosen second skill: hazard-aware evasion.** Escape the zombie without walking into fire, in a flat fire field.
- Same body, menu (stay / ±x / ±z, 0.5 s), job sentence and five-rotation read-out as S1.
- The only interface change is a factual sentence ("Fire is in my path within 2 blocks to the …", "I am on fire."), which appears **only** when true.
- Hazard-free situations are therefore byte-identical to S1's: verified on 960 logged SP5 situations, plus 400/400 for the Python port.

### 3. Dev probes on layout FC (never trained or scored)
- **Ordinary fire:** the flags were truthful (contact 60 % vs 2.7 %) but the cost was weak (0.62 HP per flagged move). Before any model data I switched to **soul fire** (2 HP per contact).
  - With soul fire: flagged 1.28 vs free 0.01 HP per step (zombie far), contact 64 % vs 2.6 %.
  - The v0 world and probe are archived.
- **Need check** (rule written before it ran): S1 greedy walked into fire-flagged directions on 17.5 % of moves (flagged options were 35 %), with 8.7 fire-contact steps per episode and mean damage 12.7. **NEEDED.** So S1 partly reads the fire sentence zero-shot, but pays heavily.

### 4. Freeze
- Protocol frozen 01:54:20Z (`PROTOCOL.md`; `sandbox/sc/PROTOCOL-SC-FROZEN.json`, commit e669da3, code shas checked before every stage).
- Fixtures before freezing: env 6/6, port 400/400, pipeline/gates/scorer 13/13.
- The scorer fails loudly on zero matched files (the loop-rethink lesson).
- A dev preflight of the trainers found an over-strict support rule. It was replaced with S2's unchanged rule.

### 5. Collection (01:54–02:45Z, about 50 gameplay-min)
- S1 acted on training fields FA/FB, sampling its own read-out plus 30 % logged uniform exploration.
- 160 episodes, 0 errors, provenance clean (every step served by S1). Collection sha 03a0ecd6….

### 6. Critic C3 (CPU)
- C1 continued, with 5 zero-initialised inputs: 4 fire flags, burning. Its starting gap from C1 was 0.0.
- C3 sha 2006f1a5….
- On dev moves it learned the hazard: predicted 4.68 vs 2.99 (flagged vs free), against observed 4.84 vs 3.23.

### 7. Signal gate VALID (randomised moves only, dev, once)
- Flagged 4.62 vs free 3.73 HP over 4 steps: +0.89, cluster-bootstrap CI [0.17, 1.62], n 81 / 99.
- The body's choice did causally change harm here.

### 8. One fit: S4 (02:50–03:06Z, 16.5 GPU-min, write.lock "survival-cumulative", released)
- `sandbox/sc/s4/survival-sc-S4.pt`, sha **d7d3be47aed8590f662313131ce2613682b748f53b58ce8a0080053ac810e612**, with an identical served copy.
- From S1's exact bytes. SP4 S2 recipe unchanged (soft targets softmax(−C3/1) over all acts, 50/50 replay of S1's own SP3 states, 300 steps).
- Norm 2.82; implementation validity PASS.

### 9. Held-out evaluation (03:06–05:05Z, 384 episodes, about 2 gameplay-hours)
- Fresh fire fields FT/FU (new skill) and fresh hazard-free QE open / QF pillars (retention). 48 clusters each, 180° twins, ABBA blocks.
- Every step was S1's or S4's own argmax: probabilities present, served patch equal to the arm, no critic, no exploration.
- 0 errors. Scored once at 05:05:15Z (`sandbox/sc/verdict-sc.json`, sha d9c70e41…).

| Mean damage per episode | Old skill (QE/QF) | New skill (FT/FU) |
|---|---|---|
| S1 (parent) | 2.44 | 9.98 |
| S4 | 3.17 | 9.59 |

**Descriptive, new test:**
- moves into fire-flagged directions: S1 303 vs S4 300 (of 1,920 moves);
- ignited steps: 371 vs 330;
- toward the zombie: 8 vs 6.

**Descriptive, old test:** S4 shifted its repertoire toward +z (13 % → 37 % of moves) and walked into pillars more often (still 0.272 vs 0.216).

## Diagnosis (evidence, then hypothesis)
**Evidence 1: the signal and critic were sound, but the target asked for almost nothing.** This was computed after the fit and before any evaluation outcome; it is recorded in STATUS at 03:12Z.
- On 1,608 fire-flagged training states, the C3 soft targets put 0.368 on fire-flagged acts, against S1's own 0.392. The target requested a shift of about 0.03.
- The target's own argmax still walked into fire on 29.5 % of those states (S1's argmax: 32.6 %).
- The mean predicted cost gap between a flagged move and the best free move was only 1.1 HP within the 4-step window, small relative to the zombie-damage terms. At β = 1 that yields a soft target close to the parent.

**Evidence 2: S4 did what the target asked on fire, and spent its update elsewhere.**
- Offline, S4's argmax-into-fire was unchanged (0.326 → 0.326; mean TV vs S1 0.04).
- In gameplay its fire behaviour was indistinguishable from S1's (300 vs 303).
- On hazard-free states its preferences narrowed toward +z. This is the same narrowing seen in S2, and it is the likely reason retention went from a clear pass (S2, S3) to inconclusive.

**Hypothesis, not tested:** the softmax-over-critic distillation recipe cannot transmit a hazard whose short-horizon cost is small next to the dominant threat.
- Across three second-skill attempts (SP4E obstacle, SP5 obstacle with one-hot targets, SC fire), the bottleneck has sat in the critic-to-policy step:
  - SP5: the critic's decisions were right, but the LoRA's argmax did not follow.
  - SC: the critic's soft target itself barely differed from the parent.
- What is **not** shown:
  - that Qwen cannot learn a terrain hazard;
  - that the fire skill is impossible;
  - that a fire-aware policy would actually beat S1 under this zombie pressure. The critic's 29.5 % "into fire" argmax may be partly right, because running through fire can beat zombie contact.

## Assistance and limits
**Assistance, identical for both arms:**
- arranged resets: teleport, heal, saturation, wait for the burn to end;
- one zombie at a set bearing and distance;
- a flat superflat night arena with static soul fire;
- no rescues, flee rules or detours; the critic is not used at evaluation.

**Teaching is internal:** S4's targets came from C3, a critic learned from S1's own outcomes. Its values for untaken acts are predictions.

**Limits:**
- arena only; one seed per test; one candidate;
- the fire switch (ordinary → soul) was a dev-stage environment change made after a probe and before any model data (disclosed);
- retention is INCONCLUSIVE, not NOT RETAINED.

## Exactly what changed
**Code** (`analysis/plan-v1/survival-cumulative/`, commits e669da3 and later):
- `make_scenv.py` → `scenv.js` (an additive, hash-asserted patch of `sp5env.js`);
- `jobs_sc.js`, `run_sc.js`, `train_c3sc.py`, `train_s4.py`, `sclib.py`, `signal_sc.js`, `score_sc.js`;
- tests, `dev_need.js`, `probe_report.js`, `freeze_sc.js`;
- RETROSPECTIVE, DESIGN, PROTOCOL, STATUS, RESULT.

No agent or live code changed.

**Data and weights:** under `sandbox/sc/` (world copies, including the archived fire-v0 one; probes; dev; collect; c3; s4; eval; verdict; logs).
- S1, S2, S3, C1, C2 and every earlier verdict are untouched.
- Gather v5+a0 and Make a0 were not trained.

## Infrastructure (reported separately)
- A reusable, frozen, resumable single-owner pipeline: pid lock, code-sha freeze, provenance gate, read-only hashed jobs, one-score scorer with a zero-match guard.
- Its parts: a strict-superset observation path for adding a skill without disturbing the old interface; a randomised-move signal gate; physical probe tooling.
- All of it ran end to end with 0 errors.

## For Gather and Make
Techniques worth carrying over:
- a randomised-support signal gate before any fit;
- strict-superset interfaces, so that retention is tested on the old interface;
- per-step provenance;
- one-score, zero-match-safe scoring.

**New lesson:** add a pre-fit **target-shift check**, i.e. how far the teaching targets ask the policy to move from its parent on the new-skill states. Here that one number (0.03) predicted the failure before a GPU-hour and two gameplay-hours were spent.

Survival weights are not transferred.

## ONE next decision (user)
Choose one:
- **Authorise a no-training diagnostic:** C3 acting directly as the policy on dev layout FC (about 15 min, no fit). It would show whether the learned critic holds a fire-aware policy that actually beats S1.
  - If it does, a later single candidate should change only how the critic's decision is transmitted, with the target-shift check made a pre-fit gate.
  - If it does not, the fire skill is not supported by this horizon and critic, and the second-skill line should stop.
- **Or end the cumulative-Survival line here,** with S1 as the result.

No refit, variant or rescore was made.

END_SURVIVAL_CUMULATIVE_RESULT
