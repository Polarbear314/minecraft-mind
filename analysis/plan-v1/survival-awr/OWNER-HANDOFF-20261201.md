# Ownership handoff: Survival AWR → dream-cycle owner (2026-12-01)

**From:** session "MindBot — Survival AWR 2026-12-01". It **relinquishes** ownership now. It holds nothing and will start nothing further: no AWR retry, no new work, no live change.

**To:** the new session that follows `C:/Users/hrisch/Documents/mindbot-dream-cycle-execution-20261201.md`. The file exists; this owner has not read or acted on it.

## Session and worktree
- Worktree: `C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/recursing-colden-0f7e92`
- Branch: `claude/recursing-colden-0f7e92`. The last result commit is a78f810, plus this handoff commit. Not merged or pushed.
- The pre-existing untracked files are not this owner's and are left as they are:
  - `agent/src/cortex/__pycache__/`
  - `analysis/plan-v1/v112/adapters-c2/`
  - `analysis/plan-v1/v115/measure-audit.json`

## Experiment verdict: TERMINAL, STOP at the pre-fit support gate
- **No candidate was trained.** 0 GPU-min; 0 gameplay-min.
- Run 1 (fa96c92, `sandbox/sa/feasibility-run1-FAILED.json` ba2d7a3d…): GO false. Value-function overfit (dev R² −0.37) and a target shift of −0.078.
- Single declared amendment A1 (d47ccaf, `sandbox/sa/feasibility-A1.json` 31e5179d…): GO false.
  - AWR target shift on fire-decision states: −0.088, with ≤ −0.10 required.
  - Dev advantage gap, flagged − free: −0.53, CI [−1.08, +0.07].
- New skill and retention: NOT TESTED. Full creature and > 70 % control: NOT RUN.
- **Records:**
  - `analysis/plan-v1/survival-awr/`: RESULT, DESIGN, PROTOCOL, RETROSPECTIVE, STATUS, DATA-MANIFEST, awrlib + 9/9 fixtures;
  - `C:/Users/hrisch/Documents/mindbot-survival-awr-result-20261201.md`.

## Checkpoints, verified by bytes at handoff (do not overwrite)
| Item | Path | sha-256 |
|---|---|---|
| S1 (best Survival; parent for any descendant) | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c |
| S4 (failed fire candidate) | `sandbox/sc/s4/survival-sc-S4.pt` | d7d3be47aed8590f… |
| C3 critic | `sandbox/sc/c3/C3.json` | 2006f1a5dd90cc39… |
| S1 fire-field own experience | `sandbox/sc/collect/collect-all.jsonl` | 03a0ecd63881fd18… |
| SA value models (gate only, not policies) | `sandbox/sa/V-feasibility*.json` | edb46532… / a9fa5d55… |

- This session created no new policy weights.
- `sandbox/sa/` is terminal: read-only by convention.

## Locks, processes, ports (verified at handoff)
- **Processes:** no node, java, layer-service or trainer process. The only Python processes are Hermes (unrelated).
- **Ports:** 25565, 25572, 25582, 3010 and 3018 are not listening.
- **Locks:**
  - The main-repo `logs/layers/write/write.lock` is absent. This session never took it.
  - The worktree-local stale `logs/layers/write/write.lock` (`preserve_eval`, pid 8504, 2026-11-27, not running) is not this owner's and is left untouched.
- **Scheduled tasks:** MindBot Deep Dream, SP1, SP2, SP2D and v117 Coordinator are Ready with no next run. They were not touched.

## Live: untouched
- `logs/layers/patches/survivala-current.json` (sha ac0b174e…) → a0.
- Gather v5+a0 and Make a0 are not trained.
- Live is down and was not restarted.
- No deploy, promotion or hold change. No Codex or external teacher.

## Facts the successor may need (not instructions)
- The arena second-skill hazards (fire, obstacles) have small per-move consequences next to zombie noise.
- A CPU target-shift gate (`feasibility_a1.py`) predicts that before any GPU spend.
- On S1's own data, obstacle "blocked" moves act as pauses and lower damage when the zombie is far.

Relinquished 2026-12-01.
