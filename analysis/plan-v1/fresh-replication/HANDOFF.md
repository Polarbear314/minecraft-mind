# MindBot FR → fall-avoidance successor: handoff (2026-12-03)

From session "MindBot — fresh-world replication" (FR), TERMINAL. Successor: a NEW session to train and test fall avoidance while retaining zombie avoidance (user request, 2026-12-03).

## 0. Explicit relinquishment

FR **relinquishes all runtime and GPU ownership** to the successor as of this handoff:

- sandboxes `sandbox/fr` and `sandbox/fr-ret`;
- ports 25610, 25611, 25612, 25620, 25621, 25622, 3040, 3041;
- the RTX 3060.

FR has **no running process, no pending job, no watcher, no lock and no reservation**. FR will not start any further experiment, run or deployment.

Prior owners already relinquished their resources: RG handed off at commit `fcb1633`, and EXU at `038ee5f`.

**The successor needs its own authorization** for any training. The FR brief authorized evaluation only. Nothing here authorizes promotion or any live change.

## 1. Result being handed off (read only)

**Gameplay, 10 fresh worlds, primary = harm + 20 × deaths:**
- F1 vs S1: NO CLEAR DIFFERENCE (−58.5/ep, CI −150..+34, p2 .188).
- D − S1: not replicated (p2 .191).
- F1 − D: p2 .557.
- F1 − a0: less harm (Holm .031). S1 − a0: less harm (Holm .047).

**Arena zombie avoidance, F1 vs S1 at seed 4747:** RETAINED. Mean −0.47, upper bound +0.49 < δ 1.5, 0 / 0 deaths.

**Authority:**
- Decision authority: F1 .793, D .805, S1 .826, a0 .766.
- Effective authority: F1 .654, D .680, S1 .735, a0 .652. Only S1 is above .70.

**Records:**
- Full report: `C:/Users/hrisch/Documents/mindbot-fresh-world-replication-result-20261202.md`.
- Repo: `analysis/plan-v1/fresh-replication/` (RESULT.md, STATUS.md, GAMEPLAY-SCORE-fr1.json sha 0654fed7…, RETENTION-SCORE-f1.json sha 876de7a4…, FR-FROZEN.json, PROTOCOL.md).
- All FR files are frozen records. Copy and rename them; do not edit them.

**Fact relevant to fall avoidance.** Across all 288 FR deaths (40 dusk/night episodes, `sandbox/fr/runs/fr1/*/server.log`), **none was a fall death**:

| Cause | Deaths |
|---|---|
| Zombie | 134 |
| Skeleton | 63 |
| Spider | 59 |
| Drowned (mob) | 15 |
| Creeper | 14 |
| Cave Spider | 1 |
| drowned | 1 |
| "died" | 1 |

- **Fall harm is not measured.** FR's scorer (`fr_score.js`) does not separate fall damage from other harm, and the tick logs do not record a damage cause.
- **The successor needs its own measure.** It must define and validate a fall-damage measure (for example from a server-side damage source or a y-drop / health-drop join) before any fit.

## 2. Checkpoints (exact paths, sha256), all read only

| Arm | Lineage | Canonical source | sha256 |
|---|---|---|---|
| **F1** | D + one on-policy own-consequence update (RG Stage C) | `C:/Users/hrisch/Documents/minecraft-mind/sandbox/rg/f1/fit/survival-rg-f1.pt` | 16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1 |
| **D** | S1 + one own-consequence update (EXU; rejected by EXU validity) | `C:/Users/hrisch/Documents/minecraft-mind/sandbox/exu/fit/survival-exu-d1.pt` | 7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965 |
| **S1** | a0 + SP3 arena zombie-avoidance training | `C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c |
| **a0** (live) | Empty adapter, B = 0 | `C:/Users/hrisch/Documents/minecraft-mind/logs/layers/patches/survival-a0-empty.pt` | 7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a |
| Gather v5 | Same in every arm | `sandbox/fr/code/logs/layers/patches/gather-v5.pt` | e04be66a4f263b6fa478cd49c366680ad0c20e7ee69c011d6a9ffb33191e3fd4 |

**Copies in the FR sandboxes** (hashes re-verified 2026-12-03):

| Location | Files |
|---|---|
| `sandbox/fr/code/logs/layers/patches/` | survival-rg-f1.pt, survival-rg-d1.pt, survival-rg-S1.pt, survival-a0-empty.pt, gather-v5.pt |
| `sandbox/fr-ret/code/logs/layers/patches/` | survival-rg-f1.pt, survival-rg-S1.pt |

**Lineage and config:**
- Lineage is S1 → D → F1 (meta parentSha chain verified).
- All adapters are LoRA r16 / α32 on blocks 20–27, 7 targets, 56 pairs, on Qwen3-1.7B 4-bit, view `survivala`.
- A-matrix distance from a0: S1 2.75, D 4.56, F1 6.03.

**Live pointers** (unchanged, read only, never touched by FR):

| Pointer | Points to | Last modified |
|---|---|---|
| `logs/layers/patches/survivala-current.json` | a0 | 2026-11-26 |
| `gathera-current.json` | v5+a0 | 2026-11-25 |
| `makea-current.json` | a0 | 2026-11-25 |

## 3. Worktree and git

- **Worktree:** `C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`, HEAD `e5adcaa` (FR TERMINAL) plus this handoff commit. Nothing has been pushed or merged.
- **Dirty / untracked:** not FR's; leave alone.
  - `agent/src/cortex/__pycache__/`
  - `analysis/plan-v1/v112/adapters-c2/`
  - `analysis/plan-v1/v115/measure-audit.json`
- **Stale lock:** `.claude/worktrees/recursing-colden-0f7e92/logs/layers/write/write.lock` predates FR; leave alone.
- **Line endings:** Git warns LF→CRLF. FR-FROZEN hashes were taken on LF working files; re-hash the working files, not a fresh checkout.
- **Agent tree:** all FR/RG/EXU/MDL sandboxes serve agent tree `623e3021` @ `7d25fc3` (model-directed). This is an atomic body with `MINDBOT_ACTS=atomic`, `MINDBOT_CONTROL=model` and argmax. The agent's `hand_emergency` / `hand_survive` reflexes count as hand ticks.

## 4. Seeds and layouts: all CONSUMED (never replay as fresh)

| Seeds | Use |
|---|---|
| 1203611–1203620 | FR gameplay (4 arms each) |
| Arena 4747 | FR arena retention F1 vs S1 (`testSet(4747,'q',['QA','QB'],48)`) |
| 1201341–1201350 | RG Stage A. Also F1's training rows (train 341–348, dev 349–350). 1201341 was reused as FR's uncounted smoke world. |
| 1202401–1202410 | RG Stage C |
| Arena 6363, 8383 | RG arena (D, F1) |
| Arena 6262 | SP4E fidelity check (FR, RG) |

- **Where they live:** manifests are `sandbox/fr/manifest.json` (11 worlds incl. smoke) and `sandbox/rg/manifest.json`. FR's scan method is in `analysis/plan-v1/fresh-replication/SEED-CHECK.json`.
- **No reservations.** FR holds no reserved or unused seeds.
- **Choosing new seeds:** run a collision scan first (`grep -r <seed>` over `analysis/` and `sandbox/*/manifest.json`, plus logs). 4747 matched only unrelated numeric tokens.
- **Fall-test layouts:** none exist. FR never built a fall/cliff layout.
  - The arena (`fr_sp4env.js` / SP4E) is flat 2-D with no height hazards.
  - A fall layout must be newly generated and registered by the successor.

## 5. Sandboxes

| Sandbox | Purpose | Ports | Contents |
|---|---|---|---|
| `sandbox/fr` | 3-D gameplay | MC 25610, RCON 25620, service :3040 | code/ (agent copy + patches), server/, worlds/, runs/fr1 (40 episodes: agent.log, episode.json, gt.jsonl, logs/, server.log, world-after, vault-after), runs/smoke, manifest.json, episodes.jsonl (ledger), fr.log, run_fr.out |
| `sandbox/fr-ret` | Arena retention | flat 25611/25621, nature 25612/25622, service :3041 | code/, jobs-f1 (24 jobs), eval-f1, fidelity-6262, server-flat, state-f1.json, setup.json, fr-ret.log |

**Tools** (all in `analysis/plan-v1/fresh-replication/`, generated from RG's by `make_fr.py`):

| Tool | Role |
|---|---|
| `fr.js` | `--setup` / `--run <plan>` / `--status` |
| `fr_genw.js` | World generator |
| `fr_score.js` | Scorer (catOf authority, effective authority, paired t95 / sign-flip) |
| `fr_ret.js` | `setup` / `run` / `score` |
| `fr_sp4env.js` | SP4E arena environment |
| `fr_plan.js` | Williams-square planner |
| `fr_smoke.js` | Serving smoke |

- **Retaining zombie avoidance:** reuse `fr_ret.js`'s pattern for the "retain zombie avoidance" test. Use a new seed and a new copied tool name.
- **Do not reuse FR's homes.** They hold scored records. The successor should create new homes (e.g. `sandbox/fall`, `sandbox/fall-ret`) and new ports, and not write into `sandbox/fr*`.

## 6. Processes, ports, locks, GPU (checked 2026-12-03 ~09:1xZ)

| Resource | State |
|---|---|
| java / javaw / node | None running |
| `sandbox/fr/service.pid.json` | Names pid 45012; that process has exited (stale file, harmless) |
| Ports 25610–25622, 3040, 3041 | Not listening |
| fr / fr-ret locks | None (`fr.lock`, `fr-ret.lock` absent) |
| Other `session.lock` files under `sandbox/` | Old Minecraft world locks from earlier owners (episodes/spreadcheck, n3d, snapshot/n1-*, terrarium, spawnrepro). Not FR's. |
| GPU (RTX 3060) | No FR process. At check: 38 % util, 753 MiB, from non-FR desktop use. Verify with `nvidia-smi` before a fit. |
| Not FR's; do not touch | Hermes python 24908 (gateway) and 43988 (Hermes ticket helper, started 08:09Z); the user's Lunar Client |
| Background tasks / watchers / scheduled jobs | None. All FR watchers have been stopped. |

## 7. Pending jobs

None. FR is TERMINAL. Nothing is queued, half-run or awaiting scoring.
