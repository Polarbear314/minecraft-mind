# v1.16 whole-system opportunity/control audit (CPU-first; development data only)

Written 2026-11-26 21:07–21:25 UTC by the plan owner. Authorization: `C:/Users/hrisch/Documents/mindbot-mission-first-whole-system-lead-20261126.md`.
**Data:** only ticks and questions before the v1.15 FREEZE (2026-11-26T19:45:00Z); `funnel.js` and `replay.js` refuse
any later cut-off. No fresh-data outcome was read. The one look at fresh data was v1.15's count-only `support`.
Hermes' 19:56–20:56Z hour sample (fresh data) was not used for diagnosis.
**No live change, restart, rescue, deployment or training.** v1.14 stays FAILED; v1.15 is unchanged; Survival a0 serves;
automatic Survival learning stays paused.

## Version identity (read from the live checkout, 21:17Z)
| Item | Live value |
|---|---|
| Code | mindbot-phase2 73408a4; agent PID 48004 (started 19:29:13Z) |
| Mode | MIND=layers, STACK=three, OWN_LIFE=on (no Claude teacher, narration or conversation) |
| Model layers | survival/make/gather = on, EXPLORE=0.2, GATHER_RULE=off, SURVIVAL_REACH=border |
| Flags | ACT_STEP_UP=on, MAKE_FEASIBLE=on, OBS_SCHEMA=v2 |
| Serving (from each answer's patch field) | survivala **a0** (survivala-current.json → survival-a0-empty.pt since 15:15:09Z); gathera **v5+a0**; makea **a0** |
| Old linear forage/wander | LEARNED_LAYERS=shadow: logged only, never act |
| Dream | DREAM_LAYERS=gather,make; DREAM_GPU=beside; last real dream 11-26 13:18Z |

## 1. Per-role funnels
Two windows:
- **S1**: Stage 1 to FREEZE, 11-25 08:17Z – 11-26 19:45Z, 78,527 ticks, 275 deaths.
- **LC (live config)**: 18:14:12Z – 19:45Z, 3,479 ticks, the exact current body.

Counts are ticks unless marked unique. Outputs: `funnel-stage1.json`, `funnel-live-config.json`.

| | Survival S1 | Survival LC | Make S1 | Make LC | Gather S1 | Gather LC |
|---|---|---|---|---|---|---|
| no valid menu (only "nothing") | 0 | 0 | **75,276 (95.9 %)** | **3,427 (98.5 %)** | 5,331 | 71 |
| unique questions | 74,607 | 3,381 | **611** | **12** | 69,316 | 3,310 |
| standing answer → "nothing" | 11,096 | 546 | 1,263 | 13 | 43,940 | 2,334 |
| unsure (< 0.35) | 610 | 52 | 0 | 0 | 13 | 0 |
| pick no longer on menu (gone) | 2,978 | 133 | 167 | 16 | 9,579 | 274 |
| actable | 60,469 | 2,687 | 1,506 | 23 | 16,296 | 738 |
| **won the body** | 51,058 | 2,674 | **153** | **4** | 2,382 | 135 |
| …of which programmed 2nd choice | 7,140 | 411 | 19 | 0 | 1,054 | 80 |
| lost to (arbitration) | flee reflex 8,936 | wander 10 | **Survival 1,035**, flee 155, wander 124 | **Survival 19** | **Survival 11,978**, flee 1,884 | **Survival 603** |
| executed result ok / refused | 9,207 / 71 (rest = moves, no result) | 755 / 17 | 78 / **75** | 4 / 0 | 1,640 / 0 | 98 / 0 |
| training rows (chronological) | 21,487 (a3 dream) | – | **13 rows total in 3 days** (need 30 + 30) | – | 41,424 | – |

**Who acted:**
- **S1:** the model's top choice on 57.8 %, the programmed second choice on 10.5 %, hand-written code on 31.7 %.
- **LC:** 66.7 % / 14.1 % / 19.1 %.
- **Largest single acts (S1):** Survival "look for food" 28.7 % (a random 24-block walk: `actions.js:501`, "wanders and hopes", identical to explore), Survival "stay" (idle) 24.6 %, flee reflex 13.7 %, hand-written Wander explore 12.4 %.

**Opportunity (physical):**
- **Sky:** real sky (24-block scan) on 39.9 % of S1 ticks, but **0.2 % in LC** (body at y 32–46).
- **Carried resources:** wood 1.7 % in S1, **0 % in LC**; food 1.3 % / 0 %; food bar 0 on 33–36 %.
- **Wood in view:** a log was on Gather's menu in 3,016 S1 questions (721 distinct minutes). Gather ranked "dig log" first in 602 of them and won with it on 59 ticks. In LC: 0.

## 2. Make: is it starved by opportunity, the model, or arbitration? All three, in this order
1. **Opportunity (dominant).** Make's menu has nothing but "nothing" on 96–98.5 % of ticks, because the body carries no wood or craftable material.
   - This is not a menu defect. The menu is built from the game's own recipe check (`loop.js scanCraftable`) and what the body carries.
   - The no-wood/underground explanation is confirmed in LC: 0 ticks with wood carried, 0 logs in view, 99.8 % covered.
   - Make cannot gather. Wood has to come from Gather, which rarely sees or takes it.
2. **Arbitration (fixed, documented, working as designed).**
   - When Make had an actable answer it lost 69 % of those ticks to Survival (S1 1,035 of 1,506; LC 19 of 23). The inhibition wire (`layers.js:403`) is "Survival acting inhibits Make"; it is not a defect.
   - Replay: the documented rule (survive reflex > Survival act > Make > Gather > Wander) reproduces the logged winner on **99.4 % of 64,427** recorded ticks (`replay.js`).
   - The characterisation tests (`agent/src/brain/arbitration.test.js`, 8/8) confirm:
     - "nothing" and unsure answers release the body;
     - "stay" holds it (idle) and inhibits Make;
     - a pick no longer on the menu is not executed.
3. **Model readout (a defect-like finding, not fixed).** 33.4 % of Make's 611 questions are exact top ties, mostly 0.5/0.5 on two options.
   - The 1.7B base is close to deterministic per pass and position-driven. Two shuffled passes then disagree, and `best = menu.reduce(>)` gives the tie to the act listed first, never to "nothing" (test 8).
   - So about a third of Make's "decisions" are menu order, not preference.
   - Survival also has exact ties (2.6 %); they go to the first-listed of "stay" / "look for food" / "dig below".
   - Changing the tie rule changes what acts, so it is a decision-policy change and is not made here.
4. **Refusals.** In S1, 75 of Make's 153 executions were refused (placements). LC (MAKE_FEASIBLE=on) had 0 of 4. Too few to judge.

**Can Survival perceive or choose a way back to resources?**
- **Choose:** "step up" (one block), the random "look for food" walk, and "nothing" → Wander's random walk. No act targets the surface, wood or food out of view.
- **Perceive: no.** See the defect below.
- Five logged operator rescues in S1 (25b, 25c, 26, 26b, 26c) each teleported the body out of its own shaft. In every case the surface was restored by the operator, never by a model.

## 3. Demonstrated observation defect (shared by all three roles)
`situationWords` (`agent/src/brain/narrator.js:25`) tells every model "Open sky above" whenever the block two above the head is empty (`roof === false`). The body's own 24-block sky scan (`affordances.skyOverhead`) is never put into words, and no depth is given.

- **Extent.** In S1, **39,222 of 47,177 covered ticks (83.1 %)** were described as open sky; in LC, 82.2 %.
- **Consequences:**
  - A cave and the surface are the same prompt for Survival, Gather and Make, so no outcome learning can condition on being underground.
  - The labeller's situation groups (`learn/experience.js:216`: "out in the open" = no roof) conflate them the same way.
  - The v1.12/v1.13 PROBE-RULE "sky"/"underground" probe sets (`freeze_probe.py:17`) split on these same words, so they are mislabelled. Any dry-run dig diagnostic built on them is unreliable.
- **Behavioural effect: unknown.** Observationally (a0, S1, covered, daytime, dig below on the menu), dig below was 20.8 % when told "open sky" (n 3,534), 30.6 % when told "something over my head" (n 797) and 14.9 % under real sky (n 94).
  - Correct words are not shown to reduce digging. The fix is a perception-validity repair, not a gameplay claim.

**Repair (isolated, NOT deployed):** branch `claude/v116-sky-words` @ 748047c.
- **Change:** with `OBS_SKY=on`, the words say "Open sky above" only when `skyOverhead`. Otherwise they say "Something is over my head" (roof) or "No open sky above me (covered higher up)". The default (unset) is byte-identical to the old words.
- **Tests:**
  - `skyWords.test.js` failed before (cave → "Open sky above") and passes after (7/7).
  - arbitration 8/8, makeFeasible, stepUpMenu and obsV2 all pass.
  - The simulator shows the known 2-FAIL baseline.
- **Replay:** the fix changes exactly the 39,222 covered-but-"open sky" ticks and nothing else.
- **Rollback:** leave OBS_SKY unset, or revert the commit.
- It is not merged into mindbot-phase2, so neither the dawn dream nor the live agent can load it.

## 4. Non-model decision mechanisms (S1 usage)
| Mechanism | What | Usage | Necessity now | Smallest controlled test to hand it to a model |
|---|---|---|---|---|
| Survive reflex: flee | fear > threshold and hostile ≤ 10 | **13.7 %** of ticks; took 8,936 Survival-actable ticks | Safety floor | Sandbox matched seeds: flee reflex off vs on with Survival offered "flee"; guard deaths/h |
| Survive reflex: border returnInside | ≤ margin from the world border | 0.2 % | Hard world constraint | None: keep (control, not a decision) |
| Survive reflex: eat (starving/low health) / creeper / hazard avoid | – | 0.01 % / ~0 | Safety floor | As flee; low priority (rare) |
| Wander (hand-written explore/fiddle/approach/idle) | When all models are quiet | **14.5 %** | The body's default | Needs a role that owns "move"; today none |
| Hand-written Shelter/Forage fallback | Survival has no answer yet (startup) | 1.2 % | Startup gap | Make Survival's first answer synchronous; tiny |
| Programmed 2nd-choice exploration (EXPLORE=0.2) | An acting layer takes its 2nd choice | **10.5 %** (LC 14.1 %) | Gives learning counterfactual data | Lower EXPLORE after labels pass validation; not a gameplay control |
| Fixed arbitration ORDER_THREE + Make inhibition | Role priority | Decides every tick (replay 99.4 %) | Design choice; authorization forbids changing it | Out of scope |
| Readout: SURE 0.35, 2-pass shuffle, tie → menu order | Model → act | Ties: Make 33 %, Survival 2.6 % | Tie rule is a policy artefact | A decision-policy change: separate authorization |
| Feasibility filters (menu re-read "gone", MAKE_FEASIBLE, SURVIVAL_REACH, set-aside after 5 refusals) | Body feasibility | gone: Survival 3.9 %, Gather 13.7 % of answers | Necessary (motor validity) | Keep |
| Motor: seekFood/explore = random 24-block XZ walk; stepUp; pathfinder | Execution | "look for food" 28.7 % of ticks | The words promise food-seeking; the act is a random walk | A label/menu honesty fix (rename, or a real target), with its own test |
| Older learned classifiers (linear forage/wander) | Shadow only | 0 % authority | Retrained at dawn (off-loop since v1.14) | None needed |
| Vault memories (gists in prompts) | Counted outcome notes ("68 went well") | In every question | Not weights; an older learning channel | Disclose; ablation in sandbox if ever claimed |
| Operator rescues (logged-rescue policy) | Teleport after a STALL alert | 5 in S1 | Safety, disclosed | Not removable to manufacture unaided exits |
| Dawn dream gates / promotion | Weight writes | 1 real dream (13:18Z) | The learning path | Existing gates |

## 5. Mission-progress ledger (honest)
1. **Models make meaningful decisions.**
   - Authority is high (S1 68 % model, LC 81 %). Survival makes nearly all of it; Make won 153 of 78,527 ticks (0.2 %) and 4 of 3,479 in LC.
   - Meaningfulness is weak: about a third of Make's decisions are menu-order ties, and 83 % of covered states are misdescribed to all roles.
   - **Not met** for Make; partial for Survival and Gather.
2. **Learning into weights from real outcomes.**
   - One real dream so far. Survival a3 passed its gates and was promoted, then rolled back for dig-down traps (safety). Gather a5 failed the water gate. Make has never had enough rows (13 of 30 + 30).
   - Weight changes serving now: none from this plan (a0 / v5+a0 / a0).
   - **Not met.**
3. **Retention:** untested (no promoted adapter survived).
4. **Fresh-world gameplay better:** no evidence of improvement. 275 deaths and 5 rescues in S1.
5. **Honest and safe:** rescues disclosed; v1.14 FAILED kept; no promotion without gates; no reserved-outcome peeking.

**Engineering passes (not learning):** dream trigger, dawn-stall fix, step-up primitive, Make feasibility filter, step-up coverage logging, this audit's replay/tests, and the sky-words repair (not deployed).

**Five-dream stop rule (Stage 2), stated plainly:**
- 1 of 5 nightly dreams used (11-26).
- The next dream is automatic at the 11-27 dawn edge (about 09:20–12:00Z), Gather and Make only.
- Make will be skipped again: at its S1 rate (13 rows in about 3 days) it cannot reach 30 + 30 within the remaining 4 dreams, so Make will end Stage 2 having **never obtained trainable data**. That is an outcome to report, not a pass, and not a reason to extend the budget quietly.
- Survival is excluded from dreams until v1.15 decides.

## 6. Collecting vs executing; automatic wake-ups
| Kind | What | Owner / trigger |
|---|---|---|
| Executing live | The creature (PID 48004) under a0 / v5+a0 / a0 | – |
| Collecting continuously | ticks, questions, deaths | – |
| Automatic | Old sleep at each dawn (linear shadow models) | Agent process |
| Automatic | Adapter dream at the 11-27 dawn edge (gather, make; gates and promotion automatic) | Agent process |
| Automatic, alert only | Read-only stall watcher (PID 41388, `stall_watch.py`) | Alerts only the session that owns it; it rescues nothing |
| **Not automatic: a session must run them** | v1.15 `support`/`score` (score at 6 pairs + 30 lives or 11-28 20:00Z) | A session |
| Not automatic | Gather bounded attempt (at 150 hazard questions) | A session |
| Not automatic | Make one-day report (11-27 18:14Z) | A session |
| Not automatic | Any rescue | A session |

No Claude session supervises in real time; this one is idle between turns.

**Counts at 21:15Z** (count only):
- v1.15: 2,231 fresh tries, **3 fresh lives**, 0 of 6 eligible pairs, 0 of 30 lives. Lives are the bottleneck.
- Gather: **135/150** unique liquid-fact questions, so the bounded attempt is not yet eligible.

## 7. The one next intervention (proposal; needs the lead's decision to deploy)
**Deploy the sky-words repair (OBS_SKY=on) at a declared transition after v1.15 is scored (support reached or the 11-28 20:00Z checkpoint), preceded by one frozen matched sandbox check.**

**Why the unchanged plan cannot solve the bottleneck:**
- Make's starvation is opportunity: no wood underground. Role priority may not be changed, so only the body regaining the surface can feed Make.
- No model can learn to regain the surface while 83 % of covered states read "Open sky above".
- The outcome tables and labels cannot separate cave from surface either.
- The repair supplies a fact the body already senses. It adds no act, preference, quota, teleport or rule.

**Boundaries:**
- Words only.
- Menu, arbitration, rewards, role priority, gates and weights unchanged.
- No "go up" advice.
- The labeller's group split (open vs covered) is NOT part of it. It needs its own frozen label rule after v1.15.

**Frozen matched check (sandbox only, after the v1.15 score so the live service and data are not shared during collection):**
- **Design:** 4 seeds × {OBS_SKY off, on}, each order once (8 runs, about 2 in-game days each).
- **Held identical across arms:** weights a0 / v5+a0 / a0, body (step-up, MAKE_FEASIBLE), spawn and rescue policy.
- **Guards** (both must hold for deployment):
  - deaths plus stall-alerts per alive hour ≤ off-arm × 1.2;
  - sustained traps (≥ 15 min in a 3-block box with ≥ 5 min daylight) ≤ off-arm.
- **Reported, not gated** (an unedited model is not expected to use the fact well yet): daylight share with real sky, step-up choices when covered, wood carried, Make questions, dig-below share when covered.
- **Pass** → deploy at a declared transition with a fresh recorded baseline (as v1.8). Every later comparison uses the same words in every arm. The 11-27/28 dream rows stay schema-tagged.
- **Fail** → not deployed; report.
- **Stop rule:** any guard breach in live use after deployment → OBS_SKY off (one env line plus a deliberate restart) and report.
- **What a pass means:** a perception fix that did no harm, not learning or a gameplay gain. Improvement can only come from later dreams on true observations, measured on held-out days and fresh worlds.

**Findings recorded but not acted on** (each is a policy or label change needing its own authorization):
- Readout ties go to menu order (Make 33 %).
- "look for food" is a random walk.
- The flee reflex takes 13.7 % of ticks.
- The PROBE-RULE sky/underground probe sets are mislabelled by the same defect. This must be fixed before the v1.15 conditional dry run's dig diagnostic can be trusted, so it needs the lead's decision if v1.15 passes.
