# MindBot — retention and gameplay (RG): handoff to the fresh-world replication successor, 2026-12-02

From session "MindBot — retention and gameplay" (RG). RG is TERMINAL. This handoff starts no experiment, training, deployment or world generation.
Result: `Documents/mindbot-retention-gameplay-result-20261202.md` (= `analysis/plan-v1/retention-gameplay/RESULT.md`).

## 1. Explicit relinquishment
RG **relinquishes all runtime and GPU ownership** to the user-authorized successor, "MindBot — fresh-world replication".
- This covers `sandbox/rg` (gameplay) and `sandbox/rg-ret` (arena), their ports (3035, 3036, 25592, 25593, 25602, 25603) and the GPU (RTX 3060).
- RG will start no process, take no lock and use no GPU after this commit.
- **Records stay read-only.** The successor may reuse the sandboxes' code, worlds and patches, but must not rewrite RG's frozen records. Those are the files in `analysis/plan-v1/retention-gameplay/` (PROTOCOL.md, `*-FROZEN.json`, `*-SCORE-*.json`, RESULT.md, STATUS.md) and the `sandbox/rg*/runs|eval-*|jobs-*` outputs. Write new outputs under new names.
- **EXU's rejection of D stands.** RG's verdicts stand as one look each.

## 2. Checkpoint identities (sha256, checked 2026-12-02 at handoff)
| Name | File(s) | sha256 |
|---|---|---|
| **F1** = D + one on-policy own-consequence update (RG Stage C) | `sandbox/rg/f1/fit/survival-rg-f1.pt`; served copies `sandbox/rg/code/logs/layers/patches/survival-rg-f1.pt`, `sandbox/rg-ret/code/logs/layers/patches/survival-rg-f1.pt` | `16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1` (all 3 copies) |
| **D** = EXU candidate (rejected by EXU's validity check) | `sandbox/exu/fit/survival-exu-d1.pt` (EXU's, read-only); served copies `sandbox/rg{,-ret}/code/logs/layers/patches/survival-rg-d1.pt` | `7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965` |
| **S1** = parent (SP3 a1) | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` (SP4's, read-only); served copies `sandbox/rg{,-ret}/code/logs/layers/patches/survival-rg-S1.pt` | `3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c` |
| **a0** = empty adapter | live `logs/layers/patches/survival-a0-empty.pt`; served copies `sandbox/rg{,-ret}/code/logs/layers/patches/survival-a0-empty.pt` | `7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a` (identical to make-a0-empty.pt and gather-a0-empty.pt) |

- **Base model**: Qwen3-1.7B 4-bit, LoRA r16, blocks 20–27, view `survivala`, argmax, atomic body.
- **RG patch labels as served**: `S1`, `d1`, `f1`, `a0`. The agent tree in `sandbox/rg/code` is 623e3021 (model-directed @ 7d25fc3); the exact identities are in `sandbox/rg/manifest.json`.
- **Live pointers** (read only; never changed by RG):

  | Pointer | Points to | sha256 of the pointer file |
  |---|---|---|
  | `logs/layers/patches/survivala-current.json` | a0 | `ac0b174e…de50` |
  | `gathera-current.json` | gather-v5.pt `e04be66a…3fd4` + a0 | `ea520faf…aa70` |
  | `makea-current.json` | a0 | `9d749c4f…96a2` |

  `survival-current.json` (v29) and `adapters/survival-adapter-current.json` (a3) are older, non-a-view pointers; RG left them alone.

## 3. Seeds: used and reservation status
| Seeds | Status |
|---|---|
| 1201341–1201350 | **CONSUMED** (RG Stage A: D/P/U). Also the source of F1's rows (train 341–348, dev 349–350), so they are contaminated for F1. |
| 1202401–1202410 | **CONSUMED** (RG Stage C: F1 vs D). |
| Arena 6363 | **CONSUMED** (Stage B, D vs S1). |
| Arena 8383 | **CONSUMED** (Stage C, F1 vs S1). |
| Arena 6262 | Used for the SP4E-fidelity check. |
| 1201321–1201332, 6161 | Previously used (MDL/EXU era). |

- **Reservations**: RG holds **no** reserved or unused seeds. The successor must generate and register its own fresh seeds.
- **Collision check**: before choosing new seeds, check the other sandboxes and records (`grep -r <seed> analysis/ sandbox/*/manifest.json`), because earlier owners also used seeds. 6464 was found to be referenced elsewhere.
- **Already generated**: `sandbox/rg/manifest.json` worlds hold 1201341–350 and 1202401–410. All are consumed, so do not replay them as "fresh".
- **Generator for new worlds**: `analysis/plan-v1/retention-gameplay/rg_genf.js` is the pattern (MDL `gen()`: level-seed, start, 15 s, stop, snapshot, spawn centre, hash into manifest, no player joins). Copy it under a new name with new seeds. Do not edit the original, which is a frozen record.

## 4. Jobs, processes, ports, locks, GPU (checked at handoff)
- **Processes**: no java.exe or node.exe running. Python 24908 and 52316 are Hermes (gateway and gateway client), unrelated; leave them alone.
- **Old tail processes**: several stale `tail -f` processes from earlier sessions (sp1/sp4e/sp5/border/lr logs, Nov 27–30) are not RG's. Leave them alone.
- **Background tasks**: RG's last two (a log watcher and a hashing `du`) were stopped at handoff. No RG task remains.
- **Ports** 3035, 3036, 25592, 25593, 25602, 25603: none listening.
- **Locks**: `sandbox/rg/rg.lock`, `sandbox/rg-ret/rg-ret.lock` and `logs/layers/write/write.lock` (main checkout) are all absent.
- **Stale pid file**: `sandbox/rg/service.pid.json` names pid 8572 (2026-12-02T14:53Z), which is no longer running. It is safe to overwrite when you start the service.
- **GPU**: RTX 3060, 700 MiB used / 4 % utilisation from desktop apps only; no CUDA/python compute owner. F1's fit used 34 of RG's 120 GPU-min. That budget does not transfer: the successor works under its own brief's budget.

## 5. Worktree and dirty files
- **Worktree**: `Documents/minecraft-mind/.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`. HEAD was 4e0473c (RG TERMINAL) before this handoff commit. Not pushed, not merged into main.
- **Leave alone**: the untracked paths below are pre-existing and not RG's:
  - `agent/src/cortex/__pycache__/`
  - `analysis/plan-v1/v112/adapters-c2/`
  - `analysis/plan-v1/v115/measure-audit.json`
- **Leave alone**: the stale `logs/layers/write/write.lock` (Nov 27) **inside this worktree** is not RG's.
- **Locks RG's tools take**: `train_f.py` takes `write.lock` in the main checkout's `logs/layers/write/` as owner "retention-gameplay". It is absent now.

## 6. Reusable tooling (copy and rename; don't edit the frozen originals)
- **Gameplay**:
  - `rg.js --run <plan.json>` (episode runner; plans `plans/d1.json`, `plans/f1.json`).
  - `rg_score.js verdict <tag> <arms…>` (paired-by-seed primary = harm + 20·deaths, t95 CI, exact sign-flip p2; authority via `mdl_score.catOf`; effective authority).
- **Arena**:
  - `RG_CAND=<tag> node rg_ret.js run|score` (SP4E rule δ 1.5 damage/10 s, ≥ 38 clusters).
  - `rg_sp4env.js` (fidelity 24/24 at seed 6262).
- **Serving check**: `smoke_serving.js` (served-patch identity).
- **Registration**: `freeze.js` and `freeze_f.js` (write protocol and candidate hashes before play).

## 7. What the successor is replicating (from RESULT.md)
- **D vs S1** (10 worlds): primary −136/episode [−233, −40], p2 .021.
- **D vs a0**: −148, p2 .031.
- **F1 vs D**: −84 [−168, +0.7], p2 .051 (not claimed).
- **F1 arena** at 8383: RETAINED. **D arena** at 6363: INCONCLUSIVE.
- **Authority**: above 0.70 in all arms. **Effective authority**: below 0.70 except S1, caused by an edge-direction interface blocker. Not fixed: that is the user's decision.
- **Rule from the brief**: score with independent episodes as the unit, not individual ticks.
