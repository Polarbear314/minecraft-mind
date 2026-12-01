# Survival-cumulative owner handoff: relinquished (2026-12-01, after 05:06Z)

Session "MindBot — cumulative Survival" relinquishes mission and experiment ownership. The user requested a new overnight Survival session. Its brief is `C:/Users/hrisch/Documents/mindbot-overnight-survival-critic-execution-20261201.md`, which covers the C3 diagnostic and the conditional follow-through.

This session started **no** diagnostic and no further run.

## State verified at handoff
**Worktree and branch.** `.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`.
- Latest result commit is 036ac97; this handoff is committed on top of it.
- Not merged, not pushed.
- Dirty state: only the three pre-existing untracked paths that belong to other sessions (`agent/src/cortex/__pycache__/`, `analysis/plan-v1/v112/adapters-c2/`, `analysis/plan-v1/v115/measure-audit.json`). They are left untouched.

**Processes.** None. There is no run_sc, scenv, layer_service, java server or trainer process.

**Ports.** 25565, 25572, 25582, 3010 and 3018 are not listening.

**Locks.**
- No `logs/layers/write/write.lock`. The SC fit released it; it never held it for inference.
- No `sandbox/sc/run_sc.lock`.
- The runner finished (`sandbox/sc/state.json` has `finished`) and would refuse to rerun.

**Live.** Untouched and still down. The pointers are unchanged: Survival a0 7726510…, Gather v5 e04be66a… + a0, Make a0. `survivala-current.json` sha is ac0b174e….

## Frozen verdict (preserve; do not rescore)
- `sandbox/sc/verdict-sc.json` sha d9c70e412a65140413e163b80b917f2f68dd9526e69221c0051f4dc2bd5955fa.
- **FAIL:** new skill NOT LEARNED (−0.39, p = .32); retention INCONCLUSIVE (U 1.79 > δ 1.5).
- A copy is in this directory.
- The result report is `C:/Users/hrisch/Documents/mindbot-survival-cumulative-result-20261130.md`.

## Checkpoints and data (all preserved)
| Item | Location | sha256 |
|---|---|---|
| S1 (parent) | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt`; served copy `sandbox/sc/code/logs/layers/patches/survival-sp4-S1.pt` | 3706c477… |
| S4 (failed candidate) | `sandbox/sc/s4/survival-sc-S4.pt`; served copy in the same patches dir | d7d3be47aed8590f662313131ce2613682b748f53b58ce8a0080053ac810e612 |
| C3 critic | `sandbox/sc/c3/C3.json` (+ `.pt`, `c3-report.json`) | 2006f1a5dd90cc3943f243cfc7a0f242636d8302b72f060866e697f4fbb0bb7d |
| C1, S2, S3, C2 | unchanged (see RETROSPECTIVE §0) | — |
| Collection | `sandbox/sc/collect/collect-all.jsonl` | 03a0ecd63881… |
| S4 targets | `sandbox/sc/s4/s4-targets.json` | — |
| Held-out evaluation | `sandbox/sc/eval/` (48 files, 384 episodes) + `sandbox/sc/jobs-eval/` (read-only) | — |

**Dev records:** `sandbox/sc/probe`, `probe-fire-v0`, `dev/need-check.json`.

**Worlds:**
- `sandbox/sc/server-flat` (soul-fire layouts FA/FB/FC/FT/FU, QE/QF);
- `server-flat-fire-v0` (archived).
- The dev layout FC is the one used only for probes and the need check.

**Sandbox ports:** MC 25572 / RCON 25582, service :3018.

**Note for the new owner.** FT/FU and QE/QF and seeds 7171 and 7575 are now **consumed**. Any later held-out test needs fresh layouts and seeds.
