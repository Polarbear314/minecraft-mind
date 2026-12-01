# Ownership handoff: whole-creature survival (WSS) → model-directed-loop owner (2026-12-01)

**From:** session "MindBot — whole-creature survival skills 2026-12-01". It **relinquishes** ownership now. It holds nothing and will start nothing further.

**To:** the new session following `C:/Users/hrisch/Documents/mindbot-model-directed-loop-execution-20261201.md`. This owner has not read or acted on that brief.

## Verdict: INTERRUPTED by user direction, not PASS and not FAIL
- **The user's correction (2026-12-01).** The model-chosen "dig in" option carries a handwritten behavioural policy: dig three down, then seal a roof and walls. That is not the requested loop, where actions are chosen and learned primarily through the model's weights.
- **What was stopped.** The user placed `sandbox/wss/STOP`. The runner observed it at the episode boundary: "20:25:50.710Z STOP file present: stopping before the next episode"; "20:25:53.930Z plan collect finished". The current episode (k-1201104) completed and was preserved.
- **Nothing scientific was run on the data.** There were:
  - no rows (`sandbox/wss/rows` does not exist);
  - no gate (`GATE.json` absent);
  - no fit;
  - no `EVAL-FROZEN.json`;
  - no evaluation;
  - no scoring.
- **What does not apply.** The frozen protocol's verdict rules were never applied and do not apply. No engineering or learning claim is made.
- **Do not resume.** Do not run the WSS gate, fit, eval or a collect continuation from this interrupted protocol.
  - `STOP` is left in place on purpose. The runner checks it before every episode, so an accidental `--run` stops before playing anything.
  - Do not remove it unless the new owner deliberately repurposes the sandbox.

## Process, lock, port and GPU state (verified 20:26–20:30Z)
- **Runner:** pid 42176 exited on its own after STOP. It released its own `sandbox/wss/wss.lock`, which is absent. I did not kill or remove anything of its.
- **Service, server, agent:** all exited. Ports 25569, 25579 and 3021 are not listening. No java, layer_service, train or gate process remains.
- **GPU:** 729 MiB used (display only).
- **`logs/layers/write/write.lock`:** absent. It was never taken by this session outside the self-test, which released it.
- **Leftovers:** three orphaned **read-only** `tail.exe -f sandbox/wss/wss.log` processes (pids 2768, 46456, 32020), from this session's expired log monitors. Stopping them was denied by the permission check.
  - They read one log file and can start nothing.
  - They are safe to end whenever convenient.
- **Hermes** python and bash processes are unrelated.
- **Scheduled tasks** (MindBot Deep Dream, SP1, SP2, SP2D, v117 Coordinator) were not touched.

## Worktrees, branches, commits (none merged, none pushed)
- **Records** (`.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`), directory `analysis/plan-v1/whole-survival-ten-skills/`:
  - SKILL-LEDGER, RETROSPECTIVE, DESIGN, PROTOCOL (frozen 19:32:56Z, `PROTOCOL-FROZEN.json`), STATUS, this handoff, `INTERRUPTED.json`;
  - the code: `wss.js`, `wss_score.js` (fixtures 21/21), `gate_wss.js` (8/8), `train_wss.py`, `parity.py`, `devcheck.js`, `makeplans.js` and plans.
- **Agent candidate** (`.claude/worktrees/whole-survival`, branch `claude/whole-survival` @ e745a5f, from control-v2 @ 7795492). Sandbox flags only, default off. Never live.
  - `SHELTER_OPTION=digin` is **the handwritten-policy option the user rejected**.
  - `SURVIVAL_SAMPLE=on`: own-distribution sampling of Survival's acting pick, logged `model_sample`. This is a model-native mechanism that may be reusable.
  - The narrator fact fix: "Open sky above" only when the sky is open. A factual observation correction; may be reusable.
  - Journal fields (`digIn`, `held`).
  - Fixtures 32/32.
- **Untracked files** not created by this session were left as they were (`agent/src/cortex/__pycache__/`, `analysis/plan-v1/v112/adapters-c2/`, `analysis/plan-v1/v115/measure-audit.json`).

## Data (`sandbox/wss/`, preserved; read-only by convention)
- **`manifest.json`:** agent tree f0101a05 (e745a5f), 29 generated worlds hashed (seeds 1201001–002, 1201101–118, 1201201–209), patches hashed. `worlds/wss-<seed>` are pristine snapshots.
- **`episodes.jsonl`** (ledger) and `runs/<plan>/<id>/`. Each holds `episode.json`, the agent log, journal `logs/` (ticks, questions, deaths), `gt.jsonl` (RCON observer), `server.log`, and world/vault before and after.
  - **DEV (unscored):**
    - d1-C-1201001: early-ended by the runner's RCON cross-over bug, so its gt rows are unreliable.
    - d2-P-1201002: killed mid-episode during the DEV fix, so it is partial and NOT in the ledger.
    - d4-C, d7-C, d8-P, d9-H: complete.
  - **COLLECT, P body (a0 + digin + sampling), all `ok`:** k-1201101, k-1201102, k-1201103, k-1201104. That is 4 of the 18 planned, all train seeds, about 50 gameplay-min. Seeds 1201105–118 and every EVAL seed 1201201–209 are **unplayed**: still fresh and never seen by any model.
- **Self-test only:** `selftest/survival-wss-d1.pt` (sha e7651efe…). It has 3 steps, was never served and is **not a candidate** despite its file name. Its `selftest/fit-report.json` sits beside it.
- **Inherited caveat:** the collected rows were produced on a body carrying the rejected dig-in option, so they are not clean data for a weight-only loop. Their Survival decisions are still genuine a0 own-distribution samples with exact logged questions (joins 100 %).

## Checkpoints (re-hashed at handoff, unchanged)
| Item | sha-256 |
|---|---|
| S1 `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c |
| a0 `survival-a0-empty.pt` (= make/gather a0; sandbox copies identical) | 7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a |
| Gather v5 `gather-v5.pt` | e04be66a4f263b6fa478cd49c366680ad0c20e7ee69c011d6a9ffb33191e3fd4 |
| Live `survivala-current.json` → a0 | ac0b174e3186e9888f65d96fa085370f9808c11eba4f24836d194b7ee212de50 |
| Live `gathera-current.json` → v5+a0 | ea520faf7252c739c77877d2e9b657b0db0015514533c24b5b5cfa1aae20aa70 |
| Live `makea-current.json` → a0 | 9d749c4f3832cc14c0d4d3609e9df776987ce5568e7c713681a69de7eff696a2 |

This session created no policy weights other than the self-test file.

## Live: untouched
- No start, restart, world, pointer, hold or promotion change.
- `.env` secrets were not printed: only the non-secret keys were copied into the sandbox env, as earlier runners did.
- No Codex or external teacher. No push or merge.

## Facts the successor may use (evidence, not instructions)
- **Earlier whole-creature nights** (control-v2, 14 episodes): enclosed on 5 of about 7,400 ticks. Survival "stay" was 70–85 % of night answers. Gather got about 3–6 % of ticks and Make about 0.2 %.
- **Survival a0 at dusk:** about 13 % on "dig in". Once sealed in, it chose "step up" and broke its own roof (d7).
- **Hand flee emergencies** took about 40–48 % of night ticks in every arm (d7, d8, d9, k-1201101). Any > 70 % all-tick model-authority target must face this reflex share.
- **Letter-position bias:** the 1.7B is strongly biased by option order. The service's 2-order average is a noisy estimate of its distribution, so use multi-order averages for targets and validity.
- **Serving parity:** `parity.py` shows the trainer equals the sandbox service exactly for the same option order.

Relinquished 2026-12-01.
