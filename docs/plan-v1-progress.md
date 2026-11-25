# Plan v1 progress log
Owner: the Plan v1 session (branch `claude/recursing-colden-0f7e92`, merged into `mindbot-phase2` at checkpoints; never pushed).
Plan: `docs/plan-v1.md` (current version v1.3). Every heading time comes from `date -u`.
Engineering repairs, weight learning and gameplay results are reported separately.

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
