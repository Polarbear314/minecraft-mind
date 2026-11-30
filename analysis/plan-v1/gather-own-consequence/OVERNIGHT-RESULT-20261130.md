# MindBot overnight result (2026-11-30, checkpoint written 08:10Z)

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
- Its frozen matched trial (H vs F1; F2 only if F1 ≤ 70 %) **started 08:06:51Z** in its own sandbox (ports 25568/3017), about 4–6 h. Its result is that session's report; **none yet**.
- The diagnosis ceiling for C1 alone is about 63.5 %, so F1 is not expected to pass > 70 % on its own.

**Live:** no model-control measurement tonight. The live creature is down (§3).

## 3. Live state, running jobs, failures
**Live** (verified 08:06Z): MC :25565, model service :3010 and the agent are **DOWN**.
- They have been down since the 06:02:42Z Windows restart/shutdown attempt (System log User32 1074; it failed at 06:03:48Z).
- Nothing live was restarted, changed, rescued or deployed.
- Live weights are unchanged: survivala a0, gathera v5+a0, makea a0.
- All holds are in place. Nothing was pushed.

**Running:** only the eat-feasibility trial (local_06c2f9b0), which holds `logs/layers/write/write.lock`.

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
**Should the user authorise ONE new, separately pre-registered Gather collection-and-fit on the C1 body**, conditional on the running C1 trial showing it safe?
- Fresh seeds; tonight's rows are never trained on.
- Sized from tonight's measured yield (about 1.3 eligible rows per episode, so about 120 train episodes ≈ 4 gameplay-h for ≥ 150 rows; above the old 3-h cap).
- A signal test declared to have power with mixed-kind episodes.

**Why:** the outcome signal itself is faithful and sharp (pickup 40/40 vs dig 17/53). What failed is support: Survival pre-empts Gather, partly through the infeasible-eat artifact. If the user declines, the honest alternative is to stop the Gather line here.

**Separately, the user decides** whether and when to bring live back up. That is a restart of the live server and agent, which this brief did not authorise.

END_OVERNIGHT_RESULT
