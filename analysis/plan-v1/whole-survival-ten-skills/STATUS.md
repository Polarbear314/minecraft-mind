# Whole-creature survival, ten skills: STATUS (authoritative current scope)

**Owner:** session "MindBot — whole-creature survival skills 2026-12-01".
- Worktree: `.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`.
- Brief: `C:/Users/hrisch/Documents/mindbot-whole-survival-ten-skills-execution-20261201.md`.

**Scope:** ONE bounded whole-creature sandbox increment.
- Ten-skill evidence ledger.
- A first-night whole-creature task in fresh generated worlds.
- A matched baseline-vs-candidate gameplay comparison with frozen weights.
- At most one conditional Survival dream, behind a predeclared gate.
- Nothing live.

**Superseded as active directions; their results stay frozen and preserved:**
- The arena second-hazard line (SDC lava/cobweb, AWR fire, critic overnight, cumulative S4). It is terminal and will not be resumed.
- The deferred Gather refit (loop-rethink). It stays deferred and is not launched here.
- Pending (a)/(b) user questions from earlier owners. They are superseded by the brief.

| Time (UTC) | Event |
|---|---|
| 2026-12-01 ~17:20 | Takeover. The previous owner's handoff (`survival-dream-cycle/OWNER-HANDOFF-20261201.md`) was read and **verified independently**. See below. |

## Takeover verification (independent, 2026-12-01)

**Processes:** no node, java, layer_service or trainer process.
- Python is Hermes only (`hermes_cli`, `hermes_kernel_runner`), which is unrelated.

**Ports:** none of 25565, 25566, 25570, 25572, 25575, 25580, 25582, 25590, 3010, 3016, 3018 or 3020 is listening.

**Locks:**
- `logs/layers/write/write.lock` is absent.
- No sandbox run lock exists.
- The `session.lock` files that remain are inside archived episode world copies. They are inert files, not held locks.

**GPU:** RTX 3060 12 GB, 783 MiB used (display), with no compute process.

**Scheduled tasks:** MindBot Deep Dream, SP1, SP2, SP2D and v117 Coordinator are all `Ready`, and none was touched.

**Previous owner:** it states it relinquished and holds nothing. No process or lock contradicts that.

**Checkpoint bytes, read only:**

| Item | Path | sha-256 |
|---|---|---|
| S1 | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c |
| a0 (empty adapter) | `survival-a0-empty.pt` | 7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a |
| Gather v5 | `gather-v5.pt` | e04be66a4f263b6fa478cd49c366680ad0c20e7ee69c011d6a9ffb33191e3fd4 |

- `make-a0-empty.pt` and `gather-a0-empty.pt` are byte-identical to `survival-a0-empty.pt`.

**Live pointers:**

| Pointer | Points to | sha-256 |
|---|---|---|
| `survivala-current.json` | a0 | ac0b174e3186e9888f65d96fa085370f9808c11eba4f24836d194b7ee212de50 |
| `gathera-current.json` | v5+a0 | ea520faf7252c739c77877d2e9b657b0db0015514533c24b5b5cfa1aae20aa70 |
| `makea-current.json` | a0 | 9d749c4f3832cc14c0d4d3609e9df776987ce5568e7c713681a69de7eff696a2 |

**Live:** the agent and server are down. This session does not start, restart or alter them, and does not read `.env` secrets.

**Untracked files in this worktree (not mine; left untouched):**
- `agent/src/cortex/__pycache__/`
- `analysis/plan-v1/v112/adapters-c2/`
- `analysis/plan-v1/v115/measure-audit.json`

## Progress
| Time (UTC) | Event |
|---|---|
| ~17:20 | Takeover verified (above). Superseded directions recorded at the top of this file. |
| 17:35 | Whole-creature audit (control-v2 fresh ticks, 14 episodes): body enclosed on 5 of about 7,400 night ticks; Survival answered "stay" on 70–85 % of its night answers; Gather 2.6–5.6 % of ticks; Make about 0.2 %. Written to SKILL-LEDGER.md and RETROSPECTIVE.md. |
| 17:50 | Candidate code on branch `claude/whole-survival` @ 92fca95 (from control-v2 7795492): `SHELTER_OPTION=digin` (held option, logged `held_option`) and `SURVIVAL_SAMPLE=on`. Fixtures 23/23, plus 7 existing brain fixtures pass. Not merged; never live. |
| 17:59 | `sandbox/wss` set up: agent tree 087b61be…, service patches (a0, v5, a0, a0) hashed into the manifest. |
| 18:00 | Generation of 29 fresh worlds started (dev 2, collect 18, eval 9). Runner `wss.js`, scorer (20/20), gate (6/6), trainer and PROTOCOL drafted. The protocol is not frozen until the DEV smoke finishes. |
| 18:17–19:22 | DEV smoke (unscored): d1 C, d4 C, d7 C, d8 P, d9 H; about 57 gameplay-min. Found and fixed before the freeze: dig-in depth (2 → 3), solid roof blocks only, no deeper re-dig, same-tick release logging, the RCON reply cross-over in the runner, and a false "Open sky above" (fact fix, all arms). The learning family was broadened to dusk/night decisions after d7 showed a0 breaking its own shelter. |
| 19:25 | Serving parity: trainer = service, exactly (max diff 0.0). The 1.7B is letter-position biased, so a0 is taken as the 4-order average. Trainer self-test passed its plumbing (never served). |
| 19:32:56 | **PROTOCOL FROZEN** (`PROTOCOL-FROZEN.json`; agent e745a5f, tree f0101a05). |
| 19:33 | Collection started: `wss.js --run plans/collect.json`, 18 P episodes (seeds 1201101–118), service :3021, lock `sandbox/wss/wss.lock`. Expected end about 23:50Z. |
| 20:25:50 | **WSS INTERRUPTED by new user direction (not completed, not pass/fail).** STOP file (written 15:22 EST by parent) honored at the documented per-episode boundary after k-1201104; `plan collect finished` 20:25:53Z. 4 of 18 collect episodes complete (k-1201101..104, all `ok`); remaining 14 not started. No gate, fit or evaluation was run or may be run from this protocol; nothing here is scored. |
| 20:27 | Verified by successor "MindBot — model-directed learning loop 2026-12-01": wss.js PID 42176 exited; service PID 27796 gone; `wss.lock` absent; no node/java/layer_service process; no listening MindBot ports; GPU no compute process. STOP file left in place. Raw evidence (`sandbox/wss/runs/*`, episodes.jsonl, logs, worlds, manifest) preserved untouched. Successor scope: `analysis/plan-v1/model-directed-loop/STATUS.md`. |
| 20:22 | **User correction:** the dig-in option is a handwritten behavioural policy, not the requested model-weight-directed loop. The user placed `sandbox/wss/STOP`. |
| 20:25:53 | STOP observed at the episode boundary. k-1201104 completed (4 of 18 collect episodes, all ok). The runner exited and released its lock; the service, server and agent are down; ports are free. |
| 20:30 | **INTERRUPTED** (not PASS or FAIL): no rows, gate, fit, eval or score; no claim. `INTERRUPTED.json` and `OWNER-HANDOFF-20261201.md` written. Ownership **relinquished** to the model-directed-loop session. STOP is left in place. Live untouched. |
