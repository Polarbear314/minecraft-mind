# MindBot retrospective, 2026-11-16 to 2026-11-25 (written 2026-11-25 ~04:40 UTC)

This record is based on evidence. It is meant for a clean session to start from. It covers:
- what worked, what failed, and what is still untested;
- where every artifact is;
- how things are configured and running right now.

The numbers come from the progress records in `docs/` and from the logs. Where a number is from memory notes rather than re-measured today, it says so.

## 1. The mission (user's words, 11-24)
MindBot is a Minecraft creature run by three open models stacked by job: Survival, Exploration and Creation. By day those models make its decisions, and every moment and its outcome is logged. Each night, while it "dreams", it turns those experiences into lessons and writes them into its own weights. So it gets better from nothing but its own life, with no hand-written rules.

## 2. What worked (with evidence)

| Result | Evidence |
|---|---|
| Logging every moment and its outcome | `logs/ticks-*.jsonl` (position, health, food, inventory, action, who chose it, every model's shadow answer) and `logs/questions-*.jsonl` (the exact prompt each model saw). Continuous since 11-16. |
| Models can be given real authority | Before 11-25 the learned models chose 1-10 % of moves per day (11-24: 1.7 %). After the 11-25 00:39Z switch (Survival and Make `on`, Claude plans off): **about 56 %** (Survival 52 %, Gather 3-4 %, Make 0.4 %). |
| Claude removed from the loop | `OWN_LIFE=on` (11-25 00:53Z, commit b780661): no Claude dreams, review, teacher, narration or conversation. Recall is limited to own Experiences and Gists. Plans off (`brain-map.json` nature.plans=false). |
| Weight edits can learn from own outcomes (offline, held-out) | **Gather:** closed-form v5, held days 0.655 vs unedited 0.545. Adapter **G-a3**, held days ≥ 306: 0.775 vs v5 0.680 vs unedited 0.555. **Survival:** adapter **S-a1**, held days 0.477 vs unedited 0.210. Closed-form R15b on fresh days: +0.223 vs unedited (0.072 to 0.317). |
| Successive closed-form writes can stack (offline) | R8 (11-22, memory note): three sequential Survival writes with replay, 0.565 → 0.626 → 0.661, matching a joint fit, no forgetting (interval vs unedited still spanned zero). |
| Learned weights beat the unedited model in play | **W3** (sandbox, 11-24): S-a1 acting vs the unedited open base acting, **+8.2 fedAlive (3.0 to 12.3)**. The unedited model mostly "stays" and starves. |
| Gather's outcome labels are valid | Day-level check: Gather's labels (with the 2-min death rule) predict better outcomes on later days, **+1.05 (0.45 to 1.70)**. |
| Safety checks caught real failures | G-a3 was refused because it digs at the water's edge (the 11-23 drowning). X1/X3 gates refused selectors that lost safety or did not beat random. |
| Monitoring | `analysis/whole-agent/stall_watch.py` (tick-based STUCK/STALE/STALL alerts) fired correctly on the 11-24 23:03 trap. `analysis/whole-agent/scoreboard.py` gives the daily authority share, deaths per in-game day, stuck minutes and items. |
| Make's body menu | Make's options now come from the game's recipe book (`loop.js scanCraftable`, 11-25 01:55Z); confirmed live ("craft red_dye" offered from a carried poppy). |

## 3. What failed (with evidence)

| Failure | Evidence | Cause, as far as known |
|---|---|---|
| Learned models had almost no authority (until 11-25) | 1-10 % of decisions per day, 11-18 to 11-24 | Hand-written layers and Claude plans ran the body; the models were in shadow. |
| Learned behaviour did not beat the hand rules in play | Sandbox v3/v4 (11-22/23): learned Survival lost to the hand rules (v4b stopped early by the user, not analysed). W2: Gather acting, −2.2 fedAlive vs hand (unedited and learned alike). W3: S-a1 vs hand −2.1 (−6.9 to +2.5). | The models are weaker than the hand rules at basic survival, and the hand rules wrote most of the training labels. |
| Survival's own-outcome labels are not shown to be valid | Day-level check: −0.03 (−0.73 to +0.59). | Noisy 10-minute life value. Being stuck is not penalised. "Fine" labels copy whatever acted (mostly the hand rules until 11-25). |
| Cumulative gain (retention) not shown | R15b vs r8replay on fresh days: −0.041 (−0.082 to +0.003) | Closed-form patches are small and fragile. |
| Live Survival writes stopped helping | v32, v33 (11-24) refused: no gain on held-out days | Weak learner (closed-form, KL ≤ 0.03) and a short held-out window. |
| Deaths rose when the models took over | Since 11-25 00:39Z: **3.4-3.6 deaths per in-game day**, vs 0.50 on 11-24 and 0.86 on 11-23 under the hand rules. 18 of 20 checked deaths were at night with hostiles near; 7 with food ≤ 2. | The Survival models don't shelter at night like the hand rule did. They choose "look for food" but rarely eat. |
| Gather is pre-empted | 11-25 01:56-03:00Z: Gather wanted to act in 1,026 of 2,335 answers but acted 65 times. Pre-empted by Survival (611), the floor (189), and stale targets (152). | Fixed arbitration: Survival is above Gather and rarely says "nothing". S-a1 never says "nothing" (0/43 held rows). |
| Combining two Gather specialists | **X1** (untouched test 08:30-12:45Z, n = 470): SAFE 0.663, GATHER 0.753, X1 0.744 (harm 0.167), X1c 0.690 (harm 0.889); all failed gates. **X2** (weight scaling 0.25-1): no scale kept both strengths. **X3** (n = 665): 0.722 vs GATHER 0.746 (needed 0.726); vs random +0.012 (−0.012 to +0.036); failed 2 of 5 gates, but kept safety (harm 0.639, water 0.751, retention 0.780). | Too few harm outcomes (about 100 training rows). An oracle switch reaches 0.855-0.878, so the room exists. |
| Make never learned | Its weights were never written. Its plans (Claude-written) passed their own test 28 % of the time (1,376 runs, 11-16 to 11-23); failures were at the motor level. | No Make writer existed. Its menu was tiny until 11-25. |
| Shaft traps | Hand shelter dug down at dusk with no blocks or tool, then could not climb: 11-23e, 11-24 15:43-18:52Z, 11-24 22:20-23:12Z. | Motor/menu defect in hand-written code. Fixed only by logged teleports (not learning). |
| Writer pauses | Each Survival write paused all models 40-56 min, about 5-6 times a day | The 3B write cannot run beside the service on one GPU. Cadence was changed to every 36 in-game days on 11-25. |
| Too much complexity | Six hand layers + a floor + Claude plans + three model families (4B Make, 3B Survival, 1.7B Gather) + two weight methods (closed-form, LoRA) + teacher + narrator + stage-4 classifiers + many views and flags | Grew by accretion: each problem got a local fix or a new test. |

## 4. Untested or in progress
- **N1, the S-a1 night test** (sandbox, started 11-25 03:33Z; 18 episodes in 3 new-seed worlds; arms U unedited 1.7B, L S-a1, C live 3B v29; ends about 07:30Z).
  - **Early fact (5 of 18 done):** every arm dies 5-7 times per 12-minute night in a fresh world (U 5; L 7, 6; C 5, 5). No arm survives a night.
  - No conclusion before it finishes.
- Make's own-outcome learning: labeller built (`experience.js --layer make`), write wired, 0 tries yet (needs materials).
- Gather's water-gated nightly write: built (`nightly_write.py` water gate), not dry-run, off.
- One open base for all three layers live: built for the sandbox (views `survivala` / `gathera` / `makea`), never run live.
- Nightly adapter learning (LoRA) as the live dream: the learner exists (`adapter_learn.py`); never wired into the nightly runner.
- Smaller bases (e.g. Qwen3-0.6B): never tried.

## 5. Assistance and test limitations (disclose in any write-up)
- **Training data:** most training rows before 11-25 came from moments when hand-written layers or Claude plans acted. "Fine" labels then imitate them.
- **Opus teacher rows:** they existed but have faded to 0 % of Survival writes (since in-game day 180).
- **Operator rescues:** three logged teleports (11-23e, 11-24 18:52:59Z, 11-24 23:12:55Z). Interventions, not learned skill.
- **Sandbox worlds:** tests before N1 reused one snapshot world; N1 uses three new seeds. Sample sizes were small (W3: 3 episodes per arm).
- **Before/after comparisons on the live creature** are confounded by time and world state.

## 6. Artifacts and checkpoints (paths under `C:\Users\hrisch\Documents\minecraft-mind`)
- **Closed-form patches** (`logs/layers/patches/`):
  - Survival v1-v33 (`survival-v*.pt/.json`); **live: v29** (`survival-current.json`).
  - Gather v1-v6; **live: v5** (`gather-current.json`).
  - `sandbox-r8replay.pt`.
- **Adapters:** `sandbox/whole-agent/adapters/` (gather-a1, a2, a3; survival-a1). Copies served as views: `logs/layers/patches/survival-a1.pt` (view `survivala`).
- **Frozen specialists:** `sandbox/whole-agent/specialists/` (gather-v5.pt, gather-a3.pt, SHA256SUMS).
- **Selectors:** `sandbox/whole-agent/x1/`, `sandbox/whole-agent/x3/` (frozen selector-x3.json, checksummed).
- **Experience rows:** `logs/layers/write/survival-rows-experience-*.jsonl` (5,268 rows since 11-20), Gather rows, `sandbox/whole-agent/survival-rows/`, `sandbox/whole-agent/gather-rows-*`.
- **Sandbox:** `sandbox/` (server, snapshot worlds incl. `snapshot/n1-1125001..3` with center.json, `vault-n1-pristine`, episodes with worlds before/after).
- **Reports:**
  - `docs/whole-agent-mission-progress.md` (the full log);
  - `docs/mission-plan-deadline-2026-11-29.md` (the superseded plan);
  - `analysis/whole-agent/*.json` (x1, x2, x3 reports, scoreboard.jsonl);
  - `sandbox/report-w3.md`; `sandbox/report-n1.md` (when N1 ends).

## 7. Live configuration right now (11-25 04:36Z)
- **`agent/.env` (decision and learning keys):**
  - MIND=layers, STACK=three
  - SURVIVAL_MODE=on, MAKE_MODE=on, GATHER_MODE=on, GATHER_RULE=off, EXPLORE=0.2
  - OWN_LIFE=on, SURVIVAL_REACH=border
  - NIGHTLY_WRITE=survival, WRITE_EVERY=36
  - DECISION_MODE=claude-code, DREAM_MODEL=opus, TEACHER=survival, TEACHER_TRAIN=on: all inert under OWN_LIFE except that DECISION_MODE keeps the dream path that triggers the nightly write.
- **`agent/brain-map.json` nature:** plans=false; fixedBorder 75 at (-192, 608); restock cows/pigs 5; hostileCap 10. This file is modified in the main checkout and not committed: a live setting change.
- **Models served** (`layer_service.py`, port 3010):
  - Make = Qwen3-4B (unpatched).
  - Survival = Qwen2.5-3B + closed-form v29 (licence "qwen-research", not open).
  - Gather = Qwen3-1.7B + closed-form v5.
  - Views `survivala` (S-a1) and `gatherl` loaded but not used live.
- **Rollback of the 11-25 changes:** set SURVIVAL_MODE=shadow; remove MAKE_MODE, OWN_LIFE, SURVIVAL_REACH; WRITE_EVERY=3; plans=true; restart the agent.

## 8. Git, worktree and dirty files
- Branch `claude/whole-agent-204f60` (worktree `.claude/worktrees/whole-agent-204f60`), merged into `mindbot-phase2` (main checkout) after every commit. **Nothing pushed.**
- **Main checkout, not mine, untouched:** `docs/results-days.md`, untracked `agent/src/cortex/__pycache__/`, `docs/MindBot-lab-report-2026-11-22.docx`, `docs/images/lab-report-agent.svg`, `docs/lab-report-2026-11-22.md`, `windows/deepdream-once.bat`.
- **Main checkout, mine, uncommitted:** `agent/brain-map.json` (plans=false, the live switch) and `agent/.env` (gitignored).
- **Worktree, untracked logs:** `analysis/whole-agent/{gpu-chain-*.out, sim-redesign.out, stall-watch*.log}`.

## 9. Running jobs and owners (11-25 04:36Z)

| Job | Process | Owner |
|---|---|---|
| Real Minecraft server | java pid 36592 (`windows/start-server.ps1` window) | the user's machine; never stopped by sessions |
| Live agent | supervisor PowerShell `windows/start-agent.ps1` → node `src/index.js` (restarts itself) | live; restarted only for logged config changes |
| Model service | `layer_service.py` (cmd window, pids 47824/9888/42312) | live; the single GPU owner of record |
| N1 night test | node `src/tools/nightTest.js --run` (pid 42012) + sandbox server (java pid 7988) + sandbox agent; holds the writer lock | session whole-agent-204f60 until it ends (about 07:30Z) |
| Stall watcher | python `stall_watch.py` (pid 8552) | session whole-agent-204f60; exits on an alert |
| Nightly writer | none running; next Survival write due about 36 in-game days after day 378 (waits for the N1 lock) | live agent |
