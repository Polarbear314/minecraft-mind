# Experience-to-weight update (EXU): STATUS (authoritative)

**Owner:** session "MindBot — experience to weights" (2026-12-01, local evening; UTC 12-02).
Brief: `C:/Users/hrisch/Documents/mindbot-experience-update-execution-20261201.md`.
Records: this directory (branch `claude/recursing-colden-0f7e92`).

## Handoff verification (2026-12-02 ~02:30Z)
- MDL handoff `C:/Users/hrisch/Documents/mindbot-model-directed-loop-handoff-20261202.md` read: explicit relinquishment of all execution ownership; MDL TERMINAL (GATE NO-GO, no fit, no eval).
- Records worktree `recursing-colden-0f7e92` @ 62f963b, dirty only with the 3 pre-existing untracked paths (left alone).
- Agent worktree `model-directed` @ 7d25fc3, clean.
- `sandbox/mdl/mdl.lock`, `sandbox/mdl/STOP`, `logs/layers/write/write.lock`: absent.
- No listener on 3023 / 25567 / 25577. No java/node process. GPU: no compute process (only desktop C+G).
- python 24908 and 43836 are Hermes gateway processes (unrelated; left alone).
- Eval seeds 1201341–350: generated and hashed by MDL, never played (MDL reserved, now reserved for EXU fresh eval).
- Prior NO-GO stands under its own protocol. This is a separately registered successor.

## Timeline (UTC, 2026-12-02)
| Time | Event |
|---|---|
| 02:30 | Design evidence on USED MDL collect data (`explore_collect.py`, `explore_horizon.py`): never enclosed at night; day Survival "stay" 59 %; at the act's own 1-tick window, walk-toward > walk-away harm in 12/12 worlds; fades by 4 ticks. |
| 02:38 | `exu.js --setup` (agent 7d25fc3, tree 623e3021 = MDL's), `--gen` imported 10 eval worlds hash-equal to MDL manifest; `exu_ret.js setup` fidelity 24/24 oldT jobs byte-equal to SP4E at seed 6262. |
| 02:39 | **PROTOCOL FROZEN** (`PROTOCOL-FROZEN.json`), commit 86bfc48. Parent S1 3706c477; candidate = S1 + one update; eval P/D/U on 1201341–350; retention seed 6363. |
| 02:39 | Rows built once (sha 35bbf942…): F train 964 / dev 326 (threat state), anchors 2,324 / 757, arena replay 2,000 / 400. Critic Q (HP, 1-tick + 20/death): attack 4.94, walk toward 2.56, stay 1.04, walk side 0.90, climb 0.89, walk away 0.81, dig below 0.80, dig side 0.60, place side 0.40; base 1.64. |
| 02:40 | **Fit started** (`train_exu.py`, one candidate, ≤120 min GPU; write.lock by experience-update). |
| 02:40 | First fit launch crashed in the pre-training S1 read-out (IndexError: menus > 12 options); no step, no adapter, lock released. Log kept `sandbox/exu/fit/train-crash-1.out`. |
| 02:55 | **Amendment 1** (serving parity: the service shows ≤ 12 options; unshown = 0 per read; KL over shown options). Made before any gradient step or fit output. `AMENDMENT-1.json`. Relaunch. |
| 03:19 | S1 read-out: dev headroom TV 0.282; target passivity shift −0.054 (away from stay/nothing). |
| 03:32 | 300/300 steps with finite non-zero gradient, 0 bad losses, 0 skipped rows; 2,163 s total (36 min GPU). Adapter sha 7a396582…, norm 3.34. |
| 03:34 | **VALIDITY FAIL → candidate REJECTED.** dev TV to target 0.282 → 0.389 (devTowardTarget −0.379; needed ≥ +0.25); non-threat atomic anchor TV vs S1 0.453 (needed ≤ 0.15); arena replay TV 0.059 (pass). Not copied to served patches; `eval_freeze.js` refused (exit 2); no EVAL-FROZEN, no gameplay, no retention episodes. **TERMINAL.** |

## Handoff 2026-12-02T05:31:10Z
Ownership RELINQUISHED to the successor session (D/S1 behavioural testing). Handoff: Documents/mindbot-experience-update-handoff-20261202.md (copy HANDOFF.md). EXU verdict unchanged; no new run.
