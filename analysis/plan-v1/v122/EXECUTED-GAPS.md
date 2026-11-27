# EXECUTED-GAPS v1.22: the three missed CPU tasks, executed (2026-11-27 15:53–16:05Z)

- **Authority:** `C:/Users/hrisch/Documents/mindbot-close-execution-gaps-20261127.md`.
- **Scope:** CPU only. Counts and replays on development telemetry.
- **Not done:** no training, no hold lift, no live policy change, no candidate or confirmation scoring, no reserved v1.15/v1.15b outcome.
- **Spawn repair:** T = 16:30Z and its scheduled job are unchanged.
- **Not capability:** none of this is a capability improvement.

## 1. Gather preflight support recount
- **Command:** 15:53:17Z, `node analysis/plan-v1/v122/gather_recount.js` (run from `agent/`).
  - It labels all 10 days with the unchanged `gatherLabels.js` into `logs/layers/eval/v122-gather-recount/rows`, never the dream rows.
  - Then the dream's own `planLayer()`, the CURRENT written gate (`gatherPreflight.js`, REQ unchanged) and `freeze_hazard_v2.py` (counts).
  - Output: `gather-recount.json`.
- **Input:** 53,010 labelled rows, 11-18 .. 11-27 15:37Z. Parent: gather-a0-empty on v5.
- **Plan:** train to mcDay 567, held from mcDay 568.

| Gate (current, written) | Held | Required | |
|---|---|---|---|
| restraint | 25 unique rows / **1** encounter | ≥ 30 / ≥ 3 | **FAIL** |
| gathering | **0** / 0 | ≥ 30 / ≥ 3 | **FAIL** |
| retention | not tested (empty parent) | n/a | cannot be claimed |
| hazard | after the consumed cut: 962 unique questions / 11 encounters (the script's own build is 1,141 / 28, from 11-26 15:15Z) | ≥ 150 / ≥ 6, fresh frozen set | supportable in count; not frozen |

- Train side (unique): restraint 27,915 rows / 115 encounters; gathering 5,492 / 257.
- **Verdict:** **NOT ELIGIBLE.** No meaningful next Gather candidate is supportable under the current gate. a101 stays rejected and the Gather hold stays.
- **Missing exposure, exactly:**
  - **Gathering in the newest days:** 0 gathering rows in mcDays 558–569. The last gathering row was 11-27 09Z, when the body was already trapped below the spawn.
  - **Gathering after the consumed cut:** 152 unique rows from 12 encounters, all 00–09Z on 11-27. They exist, but they are not in the window the plan holds out.
  - **Restraint encounters, written rule** (10-min gaps only): continuous play is ONE encounter. 2,225 unique restraint rows after the cut form 1 encounter.
  - **Restraint encounters, v1.20 rule** (encounters also broken at deaths and logged rescues, near-duplicate families dropped): 519 restraint rows / 15 encounters and 111 gathering rows / 15 encounters after the cut.
  - So a plan that holds out the post-cut period, read with the v1.20 encounter rule, would meet ≥ 30 / ≥ 3 for both classes.
  - That is a recorded gate or plan change for the lead to decide. I did not make it, and no gate was lowered.

## 2. Opportunity baseline (pre-T, condition A)
- **Command:** 15:57:40Z, `node analysis/plan-v1/v122/opportunity.js 2026-11-26T19:45:00Z 2026-11-27T16:30:00Z opportunity-preT.json`.
- **Window:** 46,693 ticks, 1,209 observed minutes (about 20 h), 20 lives (16 deaths, 6 logged rescues), 91,024 questions.
- **Where the body is:**
  - y < 40 on **92.9 %** of ticks; y ≥ 62 on 2.3 %.
  - The agent's own sky sensor reads open sky on 1.6 %.
  - Only 3 of 20 lives had any surface time, and all 3 began with a rescue teleport (lives 11, 15, 18). No natural life reached the surface.
- **Sky-word defect** (prompt vs sensor): of the Make/Gather questions tied to a tick, **81.8 %** say "Open sky above" while the sensor reads closed. The prompt words are wrong; the position and sensor evidence above is the factual one.
- **Wood:** carried on 0.19 % of ticks (90). A wood/log key was on **66 of 45,172** Gather menus. Visibility is not counted as access.

**Make chain, first failed link:**

| Link | Count |
|---|---|
| materials (wood carried) | 90 / 46,693 ticks |
| menu: Make question with a non-nothing offer | 95 / 95. The offers are mostly `place/craft coarse_dirt` (76 of 105 non-nothing keys), not useful tools. |
| selection: Make model top pick is an act | 75 / 95 |
| **arbitration: Make acted** | **9 ticks** (wanted on 299 ticks; 290 = 97 % blocked, see 3) |
| execution ok | 9 / 9 |
| attribution: existing extractor's Make episodes | 34. Only **1 is an act** (`place coarse_dirt`, placed); 33 are "nothing" (`another layer had the body` 94 times). |

- **First failed link:** arbitration, with materials nearly absent underneath it.
  - A useful crafting example also needs wood, which the trapped body almost never carries.
  - A success bit (9/9 ok) is not useful crafting.
- **Post-T window:** a separate run of the same command at 17:31Z over [16:30Z, 17:30Z), into `opportunity-postT1.json`, never pooled. It will not exist until then.

## 3. Executed control-path inventory (same pre-T window)
- **Command:** 15:58:33Z, `node analysis/plan-v1/v122/control_inventory.js 2026-11-26T19:45:00Z 2026-11-27T16:30:00Z control-inventory-preT.json`.
- **Rules** (source → rule):
  - `layers.js:56` ORDER_THREE survive > survival > make > gather > wander. The winner is the first voice (428–429).
  - `layers.js:403–404, 420`: Make is inhibited whenever Survive or **Survival proposes any act**, or hunger > urgent, or food is near.
  - `modelLayers.js:43` SURE = 0.35: below it a layer stays quiet.
  - `modelLayers.js:276–277`: programmed second-choice exploration, EXPLORE = 0.2 in `.env`.
  - `reflexes.js`: the `survive` layer (flee, border, hazard).
  - `.env`: STACK = three, GATHER_RULE = off.
- **Who acted** (46,728 ticks):

  | | Ticks | Share |
  |---|---|---|
  | Models | 38,689 | **82.8 %** |
  | Survival a0 (unedited base, plus a0 adapter) | 36,779 | |
  | Gather v5 + a0 (inherited, not a new adapter) | 1,901 | |
  | Make a0 (unedited) | 9 | |
  | Hand-written | 8,039 | **17.2 %** |

  - Hand-written breakdown: wander explore 6,610, jump 544, dig 535, place 80; forage seekFood 194; survive flee 38, returnInside 7, eat 1; non-model gather 27; shelter 1.
  - No NEW learned adapter acted.
- **Programmed second choice:** Survival's served act was its *second* choice on 9,262 ticks (20.3 % of Survival questions). The same holds for Gather on 9,288 ticks and Make on 106.
  - So about one fifth of the "model" decisions are deliberately not the model's top pick.
- **Exact-score ties at the top** (the read-out then follows menu order): Survival 384 / 45,604 questions; Gather 46 / 45,395; **Make 35 / 95**.
- **Arbitration preemption of Make:** Make wanted to act on 299 ticks (pick is an act, p ≥ 0.35 or explored); it was blocked on **290 (97 %)**.
  - By Survival model: 221. By wander (hand): 51. By Gather model: 19. By survive (hand): 1.
  - When Survival blocked Make, Survival's pick was **"stay" 114 times** and "look for food" 63.
- **Motor vs decision:** motor failures are 137 `stepUp` results with ok = false. That is execution, not a decision rule.
- **One minimal candidate intervention** (source-linked; NOT applied):
  - In `layers.js:403`, do not count a Survival proposal of `stay` as inhibiting Make. Rank Make ahead of a `stay` Survival in the ORDER_THREE pick (428).
  - This touches 114 of the 290 blocked Make wants in this window. Nothing else changes: not reflexes, not other priorities, not the models.
- **Matched sandbox test spec:**
  - Sandbox server only, port 25566, from the repaired condition-B snapshot.
  - Paired arms A (current) and B (stay yields to Make): the same start states, seeds, served adapters and EXPLORE, N ≥ 12 pairs of 55-min episodes.
  - Primary: Make acts per alive hour, and NEW usable Make examples (the existing extractor, non-"nothing") per hour.
  - Guards, pre-declared: deaths per night not worse, sustained-trap episodes not worse, food-collapse not worse.
  - One look, at the end.
- **This needs its own versioned experiment authorization before any run.** The live arbitration change, if ever, needs a further decision after that.

## Corrections to my accountability record
- **Retention does NOT require a promoted candidate.** Candidate vs incumbent preservation, and sequential candidate updates, can be tested offline (the v1.20 scorer exists). Valid data and skill coverage remain prerequisites. No a101 rescoring and no GPU now.
- **Gather v5 has inherited restraint competence:** 0.638 vs chance 0.441 (v1.20). So "no role has a retained learned skill" was too broad. What is true: the current experience-driven loop has not shown a NEW retained gameplay gain.
- **Not replacing the live world does not prohibit the separately authorized matched sandbox / fresh-world sky protocol.** That keeps its own stage gates (after the active v1.15b closes, its own window).

## Jobs running now and next automatic triggers
- **T job** (background, this session): at 16:30:05Z, the T snapshot, then the guarded `setworldspawn -172 67 618` and, if trapped, ONE logged teleport. Read-back follows.
- **Alert-only respawn watch** (`v121/respawn_watch.py loop`) until 11-28 22:00Z.
- **Whole-agent stall watcher:** restarts 16:35Z, alert-only; rescues held.
- **Coordinator** (Windows task, every 30 min):
  - v115 archive: frozen pre-T dump after T.
  - v115b: counts every 2 h.
  - Make report at 11-27 18:14Z.
  - Both epochs score at support or at 11-28 20:00Z.
  - Sky after v115b closes.
- **Next for these tasks:**
  - **Automatic:** the post-T opportunity window, a background job in this session at 17:31Z.
  - **Not automatic:** a Gather recount on post-T data after 18:30Z, which the plan owner runs by hand.
- The Gather hold stays until the lead records a decision.

## Addendum 17:31Z: first post-T window (condition B, separate; never pooled)
- **Command:** 17:31:21Z, `node analysis/plan-v1/v122/opportunity.js 2026-11-27T16:30:00Z 2026-11-27T17:30:00Z opportunity-postT1.json`.
- **Window:** 2,324 ticks, 59.8 observed minutes, 7 lives (5 deaths inside the window; the operator teleport counted as 1 rescue).

| | Pre-T | Post-T, 1 h |
|---|---|---|
| y ≥ 62 | 2.3 % | **89.5 %** |
| y < 40 | 92.9 % | 0.6 % |
| Sky sensor | 1.6 % | 60.4 % |
| Prompt "Open sky" while sensor closed | 81.8 % | 36.8 % |
| Wood carried | 0.19 % | 0.56 % (13 ticks) |

- **Make chain:** 3 questions; all 3 had a non-nothing offer, and 2 top picks were acts. **Arbitration: 0 Make acts.** The first failed link is still arbitration.
- **Winners:** survival 1,553; wander 375; **survive (hand-written reflex) 311**; gather 83; forage 2.
- **Respawns (alert-only watch):** 6 natural deaths from 16:33Z to 17:30Z. **All 6 respawned at (-171.5, 67, 618.5) with sky true; 0 alerts.**
  - The live repair is verified on real respawns, not only in the copy.
- **Observation, not a verdict:** deaths are frequent (6 in 1 h) at the surface, where the reflex `survive` acts much more often (311 ticks). This is the repaired condition's own data, for v1.15b.
- **Opportunity recovery:** surface exposure is restored. Material access (wood) and Make action are not yet.
