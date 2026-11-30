# Gather own-consequence: PROTOCOL for stages B and C

**Frozen before any collection outcome.** The protocol, the code, the plans and the sandbox agent tree are frozen by `PROTOCOL-FROZEN.json`.

**Brief:** `C:/Users/hrisch/Documents/mindbot-gather-own-consequence-execution-20261129.md`. Stage A results are in PREFLIGHT.md; GATE-A passed.

## B1. Fixed set-up (identical in every collection and test job)
**Body and code:**
- the live creature code (mindbot-phase2 f7088db) plus the observe-only tracker;
- branch `claude/gather-oc` (sandbox copy verified identical, file by file).

**Settings:**
- observation schema v2, `ACT_STEP_UP=on`, `STACK=three`;
- `GATHER_RULE=off`, `EXPLORE=0.2`, `MAKE_FEASIBLE=on`;
- every other key taken from live `agent/.env`, minus live-only keys (no dreams, teacher, writes or Claude);
- `DECISION_MODE=rules`.

**Arbiter.** Unchanged (live order: survive > survival > make > gather > wander). No arbiter or exploration intervention is used. EXPLORE = 0.2 is the live setting: explored second choices are executed and labelled `explored`, never counted as model preference.

**Weights.** Isolated service :3016 (cortex copy):
- Survival `survivala` a0;
- Make `makea` a0;
- Gather: parent `gathera` = gather-v5.pt e04be66a… + gather-a0-empty.pt 77265102… (bytes equal to live);
- candidate in stage C only: `gatherl` = gather-v5.pt + the candidate adapter.

**World.** A copy of the sandbox snapshot (2026-11-29T06:18:12Z) for each job. Declared arranged initial conditions per 120-s episode:
- day held (time 1000), natural spawning off, hostiles removed;
- the body spread to a seeded surface point, with instant health and saturation;
- the inventory cleared at job start.

There is no mid-episode help, rescue or scripted act.

## B2. Rows (rows.js)
**One row = one tracked Gather attempt whose act the MODEL executed:**
- prov `model`: its own argmax, with p ≥ 0.35;
- or prov `explored`: the live EXPLORE second choice, with behaviour probability 0.2 vs 0.8.

Each row is joined to the exact question it answered (ts match): situation, memories, menu and logged probabilities.

**Executed key.** Taken from the executed act, not the argmax.

**Label r:**
- **r = 1** if the server confirmed an own acquisition (own break → server-spawned drop → collected by the body, or the targeted item collected) and EVERY collection happened while Gather held the body;
- **r = 0** for every other resolved own outcome: broken_no_drop, drop_not_collected, pickup_not_collected, timeout_no_break, failed, client_only_break (server refused).

**Excluded (counted, reported):**
- hand-written Gather;
- pre-empted before an outcome;
- ambiguous drop;
- taken by another actor;
- acquisitions collected while another layer held the body;
- unjoinable rows.

There is no other filter. Adverse outcomes are kept. "nothing" answers have no own consequence: they are never labelled, and restraint is tested separately (C3).

**Splits** (episode families; chronology train → dev):
- train: 48 west-half episodes, seed 6101 (6 jobs);
- dev: 24 west-half episodes, seed 6201 (3 jobs), collected AFTER train.

Fresh test starts are in the EAST half (seed 6301) and never enter rows.

## B3. Signal gate (signal.js; once, on rows, before any fit)
- **(a)** train ≥ 100 rows and dev ≥ 25 rows.
- **(b)** both r values are present in train and in dev.
- **(c)** on DEV, act kind (pickup / dig log / dig side) explains r within episodes: statistic Σ n_k (mean_k − mean_ep)², kind labels permuted within episode, 5,000 permutations, seed 1301, p < 0.05.

All three must hold → VALID. Otherwise **STOP before the fit** with the blocker. There is no second collection, reward change or horizon change.

## B4. One fit (train_goc.py; GPU ≤ 1 h; write.lock held)
**Starting point.** The parent adapter gather-a0-empty.pt, on the base with the v5 closed-form stack. Current LoRA mechanism: `adapter.Adapter`, r16/α32, 8 blocks.

**π.** The order-averaged menu distribution, in the service's exact prompt and letter read-out (verified identical for a given order, `tests/repro_check.py`).

**Objective** (one, human-designed; no critic, no teacher, no correct-action labels):
- A = r − b, where b = mean r over train;
- A > 0: −A log π(executed); A < 0: −|A| log(1 − π(executed));
- plus KL(parent‖π) on the row's menu, where parent = the parent's own 6-order distribution on that prompt;
- plus replay: half of each batch is old Gather states (200 v1.20 manifest NON-confirmation cases, ids recorded, from live days ≤ 11-26), carrying the KL-to-parent term only.

**Fixed:** 150 steps; batch 4 new + 4 replay; lr 2e-4; AdamW; clip 1.0; seed 0; λ = 1; the final step is kept.

**One candidate:** `gather-goc1.pt`. Reported:
- optimizer steps run;
- parameters moved;
- parent and candidate hashes;
- the rows sha.

A fit and changed weights are not a learning result.

## C. Fresh comparison and preservation (frozen in FRESH-FROZEN.json with the candidate's bytes before any C job)
### C1. Fresh gameplay
**Design:**
- 24 EAST-half starts (seed 6301), never used in rows;
- each start is played by P (parent) and C (candidate) under identical B1 conditions;
- 8 jobs of 6 episodes in ABBA block order: P1 C1 C2 P2 P3 C3 C4 P4;
- 120 s per episode, about 1.6 gameplay-h (≤ 4 h).

**Primary** (unit = start, paired):
- strictly owned acquisitions per episode (count of attempts with r = 1 by the B2 rule, prov model or explored);
- C − P mean;
- two-sided sign-flip p (100,000 draws, seed 424242);
- bootstrap 95 % CI (10,000, seed 777).

**IMPROVED** = mean diff > 0 and p < 0.05. Support needs ≥ 20 starts with both arms complete, else INCONCLUSIVE.

**Secondary, reported:**
- owned acquisitions per model-executed Gather attempt;
- per-item confirmed yields;
- no-drop / failure / refusal shares;
- act-kind shares;
- Gather offers, picks and wins;
- pre-emptions;
- health lost, deaths, ticks in water/lava, stuck share.

### C2. All-tick authority and usefulness (separate acceptance criterion)
- Per arm, over all ticks of all episodes: model_argmax / explored / small_learned / hand_reflex / hand_other (funnel.js).
- Genuine model share = model_argmax only. It must be > 70 % to pass; explored, hand and unknown never count.
- Per-role proposals, wins and executions.
- Usefulness = the primary yield. Model-controlled idling cannot pass.

### C3. Old Gather preservation
**Restraint and gathering.** The RESERVED, never-scored v1.20 confirmation half (2,004 cases: restraint 1,621, gathering 383; `analysis/plan-v1/v120/manifest-gather.json`), scored with the existing `preserve_eval.py score/compare`, candidate vs incumbent gathera v5+a0.
- Retained iff the candidate's restraint score ≥ the incumbent's − 0.05 and gathering ≥ incumbent − 0.05.
- A bucket the scorecard marks unsupported = NOT ESTABLISHED.

**Water** (regression evidence, the historical gate): the 189 schema-v1 water questions (11-23 21:58–22:03Z window); candidate picked-nothing ≥ parent − 0.05. A confirmation-grade schema-v2 water set does not exist (the 23-case set is development-only); disclosed.

**Gameplay hazards (C1):** candidate water/lava ticks and health lost vs parent, descriptive. Harm stop: candidate deaths > parent deaths + 3.

### C4. Verdicts
- **GATHER LEARNED, OLD SKILLS PRESERVED** = IMPROVED + C3 retained.
- **LEARNED BUT NOT PRESERVED.**
- **NOT LEARNED.**
- **INCONCLUSIVE** (support / operational).
- **STOPPED** (B3 or harm).

**Full-agent acceptance** additionally needs C2 > 70 % genuine and useful. A narrow Gather win is reported as narrow; it is not a finished mission.

**Unchanged on every branch:** no live change, deployment, promotion or hold release.

## Budgets and stops
- B collection ≤ 3 gameplay-h (72 × 2 min = 2.4 h planned); fit ≤ 1 GPU-h; C ≤ 4 gameplay-h.
- A job that errors is rerun once; a second failure is an operational STOP.
- No outcome peeking for sample size, no relabelling, no retuning.
- The verdict and scoring code for C is frozen before any C job.
