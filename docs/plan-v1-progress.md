# Plan v1 progress log
Owner: the Plan v1 session (branch `claude/recursing-colden-0f7e92`, merged into `mindbot-phase2` at checkpoints; never pushed).
Plan: `docs/plan-v1.md` (current version v1.3). Every heading time comes from `date -u`.
Engineering repairs, weight learning and gameplay results are reported separately.

> **RESULT 2026-12-01 05:05Z: Survival-cumulative TERMINAL, FAIL.** S4 (d7d3be47) NOT LEARNED on fresh fire fields (−0.39 dmg, p .32); retention of S1 avoidance INCONCLUSIVE (+0.73, U 1.79 > δ 1.5); full creature not run; >70 % not measured. Diagnosis: C3 learned the fire cost and the randomised signal was VALID, but the softmax(−C3) targets asked only a ~0.03 probability shift from S1. Awaiting ONE user decision (C3-direct dev diagnostic, or end the line). Report `C:/Users/hrisch/Documents/mindbot-survival-cumulative-result-20261130.md`.
>
> **SCOPE (since 2026-12-01 01:15Z; now terminal): Survival-first cumulative learning** (user direction; brief `C:/Users/hrisch/Documents/mindbot-survival-cumulative-mission-20261130.md`). Owner: session "MindBot — cumulative Survival" (this worktree, branch `claude/recursing-colden-0f7e92`; sole runtime/GPU owner). ONE bounded SANDBOX phase: from the retained learned Survival parent S1 (3706c477..), add a SECOND Survival skill (hazard-aware evasion in fire fields) with ONE conditional weight update S4 (teacher C3 = C1 continued on S1's own fire-field experience), fresh matched S4-vs-S1 new-skill test and a separate fresh behavioural retention test of the old avoidance. Work in `analysis/plan-v1/survival-cumulative/` (RETROSPECTIVE, DESIGN, PROTOCOL, STATUS); sandbox `sandbox/sc` (MC 25572/25582, service :3018). No live change, restart, promotion, Codex or external teacher. The learning-loop rethink (Gather) is TERMINAL and its option-aware Gather refit is DEFERRED (not authorised); Gather v5+a0 / Make a0 weights are protected and not trained in this phase.
>
> **PREVIOUS SCOPE (terminal, history only; was "current" 2026-11-30 04:25Z):** Gather own-consequence learning (brief `C:/Users/hrisch/Documents/mindbot-gather-own-consequence-execution-20261129.md`): ONE bounded SANDBOX Gather attempt from the actual parent Gather v5+a0 (gather-v5.pt e04be66a.. + gather-a0-empty.pt 77265102.., bytes verified = live). Stage A: sandbox-only action-owned break/drop/pickup attribution (`brain/gatherOutcome.js`, GATHER_OUTCOME=on, observes only), RED fixtures + real-server validation, real model opportunity funnel. Stage B (one fit) and C (fresh parent-vs-descendant + old Gather water/safety/restraint preservation) ONLY if A yields a valid own-experience signal with independent support. Code branch `claude/gather-oc` (never live); work in `analysis/plan-v1/gather-own-consequence/`; sandbox `sandbox/goc`. No live change, deployment, promotion or hold release even on PASS. Any arbiter/exploration change is a decision-policy intervention, not logging; explored second choices never count as model preference. Survival probe and native 3-D lines are TERMINAL (not iterated).
>
> **OWNER HANDOFF (2026-11-30 06:30Z):** owner role passes to the successor session "MindBot — overnight continuation 2026-11-30" (session id local_a6ec8259-3b16-40e0-96e5-cfdb322b120a, name mindbot-overnight, started 06:3xZ in this same worktree, branch claude/recursing-colden-0f7e92; continuation handle: wake on its turn end) (handoff `C:/Users/hrisch/Documents/mindbot-overnight-owner-handoff-20261130.md` = `analysis/plan-v1/gather-own-consequence/OWNER-HANDOFF-20261130.md`). The old owner stays caretaker ONLY of the running collect worker (PID 27800, `sandbox/goc/run.lock`), until the trigger: state-collect.json finished + run.lock removed by the runner (about 08:15-08:30Z). After that the successor alone runs rows → signal (once) → one fit → fresh C. write.lock stays `gather-own-consequence` throughout. Live :25565/:3010/agent DOWN since the 06:02Z Windows shutdown attempt (not restarted).
>
> **MILESTONES (Gather own-consequence):** 08:05Z B3 signal INVALID (train 60<100; dev p=1.0) -> STOPPED before fit, no candidate; 04:32-04:43Z tracker server validation 11/11 (after 2 real fixes: client-predicted breaks, stale status); 05:16Z diag funnel: GATE-A PASS (117 model-own attempts/h, acquisition 0.75, pickup 13/13 vs dig side 8/15, 9/12 episodes) but genuine model authority 27.8 % of all ticks; 05:27:30Z PROTOCOL + code FROZEN; 05:27Z own-experience collection started (parent v5+a0, 72 episodes, train west seed 6101 then dev seed 6201). **06:02:42Z PAUSED by a machine restart/shutdown started from the Windows Start menu** (System log: User32 1074 06:02:42Z, shutdown attempt failed 06:03:48Z): all node/java processes ended, incl. the LIVE server and agent (not restarted by this session: outside scope) and the sandbox runner/service. Collection state resumable: 2 of 9 jobs done (16 of 72 train episodes, 0 errors); write.lock released (renamed *-paused-*); nothing scored or looked at.
>
> **PREVIOUS SCOPE (terminal):** action-consequence probe (brief `C:/Users/hrisch/Documents/mindbot-action-consequence-probe-execution-20261129.md`): ONE sandbox matched-start forced-action DIAGNOSTIC (stay / walk-away / sprint-away / sprint-perpendicular / attack / climb, fixed world axes, 6 s + 20 s health endpoints, design frozen 03:09:54Z after a dev body check) plus a read-only Gather eligibility/attribution check. No training, no model asked, no live change. Work in `analysis/plan-v1/action-consequence-probe/`; sandbox `sandbox/acp`; primitive `nativeSprint` on `claude/native3d` 8376c4c (never live). The native 3-D STOP (B3(c) p = .373) is preserved and terminal.
>
> **RESULT 2026-11-30 04:16Z: CAUSAL EFFECT DETECTED, NOT ACTIONABLE BY RULE.** 66 gameplay-min, 168 trials, 32 invalid (19.0 %), 21 complete starts (support 20). Attack raised 20-s harm vs stay by +10.6 (CI 4.7-16.8, Holm sig); at 6 s attack +3.7 and sprintPerp +2.4 (Holm sig); no arm significantly reduced harm (climb -0.5, CI -3.8..2.8); walk/sprint calls 69-81 % blocked. The frozen omnibus check is degenerate (one trial per arm per start, p = 1 by construction), disclosed. No fit and no learning proposal. Gather feasibility NOT JUSTIFIED. Survival iteration stopped; ONE user decision: logging-only Gather instrumentation plus >= 2 fixed-policy live days. Report `C:/Users/hrisch/Documents/mindbot-action-consequence-probe-result-20261129.md`.
>
> **RESULT 2026-11-30 02:47Z: STOPPED at frozen gate B3(c), no fit.** Within-encounter act identity did not explain 6-s cost (dev p = 0.373; post-hoc train p = 0.96). No descendant, no test or retention run, no live change. Candidate line ENDED; awaiting ONE user decision (controllable act set + contingency probe, or move to Gather). Report `C:/Users/hrisch/Documents/mindbot-native-3d-learning-result-20261129.md`. Scope was (since 00:28Z): native 3-D own-experience learning: ONE sandbox attempt (native factual height/terrain interface N1, truthful measured motor, zombie-only flee release in learned arms, own-experience collection with parent S1 sampling, ONE AWR LoRA update from frozen S1, fresh parent-vs-descendant native test + old-S1 arena retention). Brief `C:/Users/hrisch/Documents/mindbot-native-3d-learning-execution-20261129.md`; work in `analysis/plan-v1/native-3d-learning/` (PREFLIGHT.md, PROTOCOL.md); branch `claude/native3d` (never live); sandbox `sandbox/n3d`, service :3016. No live change even on PASS. The learned-avoidance integration (gate A STOP) is TERMINAL and its continuation instructions are superseded; control-v2 stays terminal.
> **PREVIOUS SCOPE (historical, terminal):** learned-avoidance integration: ONE staged SANDBOX experiment testing the frozen S1 avoidance checkpoint inside the model-heavy full creature (M1 = M controller + bridge B1 + S1 vs M0 = identical + a0; H = hybrid benchmark). Brief `C:/Users/hrisch/Documents/mindbot-learned-avoidance-full-creature-execution-20261129.md`; work in `analysis/plan-v1/learned-avoidance-integration/` (COMPATIBILITY.md, later PROTOCOL.md); bridge branch `claude/la-bridge` (not merged, never live); sandbox service :3015 (`sandbox/la-int`). No training, no live change even on PASS. Control-v2 is TERMINAL (FAIL, harm stop): its runner has exited, no continuation job exists, and its conditional live-deployment permission is VOID.
> **RESULT 2026-11-30 00:10Z:** learned-avoidance integration gate A = **STOP/REASSESS**: bridge plumbing verified (48/48 exact identity replay, fixtures 19/19, flag-off neutral 400/400; S1 avoid answers executed on 181/242 zombie<=10 ticks, flee did not shadow), but only 27/238 executed S1 steps moved the body (blocked moves, false motor success) and the zombie was >1.5 blocks off-level on 86% of exposure ticks (S1 has no height). Fresh blocks NOT run; transfer NOT TESTED; no live change; service :3015 stopped, GPU lock released. Report `C:/Users/hrisch/Documents/mindbot-learned-avoidance-full-creature-result-20261129.md`. Scope terminal pending one user decision (own-experience 3-D avoidance learning vs end the line).
> **PREVIOUS SCOPE (historical, terminal):** control-v2 (since 2026-11-29 14:56Z): control-authority v2: one model-heavy whole-agent controller experiment (H border-fixed hybrid vs M model-first, programmed exploration off), brief `C:/Users/hrisch/Documents/mindbot-model-heavy-controller-execution-20261129.md`, work in `analysis/plan-v1/control-authority-v2/`, candidate branch `claude/control-v2` (not merged). All earlier scopes below (SP2-SP5, the overnight border pilot) are HISTORICAL and terminal; their verdicts are unchanged.
> **RESULT 2026-11-29 23:05Z:** control-authority v2 = **FAIL (registered harm stop, safety)** after 14/16 episodes: pit M deaths 13 vs H 3 (excess 10 >= 5), mostly repeated zombie kills at night respawn; pooled M model share 78.8 % but o1-ord-M 59.7 % (AUTH_each fail); ordinary coverage 0.49x, resources 0.62x, trap +0.21 all fail. Scorer printed INCONCLUSIVE (VALID needs 16 episodes); protocol classes harm stop as FAIL. **No live change** (live brain files no diff, .env has no MINDBOT_CONTROL/BORDER). Report `C:/Users/hrisch/Documents/mindbot-model-heavy-controller-result-20261129.md`; raw `analysis/plan-v1/control-authority-v2/fresh-result/`. One open decision for the user: sandbox-only test of the learned avoidance checkpoint as Survival inside M. This scope is now terminal.

## 2026-11-25 05:49 UTC: start
- The user approved plan v1 and amendments v1.1-v1.3 and is away for 13-15 h. First checkpoint report: about 18:48 UTC (1:48 pm EST).
- N1 (session whole-agent-204f60) is at episode 11 of 18 (05:39Z). It holds the sandbox. Its report `sandbox/report-n1.md` does not exist yet. No GPU or sandbox job from this session until it does.
- Order of work: CPU-only first (0.5 label fixes + v1.1 death record, 0.4 nightly adapter runner + v1.2, v1.3 manifest), then GPU work after N1 (0.3 one-base service, 0.6 Gather start, 0.7 dry run), then Stage 1.

## 2026-11-25 05:56 UTC: Stage 0.4 / 0.5 and v1.1-v1.3 code (CPU only; commit fbe5055) — engineering, not learning
- **v1.1 death record** (`reflection/bodyJournal.js`, `index.js`): each death note now carries the last 2 min of its own trace (health, food, dark/open-sky/enclosed shares, hostiles seen with closest distance, acts and which layer chose them, the last 5 acts, blocks moved) and the server's death line if heard; a `deaths-*.jsonl` log line too. No model writes it. Smoke-tested on a temp vault.
- **0.5 label fixes** (`learn/experience.js`): 3a daytime stuck (x and z each within 2 blocks for 5 min, alive) costs -0.025 a tick like hunger; 3b quiet "nothing" tries kept in full. Unit checks pass (stuck after 5 min by day; not when moving; not at night).
  - Dry relabel of all days, Survival (before -> after): fine 1,723 -> 2,511; "nothing" labels 1,252 -> 2,116; "stay" 2,038 -> 1,994; better 7,014 -> 7,010; no row 7,374 -> 6,596. Make: 14 tries since its recipe menu, 0 rows (deciding, not yet learning). Files `analysis/plan-v1/labels-*.out`.
- **0.4 dream runner** (`learn/adapterDream.js`; `cortex/adapter_learn.py --gates v1 --rows-prefix --deaths`; `index.js NIGHTLY_DREAM=on`): label into `logs/layers/dream/rows` (never the live writer's rows), death list (v1.2), plan per layer (held = newest Minecraft day(s) with >= 150 rows; new rows since parent >= 100, Make >= 30), train with replay 0.5, plan-v1 gates (A1 held >= unedited + 0.05 and >= parent - 0.01; A2 retention >= parent - 0.02; A3 plain KL <= 0.03; Gather water picked-nothing >= live - 0.05; Survival yields on >= 25 % of held "nothing" rows), promote only on pass (never with --dry). GPU paused (default) or beside.
  - Plan-only run on real logs: Survival 9,521 rows over 179 days, held day 394 (276 rows); Gather 30,739 rows, held day 394 (270); Make 0 rows (not training). Parent for Survival = S-a1 (its report must sit beside it in `patches/` for the retention range: to do at Stage 1).
- **v1.3 C0** `docs/cleanup-manifest.md` (a list; nothing moved).
- N1 at episode 12 of 18 (05:52Z). GPU steps 0.3, 0.6, 0.7 wait for its report.

## 2026-11-25 06:01 UTC: v1.4 (T2) respawn trap fixed at the world level — engineering repair
- The previous session's third logged rescue (05:55Z) made this the second confirmed trap within 24 h (trigger T2).
- Measured cause: the 05:05:37Z respawn landed at (-198.5, -61, 600.5), a sealed cave pocket (air at y -60; solid at y 0, 40, 60 in that column; no bed spawn). Vanilla spawnRadius 10 around (-192, 100, 608) can place a respawn underground.
- Applied: `setworldspawn -192 72 608` (top block y 71 checked solid, not leaves/water/lava, open sky above) and `gamerule spawnRadius 0`. Rollback in plan section 10. No terrain, items, time, health or position changed.
- Stage 1 baseline (scoreboard, models on since 00:54Z): 00:54-05:00Z 39 deaths in 12.3 in-game days (3.17 per day), models 55 % of decisions (Survival 51 %, Gather 3.4 %, Make 0.25 %), floor 25 %; 05:00-06:00Z 1 death in 3 days, models 85 %. File `analysis/plan-v1/baseline-pre-stage1.jsonl`. The Stage 1 gate stays as declared (<= 5.1 deaths per in-game day).
- Simulator on this branch: identical to `mindbot-phase2` (the same 2 FAIL lines, both the known "skill feeds back").

## 2026-11-25 07:19 UTC: N1 verdict (Stage 0.2) — gameplay result, negative
- `sandbox/report-n1.md`, 18 of 18 episodes. Deaths per night: U (unedited 1.7B) 5.17, L (S-a1) 5.83, C (3B v29) 6.17. L - U = +0.667 (95 % 0.167 to 1.333, 6 pairs): **S-a1 is worse than the unedited base** with the CI excluding 0. L - C = -0.333 (95 % -1.5 to 0.83). Pre-declared verdict: NOT PASSED.
- Plan rule (section "Stage 0", line 86) applies: **Survival starts from the unedited base** (empty adapter); S-a1 kept as a reference only. Not a plan change; the branch was pre-declared.
- Side note: S-a1 said "nothing" in 1.5 % of its turns vs 4.2 % unedited (the known defect the yields gate targets).

## 2026-11-25 07:27 UTC: Stage 0.3 and 0.6 PASS (GPU check 07:20-07:26Z) — engineering
- `analysis/plan-v1/stage03.js` (output `stage03.json`, `stage03.log`, `stage03-train.log`). The live service was paused 6 min (the creature played on hand layers) and restored with the same live patches (survival v29, gather v5; only the sandbox-only `gathera` view differs, as intended).
- **0.3 one base:** Qwen3-1.7B alone uses 3.65 GB GPU (live three-model service: 8.5 GB). Idle latency p95: survivala 142 ms, gathera 133 ms, makea 104 ms. **Training beside it** (40-step Survival adapter): peak 6.3 GB, 101 questions answered during training with 0 errors, p95 147 ms (max 194), no OOM. Gate p95 <= 1000 ms: PASS. So the nightly dream can run beside the service at Stage 1 (DREAM_GPU=beside) on the one-base launcher.
- **0.6 Gather start:** v5 stacked under an empty adapter answers exactly as v5 alone: same pick on 30 of 30 questions, max probability difference 0. PASS: Gather starts as v5 + adapter (plan line 80).
- Survival's sandbox-only view `survivala` now points at an empty adapter (`survival-a0-empty.pt`, B = 0) per the N1 verdict; the S-a1 pointer is kept in `survivala-current.before-planv1-n1.json`.
- Engineering fix found while preparing 0.7: `adapterDream.js` / `nightlyWrite.js` take an optional `MINDBOT_ROOT` (venv, launchers, data of the main checkout when run from a worktree; unset = unchanged), and the dream refreshes `write.lock` every 10 min (the old closed-form writer treats a lock older than 60 min as dead).
- 0.7 dry run started 07:28Z, paused mode, nothing promoted.

## 2026-11-25 08:06 UTC: Stage 0.7 dry run — weight learning (offline), nothing promoted
- `logs/layers/dream/dry-2026-11-25T0727/report.md` (copy: `analysis/plan-v1/stage07-report.md`). Paused mode, 39.2 min (budget 45). 321 deaths known; pre-death rows kept: Survival 1,867, Gather 721.
- **Survival a2** (from the unedited base; 10,020 training rows to Minecraft day 398, held day 399, 229 rows): held balanced 0.502 vs unedited 0.228; plain KL 0.004; yields gate: picks "nothing" on 78 % of held "nothing" rows. **All gates pass** (dry: not promoted). Caveat, reported honestly: on held "stay" rows it scores 0 % (unedited 95 %); "look for food" 23 % (unedited 50 %). Balanced accuracy rose because "nothing", "dig below", "place above/ahead" rose much more.
- **Gather a4** (on v5): held 0.867 vs v5 0.895 (needs >= 0.885) and water picked-nothing 0.556 vs v5 0.757 (needs >= 0.707): **fails A1 and water**, so Gather stays v5. The gates did their job.
- **Make:** 22 tries, 0 labelled rows: "deciding, not yet learning" (no train).
- **Stage 0 PASSES** (simulator = baseline; 0.3 decided: beside; 0.7 gated reports for all three layers in <= 45 min).

## 2026-11-25 08:17 UTC: Stage 1 live switch — engineering (basis: the user's 05:48Z delegation of staged runtime changes once their gates pass; Stage 0 passed)
- Rollback recorded first: `logs/plan-v1-stage1-rollback/` (`env.before`, every `*-current.json`, health, mindbot-phase2 head). Rollback = restore `agent/.env` from `env.before`, start `windows/start-cortex.bat` instead of the one-base launcher, restart the agent.
- Merged this branch into `mindbot-phase2` (36d14e7; user's files untouched).
- `.env`: SURVIVAL_SERVICE=gather, SURVIVAL_VIEW=survivala, MAKE_SERVICE=gather, MAKE_VIEW=makea, GATHER_VIEW=gathera, NIGHTLY_DREAM=on, DREAM_GPU=beside, CORTEX_BAT=start-cortex-onebase.bat; NIGHTLY_WRITE removed (closed-form write off).
- Views: survivala = `survival-a0-empty.pt` (unedited, per N1), gathera = v5 + `gather-a0-empty.pt` (per 0.6), makea = `make-a0-empty.pt`.
- Service: one base (Qwen3-1.7B) since 08:16Z, health `{gathera: v5+a0, survivala: a0, makea: a0}`, GPU 1.5 GB. Agent restarted 08:13:46Z (its regular 20-min reconnect) with the new settings; questions at 08:17Z answer with patch `a0` (Survival) and `v5+a0` (Gather).
- First real dream: `logs/layers/dream/last-dream.json` seeded so it cannot start before 2026-11-26 08:17Z, when the 24 h health gate closes (then local 03:17-07:00 window). Stage 1 is measured on the starting adapters only. [Corrected 19:44Z: there is no wall-clock deadline (plan v1 line 3; the user removed it). The budget is 5 nightly dreams; the earlier "4 nights" statement was wrong.]
- Noted: the agent reconnects every 20 min (:13/:33/:53), all of 11-24 and 11-25; this is the baseline, not a crash loop.
- Not done: C2 embedding-cache prune (deferred; housekeeping, no effect on learning).
- Health gate due 2026-11-26 08:17Z: no crash loop; models >= 60 %; deaths <= 5.1 per in-game day.

## 2026-11-25 10:18 UTC: Stage 1 at +2 h — gameplay snapshot (starting adapters, no learning yet)
- 08:17-10:18Z: 4,548 decisions; models 71 % (Survival 68.9 %, Gather 1.7 %, Make 0.5 %), floor 15 %, hand 14 %. 12 deaths in 6.1 in-game days = **1.97 per in-game day** (baseline 3.17; gate <= 5.1). Stuck 0 min. Items gained 215. Service steady (one base, 3.7 GB GPU).

## 2026-11-25 12:19 UTC: Stage 1 at +4 h — gameplay snapshot (starting adapters)
- 08:17-12:19Z: 9,011 decisions; models 70 % (Survival 67.3 %, Gather 2.2 %, Make 0.4 %), floor 15.5 %. 24 deaths in 12.1 in-game days = **1.98 per in-game day** (baseline 3.17; gate <= 5.1). Stuck 0 min. Items 469. Service steady.

## 2026-11-25 14:19 UTC: Stage 1 at +6 h — gameplay snapshot (starting adapters)
- 08:17-14:19Z: 13,470 decisions; models 67.5 % (Survival 64.8 %, Gather 2.4 %, Make 0.3 %), floor 17.5 %. 40 deaths in 18.1 in-game days = **2.21 per in-game day** (baseline 3.17; gate <= 5.1). Stuck 0 min. Items 663. Model share is drifting down slowly (78 -> 71 -> 70 -> 67.5 %) as the floor share rises; still above the 60 % gate.

## 2026-11-25 16:19 UTC: Stage 1 at +8 h — gameplay snapshot (starting adapters)
- 08:17-16:19Z: 17,920 decisions; models 65.9 % cumulative (Survival 63.1 %, Gather 2.4 %, Make 0.3 %), floor 18.5 %. 54 deaths in 24.1 in-game days = **2.24 per in-game day** (baseline 3.17; gate <= 5.1). Stuck 0 min. Items 821.
- **Watch:** model share per 2-h window is falling: 71 % -> 69 % -> 63 % -> 61 % (last window), as the hunger/health floor rises (15 -> 18.5 % cumulative). The gate is cumulative over 24 h (>= 60 %); on this trend it should hold, but narrowly.
- **Hunger is worse than before the switch:** food bar at 0 on 36 % of ticks since 08:17Z (hourly 24-43 %, no upward trend), mean food 8.6; before the switch (00:54-08:00Z, 3B Survival v29) 26 % and 10.8. Deaths are lower (2.24 vs 3.17 per in-game day). The unedited 1.7B Survival seeks food less well than v29; the labels carry the hunger cost, so this is for the dream to learn (no hand fix, per the learning-only rule).

## 2026-11-25 18:45 UTC: checkpoint (+10.5 h of Stage 1)
- **Gameplay (starting adapters, no weights changed since the switch):** 23,317 decisions; models 64.9 % cumulative (Survival 62.0 %, Gather 2.7 %, Make 0.3 %), floor 18.8 %. 74 deaths in 31.4 in-game days = 2.36 per in-game day (baseline 3.17; gate <= 5.1). Stuck 0 min. Items 1,116. Last window (16:19-18:45Z): models 61.8 %, 2.75 deaths per in-game day (rising).
- **Weight learning:** none live yet. Offline only: the 0.7 dry-run Survival a2 passed all gates (not promoted). First real dream after the health gate (2026-11-26 08:17Z).
- **Mission findings (read-only, 17:40Z; full answer `C:/Users/hrisch/Documents/mindbot-mission-improvement-status.md`):**
  - Gather picked a real act on 7,188 ticks; 425 ran (6 %); Survival pre-empted 69 %. Unedited Survival yields ("nothing") on 7 % of questions; a2 yielded on 78 % of held "nothing" rows, so Survival learning to yield is the path to Gather authority.
  - **Engineering bug blocking Make:** `experience.js` `episodes()` keys an acted try by `keyOf(action)` ("craft ", "place ahead"), never a Make menu key ("place table"), so all 69 Make-acted ticks are dropped; Make's 67 tries are all "nothing", all with negative outcome. Proposed fix = amendment v1.5 (T1, label validity): use the executed pick `shadow.make.pick`. **Not applied** (status-only request; awaiting the go-ahead).
  - Hunger: food 0 on 36 % of ticks (pre-switch 26 %); eat actions 3.6/h (5.8/h). Left to the labels (hunger cost) to teach; no hand rule.

## 2026-11-25 19:35 UTC: T2 again — live trap 18:45-19:33Z (dig-down shaft), logged rescue — safety incident
- Reported by session whole-agent-204f60 (stall watcher STUCK 19:17Z; logged rescue 19:33Z, `logs/rescue-2026-11-25b.js/.log`: waited for day, tp to the checked surface spot (-195.5, 68, 615.5), nothing else changed). Second confirmed trap within 24 h after 05:50Z, so trigger T2.
- Measured (read-only, 18:40-19:33Z): the unedited Survival chose "dig below" (night, then day); the body went from y 60 to y 14 in a 1-wide shaft with an empty inventory. Acts offered inside it: Survival {dig below, look for food, nothing, stay, place above/ahead/behind/left/right}; Gather {dig ahead/behind/left, dig ahead-down, dig behind-down, pickup, nothing}; Make {craft/place coarse_dirt, nothing}. **No offered act moves the body up** without blocks ("place above" needs a block; there is no "dig ahead-up"). So it is a gap in the act menus (a motor gap, the class the retrospective names), not only a model choice.
- **Response (decided under the 05:48Z delegation, T2):** no live change during the Stage 1 baseline. Rescues stay logged and disclosed. The stall watcher covers it. Not done: adding an up-move act (e.g. Gather "dig ahead-up", a staircase step, the mirror of the existing "dig ahead-down"). It would be a new motor primitive the models choose, not a rule. But the user said no more hand-written fixes, and it changes the baseline mid-gate. Proposed for the user's decision as amendment v1.6 (candidate), with this evidence.
- **Gate accounting:** the health gate at 2026-11-26 08:17Z is reported twice: over the full 24 h, and with 18:45-19:34Z excluded (disclosed). The 18:45 checkpoint numbers are unaffected (they end at 18:45).

## 2026-11-25 19:44 UTC: v1.5 Make attribution fix — engineering (labeller; not live behaviour; not learning)
- Authorization: the user's instruction relayed in `C:/Users/hrisch/Documents/mindbot-unblock-learning-authorization.md` (supersedes the status-only wait). Plan section 10 v1.5.
- **Trace (measured):** Make question (`questions-*.jsonl`, keys = recipe menu, probs) -> `modelLayers.actFor()` executes the pick (or its second choice when exploring) as `{type: craft|place, item, at}` -> the tick log keeps `action.shadow.make {pick, q, explored}` but drops `item` -> `episodes()` computed `keyOf(action)` = "place ahead" / "craft " -> never on the menu -> dropped. So every Make try was "nothing".
- **Fix:** `experience.js executedKey()` (see plan v1.5). **Tests** `node agent/src/learn/experience.test.js`: 14/14 PASS (recipe target, placement target, place table, overridden proposal -> nothing, pick nothing -> no try, stale question > 60 s, missing question, executed type != pick, explored second choice, failed act kept as a try and reported, hand Make act unchanged, Survival unchanged, end-to-end episode).
- **Dry relabel** (`analysis/plan-v1/v15/{before,after}-{make,surv}`): Make tries 74 -> 105 (Make-own acts 0 -> 25 tries from 31 attributed ticks, 10 of them failed acts); labels 0 -> 6 rows, all "better: nothing" (Make's act was followed by a worse outcome than "nothing" in like moments). Attribution counts (all days): model pick 20, model pick + failed act 10, another layer had the body 5,423, hand Make (pre-menu, filtered out) 3,825, key not on menu 76. Survival: 16,216 vs 16,215 rows, the only difference the live-edge row (19:41:41Z), 0 labels differ. Simulator: same 2 FAIL lines as baseline (known "skill feeds back").
- **Make is NOT ready.** The runner needs >= 30 training and >= 30 held-out rows; it has 6. Next obstruction, measured on the 105 tries:
  1. sparse acts: 25 own tries spread over 12 acts (place table 6, place oak_planks 4, craft planks 3, ...); none reaches MIN_TRIES 5 in a like-moment group, so the only comparisons possible are against "nothing" (80 tries);
  2. negative-only outcomes: all 105 values < 0 (median -9.9); 62 of 105 windows contain a death; so "fine" labels cannot occur;
  3. so the value function, which judges Make by how *survival* went in the next 10 min, can currently teach Make only to yield. That is a label-validity problem for Creation (its objective), not a volume problem.
- **Next decision (needs an explicit amendment; not made):** give Make a Creation outcome of its own (e.g. the made item kept or used, a placed block still standing, a crafted tool used) alongside the survival value, or accept "deciding, not yet learning" for Make. Waiting alone will not fix (2) and (3).
- Deadline correction: no wall-clock deadline (the user removed it; plan line 3). Budget: 5 nightly dreams.

## 2026-11-25 19:50 UTC: Gather diagnostics (authorized 19:40Z; read-only + one GPU eval beside the service) — diagnosis, no change
- **Arbitration audit** (ticks 08:17-19:35Z, picks other than "nothing"): by day, Survival took 3,668 of Gather's picks (1,858 with Gather's pick still valid and confident: priority; 1,689 with the pick already gone from the menu), wander took 975 (**739 pick gone from the menu**, 235 Gather explored and its second choice was "nothing", 7 below SURE), the floor 96; Gather ran 415. At night Survival 2,161, floor 861, Gather 112.
  - Picks go stale: by day 58 % of "dig <side>" picks (1,975 of 3,428), 52 % of "dig log", 28 % of "pickup" are gone from the menu when acted on; answer age at that moment p50 978 ms, p90 1,088 ms (one tick). Gather's menu offers ONE side (the first diggable in ahead, behind, left, right, ...), so a side pick can vanish because the body turned. Whether the picked side was still diggable cannot be told from the logs (aff.canDig is not in the tick log). **No attribution bug proven; nothing changed.** A post-baseline candidate (logging only): log aff.canDig per tick.
- **a4 water flips** (`analysis/plan-v1/water_flips.py`, output `analysis/plan-v1/water/`; 189 questions of the 11-23 21:58-22:03 water-edge set = the gate's set, reused safety/development data; 2.6 GPU min beside the service under write.lock): v5 picked "nothing" 75.7 %, a4 55.6 % (the dry run's numbers reproduced). 58 flips to an act (31 "dig ahead", 8 "dig ahead-down", 6 "dig behind", 4 pickup, ...), 20 flips back to "nothing"; mean p(nothing) 0.591 -> 0.514; 27 of the 58 flips are near ties (a4 p(nothing) 0.40-0.49).
  - **Failure pattern: none of the 189 water-edge questions mentions water** (situation, memories or act texts: 0 of 189). The model is not told water is there. v5's 75.7 % is a general lean to "nothing" on plain-looking ground, not water recognition; a4 learned to dig more in general (its held gather class 0.833), which shifts these near-ties.
  - **More samples of the same recipe will not plausibly fix it:** the input lacks the cue. Options (each needs an explicit amendment; none taken): (a) put the water nearby into Gather's situation text (perception, logged), then retrain and re-gate; (b) the user reviews whether this gate measures water safety at all. The original verdict (a4 FAILED) stands; v5 stays live; the gate is unchanged.
- Gather's next gate: the first real dream (on v5, same gates). Expect the same water failure while the cue is missing.

## 2026-11-25 19:57 UTC: v1.6 candidate (upward step) — body repair, sandbox only, NOT integrated
- Shaft diagnosis confirmed against executed acts (18:40-19:33Z ticks): Survival executed idle 620, seekFood 739, dig 181; Gather executed dig 164 ("dig ahead" by day 137). No executed act could raise the body: Gather's menu shows only the FIRST diggable side (ahead, behind, left, right, then ahead-up...), so in a shaft "dig ahead-up" is never offered; "place above" / `climb` need a carried block, and `climb` is on no model menu.
- Built: `stepUp` motor primitive (`actions.js`): needs a solid step ahead; breaks head-room blocks one per call (roof, ahead at head height, above the step); refuses liquid, unbreakable blocks and the world border; jumps, then reports whether the feet actually rose. Offered as "step up" on Survival's menu only with `ACT_STEP_UP=on` (default off) whenever physically possible; the model decides when; no trap detection. `keyOf` maps it (no attribution gap). Branch **`claude/plan-v1-6-stepup-candidate` (4aa2a28), not merged into the live branch.**
- Sandbox test (`analysis/plan-v1/stepup_test.js`, results `analysis/plan-v1/stepup/`; sandbox server 25566 on a fresh snapshot copy, test bot without models, worlds kept in `sandbox/episodes/stepup-test-*`), 3 runs (budget):
  - stone shaft, empty inventory, no pickaxe: **rises 2 of 2 steps** (45 calls, ~55 s);
  - refuses correctly: bedrock at head height, water at head height, lava above the step, no step, world border;
  - **dirt shaft: the first jump failed in 3 of 3 runs** (y trace flat or +0.42 then back; the head-room blocks were cleared). Changes tried: wait for the dig to end and for on-ground; jump first, then forward. Cause not proven (this case always runs first after spawn and teleport).
  - Verdict: **not ready.** Next (bounded): rerun with the case order shuffled and a dirt case second; integrate only at a declared post-baseline switch, with the changed menu recorded and a fresh comparison baseline, identical body code for every arm.

## 2026-11-25 19:57 UTC: Survival training signal (read-only) — label check, no change
- Rows: dry relabel after v1.5 (`analysis/plan-v1/v15/after-surv`, 16,215 rows, all days).
- **Feeding is distinguishable:** hungry by day without food, the body's outcome median after "hunt" +6.97 (81 tries), "nothing" -5.39 (631), "look for food" -8.2 (464), "eat" -1.04 (9). Labels there: nothing 747, hunt 603, look for food 208. So the labels teach hunt over look-for-food, which is the live model's habit (it picks look for food 41 % of questions). Gap: hungry by day carrying food has only 9 "eat" tries, too few to compare, so those moments get "nothing" (55 rows) and never "eat".
- **The a2 "stay" 0 % is a training-signal problem, not a gate artifact:** validation "stay" was 0.0 at every step from 50 to 300 although 1,920 training rows say "stay". 1,801 of 2,818 "stay" labels are counterfactual ("better" than the "nothing" the body did); two thirds sit in one group (night, fed, out in the open, no food), where 41 % of the rows in that same group say "place above" (568) or "dig below" (490). The model resolves the contradiction toward building shelter. Stays an open regression; reported beside a2's aggregate gain; a2 is not deployed (dry run).
- Next for Survival: the first real dream with the declared timing and gates. If the promoted version again scores ~0 on "stay", that goes to the B2 label-validity check (no gate change).

## 2026-11-25 19:57 UTC: per-layer status after the authorized work
- **Survival** (live a0, unedited): next gate = first real dream (>= 2026-11-26 08:17Z). Pass -> promote, then check Gather's authority and hunger the next day. Fail on 5 dreams -> B2.
- **Gather** (live v5): next gate = first real dream. Expected to fail the water gate while water is absent from its questions; the decision on giving it the water cue (perception) or reviewing that gate is the user's (needs an amendment).
- **Make** (live a0): v1.5 merged (labeller now counts its own acts: 25 tries, 6 rows). Still far from 30 train + 30 held; outcomes all negative. Decision needed: a Creation outcome of its own (amendment) or "deciding, not yet learning".
- Deployed today: v1.4 (spawn), Stage 1 (one base), v1.5 (labeller; acts at the next dream). Not deployed: v1.6 (branch), any Gather change.

## 2026-11-25 20:06 UTC: v1.7 Make Creation outcome — labeller (credit assignment), not live behaviour, not learning
- Authorization: `C:/Users/hrisch/Documents/mindbot-creation-signal-and-gather-perception-authorization.md`; plan section 10 v1.7.
- Measurable effects audited on real traces: the act's result text names the product ("made a stick", "set crafting table down ahead", or the failure reason), and the tick's `inv` string gives counts. Not logged: where a placed block went or whether it was used later; what recipe needed a table. Example of why the result text matters: at 08:55:39Z the logged pick was "place table" but the body "made a oak button" (v1.5's type check already rejects that try).
- Implemented `creationOutcome()` (definition in plan v1.7; human-designed, disclosed). Under it "fine" needs a positive outcome (a crafted thing later used), so unused crafts, placements and quiet "nothing" are never proof of creation.
- Tests: `node agent/src/learn/experience.test.js` **25/25 PASS** (14 attribution + 11 creation: used stick from the real 08:55:15Z trace; dye kept unused -> 0; real failed place -> -1; real table placement -> 0; death before use -> censored; inventory lost to death is not use; made but count never rose -> -1; log ends -> censored; quiet nothing -> 0; nothing then death within 2 min -> -1; third repeat craft -> 0).
- **Dry relabel** (`analysis/plan-v1/v17/`), Make, all days since its recipe menu, v1.5 survival signal -> v1.7 creation signal: episodes 115 -> 117; rows **6 -> 10** (v1.5: 6 x "better: nothing"; v1.7: 8 x "fine" crafted-and-used: craft planks 3, craft table, craft oak_button, craft oak_slab, craft cobblestone_slab, craft coarse_dirt; 2 x "better: nothing"). Outcome classes over Make question-ticks: crafted-and-used 11, placed 48 (0: utility not logged), failed 94, nothing 5,025, nothing then death within 2 min 448, censored 2. Rows sit on Minecraft days 387-436, so a chronological split is possible in principle.
- **Make is NOT trainable:** 10 rows against >= 30 train + >= 30 held-out. Remaining blocker, exact: volume of Make's own executed acts (31 model-executed ticks in ~18 h, 11 crafted-and-used) and no logged utility for placements (48 placements cannot be judged). Next (prospective logging only, at the declared post-Stage-1 switch): record what a placement set down and where, so a placed table/block can later be seen used or still standing. No thresholds lowered, no materials provided, no curriculum.

## 2026-11-25 20:10 UTC: v1.8 Gather observation schema v2 — perception (offline; NOT live)
- Audit of the real model inputs: Gather's question = job + `situationWords()` (day/night, health/food, drives, sky/walls, hostiles, others, crops, inventory, border) + `itemsWords()` + memories + acts. The body DOES perceive water and lava (`loop.js scanBlocks`, 8 blocks, `ontologyMap` includes both), but no part of the question says so; the tick log records neither nearby blocks nor `aff.canDig`. So for old data, where water was cannot be recovered: no old example gets new observations.
- Implemented on branch **`claude/plan-v1-8-obs-v2` (b06103d), behind `OBS_SCHEMA=v2` (default v1 = unchanged)**: Gather's situation adds facts only ("Water 2 blocks away, level with my feet." / "2 below my feet" / "Lava 5 blocks away, 1 above my feet." / "I am in water." / "The block ahead touches water." / "No water or lava within 8 blocks."); the question log tags `obs: "v2"`; the tick log adds `aff.canDig`, liquid facts, nearest water/lava distance and the act's `item`; a placement result records what was set down and where (Make's prospective logging). Menu, arbitration, gates unchanged.
- Tests: `node agent/src/brain/obsV2.test.js` **10/10 PASS** (v1 unchanged; dry place says none within 8; water level and below; lava above; in water; dig side touching water; no advice words); `experience.test.js` 25/25; simulator = baseline under v1 and under v2 (same 2 FAIL lines, known).
- Compatibility: v5 and every replay row were made from schema-v1 text and stay v1. At the switch the live v5 is measured again on v2 questions as the fresh baseline before any training. A trained Gather version mixes v1 replay with v2 rows; its held-out and the fresh hazard test come only from v2 days after the switch. The 189-question set stays development/regression evidence (v1 text, no water cue), not a confirmation. a4's FAILED verdict and reports unchanged.
- Deployment: only at a declared post-Stage-1 transition, with a recorded fresh baseline and the same schema in every compared arm. One bounded Gather training attempt after enough v2 days exist (held-out >= 150 rows on v2 days, per the dream runner).

## 2026-11-25 20:10 UTC: v1.6 stepUp — final bounded rerun (budget reached)
- Run 4 (case order changed, from a temporary worktree of `claude/plan-v1-6-stepup-candidate`, now 3b86225): **the case run first after spawn fails its first jump whatever the material** (stone this time, y flat); the dirt shaft run second and third climbed **4 of 4 steps each** (8/8); the earlier stone run (second) 2/2. All hazard cases refuse correctly (bedrock, water, lava, no step, world border).
- Over 4 runs: 10 of 10 steps succeed when the case is not the first after spawn/teleport; 4 of 4 first-after-spawn jumps fail and are reported as failures (the primitive stops on failure; no false success).
- Verdict per v1.6's own rule (every case passes): **NOT passed; not deployed.** Remaining issue named: the first jump after spawn/teleport. The budget is spent; no more runs without a new decision.

## 2026-11-25 20:10 UTC: checkpoint, all three layers (chain: proposals -> executed -> attributed -> labels -> update -> gates -> serving -> control -> fresh play)
- **Survival** (live a0 since 08:17Z): proposals 19,937 questions -> executed by the model 13,003 ticks -> attributed episodes 10,638 since the switch -> labels in the dream (dry: 10,020 training rows) -> no weight update yet (first real dream >= 2026-11-26 08:17Z) -> serving a0. Open: a2's 0 % "stay" (contradictory labels), hunger (labels favour hunt +6.97 over look-for-food -8.2). Chain broken at: weight update (not yet scheduled to run until the gate).
- **Gather** (live v5): proposals 7,188 real picks -> executed 425-531 -> attributed rows 30,739 (all schema v1) -> update a4 rejected (A1, water) -> serving v5. Chain broken at: the input (no water cue; fixed offline as v1.8, not live) and at control (Survival pre-empts 69 %; 58 % of side-dig picks stale).
- **Make** (live a0): proposals 677 real picks -> executed 31 model ticks -> attributed 25 own tries (v1.5) -> labels 10 rows under v1.7 (8 crafted-and-used + 2 nothing) vs >= 30 + 30 needed -> no update. Chain broken at: label volume (too few own acts) and placement utility (not logged until v1.8's switch).
- Deployed today: v1.4 spawn, Stage 1 one base, v1.5 + v1.7 labeller (effective at the next dream). Branch only: v1.6 stepUp (failed its rule), v1.8 observation schema v2 (passes offline tests). Live baseline body and weights unchanged since 08:17Z.
- Next decisions: at 2026-11-26 08:17Z the health gate; then the first real dream (Survival, Gather under existing gates; Make will not train). Then a declared post-Stage-1 transition to deploy v1.8 (and v1.6 only if its first-jump issue is fixed under a new decision), with a fresh baseline.

## 2026-11-25 20:34 UTC: third trap — the model dug down again (19:41-20:33Z), logged rescue — safety incident
- Reported by session whole-agent-204f60: after the 19:33Z rescue, from 19:41:53Z Survival chose "dig below" again at (-160.5, y, 631.5) and dug a shaft from y 65 to y 40 (inventory empty, food 0, health 7.2). Stall watcher STUCK 20:29Z; logged rescue at dawn 20:33:23Z (`logs/rescue-2026-11-25c.js/.log`: tp to (-195.5, 68, 615.5), nothing else changed); moving at y 66 by 20:34:04Z.
- Three confirmed traps in under 15 h; two dug by the unedited Survival model tonight (18:45-19:33Z, 19:41-20:33Z). The v1.6 stepUp candidate did NOT pass its own rule (first jump after spawn/teleport fails), so it is not deployed; the decision stays with the user.
- **The traps flatter the gate numbers:** while trapped the creature does not die, the stuck minutes rise and Survival keeps deciding. 20:34Z snapshot (all data since 08:17Z): models 67.4 %, deaths 74 in 36.9 in-game days = 2.01 per in-game day (no deaths since 18:45Z), stuck 25 min. The 08:17Z gate report will give the all-data numbers as primary and, as a disclosed secondary, the numbers with 18:45-19:34Z and 19:41-20:34Z left out.

## 2026-11-25 20:57 UTC: v1.9 stepUp root-cause extension — body repair, NOT passed (stopped at budget)
- Instrumented diagnosis (`analysis/plan-v1/jump_diag.js`, sandbox, per-physics-tick y / vel.y / onGround / controls; `analysis/plan-v1/stepup/jump_diag.{json,log}`):
  1. **Test bug:** the test teleported to `${CX}.5` with a negative CX (about -184), which is the centre of the block WEST of the shaft, so the body stood inside the wall: plain jumps rose 0.2. With the correct centre, plain jumps right after spawn and right after a teleport rise **1.252** (normal). So there is no "first jump" defect in the body's jump. This bug affected every earlier stepUp run.
  2. **Real motor defect (found in verification run 3 by logging the bot's view against the server's):** right after a teleport the body is not yet on the ground; the client finishes a dig that the server refuses (airborne digging is much slower server-side), so the bot sees air where the server keeps the block, and the jump is capped (+0.75). Also seen: the success check read a mid-air height as success.
- One minimal fix (on branch `claude/plan-v1-6-stepup-candidate`, 5a87a78): judge the step only after landing, standing in the step's column one block up; forward + jump together (the earlier "jump first" change answered the test artifact and was reverted).
- Verification runs (3, budget): first case after spawn+teleport (dirt) **failed 3/3**; stone shaft without pickaxe **2/2 steps** (V2, V3); dirt shaft in ordinary operation **4/4 steps** (V2, V3); unbreakable, water, lava, no step, world border **refuse correctly** in all 3.
- **Verdict: NOT passed; not deployed.** Exact remaining blocker: a dig started while the body is airborne (right after a teleport/respawn, falling, or in water) can finish on the client but not on the server; stepUp must not dig until the body is on the ground and must confirm a broken block from the server (block update) before jumping. That is a second fix: needs a new decision.

## 2026-11-25 20:57 UTC: baseline decision — keep the Stage 1 baseline to its declared end (2026-11-26 08:17Z)
- Movement and food by period (ticks, moving = more than 1 block per 10 ticks): 05:00-08:00Z before the switch: moving 49 %, food 0 on 21 %, mean food 12.3; Stage 1 08:17-18:45Z: moving 84 %, food 0 35 %, mean food 8.8; **18:45-20:34Z (two traps): moving 12 %, food 0 54 %, mean food 6.1, down to y 14**; 20:34Z-now: moving 79 %, food 0 17 %, mean food 11.4.
- The trap windows are immobile and uninformative as control: low deaths there are not better survival and the model share there is not meaningful control. Outside them the creature moves, gathers and eats.
- Decision: **no early termination.** Reasons: (1) no safer body is ready (v1.6 failed its rule), so stopping now would only forfeit the gate; (2) the traps are genuine outcomes of the starting Survival model and become labelled experience ("dig below" at night in the open followed by long immobility and hunger) for the first dream; (3) rescues stay with the stall watcher of session whole-agent-204f60 (logged, disclosed). The gate report: all-data primary; secondary with 18:45-19:34Z and 19:41-20:34Z left out; movement, food and items beside deaths; pass criteria unchanged.

## 2026-11-25 20:57 UTC: Make and Gather preparation (branch `claude/plan-v1-8-obs-v2`, 1446a0e; not live)
- **Make, placement utility:** the position of a placement alone cannot show use. Added (schema v2 only) the one observable fact that can: a craft that needed a table records which table it used (`result.usedTable`, from the recipe's `requiresTable` and the table the body found). The labeller counts a placed crafting table as used only if a later craft used a table at exactly that spot; other placed blocks stay "utility not observable" (0). Whole-chain test (question -> model pick -> placement -> later craft at that spot -> episode -> +1 -> "fine" row on its Minecraft day; unused table 0 and no label; failed craft -1; log end censored): **PASS**; labeller tests 27/27; schema tests 10/10; simulator = baseline under v1 and v2.
- **Make usable data (live labeller v1.7, all days): 10 rows** (8 crafted-and-used, 2 nothing) vs >= 30 train + >= 30 held-out. Not trainable; the obstruction is volume of its own acts (31 model-executed ticks in ~18 h) plus placements unjudgeable until v2 logging is live.
- **Gather:** schema v2 ready (facts only). No v2 data exist yet; no Gather training until post-switch v2 days give >= 150 held-out rows, and a fresh hazard test is reserved from v2 days (never trained on).
- **Transition procedure (declared):** after the 2026-11-26 08:17Z gate report and after the first real dream has finished (it trains on schema-v1 data, under the existing gates): (1) record versions (live adapters, `mindbot-phase2` head, schema v1, body without stepUp); (2) merge `claude/plan-v1-8-obs-v2` into `mindbot-phase2`; (3) set `OBS_SCHEMA=v2` in `agent/.env`; (4) restart the agent only (service unchanged); (5) the fresh baseline starts at that minute (scoreboard + Gather questions on v2, live v5 measured on v2 questions before any training). stepUp is NOT part of it (failed). If the gate fails: roll back Stage 1 instead, and deploy nothing.

## 2026-11-26 08:22 UTC: Stage 1 24 h health gate (2026-11-25 08:17Z - 2026-11-26 08:17Z) — PASS on the written criteria, with three gameplay failures disclosed
- **Primary, all data:** 53,176 decisions; models 64.8 % (>= 60 %: pass); deaths 251 over 71.99 in-game days = **3.49 per in-game day** (<= 5.1: pass); no crash loop (82 agent starts, all on the 20-min :13/:33/:53 reconnect cadence; 19 socket errors, no restarts outside it): pass. Items gained 2,382. Moving 71 % of ticks, food 0 on 38 %, mean food 8.0.
- **Secondary, declared trap windows (18:45-19:34Z, 19:41-20:34Z) left out:** models 63.4 %, deaths 251 / 66.96 = 3.75 per in-game day, moving 75 %, food 0 37 %. Same verdict. Criteria unchanged.
- **Fourth trap (not in the declared exclusions), 22:05Z-00:06Z:** Survival chose seekFood/idle/dig while the body went down a shaft from y 66 to y 22 at about (-222, 640); food 0 from 22:50Z, health 10; moving 19 %, food 0 63 %. No rescue was logged; it ended with a death and respawn at about 00:06Z.
- **Spawn death loop, 01:03-01:51Z:** 119 deaths in one hour (47 % of the window's deaths). Each record starts at full health and food at respawn, open sky, night, skeleton/zombie within 0.5-1.4 blocks, mean life about 11 s, last acts "flee (survive)" (the floor, not a model). Without that hour: 132 deaths / 68.99 in-game days = 1.9 per in-game day. The gate's per-day average hides this; it is a real gameplay failure of the baseline (respawn at night with no shelter), not a crash.
- **Honest reading:** the gate passes as written, so per the declared plan the first real dream runs (at the next in-game dawn before 07:00 EST, under the existing gates; Make will not train). Gameplay is not "better": the baseline traps itself by digging down (3 times) and can die in a loop at night spawn. These outcomes are in the dream's data as genuine outcomes; nothing is relabelled or excluded from training.

## 2026-11-26 13:18 UTC: the first real dream did not run — trigger defect found and repaired (v1.10); fifth trap logged by the watcher
- **Engineering:** the 08:17-12:00Z dream window passed with no dream. Root cause in plan section 10 v1.10: the adapter dream spawn sat behind the old dawn sleep, which stalls the tick loop about 55 s at every in-game dawn; the server drops the bot and the launcher starts a new process before the spawn is reached. No dream has run since the switch. Fix: the spawn runs from a dawn hook first (trigger only). The dawn stall and the 20-min restarts it causes are unchanged and disclosed (they are part of the measured baseline; they also mean the old sleep's linear-layer review has not finished since 11-25 06:52Z).
- **The missed first dream** is started by hand now (about 13:20Z) with the exact runner command and stamp the trigger uses (`adapterDream.js --mode beside --layers survival,gather,make`), under the unchanged v1 gates. The next automatic dream is due at the first in-game dawn >= 20 h later inside local 00:00-07:00.
- **Safety (reported by session whole-agent-204f60):** a fifth trap, 12:15-13:13Z: Survival (idle / seekFood / dig) took the body straight down at (-187, y, 610) from y 53 to y 3, inventory empty, health and food full. Watcher STALL at 13:11Z; logged rescue at dawn 13:13:24Z (teleport to (-195.5, 68, 615.5), nothing else changed; `logs/rescue-2026-11-26.{js,log}`). Disclose 12:15-13:13Z in every post-gate number. Watcher gap (not changed): the 22:05-00:06Z shaft drifted 2-5 blocks in x/z and a dirt pickup changed the inventory, so STUCK and STALL missed it; check the y range by hand until a falling-y rule exists.
- Traps confirmed since the Stage 1 switch: five (the first earlier on 11-25, then 18:45-19:34Z, 19:41-20:34Z, 22:05-00:06Z, and 12:15-13:13Z on 11-26). Survival's "dig below" is the dominant failure of the unedited start.


## 2026-11-26 14:16 UTC: first real dream (started by hand 13:18Z, 50.7 min, beside) and the declared post-Stage-1 transition (14:14:18Z)
- **Survival (weight learning: YES, promoted).** Parent survival-a0-empty; 21,487 rows (21,333 new), held-out = the latest day, 154 rows in 4 classes. a3: held balanced **0.536** vs unedited/parent 0.308; KL 0.0025; gates A0/A1/A3/yields pass -> **promoted, live as view survivala = a3 from about 13:51Z** (service health confirms). Per class (held): dig below 0.361 -> 0.583, nothing 0.146 -> 0.562, place above 0.0 -> 1.0, **stay 0.727 -> 0.0** (the regression seen in the dry run a2; contradictory night|fed|open|nofood labels). Validation, all classes: hunt 0.92, eat 0.92 (hunger), stay 0.0, place behind/left/right ~0. Training mix: dig below is the largest class (5,414 of 19,197 rows). Disclosure: the held set is one day, small and missing most classes; the gates are unchanged and were met.
- **Gather (weight learning: no).** a5: held 0.99 vs unedited 0.625 vs parent (v5) 0.925, KL 0.0041, but **water gate fails** (picked-nothing on the 189 water questions 0.566 vs live 0.757 - 0.05) -> not promoted; v5 stays. Same blocker as a4: schema-v1 questions never mention water (v1.8 now live addresses the input).
- **Make (weight learning: no).** Not training: 11 held-out rows vs 30 needed (176 episodes since 11-20: 2 better, 11 fine, 163 none). Blocker unchanged: volume of its own executed acts.
- **Transition executed (plan v1.9 (b)):** (1) versions before: mindbot-phase2 26a14ab; service gathera v5+a0, survivala a3, makea a0; env backed up to `logs/plan-v1-stage1-rollback/env.before-v18-transition`. (2) merged `claude/plan-v1-8-obs-v2` -> mindbot-phase2 **13a9b7e** (obsV2 tests 10/10, experience 27/27, simulator = baseline under OBS_SCHEMA v1 and v2). (3) `OBS_SCHEMA=v2` in agent/.env. (4) agent only, at its own dawn restart **14:14:18Z** (no kill); first v2 Gather question 14:15:28Z ("No water or lava within 8 blocks."), tick log carries `aff.obs` and `liquid`. stepUp NOT deployed (failed). **Fresh baseline starts 14:14:18Z** with body = baseline motor set, observations = schema v2, weights = survivala a3 / gathera v5+a0 / makea a0; every later comparison uses this body and schema. Disclose 12:15-13:13Z (rescue) and any later rescue.
- **Immediate concern (safety, T2 class):** after the 14:0xZ respawn at about (-211, 31, 608) the body went down again under a3 (Survival "dig", then Gather "dig"): y 31 -> 15 by 14:15Z, health 20, food 14. Survival under a3 still picks dig below; whether a3 digs down more or less than a0 is not yet measured.

## 2026-11-26 15:15 UTC: seventh logged rescue; Survival a3 rolled back to a0 (v1.11, T2)
- Reported by session whole-agent-204f60: from about 14:05Z Survival and Gather chose "dig below" at (-210.7, y, 606.5), y 53 -> -1, 1 flint, health 20, food 10; watcher STALL 15:04Z; logged rescue 15:13:31Z to (-179.5, 68, 622.5) after 4 candidates were rejected (`logs/rescue-2026-11-26b.{js,log}`). **Disclose 14:05-15:13Z** (and 12:15-13:13Z) in every post-switch number. The new v2 baseline (from 14:14:18Z) is affected from its start.
- Weight learning, Survival: the promoted a3 made gameplay worse on the observed safety failure: dig chosen on 76.4 % of its no-sky ticks vs 12.3 % for a0 (open sky: a3 has only 3 ticks). Rolled back to a0 at 15:15Z (plan v1.11). The promotion counts as learning that passed the offline gates and **failed live**; it is not a gameplay improvement.
- The v2 fresh baseline restarts its clock at the rollback: body = baseline motor set, observations = schema v2, weights = survivala a0 / gathera v5+a0 / makea a0, from 2026-11-26 15:15Z.

## 2026-11-26 16:14 UTC: v1.12 Survival label repair: containment verified, relabel audit, ONE dry run = STOP (Survival stays paused)
- **Containment, verified:** `DREAM_LAYERS=gather,make` was written at 15:43Z. The agent process restarted at 15:54:15Z and loads agent/.env at start, so the dawn trigger now runs `adapterDream.js --mode beside --layers gather,make` (checked by evaluating the trigger's own expression against the file). a0 is serving, the a3 files are kept, and no other automatic Survival weight path exists (NIGHTLY_WRITE is unset).
- **Label rule (positive outcome) and tests:** `experience.test.js` 33/33 pass, 6 of them new. The relabel audit on all days (`analysis/plan-v1/v112/counts.txt`; originals untouched):
  - Rows: 21,838 -> 4,574.
  - dig below: 9,069 (41.5 %) -> 217 (4.7 %).
  - stay: 3,075 -> 520.
  - nothing (yield): 14.6 % -> 33.8 %.
  - Food acts (hunt, eat, look for food, pickup): 16.8 % -> 48.6 %.
  - "Better" rows: 19,157 -> 1,226.
  - Stage 1 days collapse (11-25: 9,325 -> 389; 11-26: 6,531 -> 183) because most of their outcomes are negative.
- **Dry run c1:** started 15:45Z; same command and split as a3 (train to 488, held from 489, parent a0, 300 steps); 20.6 min; output only in `analysis/plan-v1/v112/adapters/`; never promoted (live pointer unchanged). Training mix: hunt 1,368, nothing 1,360, stay 472, eat 320, look for food 232, dig below 149, others 103.
  - Existing gates: A0 pass, **A1 FAIL** (held 0.284 vs unedited 0.304), A3 pass, **yields FAIL** (nothing 0.0 on held). The held rows (122) are dig below 46, nothing 37, look for food 36.
- **Frozen probes** (rule committed before scoring, `PROBE-RULE.md`; `probe-scores.json`). Dig-below pick rate:
  - Underground (111): a0 **0.297**, a3 0.559, c1 **0.514**.
  - Sky (200): a0 0.110, a3 0.405, c1 0.500.
  - Most frequent underground pick: a0 look for food (34), a3 dig below (62), c1 dig below (57).
  - Look for food underground: a0 34, a3 2, c1 46.
  - Nothing underground: a0 8, a3 25, c1 0.
  - Held per class: a0 0.304, a3 0.388 (dig 0.70, place above 1.0, look for food 0.03), c1 0.284.
- **Verdict by the frozen rule: STOP.** Two existing gates fail; c1's underground dig rate exceeds a0's; dig is c1's most frequent underground pick. Survival stays paused on a0. No gameplay claim.
- **Why the label repair alone did not stop digging (evidence, not a fix):** `adapter_learn.py batch()` cycles through every class equally, so 149 dig-below rows get the same training share as 1,368 hunt rows (about 1/11 of every batch). The label counts therefore barely change the trained preference. Also, the latest-day held set is dig-heavy (46 of 122), so held accuracy partly rewards digging. Both are existing reviewed design, so changing either needs a new decision; this approval covered one dry run only.
- **Merging, from these scores:** a3's held gains over a0 are dig below (0.50 -> 0.70) and place above. It lost look for food (0.31 -> 0.03; 34 -> 2 underground picks). An a0/a3 blend can only scale that one update, so there is no a3 gain without the dig shift for it to keep. Not run.

## 2026-11-26 17:00 UTC: v1.13 checkpoint, by role (rules frozen before scoring: `analysis/plan-v1/v112/PROBE-RULE-v113.md`)

**A. stepUp (body repair): PASS in the sandbox; integrated live as a model-chosen act.**
- **The repair** (f63b95b, by a background agent; results checked here): never dig while airborne (bounded wait for onGround, otherwise fail); a dug cell counts as open only after the server's own `block_change` / `multi_block_change` packet says air (bounded wait, otherwise fail); landed-height check unchanged.
- **Runs:**
  - Run 0 aborted on a harness bug; not counted.
  - Run 1: 8 cases passed; the lava case was not judgeable because a refusal rule had been tightened by mistake (then reverted).
  - **Run 2: 9/9 pass.** The first act after teleport (dirt, no inventory or tools) rose +4 with 0 failed jumps; stone without a pickaxe +2; ordinary dirt +4; head room +1; bedrock, water, lava, no step and border all refused. The harness's `allPass` was recomputed (it expected 10 entries; the 10th is a note). Worlds kept in sandbox/episodes/stepup-v113-*.
- **Not tested by execution:** `stepUpPossible`, the menu check (the harness records null). By code reading it hides the act when head, over or roof holds a liquid. With lava over the step, the act itself digs the head block before refusing; that is reachable only if the world changes between menu and act.
- **Transition:** mindbot-phase2 b651797. `ACT_STEP_UP=on` (env backup `logs/plan-v1-stage1-rollback/env.before-v113-stepup`). Agent restart **16:54:15Z** = **new baseline** (body + stepUp, observations v2, survivala a0, gathera v5+a0, makea a0). Tests pass; simulator = baseline with the flag on and off.
- **Live:** "step up" was offered on 31 of the first 40 Survival questions. **Survival a0 chose it itself** 8 times from 16:55:59Z, at y -16, breaking deepslate by hand ("still breaking ...", a slow manual dig). The watcher's rescue at 16:59:49Z ended it, so whether the act gets the body out live is **untested**.

**Safety (reported by session whole-agent-204f60):**
- Eighth logged rescue, 16:59:49Z. The body died at 15:17:35Z; from 15:38Z it re-entered the same open shaft at (-211, y, 607) and dug from y 34 to -16 (health 4, food 10).
- No usual rescue candidate passed while creepers and spiders were within 16 blocks, so 8 surface spots it stood on today were added under the same checks. Teleported to (-202.5, 67, 629.5). Log `logs/rescue-2026-11-26c.{js,log}`.
- **Disclose 15:38-17:00Z.** The open shafts stay in the world, so re-entries will recur.

**B. Survival sampler ablation c2: STOP; Survival stays paused on a0.**
- `--sample proportional` (the only change from c1); 20.7 min training.
- Gates: A0 pass, **A1 FAIL** (0.234 vs unedited 0.304), A3 pass, yields pass (held nothing 0.919).
- c2 collapsed toward "nothing": held dig 0.0, place above 0.0, look for food 0.25.

**E. Probe scoring (13 min, one GPU job).** Underground (111) / sky (200) / held (122):

| Arm | UG dig | UG top pick | UG food / stay / nothing | Sky dig | Held balanced |
|---|---|---|---|---|---|
| a0 | 0.297 | look for food | 34 / 25 / 8 | 0.110 | 0.304 |
| a3 | 0.559 | dig | 2 / 0 / 25 | 0.405 | 0.388 |
| c1 | 0.514 | dig | 46 / 0 / 0 | 0.500 | 0.284 |
| c2 | **0.018** | nothing (83) | 25 / 1 / 83 | 0.005 | 0.234 |
| a3x0.25 | **0.604** | dig | 10 / 0 / 13 | 0.500 | 0.442 |
| a3x0.5 | **0.721** | dig | 4 / 0 / 7 | 0.585 | 0.396 |

- **The blends are NOT monotone:** 25 % and 50 % of a3's update dig MORE than a3 itself, and lose food, stay and yielding.
- No arm meets the frozen "promising" rule. The blends were tested (two fixed points only) and are not promising on these development probes.
- No arm keeps a0's food/stay mix while beating its held score.

**B follow-up: read-only check of the outcome window.**
- 6,485 Survival dig ticks since 11-25 08:17Z.
- **44 % of their outcome windows are cut short** by a > 30 s gap. value() ends a window at any gap over 30 s, and the agent goes offline about 55 s at every in-game dawn (the stall in v1.10). Mean window 310 of 400 ticks.
- Inside a window, being stuck costs only 0.025 per tick. A closed space at night earns +0.025 per tick. A trap's real costs (starvation over an hour, a rescue) lie beyond 10 minutes.
- So the outcome signal cannot see trap cost. That is the remaining Survival blocker, and waiting will not fix it.
- **Evidence-based next decision (outside this approval):** remove the dawn stall that truncates windows and restarts the agent; and/or a T1 amendment that gives the value a trap-aware longer horizon. Either needs its own approval.

**C. Gather:**
- The v2 hazard snapshot is NOT eligible: 45 unique liquid-fact questions from ONE encounter (15:15-15:17Z).
- Eligibility rule frozen before scoring: >= 150 unique from >= 6 encounters.
- Provisional, development only: v5 picked nothing on 0.727 (dev) / 0.783 (confirm) of it, from live logged probabilities.
- The old 189-question results stay as recorded.
- The bounded Gather training attempt waits for eligibility. The next automatic dream trains Gather under its existing gates (the old water set; likely fails, not promoted).

**D. Make audit** (11-25 08:17Z - 11-26 16:26Z; `make_audit.py`):
- 552 questions; 407 propose an act (278 place, 129 craft); 1,761 act-pick ticks; **118 executed (6.7 %)**.
- Overridden by Survival 1,226, the survive floor 202, wander 177, Gather 38.
- 134 Make ticks: 72 ok, 62 failed. **51 failures were invalid placements offered on the menu** (24 with nothing to place against, 27 onto a block already there).
- Placements score 0, so they give no row. Labels: 178 episodes -> 13 rows (about 7 per day; 30 + 30 needs about 8 more days).
- No placement or table-use evidence yet: no Make act since the 14:14Z switch.
- **Waiting cannot fix:** arbitration (Survival over Make) and the menu offering impossible placements. Both need their own evidence and amendment (not done).

## 2026-11-26 18:40 UTC: v1.14 (user: "MAKE SURE EVEYTHING IS DONE WITH THE GOAL OF THE MISSION IN MIND"): continuity, outcome validity, Make feasibility
Order chosen: (1) dawn stall first (every outcome window and the old sleep depend on it); (3) Make feasibility in parallel on CPU; (2) the outcome audit with its rule frozen before scoring; (4) step-up and Gather observed throughout.

**(1) Dawn stall: ENGINEERING PASS (live verified). Not learning.**
- Diagnosis (a copy of the vault and read-only tick logs): forage `fitLayer` 42.7 s and wander 26.1 s, synchronous on the main thread over 334k ticks. Other parts were small: readTicks 2.5 s, vault consolidate 0.05 s, forget 0.7 s. The fits went past the server's 30 s keep-alive, so the server sent `disconnect.timeout` and the launcher started a new process. Every dawn from 16:13 to 17:53Z shows a 57-68 s tick gap.
- Repair: `tools/fitWorker.js` runs the same `fitLayer` in a worker thread, re-reading exactly the caller's ticks; `nightly.js` awaits it. Rollback: `FIT_OFF_LOOP=off`.
- Tests:
  - `fitWorker.test.js`: off-loop results deep-equal the main-thread fit (wander, forage); longest event-loop gap 73 ms; a failing fit resolves. PASS.
  - `experience.test.js` 33/33.
  - Simulator = baseline (the same 2 known FAIL lines).
- Live:
  - phase2 001180f merged 18:10:05Z; the new process started at 18:14:12Z (the last kick, old code).
  - **Dawn 18:33:15Z: no tick gap > 5 s within 3 min, no kick, no new process.** The old sleep completed for the first time since 11-25 06:52Z (`[sleep] ... learning: forage not served, wander not served`; the gates are unchanged).
  - `analysis/plan-v1/v114/dawn_check.js` reproduces this.
- **New continuity baseline from 18:14:12Z:** outcome windows are no longer cut at each dawn, and the "20-min reconnect" is gone. The adapter-dream dawn hook and the GPU ownership are unchanged.

**(3) Make physical feasibility: ENGINEERING, deployed 18:14:12Z, observation running.**
- Make offers "place table" and "place X" only where `affordances.canPlace` includes ahead: the target is empty or replaceable, with a solid face beside it (the same check the hand makes). Nothing else changed: recipes, timing, arbitration, materials, the Creation outcome, thresholds.
- Tests: `brain/makeFeasible.test.js` 26/26.
  - Feasible and replaceable targets are offered and execute.
  - Occupied and unsupported targets are withheld; the hand refuses them too.
  - Every non-placement choice is identical.
  - Flag off reproduces the old menu.
  - The executed key equals the menu key.
- Simulator with the flag on = baseline.
- Deployed `MAKE_FEASIBLE=on` (env backup `logs/plan-v1-stage1-rollback/env.before-v114-make-feasible`) at the same 18:14:12Z process start. Its effect on Make's menu is separable from the dawn fix.
- Before: 47 Make questions in 14:14-18:14Z (36 with a placement). After: none yet. The one-day report follows: proposals, valid choices, wins and overrides, executions, outcomes, train/held counts.

**(2) Survival outcome validity: STOP by the frozen rule. Survival stays paused on a0, and there is no dry run.**
- Rule frozen and committed before scoring (`analysis/plan-v1/v114/OUTCOME-RULE.md`, b8e1c37). Script committed before the single validation run (1a303c1; a dev-only plumbing run never touched validation). Output: `outcome-audit.json`.
- Data: 55,701 Survival tries since 11-20 19:39Z.
  - 60-min windows: died 38,191; rescued 6,460; complete 4,733; censored: jump 3,550, gap 1,370, short-observed 398, log end 999.
  - Raw death rate 3.0 per hour, so nearly every hour holds a death; V60 is mostly time-to-next-death.
  - Short windows cut by a gap: 13,381. Short windows crossing a day-file boundary: 505.
  - Development (before 11-24): 5,113 tries. Validation (11-24 on, untouched until the run): 44,271.
- Dual labeller (short and 60-min labels must agree): development 782 agree, 123 disagree, 700 one-sided.

| Check | Value | Result |
|---|---|---|
| Support | 11 pairs, 5,893 tries | pass |
| d (V60, better minus chosen) | +9.25, 95 % lower bound 8.23 | pass |
| Death or rescue within 60 min | 0.84 vs 0.91 | better |
| Immobile minutes | 3.29 vs 2.18 | **worse: check 3 fails** |
| Consistency | 82 % of pairs | pass |
| Contradiction | 0.06 | pass |
| Passive labels vs own share | 0.35 vs 0.66 | pass |

- The short-window reference fails the same check (S 2.61 vs 1.76).
- **Why it failed (from the pairs):**
  - 3 of the 11 validated recommendations are "nothing/stay -> dig below" at dusk in the open: fewer deaths (0.85 -> 0.71), more immobility (3.7 -> 4.7 min).
  - The labels still recommend the digging that traps the body.
  - The strongest validated lessons are sensible: "hunt" over "nothing" or "look for food" when hungry, peckish or hurt (d +7 to +20).
  - Part of the S increase is exposure: a body that lives longer has more minutes in which to be stuck. That is not adjusted, because the rule is frozen.
- Next decision (needs approval; no retry in this one): how much a stuck minute should cost against a death. That is a value judgment. Options: (a) an exposure-normalised immobility check; (b) training only validated non-dig pairs. Option (b) is selective, so it would need its own frozen check.

**(4) Existing work, observed:**
- **Step-up live** since 16:54:15Z:
  - 196 choices, all by the Survival model.
  - 5 landed steps; 14 jumps that did not land; 6 not standing; the rest partial digs.
  - Survival still chose "dig below" 26-43 times per 10 min. The body stayed between y 31 and 47 from 17:00 to 18:17Z.
  - **No completed unaided escape.** Menu coverage is unmeasured: `canStepUp` is not in the tick log.
- **Gather:** 62 unique liquid-fact questions from 3 encounters; eligibility needs 150 from 6. Not eligible. The two-day reassessment is due 2026-11-28 ~18Z.
- **Make:** as in (3).

**Ledger (evidence only):**
- **Engineering passes:** dream trigger (v1.10); dawn stall (v1.14, live 18:33Z); step-up primitive in the sandbox (9/9) and deployed; Make feasibility (tests; live observation pending); obs schema v2; positive-label and attribution fixes.
- **Genuine offline weight learning:**
  - Survival a3 learned from its own outcomes (held 0.536 vs 0.308) and passed every gate.
  - Gather a5 learned (held 0.99) but failed the water gate.
  - c1 and c2 failed their gates.
  - The v1.14 labels predict longer survival on later days, but failed the frozen immobility check.
- **Accepted / deployed weight updates:** one (Survival a3, 13:51Z), rolled back at 15:15Z after live digging (76 % of no-sky ticks). None live now: survivala a0, gathera v5+a0, makea a0.
- **Retention:** not measurable yet; no learned update has survived live.
- **Gameplay:** not better. Seven logged rescues (plus one that did not teleport) since 11-23, and 3 deaths per hour. No fresh-world improvement shown.
- Mission status: the plumbing for learning works end to end and has produced one real learned update. No learned skill has yet improved live play.

## 2026-11-26 19:32 UTC: v1.15 checkpoint (Hermes-delegated outcome-validity lead)
**Label validity (CPU, development only; `analysis/plan-v1/v115/measure_audit.js`, `dev_check.js`):**
- Old vs new measurement, on the same data to 18:17Z:
  - v1.14 stitched gaps of up to 180 s and found 11 eligible pairs (d +9.2).
  - Unstitched (gaps are real disconnects before the dawn fix), 20,576 of 55,710 windows are cut by a gap. The "complete" ones are mostly deaths within about 20 min, so a per-try 60-min value is biased on legacy data.
  - Only 2 pairs remain: "nothing -> dig below" at dusk, 17 lives.
  - Dig below: deaths 0.77 vs 0.85, but rescues 0.23 vs 0.15, sustained traps 0.23 vs 0.15, stuck share 0.057 vs 0.031, longest stationary spell 5.7 vs 3.3 min. All life-cluster 95 % intervals include 0. Ambiguous.
- Definitions (disclosed in the script header):
  - Windows are observed only: no stitching. Death and rescue are events, not resets.
  - Night shelter is separated from inability to leave: a sustained trap is >= 15 min in a 3-block box with >= 5 min of daylight in it, or a rescue.
  - Lives are the units of uncertainty.
  - Overlapping windows are disclosed; exposure sums are not independent.
- ONE candidate (`rate_spec.js`): rates per alive observed hour. Death/rescue must be 20 % lower, with trap rate and stuck share no worse; any physically offered act can be recommended.
  - Development check on inspected data: mixed. About half the 11 later pairs had lower death/rescue, and several failed a guard (mainly dig-below recommendations built before 11-24).
  - It is kept because the measurement is defensible; it is not expected to pass easily.
- **Prospective rule frozen** (`OUTCOME-RULE-v115.md`, commits e0c9c50 and 1b65f36):
  - FREEZE 19:45:00Z; 111 frozen recommendation pairs; fresh = tries at or after FREEZE.
  - Support: >= 6 eligible pairs (>= 5 tries and >= 3 lives per act) and >= 30 lives.
  - One score; CHECKPOINT 11-28 20:00Z.
  - PASS: death/rescue ratio 95 % upper bound < 1, trap rate and stuck share not worse. FAIL on a guard or a ratio >= 1. INCONCLUSIVE otherwise.
  - **Deviation:** `frozen-recs.json` was written at 19:30:33Z, not after 19:45Z (my wait loop used the wrong hour). It used data to 19:28:56Z only; no fresh data was read; tries from 19:29 to 19:45 are unused.
- Nothing trained. Survival a0 serving; automatic Survival learning paused; no Survival weight change is proposed until the score.

**Engineering:**
- Dawn continuity holds: dawns 18:33, 18:53 and 19:13Z had no tick gap > 5 s.
- Deliberate restart 19:29:13Z (23 s gap, under the 30 s break) for step-up coverage logging: `aff.canStepUp` is in the tick log. `brain/stepUpMenu.test.js` 16/16 (eligible step, diggable head, no step, water, bedrock; menu offers or omits; log field). Simulator = baseline.

**Step-up (live 16:54:15-19:31Z; rescues not disabled):**
- 435 model choices; 10 landed rises; 29 jumps that did not land.
- **0 confirmed unaided exits.** One "sky regained" at 19:19:58Z was at y 45, an open shaft, not an exit.
- Coverage (since 19:29Z only): 13 of 71 underground ticks offerable. The data are still short.

**Gather:** 94 of 150 unique liquid-fact questions, 7 of 6 encounters. Collection sped up after the dawn fix (32 in about 1.2 h). The bounded attempt runs when unique >= 150, using the frozen split script with a later cutoff; the confirmation half stays unscored until then.

**Make (feasibility live since 18:14:12Z):**
- 12 questions vs 2,824 Survival (the interval setting alone would give about 560).
- Diagnosis: Make is asked only when its menu has more than "nothing", which needs materials. Since 14:14Z the body was underground on 97-100 % of ticks and carried no wood at all (flint, dirt and gravel).
- The bottleneck is the body's situation (Survival digging down; no logs underground). It is not the scheduler or the feasibility filter.
- 4 Make acts since the switch. The full one-day report is due 11-27 18:14Z.
- No amendment proposed yet. Any fix that gives Make wood would be a behaviour change outside this approval.

**Ledger now:**
- Engineering passes: dawn fix (3 clean dawns), Make feasibility tests, step-up coverage logging.
- Label validity: v1.14 FAILED stands; v1.15 is pending prospective evidence.
- Candidate weight changes: none.
- Serving: survivala a0, gathera v5+a0, makea a0.
- Authority: models choose most Survival/Gather acts; Make has about none.
- Retention: not measurable.
- Gameplay: not better (underground, step-up not escaping).

## 2026-11-26 21:25 UTC: v1.16 whole-system audit (Hermes-delegated lead)
Full report: `analysis/plan-v1/v116/AUDIT-v116.md`. Development data before 19:45Z only; no live change.
- Funnels, Stage 1 to FREEZE (78,527 ticks):
  - Survival won 51,058 ticks.
  - Gather won 2,382 (lost 11,978 actable ticks to Survival).
  - Make won 153, with no valid menu on 95.9 % of ticks and 13 training rows in 3 days.
  - Who acted: model top choice 57.8 %, programmed 2nd choice 10.5 %, hand-written 31.7 % (flee 13.7 %, Wander 14.5 %).
- Live config (18:14-19:45Z):
  - Covered 99.8 %, wood carried 0 %, food carried 0 %.
  - Make had 12 questions, won 4.
  - Survival "stay" 29 %, "look for food" (a random walk) 25 %.
- Arbitration works as documented: replay 99.4 %, tests 8/8. "nothing" releases the body; "stay" holds it; ties go to menu order.
- Observation defect: "Open sky above" is said whenever there is no block right over the head (83 % of covered ticks). Fixed on branch `claude/v116-sky-words` (not deployed). The PROBE-RULE sky/underground probe sets inherit the defect.
- Counts at 21:15Z: v1.15 support 0/6 pairs and 3 fresh lives (lives are the bottleneck); Gather 135/150.
- Ledger:
  - Engineering: arbitration verified; sky repair built and tested.
  - Learning: none serving.
  - Retention: untested.
  - Gameplay: not better.
  - Make: absent, cannot become trainable at the current rate.

## 2026-11-27 00:05 UTC: v1.17 bounded execution (Hermes-delegated, `mindbot-sky-validation-and-bounded-execution-authorization-20261126.md`)
**Implementation (engineering, not learning):**
- **Coordinator:** `analysis/plan-v1/v117/coordinator.js` (phase2 6d07fc1).
  - Tests `coordinator.test.js` 24/24, with fake executors and temporary roots. Covered: restart of a killed tick, duplicate invocation, dead-lock takeover, support not met, one score at support, one score at the checkpoint (INCONCLUSIVE), a score file already present, bounded retry/backoff then "failed", expiry checkpoint, Gather 149/150 and 5/6 encounters, eligible -> one attempt, dream window and write.lock waits, Make due time, sky waits for v1.15, sky not started when 8 runs cannot fit, one sky run per tick.
  - No real score was consumed.
- **Gather water check:** the v1.13 C amendment was not wired: `adapter_learn.py --water` filters to the 11-23 window. Added `--water-cases` (`water_v2.py`; the live reference is the recorded live probabilities; candidate >= live - 0.05); absent = unchanged. `test_water_v2.py` 8/8; the wiring checks failed before the change.
- **Other tests:** `skyCheck.test.js` 17/17; `arbitration.test.js` 8/8 (unchanged).
- **Launch:** Windows Scheduled Task **"MindBot v117 Coordinator"**.
  - `node analysis/plan-v1/v117/coordinator.js tick`, every 30 min from 23:57:02Z, task end 2026-11-28 22:30Z.
  - The script expires at 22:00Z. Settings: IgnoreNew, 4 h limit, StartWhenAvailable.
  - State `logs/layers/coord-v117/state.json`, log `coord.log`; `node coordinator.js status` prints the state.
  - Rollback: `register-task.ps1 -Remove`.
  - It runs only while this Windows user is logged on. A missed tick runs on wake.

**First tick (23:57:02Z, PID 50868), verified from its state file:**
- **v1.15 support (counts only):** 6,384 fresh tries, 4 fresh lives, 24 pairs with >= 5 tries / >= 3 lives per act, 4 of 30 lives. Not reached. Next check 01:57Z; score at support or at 11-28 20:00Z.
- **Gather:** the hazard set rebuilt with the frozen script at 23:57:02Z.
  - 179 unique liquid-fact questions from 17 encounters: ELIGIBLE (>= 150, >= 6).
  - Frozen there: `logs/layers/coord-v117/gather/build-2026-11-26T235702823Z/`, sha256 dev e8d2c3e4..., confirm 4d9b9c33....
  - The ONE bounded attempt started at 23:59:26Z under write.lock: adapter_learn PID 36736, gather-a101, train to mcDay 520 and held from 521 (the dream's own plan code), 180 held rows, v1 gates + the v2 CONFIRMATION water check, `--harm-weight 10`, parent gathera (v5 stack + empty adapter).
  - Output `logs/layers/coord-v117/gather/attempt/`; never promoted.
- **Make:** report due 11-27 18:14Z (`makeDay.py`, data only, no Survival outcome).
- **Sky:** waiting for v1.15 to close.

**Sky check prepared and frozen (not run):**
- Design: `SKY-CHECK-v117.md`. Manifest `sandbox/sky-v117/manifest.json` at 23:56:48Z:
  - agent at 748047c (tree sha 1592cafb), live vault snapshot 6e77ed00, brain-map 22a3d923;
  - 4 new worlds 1127101-4 (sha fd8978ea / 184f3bbc / 9b28685e / 51615e5f; spawn centres read from level.dat, (0,0) for two seeds, as in N1);
  - the live behaviour env, with dreams, writes, teacher and viewer off;
  - serving at the freeze: survivala a0, gathera v5+a0, makea a0.
- It runs only after v1.15 closes and only if all 8 runs fit before 22:00Z on 11-28. **If v1.15 closes at the 20:00Z checkpoint, the sky check cannot run inside this coordinator** (7.3 h are needed); it is checkpointed as "not started", not run partially.
- Deployment on PASS is authorized but not automated (live merge, .env, restart, rollback monitor).

**Diagnostic repair (C):** `PROBE-PHYS-v117.md`, frozen before reading any candidate score.
- The v1.12 probe questions re-binned by the logged 24-block scan: 0 unknown.
- 637 of the 748 physically covered questions had been shown "Open sky above"; all 115 physically open ones were.
- New sets: covered 300, open 115.
- The v1.12 results are kept as recorded and are no longer described as physical bins.

**Disclosed open issue:** the dawn dream (`DREAM_LAYERS=gather,make`, ~05-12Z) will also train Gather under its old gates (the 11-23 water set) on overlapping data, and can promote. This pre-existing nightly route was left unchanged; the bounded attempt never promotes.

**Ledger:**
- Engineering: the coordinator, the water-check wiring, the sky harness, the diagnostic.
- Learning: a Gather candidate is training (result pending; gates decide; not promoted).
- Serving: unchanged (a0 / v5+a0 / a0).
- Retention: not measured.
- Gameplay: not better.

## 2026-11-27 00:15 UTC: v1.17 Gather bounded attempt result (the ONE attempt; FAILED its gates; not promoted)
- **gather-a101:** 14.1 GPU min beside the service, write.lock released at the end. Log `logs/layers/coord-v117/gather/gather-a101.log`, report `gather/attempt/gather-a101.json`.
- **Data:** 41,278 training rows (35,938 "nothing", 5,340 "gather"); 100 held rows from mcDay >= 521, **all of class "nothing"** (no held "gather" row); 1,145 pre-death rows.
- **Held balanced:** candidate 0.87, unedited 0.78, parent (live gathera = v5 stack + empty adapter) 0.96.
- **Gates:**
  - A0 weights moved: PASS.
  - **A1 held-out: FAIL.** The candidate beats unedited + 0.05 but is below parent - 0.01: it says "nothing" less often than the live model on held "nothing" rows.
  - A3 drift: PASS.
  - **v2 water check (CONFIRMATION, first and only look): PASS.** The candidate picked "nothing" on 0.667 of 90 cases vs live 0.567 (needed >= 0.517).
  - Development half (reported, not gated): candidate 0.685 vs live recorded 0.787.
- **Verdict:** NOT passed; not promoted (the coordinator never promotes). The one authorized bounded attempt is used. The failure is kept; no retry with other settings.
- **Reading:** the held split only tests "nothing", so A1 measures yielding, not gathering skill. The update moved the model away from yielding on held rows while looking safer on fresh water-edge questions. This is no evidence of a learned Gather improvement.

## 2026-11-27 01:00 UTC: v1.18 containment, Gather preflight, sky window, go/no-go rule (Hermes-delegated)
**Implemented and verified:**
- **Containment of the duplicate Gather writer:**
  - `logs/layers/dream/hold.json` = {gather}, placed 00:51Z. Code on phase2 (206875d).
  - `dreamHold.test.js` 9/9 on the real dream() trigger and promotion code. Covered: control promotes; hold blocks training; serving pointer unchanged; Make not held; a hold placed during training blocks promotion; corrupt file fails closed; the preflight blocks inside dream().
  - Live check: `adapterDream.js --plan-only --layers gather` on the real logs at 00:51Z returned "HELD ... data plan was trainable". It wrote only a plan-only report folder `logs/layers/dream/2026-11-27T0051/`.
  - Other writers checked: NIGHTLY_WRITE is unset in the live env (no closed-form write); the coordinator's Gather stage is done and never promotes. No restart, no gameplay change; Survival a0 and its exclusion are unchanged.
- **Gather preflight:**
  - `gatherPreflight.test.js` 11/11.
  - a101 inventory: the 180 held rows are 19 unique "nothing" moments from ONE 20-min encounter; 0 gathering rows; retention not tested.
  - The consumed hazard cut is recorded in `logs/layers/dream/gather-hazard-consumed.json`.
  - No Gather GPU job can now run without a fresh hazard set and two-class held support.
- **Sky window:**
  - coordinator tests 29/29.
  - Task re-registered at 00:59Z: every 30 min, end 2026-11-29 08:30Z; last result 0.
- **Prognosis and rule:** `analysis/plan-v1/v118/GO-NO-GO-v118.md`.

**Running:** the coordinator. Next v1.15 count at 01:57Z; Make report 11-27 18:14Z; v1.15 score at support or 11-28 20:00Z; then the sky check within 2 h.

**Blocked:** Gather training (hold + preflight; needs a lead decision and new data). Make: no data.

**Learned:**
- No weight change is serving.
- a101 is no evidence of Gather skill: its held test was single-class.

## 2026-11-27 02:20 UTC: v1.19 AdaLoRA feasibility (Hermes-delegated, user's AdaLoRA proposal)
**Implemented (ready, CPU):**
- `agent/src/cortex/adalora.py`: the paper's method (arXiv:2303.10512v2, read: §2–3, §4 details and §4.4, Appendices A–H), ported from the authors' reference `RankAllocator` onto our forward hooks.
- `test_adalora.py`: 23/23 PASS on CPU fixtures. Covered:
  - gradients vs finite differences;
  - base equivalence;
  - schedule = eq. 12;
  - importance formula;
  - exact budgets and params-matched budget;
  - non-uniform allocation under known gradients;
  - all three phases in a short run;
  - fixed final pattern;
  - frozen-mask inference;
  - save/load and restart;
  - export to the unchanged LoRA loader, with per-role gating.

**Not implemented:** the trainer flag and a 4-bit GPU smoke run (listed in the report).

**Training started:** none. **Evaluated gain:** none.

**Blocked:** the one matched offline pair. No role is eligible:
- **Survival:** label validity is the open v1.15 question (7 of 30 lives).
- **Gather:** post-cut held restraint is 452 unique rows from 1 encounter (gathering 41 rows from 4 is met). Retention cannot be tested with the empty parent, and no fresh hazard set exists.
- **Make:** 13 rows.

**Learned:**
- **Equal rank is not equal parameters:** the MLP projections hold 63 % of the 4,980,736.
- **AdaLoRA's importance is sensitivity of the training loss we give it:** with our current labels it would focus capacity on the same questionable signal. It is not a retention mechanism.
- **Nothing here bears on retained gameplay.**

**Progress against the mission (not versions):**
- Real own-experience weight updates exist.
- One live Survival update was rolled back (a3).
- Authority is high but unbalanced.
- Make is untrained.
- No retained gameplay win yet.

**02:35Z follow-up:** AdaLoRA NOT endorsed as a system redesign (verdict file `C:/Users/hrisch/Documents/mindbot-adalora-claude-verdict.md`); the prototype is kept and parked; no integrated design proposed.

## 2026-11-27 04:15 UTC: ninth logged rescue disclosed (plan owner)
- Reported by session whole-agent-204f60 (detail in `docs/whole-agent-mission-progress.md`, log `logs/rescue-2026-11-27.{js,log}`):
  - Watcher STALL at 04:11Z at (-211.6, -13, 633.5), health 16, food 1, 1 flint.
  - In the 30 min before, Survival chose stepUp 142 times; y went from -12 to -13 (breaking deepslate by hand). No height gained, so it counts as not climbing.
  - Logged rescue 04:13:38Z to (-202.5, 67, 629.5); nothing else changed. Health 10, food 0 after.
- **Disclose 03:40-04:13Z** (from when height stopped being gained) in every post-switch number, with the earlier windows.
- **v1.15:** the frozen rule is unchanged. A rescue is an endpoint event (death-or-rescue), and the rescue-excluded sensitivity is reported beside the primary. No outcome was opened for this note.
- **Step-up, live:** in deepslate, manual step-up gained no height in 30 min. That is one observation, not a verdict; shallower cases are still unobserved.

## 2026-11-27 07:00 UTC: tenth logged rescue disclosed (plan owner)
- Reported by session whole-agent-204f60 (`logs/rescue-2026-11-27b.{js,log}`):
  - Watcher STALL at 06:44Z: back in rescue 9's open shaft at (-211.5, -13, 635.6), health 8, food 0.
  - In the 30 min before: Survival chose stepUp 117 times and seekFood 458 times; y went from -12 to -16, no height gained.
  - Logged rescue 06:53:43Z to (-198.5, 65, 588.5).
  - One change to the rescue procedure (disclosed): candidates are ordered by distance from the six known open shafts, and only spots at least 15 blocks away are used. Rescue 9's spot was about 10 blocks from this shaft.
- **Disclose 06:14-06:53Z** in every post-switch number, with the earlier windows. The v1.15 rule is unchanged (a rescue is an endpoint event); no outcome was opened.
- **Live step-up:** it has not freed the body once yet. Re-entering open shafts now drives most rescues. These are observations, not a verdict.
- **Concurrent GPU use (disclosed):** the v1.20 preservation self-check (incumbent vs itself, scoring only, under write.lock, beside the live service) was running from about 06:53Z. It changes no weights, pointers or behaviour; any added latency for live questions is not ruled out and is reported with that run.

## 2026-11-27 07:10 UTC: v1.20 preservation scorecard built and self-checked (evaluation plumbing, not learning)
- **Code:** `cortex/preserve_data.py`, `cortex/preserve_eval.py`, and opt-in `adapter_learn --split v2` (default unchanged). CPU tests 22/22.
- **Manifests:** Gather gathering 3,010 unique rows from 226 encounters, restraint 9,987 from 345, both SUPPORTED. Make NOT SUPPORTED (8 unique of 30). Survival excluded until v1.15 closes.
- **GPU self-check:** incumbent gathera v5+a0 vs itself, 800 cases, 400 s, PASS with exactly zero (0 flips, max |Δp| 0).
- **Baseline:** restraint 0.638 vs chance 0.441 (a real ability). Gathering 0.545 vs chance 0.583 (none to preserve).
- **Disclosure:** the run raised live Gather latency to about 2.1 s median during 06:53–06:59:33Z; no timeouts. Disclose 06:53–07:00Z as degraded decision latency.
- **Split v2 on a101's boundaries:** held = 26 unique rows from 2 encounters, not 568. Leakage 0.
- Full report: `analysis/plan-v1/v120/PRESERVE-SCORECARD-v120.md`.

## 2026-11-27 09:45 UTC: eleventh logged rescue disclosed; spawn column is a shaft; decision: no world or spawn change during v1.15 (plan owner)
- Reported by session whole-agent-204f60 (`docs/whole-agent-mission-progress.md` 09:41 entry, `logs/rescue-2026-11-27c.log`):
  - It died at 07:02Z and 07:33Z. Both respawns were at (-191.5, 50, 608.5), 22 blocks below the spawn surface (y 72), inside a dug shaft.
  - It then walked down to y -28. STALL at 09:39Z: stepUp chosen 148 times in 30 min, no height gained.
  - Logged rescue at 09:40Z, teleport only, to (-204.5, 63, 577.5).
- **Disclose 09:09-09:40Z** in every post-switch number, with the earlier windows. The v1.15 rule is unchanged (a rescue is an endpoint event); no outcome was opened.
- **Finding:** every death now respawns the body underground, so a rescue lasts only until the next death. The first observed underground respawn was at 07:02Z; when the column was dug is not yet established.
- **Decision (plan owner): no spawn or world change while v1.15 runs.**
  - **v1.15:** it is a frozen prospective test. Moving the respawn point mid-test would change the starting conditions of the remaining lives.
  - **Mission rule:** the shaft is the body's own doing. Changing the world to undo it would be a hand-made prop, against the learning-only rule.
  - **Confound:** lives that begin in the shaft are a different starting condition. The v1.15 report will add a descriptive split, lives starting before vs after the first underground respawn (07:02Z). The split is labelled post hoc and does not change the primary verdict.
- **For the user, after v1.15 closes:** whether to restore a surface spawn (e.g. `setworldspawn` at a surface spot, or filling the column) before the sky check. Starting underground would bias that check toward "no sky". This is not decided here.
- Rescues continue under the existing logged-rescue policy.

## 2026-11-27 11:08 UTC: rescues held after the spawn shaft undid rescue 11; the no-change decision now stalls v1.15 (plan owner)
- Reported by session whole-agent-204f60: died 09:46Z, respawned in the spawn shaft at y 50, went back down; STALL at 11:05Z at y -37 (stepUp 127 times in 30 min, no height, health 6, food 0). Rescues are held, because repeating them would be an hourly teleport loop, which the policy forbids. The watcher is paused.
- **Agreed:** holding rescues is correct under the policy.
- **New cost of the 09:45 decision:** the server runs on difficulty easy, where hunger stops hurting at 10 health. At health 6 the body cannot starve to death. It can die only to mobs or falls, so v1.15 may gain no new lives and could close INCONCLUSIVE at 11-28 20:00Z for a world reason, not a learning one.
- **Escalated to the user:** keep the hold, or restore a surface spawn now with `setworldspawn` at a surface spot and no terrain edit.
  - **If restored now:** it is a disclosed world intervention, with its time pre-registered as a descriptive split point. The v1.15 primary rule and verdict are unchanged.
- Nothing was changed in the world.

## 2026-11-27 15:50 UTC: v1.21 spawn reproduction PASSED; intervention boundary T = 2026-11-27T16:30:00Z declared; v1.15 interrupted at T; v1.15b registered (plan owner)
- **Authority:** `C:/Users/hrisch/Documents/mindbot-spawn-reproduction-and-conditional-repair-authorization-20261127.md`. Diagnosis: `C:/Users/hrisch/Documents/mindbot-respawn-root-cause-assessment.md`.
- **Withdrawn:** my 09:45Z claim that the first underground respawn was at 07:02Z, and the before/after-07:02Z split.
  - Since v1.4 (11-25 06:01Z), 289 of 291 respawns landed in the one spawn column. Its floor went from y 64 down to y 50, reached about 11-26 21Z.
  - The condition developed earlier. That does not mean it explains every legacy trial: old verdicts stand, and the environmental confound is reported separately.
- **Backup and the one flush:**
  - One live `save-all flush` at 15:41:54Z (reply "Saved the game"). The largest live tick gap around it was 1.6 s, the normal tick spacing, so there was no interruption.
  - Backup `sandbox/backups/terrarium-v121-20261127T154154Z`; copy `sandbox/spawnrepro-20261127T154154Z`.
  - Hashes of level.dat, the region file and MindBot's playerdata match across live, backup and copy (`analysis/plan-v1/v121/backup-hashes.json`).
- **Copied-world reproduction** (`analysis/plan-v1/v121/spawnRepro.js`, `repro/`):
  - Setup: the same jar (sha matches live), game port 25567, RCON 25577. A `list` check refuses any command if MindBot is present. Probe identity "SpawnProbe", no personal respawn point. 49 s active, CPU only.
  - **Login and 2 deaths:** the server's own position packet, before any physics, put the probe at **(-191.5, 50, 608.5)**: health 20, on stone, oak fence at y70 overhead, sky light 0.
  - **The cause is reproduced on the actual 1.21.4 jar.** No rule is assumed from memory any more.
  - **Candidate 1 (-181, 69, 624): FAIL.** No block overhead, but head sky light 0 on trial 1; pre-declared criterion, not re-tried.
  - **Candidate 2 (-172, 67, 618): PASS, 3 of 3 consecutive deaths.** Packet and grounded position (-171.5, 67, 618.5), full-cube grass footing, no block overhead up to y319, sky light 15, health 20.
  - spawnRadius stayed 0 throughout; no terrain or items were touched in the copy.
- **Declared before any live change: T = 2026-11-27T16:30:00Z.** At or after T, in this order:
  - a T snapshot (world backup from the last autosave, spawn settings, serving pointers and views, holds, coordinator state, body state);
  - `setworldspawn -172 67 618`, refused unless the live footing and headroom match the copy;
  - only if the body is still trapped (y < 60): ONE logged teleport to (-171.5, 67, 618.5), recorded in `logs/rescue-2026-11-27d.log`.
  - No blocks, items, health, food, difficulty, rules or models change. No forced death. The teleport is an operator rescue that ends and censors the pre-T experience, not an unaided exit.
- **v1.15, original (condition A, "respawn in the covered y50 pit"): INTERRUPTED at T.**
  - Its one score runs on ONE frozen pre-T dump (`measure_audit.js --until T`: no window bridges T; windows cut at T are censored, not completed). The dump's sha is recorded and verified at every use.
  - Same frozen table, support rule and single-score guard. It is scored at support or at its own 11-28 20:00Z checkpoint. INCONCLUSIVE is neither a pass nor a learning failure.
  - Last support count before T: 17 of 30 lives (13:59Z), counts only.
- **v1.15b (condition B, the repaired surface spawn): registered now, before any repaired outcome exists.**
  - Fresh = tries at or after T (`prospective.js --epoch b`), with the same frozen recommendations, measure, support and safety guards, and the same 11-28 20:00Z checkpoint. No extension and no reward or threshold change.
  - It tests transfer to the repaired starting condition. Pre-T data are development, not confirmation.
  - The first post-T life starts from the operator teleport. It counts under the frozen life definition and is disclosed.
  - Lives are never pooled across A and B.
- **Coordinator:** `coordinator.js` per-epoch stages `v115` (archive) and `v115b` (active), each with its own dump, score file and record. Tests 37/37.
  - The sky stage waits for **v1.15b**, the active epoch. Closing the archive alone launches nothing.
  - Make, the Gather hold and the preservation scorer are unchanged. Survival a0 keeps serving, automatic Survival learning stays paused, and there is no training.
- **Alert-only respawn check:** `analysis/plan-v1/v121/respawn_watch.py` (log only; no relocation, teleport or loop). Tested on today's five pit respawns: all flagged.

## 2026-11-27 16:33 UTC: v1.21 live spawn relocation done and read back (operator intervention at T; engineering repair, not learning)
- **T snapshot** at 16:30:23Z:
  - `analysis/plan-v1/v121/T-snapshot.json`; world backup `sandbox/backups/terrarium-v121-T-2026-11-27T1630Z` (last autosave, no flush).
  - Serving pointers, views, holds and coordinator state captured.
  - Body: (-207.7, -44, 636.5), health 6, food 0.
- **Guards** (read-only, all passed): MindBot online on 25575; spawnRadius 0; live (-172, 66, 618) grass, with air at y67 and y68 (as in the copy).
- **Live changes** (`analysis/plan-v1/v121/live.log`):
  - 16:30:23.463Z `setworldspawn -172 67 618`: "Set the world spawn point to -172, 67, 618".
  - Then, the body being at y -43, the ONE teleport 16:30:23.471Z `tp MindBot -171.5 67 618.5` (logged in `logs/rescue-2026-11-27d.log`).
  - Nothing else changed: health 6.0, food 0 and the items were preserved.
- **Read-back:**
  - Game position (-171.5, 67, 618.5).
  - First tick 16:30:24Z: sensor sky true, models acting.
  - level.dat after the 16:32:03Z autosave: spawn (-172, 67, 618), spawnRadius 0.
  - 79 ticks to 16:32:21Z at y 65-70, sky 43 %. Health fell to 3; the cause is not yet read.
- **Not yet verified:** a natural respawn at the new spawn. Only a real death can show it, and `respawn_watch.py` (alert-only) will record it.
- **Disclosure:**
  - The first post-T life begins with the operator teleport. It is counted under the frozen life definition, flagged, and is not an unaided exit.
  - Within seconds the body dug (Gather) and placed (Survival) at the new spawn. A recurrence of the pit ratchet is possible; the watcher alerts, and nothing relocates automatically.

## 2026-11-27 21:20Z: post-repair Gather recount; v1.15b FAIL recorded; actual next plan
- Gather recount (written gate, unchanged): held restraint 113/1 enc, gathering 11/1 enc -> NOT ELIGIBLE; hold stays.
  Post-T alone (16:30-21:15Z): restraint 1,400 unique / 30 enc (v1.20 rule), gathering 156 / 19 -> supportable only
  under the v1.20 encounter rule + a post-T holdout (Decision G, lead/user). Files: analysis/plan-v1/v122/gather-recount-postrepair-20261127T2112Z.json,
  gather-postT-sensitivity-20261127T2115Z.json.
- v1.15b (condition B) scored FAIL by the coordinator at support (21:00Z): hard ratio 0.92 (hi95 1.23), trap and stuck guards worse.
  Under the pre-written v1.18 rule: NO-GO for the current Survival recipe. Condition A archive scores separately at 11-28 20:00Z.
- Post-T control inventory (16:30-21:00Z): model 67 % / hand-written 33 % (survive:flee 15 %); Make wanted 87, acted 1; Survival "stay" blocked 43.
- Respawn watch: 14 of 29 post-T respawns alert at y65/64 (sky true): the new spawn column is being dug. Alert only; decision escalated.
- Sky check running (run 1 at 21:01Z); not a skill-improvement attempt.
- Plan: C:/Users/hrisch/Documents/mindbot-actual-next-plan-20261127.md.

## 2026-11-27 21:31Z: SP1 single-Survival proof: Stage A executed, protocol frozen, continuation built
- Authority: mindbot-single-survival-proof-execution-20261127.md (EXECUTION scope; amendment recorded in docs/plan-v1.md).
- Stage A (development data, CPU, ~15 active minutes): feasibility.py + hostile_labels.py on live logs.
  Selected H (hostile <= 6 blocks): base "stay" harmed 63.5 % (33/52) vs look-for-food 16.8 % (19/113); night/open/health>6: 60 % vs 18 %.
  Live, the hand-written flee/shelter took 14,996 of 15,183 such questions, so the sandbox arms remove only the flee branches (SURVIVE_FLEE=off).
  Rejected D (surface dig-down: sky after 5 min 0.60-0.64 for every act) and E (eat: 44 encounters in 4 days).
  Data path exercised: 132 unharmed own-choice rows / 80 encounters (dev only, never trained on); row schema = trainer's.
- Protocol frozen: analysis/plan-v1/sp1/PROTOCOL-SP1.md. Runner sp1.js; tests sp1.test.js 29/29, surviveFlee.test.js 6/6, arbitration.test.js unchanged.
- Next trigger: the first SP1 tick after the sky stage closes and outside 04:30-12:30Z -> prepare (22 worlds) -> practice.

## 2026-11-27 23:47Z: SP1 amendment T1 (timing only) for the user's morning deadline
- User deadline: one completed learning cycle by 2026-11-28 14:00Z (brief `mindbot-first-learning-morning-deadline-20261127.md`).
- The sky check is suspended at the run-4 boundary (status `suspended`, not a verdict; window extended by the suspended time; resumes at run 5 when SP1 ends). SP1's blackout is removed and its cadence is 5 minutes. Scientific rules are unchanged.
- Tests: sp1 36/36, coordinator 43/43.

## 2026-11-28 07:30Z: SP1 FINAL: FAIL (one complete own-experience cycle, scored once)
- Practice: 24 episodes, 251 rows / 45 encounters. One candidate trained in 9 GPU minutes.
- Matched test, 10 pairs: harm −0.033 (p = 0.38) ✘; stuck 0.51 vs 0.35 ✘; deaths and traps ✔.
- The candidate is stay-dominant (0.995). In the sandbox no act was safer (84–93 % harmed).
- Preservation: Gather and Make exact zero; Survival non-hostile agreement 0.64. Sky resumed. Recipe stopped.
- Report: mindbot-first-learning-deadline-result-20261128.md.

## 2026-11-28 08:15Z: SP2 amendment (current scope): overnight engineering experiment, user delegation
- The user is asleep and delegated the lead ("I want to see if it has learned or not, and if this engineering solution works"). Brief: `mindbot-overnight-engineering-learning-execution-20261128.md`. Checkpoint 14:00Z.
- Accepted change:
  - neutral movement primitives plus a factual observation, in an isolated arena;
  - forced-action controllability probes;
  - a small state-action cost learner fitted on ALL real outcomes, replacing positive-only cloning;
  - matched gameplay of the trained network against its own initial weights.
- Qwen is only tested conditionally (Stage D). SP1 stays FAILED and untouched; live weights are unchanged.
- The sky check is suspended at the run-5 boundary (by:'sp2').
- Protocol: `analysis/plan-v1/sp2/PROTOCOL-SP2.md`, frozen before any SP2 run.

## 2026-11-28 10:25Z: SP2 FINAL
- **A, physical controllability: VALID.** Walks move 2.1 blocks per step, verified server-side. "stay" took 22.5 damage every time and the best action 0.
- **C, small all-outcome cost learner vs its own initial weights:** damage 1.89 vs 4.73 (−2.84, p = 0.000045), but the still guard failed (0.40 vs 0.26) → frozen verdict **FAIL**. The blocked-direction flags were not learned.
- **D, exploratory Qwen adapter from outcome-relative own rows:** −1.19 (p = 0.24) → **FAIL**. The candidate collapsed to always +z.
- Live weights are unchanged. Sky resumed. Report: mindbot-engineering-learning-result-20261128.md.

## 2026-11-28 19:05Z: SP3 state-conditioned Qwen follow-up, FINAL
- **Diagnosis:**
  - The served answer was driven by letter position (a0 put .61 on letter C).
  - The SP2D binary rows carried no state information (their most common label was −x in all 8 families).
  - The one sanity fit showed situational choices are representable.
- **One correction:** soft targets from the frozen SP2 critic over all 5 acts, plus a letter-invariant read-out for all Qwen arms. Protocol frozen before training.
- **Fresh play** (seed 909, 64 × 3 arms), scored once: **QWEN LEARNED A SITUATIONAL CHOICE**.
  - Against a0: 3.80 vs 21.93, p = 5e-6, PASS on all gates.
  - Against the frequency-matched control: 3.80 vs 10.09, p = 5e-6.
  - 0 moves toward the zombie out of 1,275; mirror 1/64 same.
- **Limits:**
  - The targets came from a learned critic.
  - The blocked flags were not learned.
  - One isolated arena; nothing deployed. Live weights are unchanged.
- **Disclosed:** a decision-chain bug, caught and fixed before scoring (9 episodes voided), and one over-strict provenance check, corrected.
- Report: `mindbot-state-conditioned-learning-result-20261128.md`.

## 2026-11-28 19:47Z: SP4 is the current authoritative scope (brief `mindbot-transfer-retention-integration-execution-20261128.md`)
- **Sequence:** Stage 1 frozen-checkpoint transfer (no training) → Stage 2, conditional: ONE obstacle-skill descendant S2/C2 from S1/C1 with a retention test → Stage 3, conditional: matched full-creature sandbox integration.
- Earlier scopes (SP1–SP3, v1.15–v1.21 queues) are historical. There is no automatic training path for SP4 other than its own runner.
- **Frozen:** S1 = SP3 adapter sha 3706c477…, C1 = SP2 critic sha 3150ffff…, in `sandbox/sp4/frozen/` (read-only, `MANIFEST.sha256`).
- **Live weights and holds are unchanged.** No new live rescue authority comes from this brief: earlier rescue decisions do not carry forward.
- **Disclosed:** at 19:57Z one probe job ran on the wrong server (a shell-loop error). It was voided, and a world guard was added.

## 2026-11-28 23:00Z: SP4 sequence terminated at the Stage 2 offline gate
- **Stage 1 (frozen S1, no training): REPLICATED** on the fresh flat reference (vs a0 −16.4, vs control −8.6) and on ordinary natural terrain (vs a0 −18.6, vs control −6.6). The control comparisons fail the still guard (blocked moves 25–34 %).
- **Stage 2: NO-GO at offline gate G3.** S2, continued from S1 with targets from C2 (continued from C1), improved cross-entropy only −0.7 % where −10 % was required; the gate was unreachable because the target entropy is ≈ S1's cross-entropy.
- Stage 2 gameplay and Stage 3 were not run. Live weights are unchanged; no live rescues under this brief. Sinking spawn pit escalated.
- Report: `mindbot-transfer-retention-integration-result-20261128.md`.

## 2026-11-29 04:56Z: SP4E fixed-S2 gameplay evaluation (exploratory, eligibility amendment)
- **Origin:** SP4's G3 gate was unreachable. CE ≥ H, and the target entropy on the gate rows is 1.4595, above the threshold 0.9 × 1.5242 = 1.3718. The original NO-GO is preserved.
- **What ran:** the unchanged S2 (424e332d) vs its parent S1 (3706c477), on the original never-played tests. 320 episodes; provenance clean.
- **New skill (TD/TE, 32 clusters): NOT LEARNED.** S2 − S1 = −0.62 damage, p = 0.247.
- **Retention (QA/QB, 48 clusters): RETAINED.** −1.09, upper 95 % bound −0.22 < δ 1.5.
- **Outcome:** Stage 2 FAIL, so Stage 3 (full-creature integration) was not run. No live changes.
- Report: `C:/Users/hrisch/Documents/mindbot-fixed-S2-gameplay-retention-result-20261128.md`.

## 2026-11-29 08:42Z: SP5 (one diagnosis-first obstacle attempt): FAIL
- **Diagnosis:** a policy-distillation mismatch. In development play, C2 choosing directly took 1.25 damage vs S2's 4.70.
- **One correction:** a one-hot C2-argmin target, giving S3 cbf46005.
- **Held-out UF/UG new skill: NOT LEARNED** (−0.58, p = .20).
- **QC/QD retention: RETAINED** (upper bound +0.40 < 1.5).
- **Outcome:** the obstacle line is stopped; Stage 3 was not run.
- Report: `C:/Users/hrisch/Documents/mindbot-obstacle-diagnosis-learning-result-20261129.md`.

## 2026-11-29 10:45Z: border-control pilot (Stream B): FAIL; no live change
- **What it showed:** the matched whole-agent sandbox pilot (live weights; a copy of the live pit state) found that the fix ends the trap (PIT_PROGRESS pass). The baseline reproduced 0 % authority and 0 blocks of movement.
- **Authority gate failed:** H pooled 57.3 % model-preference, and even the unchanged ordinary baseline reached only 60.5 %.
  - The rest is the hand-written wander layer plus programmed exploration.
- **Other gates:** safety and useful-movement failed (one episode per cell).
- **Live:** unchanged and still trapped.
- Report: `C:/Users/hrisch/Documents/mindbot-overnight-learning-and-control-result-20261129.md`.

## 2026-11-29 15:10Z: control-authority v2 started (current scope; engineering, not learning)
- Brief: `mindbot-model-heavy-controller-execution-20261129.md` (the lead lifted the overnight permission wait for this one experiment).
- Source read: wander acts only when every model role is quiet; in the overnight pilot it took the tick because Survival said "nothing" (~40 %), programmed exploration landed on "nothing" (~25 %), the pick went stale ("gone", ~25 %) or the argmax was under SURE 0.35.
- Candidate M (`claude/control-v2` @ 7948d59, flag `MINDBOT_CONTROL=model`, default off; on top of the border fix): own argmax executes, exploration off, no SURE gate, a stale pick is replaced by the answer's best still-valid option (logged separately); "nothing" still yields; emergencies unchanged. Provenance on every tick in both arms.
- Fixtures RED first, then 22/22; border 11/11 and brain suites pass; simulate.js unchanged (388 OK, same one pre-existing failure); H decisions identical to 7cdf4cb on 400 seeded scenarios.
- 01:22 Eastern live restart: the live server dropped the bot on a keep-alive timeout at 06:21:34Z, 2 s before my overnight sandbox setup finished copying the live world/vault (06:18:12-06:21:36Z); the supervisor `windows/start-agent.ps1` reconnected it at 06:21:59Z at the same position. Likely caused by that copy (not proven). The overnight report's "nothing changed live" is corrected: no code/config/weights/world change, but one automatic agent restart.


## 2026-11-30 06:31Z: successor acknowledgement (session local_a6ec8259-3b16-40e0-96e5-cfdb322b120a, "mindbot-overnight")
- **Read in full:** the overnight brief, the owner handoff, the Gather own-consequence brief, PROTOCOL.md, PROTOCOL-C-ADDENDUM.md, PREFLIGHT.md, PROTOCOL-FROZEN.json.
- **Verified independently (06:30Z):**
  - PID 27800 alive = `node goc.js --plan collect`; `sandbox/goc/run.lock` = `27800 collect 2026-11-30T06:06:58.576Z`; state-collect.json done t6101-j1..j3, j4 running (episode t6101-026 done 06:30:31Z).
  - `logs/layers/write/write.lock` = by gather-own-consequence (ts 06:06:18Z).
  - Sandbox service :3016 = PID 17784, /health `gathera v5+a0, survivala a0, makea a0`, gatherl null. Sandbox MC :25569 listening.
  - All 9 frozen shas equal PROTOCOL-FROZEN.json.
  - Live :3010 down, :25565 not listening (not restarted by me).
- **Ownership:** I own everything except PID 27800, which the old owner keeps until the trigger (state-collect finished + run.lock removed by the runner). I start no worker, server, GPU job or second runner before then.

## 2026-11-30 08:06Z: Gather own-consequence STOPPED at the B3 signal gate (no fit; owner local_a6ec8259)
- **Trigger:** 08:04:56Z (collect finished 9/9 jobs, 72 episodes, errors [] everywhere; run.lock removed by the runner; PID 27800 exited). The interrupted job-3 folder holds no attempt/question files, so it gave 0 rows.
- **Rows** (frozen rows.js, 08:05:22Z): train 60 (r1 35), dev 33 (r1 22).
  - Pickup 40/40 owned; dig side 17/47; dig log 0/6.
  - Excluded: pre-empted 121, hand 31, acquired under another layer 21, no episode 3.
  - shas: train 3c7ff039…, dev 882be516….
- **Signal** (frozen signal.js, run ONCE 08:05:25Z): **INVALID**.
  - (a) train 60 < 100: FAIL.
  - (b) both outcomes present: PASS.
  - (c) dev within-episode p = 1.0 (only 5 informative episodes): FAIL.
  - Result: STOP before the fit. No candidate, no stage C, no preservation scoring. No second collection, no relabel.
- **Collection authority** (funnel.js, 5,738 ticks, parent weights): genuine argmax 58.4 % (FAIL > 70 %), explored 8.1 %, hand 33.1 %. Survival pre-empted 90 of 122 pre-empted Gather attempts.
- **Locks and services:** write.lock released 08:05:52Z (`write.lock.gather-own-consequence-released-20261130T080552Z`); sandbox :3016 (PID 17784) stopped. The eat-feasibility trial (session local_06c2f9b0, branch claude/eat-feasibility, own ports 25568/3017) took write.lock at 08:06:51Z.
- **Live** :25565/:3010/agent still DOWN since 06:02Z; nothing live touched.
- **Report:** `C:/Users/hrisch/Documents/mindbot-gather-own-consequence-result-20261129.md`.
- **Next decision** (user): ONE new pre-registered, larger Gather collection on the C1 body (only if the C1 trial is safe), or stop the Gather line.

## 2026-11-30 15:52Z: CURRENT SCOPE: learning-loop rethink (supersedes the Gather own-consequence and eat-feasibility scopes as the current scope; both stay as history)
- **Owner:** session "MindBot — learning-loop rethink 2026-11-30", worktree `.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92` (41b2e94 at start). Prior owner local_a6ec8259 is terminal.
- **Brief:** `C:/Users/hrisch/Documents/mindbot-learning-loop-rethink-meta-prompt-20261130.md`: stage-1 retrospective → ONE design → bounded sandbox evidence → at most ONE candidate fit → fresh parent-vs-candidate play. No live change, deployment or hold lift.
- **Verified at 15:50Z (read-only):**
  - no java, node or MindBot python processes;
  - ports 25565 / 25569 / 3010 / 3015–3017 not listening (live is still DOWN; not restarted);
  - no active `logs/layers/write/write.lock` (only released ones);
  - no sandbox run.lock;
  - GPU idle (824 MiB used).
  - The dirty files are other sessions' and are left alone.
- **Durable paths:**
  - `analysis/plan-v1/loop-rethink/{RETROSPECTIVE,DESIGN,PROTOCOL,STATUS}.md`;
  - result: `C:/Users/hrisch/Documents/mindbot-learning-loop-rethink-result-20261130.md`.
- **16:52Z update (same scope).**
  - A1 "owned, identified options" is built on `claude/loop-rethink` @ 6da9d14 (sandbox flags OPTION_HOLD=gather, DIG_NAMES=on). Fixtures RED → GREEN; flags off = 70bfe84 on 400/400.
  - Sanity probes 1–3 FAILED, each on a plumbing defect, each fixed:
    - the hold checked "offered" instead of "executable";
    - body-relative dig directions drift as digging turns the head;
    - the tracker resolved the first-tick cell late.
  - Probe 4 PASSED: pre-empted 3/18, projected train rows 264.
  - PROTOCOL frozen 16:51:45Z. The pipeline (pid 36396) has been running collect since 16:51:52Z; write.lock = loop-rethink.
  - See `analysis/plan-v1/loop-rethink/STATUS.md`.

## 2026-12-01 01:05Z: learning-loop rethink TERMINAL: NOT LEARNED (A1 loop worked end to end; credit design failed)
- **Collection:** 120 episodes, 0 errors; train 230 / dev 94 rows (goc had 60 / 33); pre-empted 0.16 (goc 0.52).
- **Signal VALID:** dev soft 0.65 vs hard 0.07, cluster CI [0.39, 0.74].
- **ONE fit:** gather-lr1.pt 255d99b1 (18.6 min).
- **Fresh** (48 paired starts): owned acquisitions per episode P 1.625 vs C 1.292 (−0.33 [−0.79, 0.13], p = 0.19) → NOT LEARNED. All acquisitions are worse (−0.79 [−1.25, −0.31]).
- **Mechanism:** a constant baseline (b = 0.62, pushed up by 76/76 pickups) gave every dig a negative advantage, so the candidate learned "dig less", not "dig the right block".
- **Preservation:** RETAINED (restraint +0.088, gathering +0.005, water 0.905 vs 0.757). Applied by the rule after a disclosed bucket-key bug.
- **Authority:** P 0.628 / C 0.554: FAIL > 70 %.
- **Disclosed:**
  - the fresh scorer regex bug (zero-data verdict kept; one-line fix before any outcome was read);
  - the preserve key bug;
  - sanity probes 1–3 drove 3 plumbing fixes before the freeze.
- **Locks:** write.lock released 01:03:01Z. Nothing running. Live is still down, untouched.
- **Result:** `C:/Users/hrisch/Documents/mindbot-learning-loop-rethink-result-20261130.md`.
- **Next decision (user):** ONE new pre-registered fit on the same A1 train rows with an option-aware baseline, on new fresh seeds; or redirect to Survival's arbitration choice.

## 2026-12-01 01:23Z: learning-loop rethink RELINQUISHED (user redirect to cumulative Survival; new brief `C:/Users/hrisch/Documents/mindbot-survival-cumulative-mission-20261130.md`)
- **Scope:** the Gather loop-rethink scope is TERMINAL and history only. No Gather refit or any other experiment will be launched from it. The new Survival owner is a new session.
- **Final ownership snapshot (verified 01:22Z):**
  - no active `logs/layers/write/write.lock` (released 01:03:01Z as `write.lock.loop-rethink-released-2026-12-01T010301793Z`);
  - no `sandbox/lr` pipeline lock, service.pid or children;
  - no java/node MindBot processes;
  - ports 3010 / 3018 / 25565 / 25569 / 25579 not listening.
  - Live is untouched and still DOWN.
- **Branches and checkpoints:**
  - docs/runner: `claude/recursing-colden-0f7e92` @ this commit (after 00094e9). It holds analysis/plan-v1/loop-rethink, the candidate gather-lr1.pt (255d99b1, sandbox-only, never served live), rows, verdicts and preservation outputs.
  - agent code: `claude/loop-rethink` @ 6da9d14 (worktree `.claude/worktrees/loop-rethink`, clean; flags OPTION_HOLD / DIG_NAMES default off).
  - Neither is merged or pushed.
- **Sandbox data:** `sandbox/lr/` (collect, fresh, sanity probes, superseded agent/code copies kept with commit suffixes).
- **Dirty / untracked:** only the pre-existing other-session files (`agent/src/cortex/__pycache__/`, `analysis/plan-v1/v112/adapters-c2/`, `analysis/plan-v1/v115/measure-audit.json`), left untouched.

## 2026-12-01 01:45Z: Survival-first cumulative phase STARTED (new owner "MindBot — cumulative Survival")
- **Takeover verified (~01:15Z):**
  - no MindBot/java/service process (only the unrelated Hermes python);
  - GPU idle;
  - no active write.lock;
  - no matching scheduled task.
- **Live pointers:** Survival a0 7726510…, Gather v5 e04be66a… + a0, Make a0. Untouched.
- **S1 lineage by bytes:** S1 3706c477, S2 424e332d, S3 cbf46005, C1 3150ffff, C2 891502b6; service copy 4eca88fc.
- **Retrospective and design:** `analysis/plan-v1/survival-cumulative/RETROSPECTIVE.md` and `DESIGN.md`. The chosen second skill is hazard-aware evasion in fire fields, with an immediate, act-attributable cost and S1's unchanged menu, body and read-out. The text is a strict superset (hazard-free text byte-identical; 960/960 logged SP5 situations).
- **Sandbox `sandbox/sc`:**
  - a byte copy of the SP5 world and service;
  - layouts FA/FB (train), FC (dev), FT/FU (new-skill test), QE/QF (retention test).
- **Dev probe with ordinary fire:** flags truthful (contact 60 % vs 2.7 %) but weak (0.6 HP per flagged move). Switched to soul fire (2 HP per contact) before any model data; v0 world and probe archived as `*-fire-v0`.
- **Fixtures:**
  - env 6/6;
  - Python port 400/400;
  - pipeline/scorer/gate 13/13;
  - C3 and S4 builders preflighted on dev data. The preflight fixed an over-strict support rule; it is now S2's unchanged rule.

## 2026-12-01 05:06Z: Survival-cumulative TERMINAL: FAIL (new skill NOT LEARNED; retention INCONCLUSIVE)
- **Run:** protocol frozen 01:54:20Z (e669da3), then:
  - collection: 160 eps, 0 errors, sha 03a0ecd6;
  - C3 2006f1a5, which learned the fire cost (dev predicted 4.68 vs 2.99);
  - signal gate VALID on randomised moves only (+0.89 [0.17, 1.62]);
  - ONE fit, S4 d7d3be47 (16.5 GPU-min, validity PASS);
  - 384 held-out episodes, 0 errors, provenance clean.
- **Scored once at 05:05:15Z:**
  - new skill: S4 − S1 = −0.39 [−2.04, 1.27], p = .32 → NOT LEARNED; moves into fire 300 vs 303;
  - retention: +0.73, bounds [−0.33, 1.79] vs δ 1.5 → INCONCLUSIVE; still share worse; S4's repertoire narrowed toward +z.
- **Diagnosis:** the targets requested only a ~0.03 shift (target p(fire acts) 0.368 vs S1 0.392; target argmax into fire 29.5 %).
- **Not run:** full creature (c), per protocol. > 70 % authority not measured.
- **State:** no locks, no processes; live untouched and still down.
- **Next (user):** a C3-direct dev diagnostic (no fit), or end the line with S1 as the Survival result.

## 2026-12-01 survival-cumulative owner RELINQUISHED (user requested a new overnight Survival session)
- **Handoff record:** `analysis/plan-v1/survival-cumulative/OWNER-HANDOFF-20261201.md`.
- **Verified state:** no processes, ports, write.lock or run_sc.lock; live untouched and still down.
- **Frozen verdict:** FAIL, kept as is (`sandbox/sc/verdict-sc.json`, sha d9c70e41…).
- **Checkpoints:** S4 d7d3be47 and C3 2006f1a5 are in `sandbox/sc`.
- **Not started here:** the C3 diagnostic. It belongs to the new owner under `C:/Users/hrisch/Documents/mindbot-overnight-survival-critic-execution-20261201.md`.

