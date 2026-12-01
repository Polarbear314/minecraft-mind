# Ownership handoff: Survival dream cycle → whole-creature ten-skill owner (2026-12-01)

**From:** session "MindBot — Survival dream cycle 2026-12-01". It **relinquishes** ownership now. It holds nothing and will start nothing further: no arena, dream, live or training job.

**To:** the new session that follows `C:/Users/hrisch/Documents/mindbot-whole-survival-ten-skills-execution-20261201.md`. This owner has not read or acted on that brief.

## Session and worktree
- Worktree: `C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/recursing-colden-0f7e92`.
- Branch: `claude/recursing-colden-0f7e92`. This cycle's commits are 8d5dd12, 6dd3c02, 2e27ea6 and d706ed6, plus this handoff. Not merged or pushed.
- The pre-existing untracked files are not this owner's and are left as they are:
  - `agent/src/cortex/__pycache__/`
  - `analysis/plan-v1/v112/adapters-c2/`
  - `analysis/plan-v1/v115/measure-audit.json`

## Verdict: TERMINAL, STOPPED at the predeclared DEV support gates
- **Lava fields:** physics valid, but **NOT NEEDED**. S1 already avoids lava zero-shot: 8.3 % of decision moves into lava against the ≥ 10 % rule, 0 deaths.
- **Amendment 1, the single target change, cobweb fields:** the physical-support criterion **FAILED**. The 4-step HP gap was +0.35 against ≥ +1.0 required; webs also slow the zombie (a shelter or pause effect).
- **What was not done:** no collection, no fit, no candidate; 0 GPU-min. About 20 DEV gameplay-min (88 episodes).
- **New skill, retention, full creature and > 70 % control:** all NOT TESTED.
- **Records:**
  - `analysis/plan-v1/survival-dream-cycle/`: RETROSPECTIVE, DESIGN, PROTOCOL, AMENDMENT-1, STATUS, RESULT, code and fixtures (env 8/8, CPU 7/7, pipeline 15/15);
  - `C:/Users/hrisch/Documents/mindbot-survival-dream-cycle-result-20261201.md`.
- **Reusable but never run on real data:** `run_sdc.js`, a sandbox dream orchestrator (experience → AWR gate → one LoRA fit → paired evaluation → idempotent sandbox keep/reject; never writes a live pointer).

## Checkpoints, verified by bytes at handoff (unchanged; do not overwrite)
| Item | Path | sha-256 |
|---|---|---|
| S1 (best Survival) | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c |
| S1, served copy | `sandbox/sdc/code/logs/layers/patches/survival-sp4-S1.pt` | identical |
| S4 (failed fire candidate) | `sandbox/sc/s4/survival-sc-S4.pt` | d7d3be47… |
| C3 critic | `sandbox/sc/c3/C3.json` | 2006f1a5… |
| Live pointer `logs/layers/patches/survivala-current.json` | → a0 | ac0b174e…, unchanged |

- This session created no policy weights.

## Sandbox data (`sandbox/sdc/`, terminal: read-only by convention)
- `code/` and `server-flat/` are byte copies of `sandbox/sc`, which is itself unchanged.
- The world copy now holds:
  - lava layouts LA–LU;
  - QG (open) and QH (pillars), never played;
  - web layouts WA–WU.
- Evidence files:
  - `probe/`, `probe-web/`, `dev/`;
  - `probe-report-lava.json` (`probe-report.json` is a duplicate of it);
  - `probe-report-web.json`;
  - `need-lava-NOT-NEEDED.json` (plus a `.orig` duplicate).
- The sandbox-only `survivala-current.json` there points to S1.

## Locks, processes, ports (verified at handoff)
- **Processes:** no node, java, layer-service or trainer process. Python is Hermes only (unrelated).
- **Ports:** 25565, 25572, 25582, 3010 and 3018 are not listening.
- **Locks:** the main-repo `logs/layers/write/write.lock` and `sandbox/sdc/run_sdc.lock` are both absent.
- **Scheduled tasks:** MindBot Deep Dream, SP1, SP2, SP2D and v117 Coordinator were not touched; at takeover they were Ready with no next run.

## Live: untouched
- Survival a0, Gather v5+a0 and Make a0 are unchanged. Live is down and was not restarted.
- No deploy, promotion or hold change. No Codex or external teacher.

## Pending work: none held by this owner
- Earlier owners deferred the Gather refit, and it stays deferred.
- The user's (a)/(b) decision on the dream cycle was not answered and is superseded by the new brief.

## Facts the successor may need (not instructions)
- **The live adapter-dream route** (`agent/src/learn/adapterDream.js`, dawn trigger in `agent/src/index.js`) promotes directly into the live `*-current.json`. Gather is held in hold.json; **Make and Survival are not held**. If the live agent is started with `NIGHTLY_DREAM=on`, a dawn run could auto-promote Make. `.env` was not read.
- **Arena second hazards:** across five of them, either S1's language prior already handles the hazard (lava), or its consequence is small or confounded with pausing (fire, obstacles, webs).
- **Remaining arena headroom:** S1 takes about 6.75 HP on lava fields against about 2.4 on open fields, mostly from the zombie in constrained terrain.
- **Earlier evidence on whole-creature integration** (learned-avoidance-integration): 89 % of S1's steps were unexecutable in native 3-D terrain.

Relinquished 2026-12-01.
