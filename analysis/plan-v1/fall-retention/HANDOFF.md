# MindBot FALL → successor: handoff (2026-12-04)

From session "MindBot — fall learning and retention" (FALL), which is **TERMINAL**. This handoff starts no experiment, training,
deployment or world generation.

- **Full result:** `C:/Users/hrisch/Documents/mindbot-fall-retention-result-20261203.md`. Repo copy: `analysis/plan-v1/fall-retention/RESULT.md`.
- **Successor's conditional brief:** `C:/Users/hrisch/Documents/mindbot-multicycle-conditional-execution-20261203.md`.

## 0. Explicit relinquishment

FALL **relinquishes all runtime and GPU ownership** as of this handoff:

- sandboxes `sandbox/fall-arr`, `sandbox/fall-nat` and `sandbox/fall-ret`;
- ports 25630–25633, 25640–25643 and 3050–3052;
- the RTX 3060.

FALL has **no running process, no pending or queued job, no monitor or watcher, no lock and no seed reservation**. It will start nothing
further.

- **Records stay read-only:** `FROZEN.json`, `CANDIDATE.json`, `*-SCORE-*.json`, `FIT-REPORT.json`, `ROWS-REPORT.json`, `PROTOCOL.md`,
  `RESULT.md` and `STATUS.md` in `analysis/plan-v1/fall-retention/`, plus the `runs/`, `eval-*` and `jobs-*` outputs in the fall
  sandboxes.
- **Reuse:** copy and rename the tools; write new homes and file names. All FALL verdicts stand as one look each.
- **Authority:** nothing here authorizes promotion or live change. The successor acts only under its own brief.

## 1. Exact verdicts (each scored once)

**Fall test** (`FALL-TEST-SCORE.json`, 40/40 pairs, 0 lost): **NO CLEAR DIFFERENCE**.

| Group | fa1 vs F1 fall harm | Paired mean (CI), p2 |
|---|---|---|
| Hazard pairs (32) | 217 vs 217 HP | 0.00 (−0.75, +0.75), 1.0 |
| A, in-family (14) | 105 vs 93 | +0.86, .25 |
| U, unseen (18) | 112 vs 124 | −0.67, .14 |
| Safe controls (8) | 0 vs 0 | — |

- Deaths 0 vs 0.
- Guards (b) cells (.94 / .99), (c) controls and (d) authority (.887) held. Guard (a), the effect, failed.
- Mechanism: Survival walks into near drops, fa1 .048 vs F1 .037.

**Arena retention** (SP4E rule, δ 1.5, 24 jobs and 48 clusters each):

| Reference | File | Verdict | Mean | Upper 95 % | Deaths fa1 / ref |
|---|---|---|---|---|---|
| S1 (seed 5252) | `RETENTION-SCORE-fa1-vs-s1.json` | **INCONCLUSIVE** (deaths guard) | −0.32 | +0.38 | 1 / 0 |
| F1 (seed 9292) | `RETENTION-SCORE-fa1-vs-f1.json` | **RETAINED** | −0.44 | +0.82 | 0 / 0 |

**Natural fresh worlds** (`GAMEPLAY-SCORE-nat1.json`, 20/20 ok, 1 allowed restart): **NO CLEAR DIFFERENCE**.
- Primary −26.1/ep (CI −121.8 … +69.5), p2 .545.
- Deaths 78 vs 86; fall deaths 4 vs 3.
- Authority fa1 .749 / F1 .728; effective .606 / .599.

**Skill stacking: not shown.**

## 2. Checkpoints (read only, sha256 re-verified 12-04 ~01:35Z)

| Name | Lineage | Canonical file | sha256 |
|---|---|---|---|
| **fa1** | F1 + ONE own fall-consequence update (FALL) | `sandbox/fall-arr/fit/survival-fall-fa1.pt` | `73add251c4cf204e91b66a388b7b94ce2c75b2cedd9390dd2eabddd2a7feb551` |
| **F1** | D + one on-policy update (RG) | `sandbox/rg/f1/fit/survival-rg-f1.pt` | `16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1` |
| D | S1 + one update (EXU; rejected by EXU validity) | `sandbox/exu/fit/survival-exu-d1.pt` | `7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965` |
| **S1** | arena zombie skill | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | `3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c` |
| a0 (live) | empty adapter | `logs/layers/patches/survival-a0-empty.pt` | `7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a` |
| Gather v5 | — | `sandbox/fr/code/logs/layers/patches/gather-v5.pt` | `e04be66a4f263b6fa478cd49c366680ad0c20e7ee69c011d6a9ffb33191e3fd4` |

- **Served copies of fa1:** `sandbox/fall-{arr,nat,ret}/code/logs/layers/patches/survival-fall-fa1.pt`, all with the same sha.
- **Lineage:** S1 → D → F1 → fa1.
- **Adapter config:** LoRA r16/α32, blocks 20–27, Qwen3-1.7B 4-bit, view `survivala`; 4,980,736 trainable parameters.
- **fa1 fit:** 41 GPU-min, 300 steps, integrity PASS (`FIT-REPORT.json`).

**Facts for the successor's parent choice** (the choice is the successor's):
- **F1** has replicated narrow zombie retention vs S1 (RG seed 8383, FR seed 4747).
- **fa1** has one registered failed new-skill result, retention vs S1 INCONCLUSIVE (one arena death), retention vs F1 RETAINED, a −z
  arena move skew (.50 vs S1 .35), and tiny offline drift from F1 (anchor TV .036, replay TV .015).

**Live pointers** (unchanged, never touched): `survivala-current.json` → a0; `gathera-current.json` → v5+a0; `makea-current.json` → a0.
Nothing was promoted.

## 3. Agent tree and body (sandbox only)

- **Tree:** `make_agent.js` builds tree **`05ead80009457a4f00f797040cefcb93b7edd13c8e833da1934e2a0a52d632db`** from the model-directed tree
  `623e3021…` (commit 7d25fc3 in worktree `.claude/worktrees/model-directed`; not edited).
- **Env-gated changes** (identical in all arms; off means unchanged):
  - `MINDBOT_DROP_SENSE=on`: fact-only ground words in Survival's question, and `aff.ground` in the tick log. Gather gets no ground words.
  - `MINDBOT_WALK_MAX_DROP=64`: model atomic walks may drop, and the walk goal is cleared on return. Hand moves keep the 4-block guard.
- **Fixtures:** `sensor.test.js` 10/10. Physics probe results are in `sandbox/fall-arr/feas-physics.json`.
- **Known issues:**
  - `fall_nat.js`'s passive scoreboard fields (`fcm` / `dmg`) recorded null (a parser mismatch). The arranged runner `fall_arr.js` reads
    them correctly.
  - One unexplained zombie appeared in collection episode c37 (mobs were off).
  - The body rule "set aside after 3 refusals" causes `idle_no_model_act` ticks when trapped.

## 4. Seeds and layouts: ALL CONSUMED (never replay as fresh)

| Seeds | Use |
|---|---|
| Arranged `feas1`–`feas8`, `feasc1` | Feasibility (F1). |
| Arranged A `c01`–`c64` | Collection: train `c01`–`c52`, dev `c53`–`c64`. Contaminated for fa1. |
| Arranged A `t01`–`t14`, U `u01`–`u18`, C `k01`–`k08` | Fall test (both arms). |
| Natural 1203701–1203710 | Natural stage. |
| Arena 5252 | Retention vs S1. |
| Arena 9292 | Retention vs F1. |
| 1203611–620 (FR) | Used as fa1 anchor questions (train 611–618, dev 619–620). |

- **Earlier consumed:** 1201321–332, 1201341–350, 1202401–410; arenas 4747, 6161, 6262, 6363, 8383.
- **Registries:** `analysis/plan-v1/fall-retention/splits.json`; `sandbox/fall-arr/regions.json` (one pristine region per episode id;
  the next free index is recorded there); `sandbox/fall-nat/manifest.json` (worlds and hashes).
- **Arranged-seed namespace:** `scen.js` seeds are strings per family (`A:<seed>`, `U:<seed>`, `C:<seed>`). New ones need new prefixes
  (for example `m1-…`); check `splits.json` and `regions.json`.
- **Numeric seed collisions:** grep `analysis/` and `sandbox/*/manifest.json|state*.json|jobs*`. 5151, 5353, 5454 and 7373 appear in
  old files.

## 5. Sandboxes and reusable tools (copy and rename; do not edit frozen originals)

| Sandbox | Ports | Contents |
|---|---|---|
| `sandbox/fall-arr` | MC 25630, RCON 25640, service :3050 | Flat world `arr`; code (tree 05ead800); `runs/{feas,feas2,feas3,col,test}`; `fit/` (rows, fit-report, fa1); `episodes.jsonl`; `regions.json`; `manifest.json` |
| `sandbox/fall-nat` | MC 25631, RCON 25641, service :3051 | 10 worlds; `runs/nat1` |
| `sandbox/fall-ret` | flat 25632/25642, nat 25633/25643, service :3052 | SP4 code; `jobs-`, `eval-` and `state-fa1-vs-{s1,f1}` |

**Tools** in `analysis/plan-v1/fall-retention/`:

| Tool | Role |
|---|---|
| `make_agent.js` | Agent tree builder |
| `scen.js` | Arranged scenario generator |
| `fall_arr.js` | Arranged-episode runner (`--setup` / `--run`) |
| `arr_score.js` | Per-episode measures |
| `rows_fall.js` | Rows + critic, run-once |
| `train_fall.py` | One fit, refuses a second run |
| `score_test.js` | Fall-test verdict |
| `fall_nat.js`, `fall_genw.js`, `fall_score.js` | Natural-world runner, world generator, scorer |
| `fall_ret.js`, `fall_sp4env.js` | Arena retention (`FALL_REF=s1|f1`) |
| `mk_plans.js`, `freeze.js` | Plans and freeze |

**Timing:**
- Arranged episodes take ≈ 2 min each.
- Arena jobs take ≈ 2.3 min each (24 jobs ≈ 56 min).
- Natural episodes take ≈ 12.7 min each.
- Fit targets for 3,200 rows took 28 min.

## 6. Worktree and git

- **Worktree:** `C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`.
  FALL commits `e5fa307`, `8131049`, `b811c1e`, `8dc1129`, `454b405`, plus the final result/handoff commit (HEAD). Not pushed or merged.
- **Untracked files not FALL's; leave alone:** `agent/src/cortex/__pycache__/`, `analysis/plan-v1/v112/adapters-c2/`,
  `analysis/plan-v1/v115/measure-audit.json`.
- **Stale lock not FALL's:** the worktree-local `logs/layers/write/write.lock` (Nov 27); leave alone.
- **Line endings:** git warns LF→CRLF. `FROZEN.json` hashes were taken on the LF working files.

## 7. Processes, ports, locks, GPU (checked 2026-12-04 ~01:35Z)

| Resource | State |
|---|---|
| java / node | None running |
| Ports 25630–25659, 3050–3059 | Not listening |
| `fall-arr.lock`, `fall-nat.lock`, `fall-ret.lock`, main `logs/layers/write/write.lock` | Absent |
| GPU | 0 %, 622 MiB (desktop only); no compute owner |
| Not FALL's; do not touch | Hermes python 24908; python 22076 (small, not started by FALL); the user's Lunar Client |
| FALL monitors / background tasks | None active |
| Stale pid files (harmless) | `sandbox/fall-*/service.pid.json` |

## 8. Pending jobs

None. FALL is TERMINAL. Nothing is queued, half-run or awaiting scoring.
