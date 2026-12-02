# MindBot bounded experience-to-weight update (EXU): result (2026-12-01 local / 2026-12-02 UTC)

**Verdict: candidate REJECTED by the registered post-fit technical validity check.** One real weight update was made from the creature's own experience. It did not move held-out decisions toward its own-consequence target; it moved them away (−38 %). It also changed the model's non-threat behaviour far beyond the bound (anchor drift 0.45 against a limit of 0.15). As registered, no gameplay comparison and no retention test were run on the rejected candidate.

- **Learning from own experience:** NOT ACHIEVED. The weights changed, but there is no evidence of learned behaviour.
- **Retention:** NOT TESTED. S1's arena behaviour was preserved by the offline proxy (replay drift 0.059 ≤ 0.15), but that is not a behavioural retention test.
- **Fresh gameplay:** NOT RUN. Eval seeds 1201341–350 are still unplayed and fresh.
- **Live system:** untouched.

The prior MDL NO-GO stands unchanged under its own protocol. This was a separately registered successor.

## 1. Handoff and resources (verified before any runtime or GPU work)
- **MDL handoff** `mindbot-model-directed-loop-handoff-20261202.md`: explicit relinquishment of ownership; MDL is TERMINAL (no fit, no eval).
- **Records worktree** `claude/recursing-colden-0f7e92`: was @ 62f963b with only the 3 pre-existing untracked paths, which were left alone.
- **Agent worktree** `claude/model-directed`: @ 7d25fc3, clean.
- **Locks:** `mdl.lock`, `STOP` and `write.lock` were absent.
- **Ports and processes:** no listener on MDL's ports, no java or node process, and no GPU compute process. Python 24908 and 43836 are the unrelated Hermes gateway and were left alone.
- **At the end:** EXU's locks are absent, no EXU port is listening, there is no java or node process, `write.lock` is released, and the GPU is idle (697 MiB desktop use).
- **Records unchanged:** MDL, SP4 and SP4E records are unchanged in git. S1 is still 3706c477.

## 2. What was registered (before rows, fit or evaluation)
Records are in `analysis/plan-v1/experience-update/` (`PROTOCOL.md`, `PROTOCOL-FROZEN.json`; frozen 02:39:05Z, commit 86bfc48).

### Design evidence (used MDL collect data only, never evaluation)
Source: `explore_collect.py`, `explore_horizon.py`.
- The body was **never enclosed at night** in 12 episodes.
- In daytime Survival executed "stay" on 59 % of its picks.
- MDL's 60-s harm signal did not transfer across worlds.
- At the **act's own 1-tick window** (≈1.5 s), with a hostile ≤ 8 blocks:
  - walk-toward cost 1.34 HP and walk-away 0.37;
  - toward exceeded away in **12 of 12 worlds**;
  - attack cost 1.76;
  - the gap fades by 4 ticks.

This window was chosen after looking at all 12 used episodes. That makes it a design choice, not validation. Confounding was stated in advance: the model may walk toward hostiles more often when one is already close.

### Role and lineage
| Item | Choice |
|---|---|
| Role | Survival |
| Parent | **S1** (3706c477), the only Survival adapter with a harness-tested skill. This allows a same-descendant retention test, which a0 cannot give. |
| Candidate D | S1 + one update |
| Unchanged | Gather v5+a0 and Make a0, byte-unchanged |
| Behaviour policy | The rows came from a0 acting, so the update is off-policy for S1. Propensities are a0's logged sampling probabilities. |

### Objective
- **Critic:** Q(class) = self-normalised IPW mean of the 1-tick own harm (+20 per server-dated death) over train threat-state decisions. Classes are MDL's `classOf`, unchanged.
- **Target:** t ∝ p_S1 · exp(−Q/0.5).
- **Anchors (distilled to S1's own probabilities):**
  - non-threat atomic Survival questions;
  - S1's own arena questions (replay).
- **Loss:** KL.
- **Recipe:** LoRA continued from S1, 300 steps, lr 2e-4, batch 4 F + 2 anchors + 2 replay, seed 0, ≤ 120 GPU-min.

### Splits
| Split | Seeds or source |
|---|---|
| Train | 1201321–329 |
| Dev | 1201330–332 |
| Fresh eval | 1201341–350 (MDL-reserved, never played) |
| Arena replay | S1's 120 SP3 episodes (100 train / 20 dev) |
| Retention layout | seed 6363, never used. SP4E used 6161 and 6262. |

### Planned, but not run because the candidate was invalid
- **Eval:** P = S1 vs D vs U = a0 on 10 seeds (30 episodes). Measures: all-tick authority, mechanism (share of walks toward a hostile, 1-tick harm), harm + 20 × deaths, cells, stay share, items; exact sign-flip tests.
- **Retention:** same-descendant on S1's arena harness, using SP4E's rule (δ = 1.5).

### Sandbox setup (all verified)
- **Gameplay sandbox `sandbox/exu`:** agent tree 623e3021, identical to MDL's served copy; 10 eval worlds imported, hash-equal to MDL's manifest.
- **Retention sandbox `sandbox/exu-ret`:** copies of SP4's code and arena; the job generator reproduced SP4E's 24 oldT jobs byte-for-byte at seed 6262.

## 3. What actually ran
| UTC | Step |
|---|---|
| 02:39 | **Rows built once** (sha 35bbf942…): 964 train / 326 dev threat decisions, 0 malformed, 2,324 / 757 non-threat anchors, 2,000 / 400 replay. **Critic Q** in HP: attack 4.94, walk toward 2.56, stay 1.04, walk side 0.90, climb 0.89, walk away 0.81, dig below 0.80, dig side 0.60, place side 0.40. |
| 02:40 | **First fit launch** crashed in the pre-training read-out (`IndexError`). The service shows at most 12 options, but 293 of 1,290 threat rows have 13–16 acts. This latent bug was inherited from MDL's never-run `train_mdl.py`. No step ran, no adapter was written and the lock was released. The log is kept as `sandbox/exu/fit/train-crash-1.out`. |
| 02:55 | **Amendment 1**, made before any gradient step or output: a serving-parity fix. An option not shown in a read counts as 0 for that read, and the KL runs over the shown options. No design change. Recorded in `PROTOCOL.md` and `AMENDMENT-1.json`. |
| 03:19 | **S1 read-out:** dev headroom TV(S1, target) = 0.282. The target moved 5.4 points of mass *away* from stay/nothing (it was not passive). |
| 03:32 | **The ONE update.** 300 of 300 steps had a finite, non-zero gradient; 0 invalid losses; 0 skipped rows; 36 GPU-min. Per-batch KL: 0.32 at step 25, 0.17–0.19 at steps 175–200, 0.53 at step 300 (noisy; no steady fall). |
| 03:34 | **Validity check** (below). |

### Validity result (`FIT-REPORT.json`)
| Check | Rule | Result |
|---|---|---|
| sha changed | ≠ S1 | 7a396582… ✔ |
| finite | all | ✔ |
| gradient every step | 300/300 | ✔ |
| **dev move toward target** | ≥ +25 % | **−37.9 %** (TV 0.282 → 0.389) ✘ |
| **non-threat anchor drift** | ≤ 0.15 | **0.453** ✘ |
| arena replay drift | ≤ 0.15 | 0.059 ✔ |

**Candidate REJECTED.**
- It was not copied to the served patches.
- `eval_freeze.js` refused (exit 2), so there is no `EVAL-FROZEN.json`, no gameplay episode and no retention episode.

**Weights:**
| Weights | sha |
|---|---|
| Parent S1 | 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c |
| Rejected candidate (preserved, never served) | 7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965, at `sandbox/exu/fit/survival-exu-d1.pt` |

## 4. Interpretation (honest limits)
**What the update did.** It changed S1's behaviour on the creature's atomic questions in general (anchor drift 0.45) and did not generalise the trained preference to held-out worlds. It left S1's arena behaviour mostly intact.

**Plausible causes. None were tested, because there was no diagnostic GPU run:**
- the update was too large or unspecific for an S1 adapter on these long, variable menus: lr 2e-4, adapter norm 3.3;
- the 1.7B model's strong letter-position prior, combined with menus that vary in length and are truncated at 12 options;
- only 2 of 8 batch rows anchored non-threat behaviour;
- the threat-state signal itself: one critic estimated on 9 worlds, confounded by when the model chose to approach.

**What this is not.**
- It is not evidence that the 1-tick consequence signal is wrong.
- It is not evidence that the creature cannot learn.
- It shows that *this* recipe, applied once to *this* data, produced an invalid candidate.

**Authority, usefulness and safety** in fresh gameplay were not measured: no episode ran. The last measured values are MDL's collection: 77.7 % all-tick model authority, 37.8 % stay, about 9 deaths per night.

## 5. Mission status
| Mission point | Status |
|---|---|
| 1. Learning from own experience | **Not achieved.** A genuine weight update from the creature's own measured consequences was made and checked, and it failed technical validity. |
| 2. Accumulate and retain | **Not tested.** The arena-replay proxy shows S1's arena behaviour preserved; that is not behavioural retention. |
| 3. > 70 % useful and safe decisions | **Not measured here.** |
| 4. Honest and safe | Sandbox only. No live start, restart, pointer, deploy, promotion or hold change. No Codex, no teacher, no Claude labels, no scripted sequences. Prior verdicts and data are unmodified. |

## 6. Runtime and compute
| Item | Value |
|---|---|
| GPU, first launch | about 1 min (crash during load and read-out) |
| GPU, the one fit | 36 min, plus about 24 min of target computation. Total wall time for the second launch was about 54 min, within the 120-min cap. |
| Gameplay | 0 h |
| Retention | 0 h |

## 7. Exact commands (cwd `analysis/plan-v1/experience-update`)
```
python explore_collect.py ; python explore_horizon.py          # design evidence (used data)
python make_exu.py ; python make_ret_env.py ; node makeplans.js
node exu.js --setup ; node exu.js --gen ; node exu_ret.js setup
node freeze.js                                                  # PROTOCOL-FROZEN 02:39:05Z
node rows_exu.js                                                # once
agent/.venv-laya/Scripts/python.exe -u train_exu.py             # 02:40 crash; 02:55 Amendment 1; relaunch -> REJECTED
node eval_freeze.js                                             # refused: candidate REJECTED (exit 2)
```
Not executed: `run_all.sh`, which would have run retention, gameplay and scoring.

## 8. What would change the answer (for the user; nothing started)
Per the brief, this was the single attempt. There was no retuning or second fit. Options for a future, separately authorised attempt:
- **(a) Same data, gentler and better-anchored update.** For example a lower learning rate, a larger anchor share, and fixed-length menus or act-scoring read-out instead of truncated letters. The test must still be held-out validity and then fresh gameplay.
- **(b) First, a cheap offline diagnostic of this rejected candidate.** Check train-row fit, and which acts the drift came from, to tell overfitting apart from letter-position effects.
- **(c) A different consequence target.** For example day-time Gather/Make item gains.

The fresh seeds 1201341–350 and retention seed 6363 remain unplayed.

END_EXPERIENCE_UPDATE_RESULT
