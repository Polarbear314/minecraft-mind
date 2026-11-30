# MindBot overnight result (2026-11-30; checkpoint written 08:10Z, updated 13:12Z with the C1 trial)

Owner after the 08:04:56Z handoff: session local_a6ec8259 ("MindBot — overnight continuation 2026-11-30"), worktree `recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`.

## 1. Did a candidate train, improve fresh gameplay and retain old skills? **No: the attempt STOPPED at its pre-registered signal gate. No weights changed.**
**Own-experience collection: complete and real.**
- 72 sandbox episodes × 120 s, 05:27–08:05Z.
- Parent Gather v5+a0 (gather-v5.pt e04be66a…, gather-a0-empty.pt 77265102…, bytes identical to live).
- 9/9 jobs, no job errors.
- One interrupted job attempt (06:02Z Windows shutdown attempt) is preserved and was rerun.
- Every attempt outcome was server-confirmed by the tracker.

**Rows (frozen rows.js):**
- train **60** (35 owned acquisitions), dev 33 (22).
- Pickups were owned acquisitions 40/40; digs 17/53.
- 121 attempts were pre-empted before an outcome, 90 of them by Survival.

**Signal gate (frozen signal.js, run once, 08:05:25Z): INVALID.**
- Train 60 < 100 required.
- Dev within-episode act-kind test: p = 1.0, with only 5 informative episodes.

**Consequence, per the frozen protocol:**
- No fit and no candidate; no fresh parent-vs-candidate gameplay; no preservation scoring.
- No second collection, relabelling, threshold change or sweep.

**Learning and retention: NOT ESTABLISHED.** Nothing trained, so nothing improved or was retained. S1's earlier narrow arena avoidance gain and retention remain the only demonstrated learned skill. They are unchanged and not re-tested tonight.

Full report: `C:/Users/hrisch/Documents/mindbot-gather-own-consequence-result-20261129.md`.

## 2. Model control, usefulness and safety (separate from the learning verdict)
**Sandbox, parent weights, 5,738 collection ticks:**

| Category | Share |
|---|---|
| **Genuine model own-choice** | **58.4 %** (strict > 70 %: **FAIL**) |
| Programmed exploration | 8.1 % |
| Hand-written (mostly Wander) | 33.1 % |
| Survive reflex | 0.4 % |

- Survival won 62 % of ticks.
- Gather made 2,400 non-"nothing" answers, but only 268 arbitration wins: 458 confident picks lost to Survival, and 1,659 went stale.
- **Usefulness: low.** About 1.2 server-confirmed items per 2-minute episode.
- **Safety:** 1 death in 72 episodes.
- **Disclosed:** arranged starts top up food and saturation. This feeds Survival a0's infeasible "eat at full food" loop (the CONTROL-27 diagnosis, which measured 27.8 % in the 12-episode diagnostic).

**Control-deficit work** (engineering, not learning), session local_06c2f9b0:
- One default-off sandbox filter, `EAT_FEASIBLE=on`: Survival is not offered "eat" at food 20.
- Truthful set-aside / nulled-proposal logging in the tick record.
- Branch `claude/eat-feasibility` @ 0cb7b78 (fixtures RED 5 → 42/42; simulate.js verdicts unchanged). Hand-over: `C:/Users/hrisch/Documents/mindbot-eat-feasibility-handover-20261130.md`.
- **Its frozen matched trial FINISHED (11:30–13:09Z): F1 FAIL, F2 FAIL; no harm stop.** Report: `C:/Users/hrisch/Documents/mindbot-eat-feasibility-trial-result-20261130.md` (branch `claude/eat-feasibility` @ fdf7457). I verified the report and lock files; I did not re-score.

  | Arm | Own-choice share, pooled (gate > 0.70) | Gather-owned acquisitions | Deaths |
  |---|---|---|---|
  | H (unchanged) | 0.402 | 27 | 4 |
  | F1 (+ C1, eat only when it can eat) | 0.475 | 13 | 2 |
  | F2 (+ exploration only for the learned role) | 0.610 | 4 | 1 |

  - The lowest episode was 0 in every arm.
  - **Confound (disclosed):** all 12 pit starts were 100 % Survive `returnInside` (the border loop), identical in every arm.
  - Post-hoc, unregistered, pit starts excluded: H 0.536 / F1 0.635 / F2 0.815. F2's gain is mostly the model choosing idle (non-idle about 0.50), so it is not useful control.
  - **Conclusion:** removing the infeasible eat (and exploration) does not produce > 70 % genuine USEFUL control. It moves control to a model that mostly stays put, and Gather's own acquisitions fall. Nothing deployed; that lock was released at 13:09:40Z.

**Live:** no model-control measurement tonight. The live creature is down (§3).

## 3. Live state, running jobs, failures
**Live** (verified 08:06Z): MC :25565, model service :3010 and the agent are **DOWN**.
- They have been down since the 06:02:42Z Windows restart/shutdown attempt (System log User32 1074; it failed at 06:03:48Z).
- Nothing live was restarted, changed, rescued or deployed.
- Live weights are unchanged: survivala a0, gathera v5+a0, makea a0.
- All holds are in place. Nothing was pushed.

**Running:** nothing. No write.lock is held (the last one was released 13:09:40Z by the eat-feasibility trial); no sandbox service or server of either session is running.

**Gather run:**
- lock released 08:05:52Z (`write.lock.gather-own-consequence-released-20261130T080552Z`);
- its :3016 service stopped; no Gather job is running.

**Commits** on `claude/recursing-colden-0f7e92`:
- a668f58: acknowledgement;
- 399e572: rows, signal and funnel recorded; STOP.

**Failures / incidents:**
- The shutdown attempt at 06:02Z (killed one job attempt, took live down).
- A duplicate successor session was launched at 06:32Z. It deferred to this owner and took only the CPU side task, so there was no conflict.

## 4. ONE next decision
**Should the user authorise ONE newly pre-registered, larger Gather collection-and-fit on the UNCHANGED body?**

**Why the unchanged body:** the C1 trial showed C1 cuts Gather's own acquisitions (27 → 13).

**Design:**
- Fresh seeds; tonight's rows are never trained on.
- About 120 train episodes ≈ 4 gameplay-h, sized from tonight's yield of about 1.3 eligible rows per episode. This is above the old 3-h cap.
- A signal test declared to have power with mixed-kind episodes.
- Pit / border-loop starts excluded by declaration.

**Evidence for it:**
- The Gather outcome signal is faithful and sharp: pickup 40/40 vs dig 17/53.
- Gather is the one role whose learning target is measurable.
- Tonight's failure was support, not signal.

**Evidence against:**
- Whole-creature control stays < 70 % genuine-and-useful in every arm tested tonight (58.4 %, 40–61 %), because an untrained Survival a0 dominates the ticks.
- A Gather win would remain narrow.

If the user declines, the honest alternative is to stop the Gather line and redirect to Survival's own decision quality, the actual control bottleneck.

**Separately, the user decides** whether and when to restart live. It has been down since 06:02Z, and this brief did not authorise a restart.

END_OVERNIGHT_RESULT
