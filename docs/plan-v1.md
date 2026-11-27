# MindBot Plan v1: one open base, three learned layers, a nightly dream
Status: **FROZEN; current version v1.9** (v1 approved by the user 2026-11-25; v1.1-v1.3 adopted 2026-11-25 05:50 UTC by the user's instruction, trigger T4). See section 10. It is changed only as section 9 allows, and every change is logged in section 10.
Written 2026-11-25 ~04:45 UTC. It supersedes `docs/mission-plan-deadline-2026-11-29.md` and its Sunday deadline: the user removed the time constraint for a new angle. There is **no wall-clock deadline**. Each stage has its own budget.
Evidence base: `docs/retrospective-2026-11-25.md`.

## 0. Goal and what "success" means
**Mission (the user's words):** three open models stacked by job (Survival, Exploration/Gather, Creation/Make) make the creature's decisions by day. Every moment and its outcome is logged. Each night it turns those experiences into lessons written into its own weights. So it gets better from nothing but its own life, with no hand-written rules.

**Success is four measurable claims, in order:**
- **S1, it decides:** the three models make ≥ 70 % of live decisions. The rest is the declared body floor (emergency flee, world-border return) plus fallbacks, each reported.
- **S2, it learns:** each night each layer's weights change from that day's own outcomes, and a promoted version beats the unedited model on held-out later days (its own labels).
- **S3, it keeps what it learned:** a new version is not worse than its parent on earlier days (retention).
- **S4, it plays better:** in fresh sandbox worlds, a later version beats an earlier one (and the unedited model) on deaths per in-game day, with items gathered not worse.

S4 is the research claim and is **not guaranteed**. S1-S3 are engineering plus gates.

## 1. Baseline to beat (measured)

| Period | Who decided | Deaths per in-game day | Items gained per in-game day |
|---|---|---|---|
| 11-23 (hand rules + Claude plans) | models 1.6 % | 0.86 | about 26 |
| 11-24 (hand rules + Claude plans) | models 1.7 % | 0.50 | about 18 |
| 11-25 00:54-02:35Z (models on; 3B Survival v29) | models 56 % | 3.4 | about 50 (includes re-picking dropped items) |

- N1 (in progress) adds a fresh-world night baseline per arm.
- The live baseline for this plan is measured over the 24 h before Stage 1, with `analysis/whole-agent/scoreboard.py`.

## 2. Architecture (what stays, what goes)
- **One base model: Qwen3-1.7B (Apache-2.0, open), 4-bit, served once.** Each layer has its own LoRA adapter, switched per request:
  - `survival` starts from **S-a1**;
  - `gather` starts as in Stage 0.6;
  - `make` starts empty (the unedited base).
- **Why 1.7B:**
  - (a) It is open. The 3B used for Survival is not (licence "qwen-research").
  - (b) It is the only base on which weight changes have shown learning, offline and in play (G-a3, S-a1, W3 +8.2).
  - (c) One base instead of three (4B + 3B + 1.7B) frees the GPU, so the nightly training can run beside the service. That removes the 40-56 min pauses that hand the body back to hand rules (to be verified in Stage 0.3).
  - (d) Answers stay fast (about 0.4-0.6 s per question).
- **Why not smaller (0.6B) yet:** there is no evidence it can read the situations. Size is not the root cause of the failures in the retrospective: arbitration, label validity, the learner's strength and motor defects are. A 0.6B base is tried only if Stage 0.3 shows the 1.7B cannot train beside the service (section 9 trigger T3).
- **Why not bigger:** a bigger base made every write pause the creature. The 3B closed-form route gave no cumulative gain (R15b vs r8replay, v32/v33 refused). The 4B Make never learned anything.
- **The body (kept, declared, not "decisions"):** motor primitives; the menus of what the body can do now (Survival acts, Gather acts, Make = the game's recipe book); reachable-prey filtering; the emergency floor (flee, world-border return). The floor's and fallbacks' shares are reported every day. No new behaviour rules are added in v1.
- **Retired from the live path (kept on disk, never deleted):**
  - closed-form patch writing (Survival v1-v33, Gather v1-v6 stay as artifacts and baselines);
  - Qwen2.5-3B and Qwen3-4B as live bases;
  - the stage-4 shadow classifiers; Claude anywhere (already off: OWN_LIFE, plans off).
- **Arbitration:** the fixed order is kept: floor > Survival > Make > Gather > wander. A layer yields by answering "nothing". Learning to yield is part of each layer's lesson, and it is measured.
- **Memory:** recall of own Experiences and Gists only (OWN_LIFE), unchanged.

## 3. The nightly dream (how the weights learn)
- **Once per real night** (and at most once per 24 h), for each layer with enough new rows:
  1. **Label the day's own tries** (no answer key):
     - Survival and Make: `experience.js` (how life went after each try: deaths, health, food, closing in at night; like moments compared). Make only counts tries since its recipe menu (11-25 01:55:28Z).
     - Gather: `gatherLabels.js` (gathered, or gathered-then-hurt within 2 min; validated by day).
  2. **Train** with `adapter_learn.py`, cumulative:
     - parent = the layer's current adapter;
     - data = rows since the parent's training cut, plus a 50 % replay sample of older rows;
     - held out = the newest day(s), never trained on.
  3. **Gate:**
     - A1: held-out balanced accuracy ≥ parent − 0.01 and ≥ unedited + 0.05.
     - A2: retention on the parent's days ≥ parent − 0.02.
     - A3: the plain-text drift guard (KL ≤ 0.03).
     - Gather: the water gate, "nothing" at the 11-23 water edge ≥ live − 0.05.
     - Survival: "nothing" picked on ≥ 25 % of held rows labelled "nothing" (S-a1's defect).
  4. **Promote if every gate holds:** point the view's `*-current.json` at the new adapter and reload. Otherwise keep the parent. Every version and report is kept (rollback = repoint).
- **Two label fixes, decided now because the evidence demands them, applied in Stage 0.5:**
  - (a) Daytime time spent stuck (x/z range < 2 over 5 min, alive, by day) counts against a try, as hunger does. Traps cost hours and were invisible to the value.
  - (b) "nothing" episodes where another layer acted and it went fine are kept in full (not 1 in 5). A layer can only learn to yield if yielding is labelled.

## 4. Stages, tests and budgets

### Stage 0: build and verify (no live change; budget: up to 3 working sessions)
- **0.1** Retrospective and this plan. *(done; pending review)*
- **0.2** Finish N1 and record its verdict. *(running in session whole-agent-204f60; ends about 07:30Z)*
- **0.3 One-base service mode:** load only Qwen3-1.7B with views survival / gather / make adapters. Measure GPU memory and answer latency with all three layers asking. Measure whether `adapter_learn.py` can train beside it.
  - Pass: it trains beside the service without OOM, and latency ≤ 1 s per question.
  - Fail: nightly training runs with the service paused once per night (accepted), or trigger T3.
- **0.4 Nightly adapter runner:** replaces the closed-form write in `nightlyWrite.js` for all three layers (sections 3.1-3.4), with logs, per-layer reports and promotion via `*-current.json`. Simulator tests.
- **0.5 Label fixes (3a, 3b)** in `experience.js`. Rerun the labeller dry on all days and report the label counts before and after.
- **0.6 Gather's starting point, by test:**
  - If the service can stack an adapter on the closed-form v5 patch, Gather = v5 + empty adapter (v5 is water-safe and live since 11-19).
  - Otherwise Gather = G-a3 only if G-a3 passes the water gate after one water-gated retrain.
  - Otherwise Gather = the unedited base, with v5 kept as the reference.
- **0.7 Dry run:** one full nightly dream on current rows for all three layers. Nothing promoted, reports only.
- **Stage 0 passes when:** the simulator passes (except the known pre-existing "skill feeds back" FAIL), 0.3 is decided, and the 0.7 dry run produces gated reports for all three layers within ≤ 45 min of GPU.

### Stage 1: live switch (needs the user's explicit yes; budget: 24 h of live play)
- **Survival starts from S-a1,** unless N1 shows L worse than U with a CI excluding 0. Then Survival starts from the unedited base, and S-a1 is kept as a reference.
- **Gather starts per 0.6. Make starts as an empty adapter.** OWN_LIFE, plans off, reach-border and the recipe menu stay as they are.
- **Health gate after 24 h:**
  - no crash loop;
  - models ≥ 60 % of decisions;
  - deaths per in-game day ≤ 1.5 × the Stage-1 baseline from section 1 (3B acting: 3.4 → ≤ 5.1).
- **Fail → roll back to the pre-Stage-1 settings** (recorded before the switch). Diagnose, and allow at most one logged fix (section 9).

### Stage 2: learning (budget: 5 nightly dreams)
- **Reported every morning:** authority share per layer, deaths per in-game day, items per in-game day, stuck minutes, and each layer's gate results and promotions.
- **S2 shown for a layer** when ≥ 2 versions were promoted and each beat the unedited model on held-out days (A1).
- **S3 shown** when each promotion kept A2.
- **Make only counts** once it has ≥ 30 tries in a night's rows. Until then it is reported as "deciding, not yet learning".
- **If no layer promotes in 5 nights → branch B2:** check label validity for that layer (does its label predict better outcomes on later days, as done for Gather). Invalid labels → a plan change (section 9 T1) to fix the value function, with evidence.

### Stage 3: does it play better? (budget: about 6 h of sandbox per run)
- **Design:** the N1 tool, generalised. 3 new-seed worlds; arms = the first live version (Stage-1 day 1 adapters) vs the latest promoted versions, plus the unedited base. 3 episodes per arm per world. 20 min each, starting in the morning (a full day and night). Same vault copy, same code, attribution logged.
- **Primary:** deaths per in-game day. **Secondary:** items gathered per in-game day, model share.
- **Pass (S4):** latest − first < 0 with a 95 % CI excluding 0, and items not worse beyond their CI.
- **Pass →** keep going and repeat Stage 3 after every 5 more dreams.
- **Fail →** branch B3: check label validity per layer (as B2). Two Stage-3 fails in a row with valid labels → stop and reassess with the user (no more automatic iterations).

## 5. Where the existing checkpoints go
- **S-a1:** Survival's starting adapter (or its reference, per N1).
- **G-a3:** Gather candidate; enters only via the water gate (0.6).
- **Gather v5:** water-safe reference and possible base for Gather's adapter.
- **Survival closed-form v1-v33 and r8replay:** references only (rollback/comparison), not live.
- **X1/X3 selectors and frozen specialists:** kept; specialist combination is out of scope in v1 (section 8).

## 6. What is measured, where
- **Daily:** `analysis/whole-agent/scoreboard.py`, appended to `analysis/whole-agent/scoreboard.jsonl`.
- **Nightly:** per-layer reports under `logs/layers/write/` and `logs/layers/patches/`.
- **Stage 3:** reports in `sandbox/report-*.md`.
- **One progress log:** `docs/whole-agent-mission-progress.md` (or its successor named in the change log).

## 7. Safety and operations (unchanged rules)
- Never push.
- Preserve raw logs, worlds, checkpoints and the vault.
- One GPU owner at a time: the live service. Sandbox runs take the writer lock.
- No live model change without its gate.
- Logged rescues only for confirmed traps, disclosed, never counted as learning.
- The stall watcher runs whenever work waits on live data.
- Negative results are reported plainly.

## 8. Explicitly out of scope in v1
- Specialist selectors and distillation: revisit only as a plan change once Gather has ≥ 200 harm training rows.
- Sleep-lite.
- Claude anywhere in the loop.
- New hand-written behaviour rules.
- Changing the arbitration order.
- A 0.6B base (only via T3).
- More sandbox comparisons beyond Stage 3.

## 9. How this plan may change (only these triggers)
- **T1:** a pre-declared branch fires (B2, B3, Stage-1 rollback).
- **T2:** a safety or stability incident (a crash loop, a trap the watcher confirms twice in 24 h, data at risk).
- **T3:** evidence that a component cannot work as planned (e.g. the GPU cannot hold the base and train).
- **T4:** the user explicitly instructs a change.

Every change becomes v1.1, v1.2, …, with an entry in section 10: date, trigger, evidence, the change, and who approved it. Anything else waits.

## 10. Change log
- v1 (proposed 2026-11-25): initial version.
- v1 FROZEN (2026-11-25 ~05:30 UTC): approved by the user ("you may proceed"), with three questions to answer first (vault clean-up, code clean-up, death-triggered reflection). Answers: `C:/Users/hrisch/Documents/mindbot-cleanup-and-death-reflection-response.md`. Progress log: `docs/plan-v1-progress.md` (successor of `docs/whole-agent-mission-progress.md`, which stays with session whole-agent-204f60 and its N1 record).
- **v1.1-v1.3 ADOPTED 2026-11-25 05:50 UTC.** Trigger T4: the user said "ok tell it to get started" after reading the assessment that recommended exactly these three. Evidence: the response file above (death notes carry no cause; deaths are a small share of rows; 512 MB stale cache, 96 % stale). Not adopted: model-written death reflection, per-death retraining, deleting downloaded models, cosmetic vault moves.
  - v1.1 Stage 0.5 adds a factual death record: at each death, write into the death note the last 2 min of its own trace (health, food, light, nearest hostiles, last actions and which layer chose them, covered or not, the server's death message if it can be captured). No model writes it. It changes recalled context, not weights.
  - v1.2 Section 3.2: every training row from the 2 min before a death is always kept in the night's training sample (never subsampled), and the count is reported. Gates unchanged.
  - v1.3 Stage 0.8 housekeeping: a keep/retire manifest; the stale embedding cache pruned (with a backup) at the Stage 1 restart; retired code moved to `attic/` in one revertible commit only after the Stage 1 health gate passes. Nothing deleted.
- **v1.4 (2026-11-25 06:01 UTC), trigger T2 (a trap the watcher confirmed twice in 24 h: 11-24 23:03 and 11-25 05:50).** Evidence: after the 05:05:36Z death the creature respawned at (-198.5, -61, 600.5) in a sealed cave pocket (RCON: air at y -60, solid rock at y 0, 40 and 60 in that column; no bed spawn) and sat there 49 min with an empty inventory until the third logged rescue. Cause: vanilla respawn picks a random spot within spawnRadius 10 of the world spawn (-192, 100, 608) and can place it underground. Change (world setting, not a behaviour rule): world spawn moved to the checked open-sky surface block (-192, 72, 608) and spawnRadius 0. Script and log: `logs/plan-v1-spawnfix-2026-11-25.js/.log`. Rollback: `setworldspawn -192 100 608`, `gamerule spawnRadius 10`. Approved under the user's delegation of routine decisions while away (11-25 05:48Z); reported at the first checkpoint.
- **v1.5 (2026-11-25 19:44 UTC), trigger T1 (label validity, Stage 0.5 class) and T4 (the user's instruction, relayed in `C:/Users/hrisch/Documents/mindbot-unblock-learning-authorization.md`: "fix Make's training attribution now").** Evidence: `experience.js` `episodes()` keyed an acted try by `keyOf(action)`; the tick log keeps Make's pick but not the act's item, so a Make act gave "place ahead" / "craft " and never a menu key ("place table", "craft oak_button"); all Make-acted ticks were dropped (17:40Z: 69 acted ticks, 0 kept; every Make try was "nothing"). Change (labeller only; no live behaviour, arbitration, threshold or gate change): `executedKey()` uses the pick `actFor()` executed (first choice, or the question's second when explored) when Make's model acted, only if the act type matches (craft/place), the question is present and <= 60 s old; failed acts stay tries. Survival and hand-written Make acts keep `keyOf` (rows identical except the live-edge row). Tests: `agent/src/learn/experience.test.js` 14/14 pass. Dry relabel before -> after (`analysis/plan-v1/v15/`): Make tries 74 -> 105, Make-own tries 0 -> 25, rows 0 -> 6 (all "better: nothing"). Simulator = baseline. Rollback: revert the commit.
- **v1.6 (candidate, logged 2026-11-25 20:03 UTC; NOT adopted for live).** Trigger T2 (dig-down trap 18:45-19:33Z, the second confirmed trap in 24 h) + the user's instruction (`C:/Users/hrisch/Documents/mindbot-unblock-learning-authorization.md`). Scope: a `stepUp` motor primitive offered on Survival's menu when physically possible (flag `ACT_STEP_UP`, default off); branch `claude/plan-v1-6-stepup-candidate`. Budget: the declared sandbox runs plus one rerun with the case order changed. Pass = every height and hazard case passes; then integrate only at a declared post-baseline switch with the changed menu recorded and a fresh comparison baseline. Fail = not deployed. Rollback: flag off.
- **v1.7 (2026-11-25 20:03 UTC), trigger T1 (label validity) + T4 (the user's instruction, `C:/Users/hrisch/Documents/mindbot-creation-signal-and-gather-perception-authorization.md`): Make's Creation outcome.** Evidence (progress log 19:44Z): Make's 105 tries all had negative survival value (median -9.9; 62 of 105 windows held a death), so its labels could only teach "nothing". Scope: Make's labels use a Creation outcome per executed act, from observed effects only (the act's own result text and the inventory trace), with a death within 2 min as the safety cost; hunger and later unrelated survival are not charged to Make. Classes: failed act; crafted (result "made a X" and X count rose); crafted-and-used (X later consumed or set down within 10 min, not by a death); placed; lost (death before any use: censored); unknown (log ends). Value (human-designed, disclosed): failed -1, crafted/placed 0, used +1, death within 2 min -1; censored and unknown tries are not labelled. Repeat guard: a third craft of the same item within 10 min without a use counts 0. No recipe preference list, no teacher. Thresholds (30 train + 30 held-out rows) unchanged. Budget: one signal revision + one CPU dry-relabel audit. Pass/fail branch: trainable (>= 30 + 30 across chronological days) -> the dream may train Make under the same gates; not trainable -> report the exact blocker. Rollback: `--make-signal survival` (the v1.5 behaviour). Deployment: labeller only (no live behaviour).
- **v1.8 (2026-11-25 20:03 UTC), trigger T1 + T4 (same instruction): Gather observation schema v2.** Evidence (progress log 19:50Z): 0 of the 189 water-edge questions mention water; the body perceives water and lava (`loop.js scanBlocks`, 8 blocks) but `situationWords` never says so; the tick log does not record nearby blocks or `aff.canDig`. Scope: with `OBS_SCHEMA=v2` (default v1 = unchanged), Gather's situation adds factual lines: nearest water/lava with distance and height relative to the feet, whether the body is in water, and for each offered dig side whether that block touches water or lava; the tick log adds `aff.canDig` and the water facts. Statements of fact only, no advice; menu, arbitration and the water gate unchanged. Schema versioned in each question (`obs: "v2"`); old questions are never given new observations; v5 and older replay rows stay schema v1. The 189-question set is development/regression evidence only; a fresh hazard test is reserved from post-switch v2 data. Deployment: only at a declared post-Stage-1 transition with a fresh recorded baseline and identical schema for every compared arm. Budget: one implementation + offline tests now; one bounded training attempt when the timing/data gates allow. Rollback: `OBS_SCHEMA=v1`.
- **v1.9 (2026-11-25 20:45 UTC), trigger T2 (three confirmed traps in < 15 h, two dug by the live Survival model: 18:45-19:33Z, 19:41-20:33Z) + T4 (the user's instruction, `C:/Users/hrisch/Documents/mindbot-recurring-traps-and-transition-authorization.md`).** (a) v1.6 budget extension: one root-cause investigation of the first-jump-after-spawn/teleport failure (instrumented position, velocity, on-ground, physics ticks and controls, against a plain manual jump), at most one minimal fix, then at most three complete verification runs (fresh spawn/teleport and ordinary operation; dirt and stone; empty inventory; head room; unbreakable; liquid; border). Pass = every case passes (rule unchanged). Fail -> stop, report the blocker, not deployed. A passing stepUp is a model-chosen act only (no trap detection, no automatic escape). (b) Transition: the Stage 1 baseline keeps running to its declared end (2026-11-26 08:17Z) unless an early T2 termination is declared (then reported INCOMPLETE and intervention-affected; no gate waived; no promotion on it). At the post-baseline transition: deploy v1.8 (observation schema v2 + prospective logging) and stepUp only if it passed; record the exact time, schema/body/weight versions and a fresh measured baseline; every later comparison uses the same body and observations in every arm. Interpretation adds movement, resources and food beside deaths; all-data results stay primary; trap/rescue intervals disclosed as a secondary sensitivity; pass criteria unchanged.
- **v1.10 (2026-11-26 13:18 UTC), trigger T3 (a component cannot work as planned): the nightly adapter dream never started.** Evidence: no dream since the Stage 1 switch (`logs/layers/dream/` has no runner log; `last-dream.json` still holds the 11-25 seed; no `[sleep]` line in the agent log after 2026-11-25 06:52Z). The spawn sat at the END of the old nightly sleep (`index.js` nightly(), after consolidation, forgetting and the linear-layer review). At every in-game dawn (:13:03/:33:03/:53:04) the ticks stop, about 55 s later the server drops the bot (`write ECONNABORTED`) and the launcher starts a new process (each `--- agent start ---` is a new process), so that end was never reached; the 20-min "reconnect" seen since Stage 1 is this dawn stall. Change (trigger only): the spawn moves into `startAdapterDream()`, called by a new `createDreamer({ onDayBreak })` hook at the dawn edge, before the busy check and before the old sleep; same conditions (NIGHTLY_DREAM=on, local hour < 7, >= 20 h since the last stamp), same runner, args and gates. The dawn stall itself is NOT changed (baseline behaviour; separate decision). Tests: hook unit test (fires on each dawn even while a sleep is stuck busy), simulator = baseline. The first real dream, missed in the 11-26 window, is started once by hand with the identical command and stamp, disclosed. Approved under the user's delegation for staged changes after a passed gate (no new architecture, gate or threshold change). Rollback: revert the commit.
- **v1.11 (2026-11-26 15:15 UTC), trigger T2 (safety: dig-down traps confirmed by the watcher, five since the switch; logged rescues 13:13Z and 15:13Z on 11-26): Survival a3 rolled back to a0.** Evidence: a3 was promoted by the first real dream at 13:51Z after passing every gate. Since then Survival chose dig on 76.4 % of its acting ticks with no sky above (1,815 ticks), against 12.3 % under a0 in the same situation (22,752 ticks, 11-25 08:17Z to 11-26 13:51Z); the body dug from y 53 to y -1 (14:05-15:13Z, rescued). Change: `survivala-current.json` points back to survival-a0-empty.pt and the service reloaded the view (health: survivala a0). Nothing deleted: survival-a3.pt stays in patches/, and its pointer is kept in `dream/2026-11-26T1318/survivala-current.a3-before-rollback.json`. Gates, thresholds and labels unchanged. Open (the user's decision): the v1 gates do not test dig-down behaviour, and dig below is the largest Survival training class, so the next dream (due about 09:20-12:00Z on 11-27) can promote a similar adapter. Rollback of this change: restore the a3 pointer and POST /reload.
- **v1.12 (2026-11-26 15:47 UTC), trigger T4 (the user's instruction, `C:/Users/hrisch/Documents/mindbot-survival-label-repair-and-merge-consideration.md`: "continue with this plan but also consider the merging") + T1 (label validity): Survival containment and positive-outcome labels.** Evidence: Survival a3 failed live (v1.11). 5,974 of its 6,095 "dig below" labels were counterfactual "better" rows in which the alternative was only less bad (e.g. dig below -9.9 vs nothing -11.2). Changes:
  - **(a) Containment:** `DREAM_LAYERS=gather,make` in agent/.env, read by the dawn trigger's `--layers`. Gather and Make stay eligible under their gates; a0 keeps serving; a3 is kept.
  - **(b) Label definition:** in `experience.js label()`, an alternative act becomes the training target only if (i) its shrunk estimate in like moments beats the body's own act by MARGIN (unchanged) AND (ii) the observed mean of what followed it in like moments is **> 0**. Otherwise the body's own act is labelled if it went fine (v >= 0, unchanged), else no row. Make's Creation rows (v1.7) are not affected. `--better-rule margin` restores the old rule.
  - **(c) Test:** one CPU relabel audit, then one training dry run of the corrected candidate on the identical a3 split, with no promotion. It is scored with a0 and a3 on probes and a decision rule frozen before scoring (`analysis/plan-v1/v112/PROBE-RULE.md`). Stop = Survival stays paused if any existing gate fails, the candidate's underground dig rate > a0's, or dig is its most frequent underground pick. A pass is offline readiness only: a matched sandbox confirmation is needed before any live promotion (not yet authorized).
  - No gate, threshold, arbitration, menu or architecture change. Rollback: remove the DREAM_LAYERS line; `--better-rule margin`.
- **v1.13 (2026-11-26 16:25 UTC), trigger T4 (the user's instruction, `C:/Users/hrisch/Documents/mindbot-all-role-bounded-continuation-authorization.md`: "give claude the green light to proceed on all of this") + T1/T2: bounded all-role continuation.** Rules frozen before scoring in `analysis/plan-v1/v112/PROBE-RULE-v113.md`.
  - **(A) stepUp second repair:** never start a dig while airborne; jump only after the server confirms the block is gone; then the existing landed-height check. At most 3 complete sandbox verification runs, with the case list and pass rule unchanged. Pass = integrate only as a model-chosen act at a versioned transition with a new baseline. Fail = not deployed.
  - **(B) One Survival sampler ablation c2:** `adapter_learn.py --sample proportional` (new flag; the default "balanced" is unchanged for every layer and the dream), otherwise identical to c1. Survival stays paused; no promotion.
  - **(C) Gather evaluation amendment:** the bounded Gather attempt's water check uses a fresh frozen schema-v2 liquid-fact set, split by time into development and untouched confirmation, with the same relative threshold (>= live v5 - 0.05). The old 189-question results are preserved as recorded.
  - **(D) Make:** a CPU-only opportunity / authority / label audit.
  - **(E)** Two fixed a0 -> a3 update scalings (0.25, 0.5), diagnostic only, never deployed.
  - No arbitration, gate threshold or architecture change. Rollback: flags off; pointers unchanged.
- **v1.14 (2026-11-26 18:09 UTC), trigger T4 (the user's instruction, `C:/Users/hrisch/Documents/mindbot-continuity-outcomes-and-make-authorization.md`: "MAKE SURE EVEYTHING IS DONE WITH THE GOAL OF THE MISSION IN MIND") + T3 (a component cannot work as planned): continuity, outcome validity, Make feasibility.**
  - **(1) Dawn stall (engineering, not learning).** Diagnosis on a copy of the live state: at each in-game dawn the old sleep fitted the linear layers on the main thread (forage 42.7 s, wander 26.1 s over 334k ticks; vault consolidate 0.05 s, forget 0.7 s, readTicks 2.5 s). That is past the server's 30 s keep-alive, so the bot was kicked and a new process started. Repair: the same `fitLayer` runs in a worker thread (`tools/fitWorker.js`; the worker re-reads the same tick files and keeps exactly the caller's ticks), and nightly awaits it. Results, labels, gates and weights unchanged. Rollback: `FIT_OFF_LOOP=off` or revert. Pass = focused tests + simulator baseline + one live dawn with continuous telemetry and no new process caused by it.
  - **(2) Outcome validity before more Survival training.** One CPU audit of a supplementary ~60-min outcome window next to the existing short window; values, censoring, interruptions and rescues defined and the validation split and pass rule frozen in `analysis/plan-v1/v114/` before any scoring. Only if it passes: ONE Survival dry run, no promotion, existing gates and matched probes. Survival stays on a0 with its dreams paused.
  - **(3) Make physical feasibility.** Placement options are offered only when the target cell is empty (replaceable) and has a solid support face; no recipe, timing, arbitration or material change. Tests first; then a logged transition with rollback and one day of observation.
  - No gate, threshold, arbitration or architecture change; no new escape/shelter/feeding policy.
- **v1.15 (2026-11-26 19:32 UTC), trigger T4 (the user delegated the decision: "I'm lettting you take the lead on this one ... with the goal of the mission in mind"; `C:/Users/hrisch/Documents/mindbot-outcome-validation-lead-authorization.md`) + T1 (label validity): outcome measurement audit and ONE prospective validation.**
  - The v1.14 FAILED verdict and files are unchanged; its validation is now development evidence.
  - Measurement finding: v1.14's 60-min value stitched up to 180 s gaps. Those gaps were real disconnects at every dawn, so without stitching the legacy windows are survivorship-biased (20,576 of 55,710 are cut by a gap).
  - ONE candidate: exposure-normalised rates per alive hour (death or rescue, sustained trap, stuck share). A recommendation must be no worse on any of these and 20 % better on death/rescue. There is no exchange rate between death and trapping, and no act list.
  - Frozen prospective test: `analysis/plan-v1/v115/OUTCOME-RULE-v115.md`. FREEZE 19:45Z; support 6 pairs and 30 lives; one score; checkpoint 11-28 20:00Z.
  - Only a PASS allows one no-promotion dry run under the original gates.
  - Survival a0 keeps serving; automatic Survival learning stays paused.
  - Also: step-up offer eligibility (`aff.canStepUp`) is now in the tick log (logging only). The agent was restarted deliberately at 19:29:13Z (a 23 s gap) so all fresh data has one version.
- **v1.16 (2026-11-26 21:25 UTC), trigger T4 (the user delegated a whole-system lead: `C:/Users/hrisch/Documents/mindbot-mission-first-whole-system-lead-20261126.md`): CPU-first opportunity/control audit, development data before the v1.15 FREEZE only.**
  - Report: `analysis/plan-v1/v116/AUDIT-v116.md` (role funnels, Make diagnosis, non-model mechanisms, ledger, collecting vs automatic).
  - Make starvation is opportunity first: no valid menu on 96-98.5 % of ticks (no wood carried; 0 % in the live config). Then fixed arbitration: Survival takes 69 % of Make's actable ticks, by design (replay agrees with the logged winner on 99.4 % of 64,427 ticks). Then readout: 33 % of Make's questions are exact ties that go to menu order.
  - Demonstrated observation defect: every model is told "Open sky above" when only the block two above the head is empty; 83 % of covered ticks were misdescribed. Repair on the isolated branch `claude/v116-sky-words` (748047c, `OBS_SKY=on`; default off = byte-identical words; tests fail-then-pass). NOT merged, NOT deployed.
  - Proposed next intervention (the lead decides): deploy OBS_SKY at a declared transition after v1.15 is scored, behind one frozen matched sandbox no-harm check (AUDIT section 7). Words only: no menu, arbitration, reward, gate or weight change.
  - Five-dream rule: 1 of 5 used. Make cannot reach 30 + 30 rows at its current rate and is reported as "never obtained trainable data", not extended.
  - Unchanged: v1.14 FAILED, v1.15 frozen test, a0 serving, Survival learning paused, Gather's bounded attempt at 150 (now 135).
- **v1.17 (2026-11-27 00:00 UTC), trigger T4 (the user delegated again: `C:/Users/hrisch/Documents/mindbot-sky-validation-and-bounded-execution-authorization-20261126.md`): bounded execution, a frozen sky-word check, a valid physical-sky diagnostic.**
  - **Coordinator:** `analysis/plan-v1/v117/coordinator.js`, run every 30 min by the Windows Scheduled Task "MindBot v117 Coordinator" until it expires at 2026-11-28 22:00Z.
    - It runs only the already-authorized stages: v1.15 count-only support every 2 h and the ONE score (at support or at the 11-28 20:00Z checkpoint); Gather hazard counts every 2 h and then ONE bounded attempt; the Make one-day report at 11-27 18:14Z; the sky check after v1.15 closes.
    - It never promotes, deploys, restarts the live agent, rescues or changes a threshold.
    - Rollback: `register-task.ps1 -Remove`.
  - **Gather attempt water check:** the v1.13 C amendment (fresh v2 CONFIRMATION set, >= live v5 - 0.05) was not wired: `adapter_learn.py --water` only reads the 11-23 set. Now `--water-cases`; absent = unchanged (the dawn dream does not pass it).
  - **Sky check:** `SKY-CHECK-v117.md`, frozen before any run. 4 new seeds × OBS_SKY off/on, ABBA, 2 MC days, no rescues, agent at 748047c in both arms. Guards: (deaths + stalls)/alive h on <= 1.2 × off; traps on <= off. INCONCLUSIVE rules predeclared. Only after v1.15 closes, and only if all 8 runs fit before expiry.
  - **Deployment on PASS** is authorized but NOT automated: it needs a live merge, an .env change and a restart, and a rollback monitor would outlive the coordinator.
  - **Diagnostic repair:** `PROBE-PHYS-v117.md` bins the v1.12 probe questions by the logged 24-block sky scan. 637 of the 748 physically covered questions had been shown "Open sky above". The v1.12 results are kept but are no longer called physical bins. If v1.15 passes, its dry run uses the new bins.
  - **Not changed:** v1.14 FAILED, v1.15 frozen test, a0 serving, Survival learning paused, the experience labeller's roof/sky grouping (documented, not repaired), tie readout, the "look for food" random walk, Survival's priority.
- **v1.18 (2026-11-27 01:00 UTC), trigger T4 (`C:/Users/hrisch/Documents/mindbot-evidence-first-continuation-and-go-no-go-20261126.md`): containment, evidence preflight, sky operating window, go/no-go rule.**
  - **Containment:** a runtime-read dream hold `logs/layers/dream/hold.json` = {gather}.
    - `adapterDream.js` checks it before training and again before promotion. The agent spawns that file afresh at each dawn, so no restart was needed.
    - Labelling (collection) and v5 inference continue. A corrupt file holds every layer.
  - **Gather preflight (`agent/src/learn/gatherPreflight.js`, `analysis/plan-v1/v118/GATHER-PREFLIGHT-v118.md`):** no Gather GPU time unless the held data has, with duplicates counted once:
    - >= 30 restraint AND >= 30 gathering rows, each from >= 3 encounters;
    - retention testable with a learned parent (with an empty parent it is "not tested");
    - a fresh, unconsumed hazard set.
    - The v1 gates still apply. The trainer's RESULT now states its coverage.
  - **Sky stage window:** launch <= 2 h after v1.15 closes, else BLOCKED; <= 10 h for the 8 runs; it continues past the 22:00Z expiry (sky only). Task end 11-29 08:30Z. The frozen science is unchanged.
  - **Mission checkpoint rule:** `analysis/plan-v1/v118/GO-NO-GO-v118.md`.
- **v1.19 (2026-11-27 02:20 UTC), trigger T4 (`C:/Users/hrisch/Documents/mindbot-adalora-feasibility-and-conditional-ablation-20261126.md`): ONE bounded AdaLoRA hypothesis (not an architecture restart, not an open queue).**
  - **Implemented (CPU, off the live path):** `agent/src/cortex/adalora.py` (SVD adapter, orthogonality term, importance EMA/uncertainty, cubic budget schedule, rank masking, params-matched budget, frozen-mask inference, restart state, export to the unchanged LoRA file format). `test_adalora.py` 23/23 on fixtures only.
  - **Not done:** trainer integration (`adapter_learn.py` unchanged); no GPU smoke run on the 4-bit stack.
  - **Matched offline comparison: BLOCKED** (`analysis/plan-v1/v119/adalora-eligibility.json`). First unmet prerequisites:
    - Survival: label validity (v1.15 unscored);
    - Gather: held restraint support (1 of 3 encounters), and retention structurally untestable with the empty parent;
    - Make: 13 of 60 rows.
  - No training, no GPU, no promotion; hold, v1.15, the Make report and the sky stage untouched.
  - Report: `analysis/plan-v1/v119/ADALORA-FEASIBILITY-v119.md`.
- **SP1 (2026-11-27 21:30 UTC), execution amendment (`C:/Users/hrisch/Documents/mindbot-single-survival-proof-execution-20261127.md`): the AUTHORITATIVE current scope is ONE narrow Survival proof of learning from own experience.**
  - **Supersedes:** for this bounded phase, the expectation of concurrent new-learning increments for all three roles, and consultation-only waits for the named isolated work. The earlier amendments stay as history, not competing authority.
  - **Frozen and running, unchanged:** live Survival a0, Gather v5+a0, Make a0; the Gather hold; the paused Survival promotion; one GPU owner; the frozen sky check; failed verdicts (v1.14, v1.15b) and the interrupted v1.15 archive.
    - No training on the failed v1.15b signal. No Gather/Make training, no Make arbitration experiment, no AdaLoRA, no live rescues or changes.
  - **Behaviour:** H, Survival's choice with a hostile within 6 blocks, judged by harm over the next 10 s. D (surface dig-down) and E (eat) were rejected at Stage A for non-discriminating outcome and for support.
  - **Protocol, frozen before any SP1 collection:** `analysis/plan-v1/sp1/PROTOCOL-SP1.md`. It is a NEW narrow experiment; the global gates are unchanged, and a PASS is never "general Survival improvement".
  - **Sandbox-only flag:** `SURVIVE_FLEE=off` removes only the hand-written hostile-flee branches, in both arms. Live leaves it unset.
  - **Continuation:** `analysis/plan-v1/sp1/sp1.js tick` (Windows task "MindBot SP1", every 30 min, until 2026-12-01 12:00Z). It waits for the sky stage to close, the dream window and `write.lock`. ONE candidate; scored once; never promoted.
