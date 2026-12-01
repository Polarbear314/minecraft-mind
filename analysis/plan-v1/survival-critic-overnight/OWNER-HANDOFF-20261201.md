# Ownership handoff: Survival critic overnight → AWR Survival owner (2026-12-01)

**From:** session "MindBot — overnight Survival critic 2026-12-01". It is **relinquishing** ownership now. It holds nothing and will start nothing further.
**To:** the new session that follows `C:/Users/hrisch/Documents/mindbot-awr-survival-execution-20261201.md` (the file exists; this owner has not acted on it).

## Worktree and branch
- Worktree: `C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/recursing-colden-0f7e92`
- Branch: `claude/recursing-colden-0f7e92`. The last result commit is 925aa11, plus this handoff commit. Not merged, not pushed.
- The pre-existing untracked files are not this owner's and are left as they are:
  - `agent/src/cortex/__pycache__/`
  - `analysis/plan-v1/v112/adapters-c2/`
  - `analysis/plan-v1/v115/measure-audit.json`

## Active jobs, locks, ports: none (verified at handoff)
**Processes.** No node, java, service or trainer process. The only Python processes belong to Hermes, which is unrelated.

**Ports.** Ports 25565, 25572, 25582, 3010 and 3018 are not listening.

**Locks.**
- These are absent:
  - `sandbox/sco/run_cd.lock`
  - `sandbox/sc/run_sc.lock`
  - the main-repo `logs/layers/write/write.lock`
- **Stale, not mine:** the worktree-local `logs/layers/write/write.lock` holds `{"pid": 8504, "by": "preserve_eval", "ts": "2026-11-27T06:57:49Z"}`.
  - PID 8504 is not running, and the file is untracked.
  - It is left untouched. The new owner decides whether its own lock logic treats it as stale.

**Run state.** `sandbox/sco/state-cd.json` is terminal: 24/24 jobs, finished 06:51:38Z, verdict NOT USEFUL. The runner refuses to rerun from a terminal state.

**Scheduled tasks.**
- MindBot Deep Dream, SP1, SP2, SP2D and v117 Coordinator are all Ready, with no next run time.
- The SP1 task's window ended at 07:00 local.

## Preserved checkpoints and verdicts (main repo `sandbox/`, sha-256 prefix): do not overwrite
| Item | Path | sha |
|---|---|---|
| S1 (parent for any descendant) | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | 3706c477aebb98cd… |
| S4 (failed fire candidate) | `sandbox/sc/s4/survival-sc-S4.pt` | d7d3be47aed8590f… |
| C3 critic | `sandbox/sc/c3/C3.json` | 2006f1a5dd90cc39… |
| SC verdict (S4 NOT LEARNED / retention INCONCLUSIVE) | `sandbox/sc/verdict-sc.json` | d9c70e412a651404… |
| CD verdict (C3-direct NOT USEFUL) | `sandbox/sco/verdict-cd.json` | a67a57c56a359169… |

- The CD data manifest is `analysis/plan-v1/survival-critic-overnight/DATA-MANIFEST-CD.json`, covering 56 files.
- `sandbox/sc` is the immutable SC record.
- `sandbox/sco` is this run's copy. It is now terminal and read-only by convention.

## Live: untouched
- `logs/layers/patches/survivala-current.json` → `survival-a0-empty.pt`, version a0.
- No restart, deploy, promotion or hold change, and no Codex or external teacher.

## Facts the AWR owner may need (not instructions)
- On fire fields, S1 goes into a flagged direction on only 13.6 % of states where a fire-free option exists, so the headroom is small.
- The per-move fire penalty is about +1.5 HP over 4 steps and does not grow at longer horizons (`horizon-probe.json`), against an episode SD of about 5–8 HP.
- The closest outcome-weighted precedent (loop-rethink lr1) failed through baseline defects. An AWR design needs a state-dependent value baseline, not a constant one.
- C3 is a learned state-action damage predictor, but its own argmin was NOT a better policy than S1. Using it as the AWR value or baseline is a separate question from using it as a teacher.

Relinquished 2026-12-01. This session starts no new experiment.
