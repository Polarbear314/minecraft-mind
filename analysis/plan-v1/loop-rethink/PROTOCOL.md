# Learning-loop rethink: PROTOCOL (frozen in PROTOCOL-FROZEN.json before any collection outcome)

Design: DESIGN.md (A1 "owned, identified options"; ONE Gather candidate). Evidence for the design: RETROSPECTIVE.md (consumed data only).

## 1. Fixed set-up (identical in every job, both arms)
**Body and code:**
- agent tree `claude/loop-rethink` @ 6da9d14 (= 70bfe84 + A1 + the three sanity-probe fixes, DESIGN.md), copied to `sandbox/lr/agent` (tree sha recorded in `SETUP-DONE.json`);
- `.env` = live `agent/.env` minus live-only keys, plus `OPTION_HOLD=gather`, `DIG_NAMES=on`, `GATHER_OUTCOME=on` (observe-only tracker), `DECISION_MODE=rules`;
- otherwise as live: `STACK=three`, `EXPLORE=0.2`, `GATHER_RULE=off`, `OBS_SCHEMA=v2`, `ACT_STEP_UP=on`, `MAKE_FEASIBLE=on`.

The arbiter order, SURE 0.35, Wander, the Survive reflex floor and the set-aside rule are all unchanged.

**Weights** (isolated service :3018, owned by the runner, started and stopped per plan):

| View | Weights |
|---|---|
| Survival `survivala` | a0 |
| Make `makea` | a0 |
| Gather parent `gathera` | gather-v5.pt e04be66a… + gather-a0-empty.pt 77265102… (live bytes identical) |
| Candidate `gatherl` (fresh stage only) | gather-v5.pt + gather-lr1.pt |

**World and DECLARED ARRANGED conditions** (as goc): a fresh copy of the sandbox snapshot (2026-11-29T06:18:12Z) per job. Per 120-s episode:
- day held, natural spawning off, hostiles removed;
- the body spread to a seeded surface point;
- instant health + saturation;
- inventory cleared at job start.

There is no mid-episode help, rescue or scripted act.

**Disclosed consequences:**
- no night, no hostiles, so the safety dimension is limited to falls, suffocation and liquids;
- saturation keeps food at 20, which feeds Survival a0's "look for food" and "eat" loops (identical in both arms).

## 2. Families (new seeds; none used before)
| Family | Starts | Use |
|---|---|---|
| Sanity | seed 7001, 4 episodes, whole area | development only |
| Train | seed 7101, 88 west-half episodes (11 jobs × 8) | rows |
| Dev | seed 7201, 32 west-half episodes (4 jobs × 8), after train | the signal gate only |
| Fresh | seed 7301, 48 east-half starts, played by P and C | the comparison only |

Fresh job order is ABBA in 6 blocks of 8: P1 C1 C2 P2 P3 C3 C4 P4 P5 C5 C6 P6.

**Gameplay:** collection 4.0 h, fresh 3.2 h (caps: 4 h each).

## 3. Development sanity + support preflight (before freezing; `sanity_lr.js`)
**Must hold**, or STOP before collection with the discriminating result:
- no job errors;
- named dig options appear;
- held ticks occur and holds end;
- model attempts resolve;
- pre-empted share of model/explored attempts ≤ 0.30;
- support projection: rows per sanity episode × 88 ≥ 150.

Sanity data is never rows or evidence.

**Probe history:** probes 1–3 (seeds 7001–7003) FAILED, each exposing a plumbing defect, each fixed (DESIGN.md). Probe 3 was declared the last free one; its fix (a tracker/motor cell defect, identifiable) used the single allowed extra fix-and-probe. **Probe 4 (seed 7004) on 6da9d14 decides:** pass → freeze and collect; fail → STOP before collection, no further fixes.

## 4. Rows and signal gate (once, before any fit)
**Rows:** `gather-own-consequence/rows.js`, unchanged:
- one row per tracked Gather attempt the MODEL executed (prov model p ≥ 0.35, or explored with behaviour p 0.2 vs 0.8), joined to its exact question;
- r = 1 iff a server-confirmed own acquisition with every collection while Gather held the body;
- r = 0 for every other resolved outcome;
- excluded and counted: pre-empted, ambiguous, taken by another actor, acquired under another layer, hand, unjoined.

**Signal gate** (`signal_lr.js`; refuses a second run). VALID iff all four hold:
- **(a)** train ≥ 150 rows and dev ≥ 40;
- **(b)** both r values present in train and in dev;
- **(c)** on DEV: the executed option's class explains the outcome. HARD = a dig whose block gives a bare hand no drop (`classes.js`: stone-type, ores, terracotta…); the block is read from the option text the model saw. Requires:
  - ≥ 10 hard dev rows in ≥ 5 dev episodes;
  - episode-cluster bootstrap (10,000, seed 1301) 95 % CI of mean r(non-hard) − mean r(hard) with lower bound > 0.

  The within-episode permutation is descriptive only.
- **(d)** ownership: pre-empted / (pre-empted + resolved model rows + acquired-under-other-layer) ≤ 0.30.

**Not VALID → STOP before the fit.** No second collection, relabelling or threshold change.

**Note.** The HARD class is used ONLY for gate (c) and the mechanism check. Training uses r alone, with no class, rule or label.

## 5. ONE fit (`train_lr.py` = train_goc.py with only the output name changed)
- **Start:** parent adapter gather-a0-empty.pt over the v5 stack; LoRA r16 / α32, 8 blocks.
- **Objective** (human-designed, disclosed):
  - A = r − mean r;
  - A > 0: −A log π(executed);
  - A < 0: −|A| log(1 − π(executed));
  - plus KL(parent‖π) on the row's menu;
  - plus 200 replay states (v1.20 manifest NON-confirmation cases) with KL-to-parent only.
- **Fixed:** 150 steps, 4 + 4 per batch, lr 2e-4, AdamW, clip 1.0, seed 0, λ 1; final step kept.
- **Never rerun.** The model service is stopped during the fit. GPU ≤ 1 h; operational stop if exceeded.

## 6. Fresh paired comparison (`score_lr.js`, scored ONCE)
**Frozen first:** `FRESH-FROZEN.json` records the candidate sha, parent shas and scorer shas before any fresh job. The service `/health` is recorded at the start and end of every job, and each job's `GATHER_VIEW` is recorded.

**Primary** (unit = start, paired C − P):
- the count of owned acquisitions per episode (r = 1, prov model or explored);
- two-sided sign-flip p (100,000, seed 424242);
- bootstrap CI (10,000, seed 777).

**Verdicts:**
- **IMPROVED** = mean diff > 0 and p < 0.05, with ≥ 40 complete starts.
- **INCONCLUSIVE** = < 40 complete starts.
- **NOT LEARNED** = otherwise.
- **Harm stop:** C deaths > P deaths + 3 → STOPPED.

**Secondary, reported, no verdict:**
- all confirmed acquisitions (incl. hand) per episode;
- acquisitions per own attempt;
- HARD share of own digs (mechanism);
- statuses, kinds, items;
- deaths, health lost, water ticks, stuck episodes;
- held share and hold-end reasons;
- all-tick authority per arm (funnel.js; held ticks count as the model's own option and are ALSO reported separately);
- per-role answers / wins.

**Whole-agent criterion** (reported separately, never folded into IMPROVED): genuine model share > 70 % per arm, plus useful.

## 7. Preservation (`preserve_lr.js`, ONCE, after the fresh stage, GPU free)
- **Reserved v1.20 confirmation half:** 2,004 never-scored cases (restraint 1,621, gathering 383), rebuilt in `gather-own-consequence/preserve/confirm-manifest.json`. Scored with `preserve_eval.py` for incumbent (v5 + a0) and candidate (v5 + lr1).
- **Water:** 189 schema-v1 questions (`water_goc.py`).
- **Rule:** PROTOCOL-C-ADDENDUM §3, unchanged:
  - a bucket is RETAINED iff it is not a scorecard regression and its delta ≥ −0.05;
  - water is RETAINED iff candidate picked-nothing ≥ parent − 0.05.
- **Disclosed:** the reserved case sources were rewritten after 11-27 (ids reproduce exactly; labels may differ). Survival / Make / S1 bytes are unchanged; that is a hash check, not a behavioural retention test.

## 8. Operational rules
**Ownership:** one owner: `logs/layers/write/write.lock` (by loop-rethink) for the GPU and gameplay, plus `sandbox/lr/pipeline.lock` (pid).
- A dead-pid lock is set aside and the pipeline resumes.
- Done stages and jobs are never rerun.
- A crashed job is kept as `-interrupted-<ts>` and rerun whole.
- A job failing twice is an operational STOP.

**Serious harm or loop stop during collection:** none needed (arranged day, no hostiles). Deaths are reported.

**Never:** live change, deployment, promotion or hold lift, on any result.

## 9. Verdict set
**Learning (one of):**
- GATHER LEARNED + PRESERVED;
- LEARNED, NOT PRESERVED;
- NOT LEARNED;
- INCONCLUSIVE;
- STOPPED (signal / harm / operational).

**Whole-agent:** > 70 % genuine and useful per arm, PASS or FAIL. This is separate from learning.
