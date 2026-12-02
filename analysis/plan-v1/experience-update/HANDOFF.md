# MindBot EXU → successor handoff (2026-12-02 UTC)

**Ownership: RELINQUISHED.** The EXU session ("MindBot — experience to weights", branch `claude/recursing-colden-0f7e92`) gives up all execution ownership of the EXU sandboxes, the candidate and the reserved seeds to the successor session. The user's request is sandbox behavioural testing of candidate D and S1 retention. EXU will start nothing further.

**EXU verdict, unchanged.** The candidate was REJECTED by the registered post-fit validity check. The checks and results:

| Check | Result |
|---|---|
| dev move toward target | −37.9 % |
| non-threat anchor TV | 0.453 > 0.15 |
| replay TV | 0.059 ok |

No gameplay or retention test ran under EXU. Any test of D is a **new, separately registered experiment**. It is not a continuation of EXU's protocol, and it must not rewrite EXU's verdict or records.

The full result is in `C:/Users/hrisch/Documents/mindbot-experience-update-result-20261201.md`.

## 1. Weights (sha256, verified at handoff)
| Item | Path | sha256 |
|---|---|---|
| Parent S1 (frozen original) | `C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | `3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c` |
| Parent S1 (EXU sandbox served copy) | `…/sandbox/exu/code/logs/layers/patches/survival-exu-S1.pt` | `3706c477…2973c` (identical) |
| Baseline a0 (EXU sandbox) | `…/sandbox/exu/code/logs/layers/patches/survival-a0-empty.pt` | `7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a` |
| **Candidate D (REJECTED, never served)** | `C:/Users/hrisch/Documents/minecraft-mind/sandbox/exu/fit/survival-exu-d1.pt` | `7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965` |

**Runner caveat:** D was never copied into the EXU patches directory. `sandbox/exu/fit/fit-report.json` has no `servedCopySha`, so `exu.js`'s `EXPECT().d1` resolves to `'none'` and arm D will refuse.

`eval_freeze.js` exits with code 2 on `validity.PASS=false`. That is by design. Do not edit EXU's records to bypass it.

A successor should:
- register its own protocol;
- copy D into its **own** sandbox;
- check D's sha against the value above.

## 2. Worktrees and files
**Records worktree:** `C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92` @ **ccb5be2**, plus this handoff's commit. Nothing is pushed.

Untracked items that pre-date EXU and are not EXU's (leave them alone):
- `agent/src/cortex/__pycache__/`
- `analysis/plan-v1/v112/adapters-c2/`
- `analysis/plan-v1/v115/measure-audit.json`

**Agent worktree:** `claude/model-directed` @ 7d25fc3, clean, unmodified by EXU. EXU's served agent tree is the copy in `sandbox/exu/code` (tree 623e3021).

**EXU records:** `analysis/plan-v1/experience-update/`. These are frozen and append-only for history.

| Item | Location |
|---|---|
| Protocol and freeze records | `PROTOCOL.md`, `PROTOCOL-FROZEN.json`, `AMENDMENT-1.json` |
| Status and outputs | `STATUS.md`, `FIT-REPORT.json`, `ROWS-REPORT.json`, `RESULT.md` |
| Runners | `exu.js` (gameplay: P=S1 / D / U=a0), `exu_ret.js` (retention), `exu_score.js`, `plans/eval.json` |
| Driver script | `run_all.sh`, never executed |

## 3. Sandboxes (EXU-owned until now; handed over)
**`sandbox/exu`:**
- Ports: MC 25586, RCON 25596, service :3031.
- Contents:
  - `rows/` (sha 35bbf942…);
  - `fit/` (the D adapter, logs and fit-report);
  - `worlds/exu-1201341 … exu-1201350`, hash-equal to MDL's manifest and **unplayed**;
  - `code`, `server`, `vault-snapshot`.

**`sandbox/exu-ret`:**
- Ports: MC 25587, RCON 25597.
- This is the SP4E arena copy. `setup.json` and `fidelity-6262/` hold a 24/24 byte-match of SP4E's job generator at seed 6262.

**Do not modify** these:
- MDL (`sandbox/mdl`), WSS, SP4/SP4E sandboxes or records;
- live `logs/layers/patches`;
- any served pointer.

## 4. Reserved, still-fresh seeds (never played by anyone)
- **Gameplay eval:** 1201341–1201350 (MDL-reserved, passed to EXU, unused).
- **Arena retention layout:** seed 6363. SP4E used 6161 and 6262, so those are spent. EXU's records already name these seeds as reserved for D/S1. A successor using them should cite that and not claim them as newly chosen.
- **Already used and not fresh:** EXU/MDL train 1201321–329, dev 1201330–332, and S1's SP3 arena episodes.

## 5. Processes, locks, GPU at handoff (checked 2026-12-02)
| Item | State |
|---|---|
| EXU processes | None. No java and no node process. |
| Listening ports | None of 25586, 25596, 3031, 25587, 25597. |
| Python | 24908 and 45372 are Hermes gateway and ticket helper processes. They are unrelated; leave them alone. |
| EXU locks and STOP | No `exu.lock` or `STOP` in `sandbox/exu` or `sandbox/exu-ret`. |
| Main repo `logs/layers/write/` | No active `write.lock`, only `*-released-*` history files. |
| Worktree `logs/layers/write/write.lock` | A stale ignored file dated 2026-11-27 (by `preserve_eval`, pid 8504). It is not EXU's and not the live lock; left as is. |
| GPU | No compute process; 762 MiB of desktop use. EXU holds no GPU claim. |
| Live system | Untouched by EXU: no start, restart, deploy, promotion or hold change. |

EXU's execution ownership ends with this file.
END_EXU_HANDOFF
