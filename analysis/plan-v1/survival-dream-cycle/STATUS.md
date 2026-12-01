# SDC status (authoritative current scope)

**Scope:** ONE bounded sandbox Survival dream cycle, lava-field evasion (DESIGN.md). Owner: session "MindBot — Survival dream cycle 2026-12-01".
- Old AWR pre-fit gates and the prohibited retry of the fire AWR gate stay preserved.
- The Gather refit is deferred.
- Nothing live.

| Time (UTC) | Event |
|---|---|
| 15:58 | Takeover verified (RETROSPECTIVE.md §1). No processes, ports or locks held; live untouched. |
| 16:2x | `sandbox/sdc` created: byte copies of `sandbox/sc/code` and `sandbox/sc/server-flat`. Service sha 4eca88fc… and S1 served sha 3706c477… verified. |
| 16:24 | `prepare5`: lava layouts LA 264, LB 303, LC 293, LT 301, LU 315 pits; QG open; QH 827 pillars; decon water cell. Lava is present and does not flow; doFireTick false. |
| 16:25 | DEV physical probe started on LC (forced acts and uniform random; no model). |
| 16:31 | Code and design committed (8d5dd12) before any model data. |
| 16:31 | DEV lava probe done: flagged random moves 4.72 vs free 2.69 HP over 4 steps; contact 24 % vs 0 %; deaths 2 vs 0; bodies leave pits 34/45 (`probe-report-lava.json`). |
| 16:40 | **Lava need check: NOT NEEDED.** 8.3 % of decision moves into lava (rule ≥ 10 %), contact 2.2 %, 0 deaths. Lava target STOPPED; no collection. |
| 16:42 | AMENDMENT-1 committed (6dd3c02) before any web data: the single target change, to cobweb fields, with a physical-support criterion. |
| 16:44 | Web code (2e27ea6): env, jobs, need check, scorer. Fixtures 8/8, 7/7, 15/15. prepare6 and the WC physical probe started. |
| 16:53 | **Cobweb physical-support criterion FAILED.** Contact after a flagged move 81 % (≥ 20 % needed), but the 4-step HP gap is only +0.35 (≥ +1.0 needed). Webs trap the body and also hinder the zombie. |
| ~17:00 | **TERMINAL.** Per AMENDMENT-1: STOP; no need check, no further target change, no fit. See RESULT.md. No process, port or lock held; live untouched. |
| handoff | Relinquished to the whole-creature ten-skill owner (OWNER-HANDOFF-20261201.md). Nothing held or running. |
