# MindBot — fall learning and retention (FALL): result, 2026-12-03/04

Session "MindBot — fall learning and retention". Brief: `mindbot-fall-retention-execution-20261203.md`.
Repo: `analysis/plan-v1/fall-retention/` (branch `claude/recursing-colden-0f7e92`). The protocol was frozen before any registered outcome: commit
`e5fa307`, `FROZEN.json`. Every stage ran once and was scored once.

**Scope.** Sandbox only. There was no live restart, pointer or hold change, promotion, teacher label, Codex use, push or external
publication. Every prior verdict (EXU, RG, FR and the rest) stands unchanged.

## 1. Answer

| Question | Result |
|---|---|
| **New fall-avoidance skill (fa1 vs F1)**, 40 matched arranged pairs (32 hazard + 8 safe controls) | **NOT ESTABLISHED: NO CLEAR DIFFERENCE.** Fall harm was exactly equal: **217 HP vs 217 HP** over 32 hazard pairs; paired mean 0.00 (95 % CI −0.75 … +0.75), p2 1.0; deaths 0 vs 0. |
| **Same descendant keeps S1's zombie skill** (arena vs S1, seed 5252) | **INCONCLUSIVE** by the registered deaths guard: fa1 1 death vs S1 0 in 96 episodes each. The damage bound passed (mean −0.32, upper 95 % bound +0.38 < δ 1.5, 48 clusters). |
| Arena vs F1 (reference, seed 9292) | **RETAINED** (mean −0.44, upper bound +0.82 < 1.5, 48 clusters, 0 vs 0 deaths). |
| **Natural fresh worlds** (10, fa1 vs F1) | **NO CLEAR DIFFERENCE:** harm + 20·deaths −26.1/ep (CI −121.8 … +69.5), p2 .545; deaths 78 vs 86 (−0.8/ep, p2 .545). |
| **Decision authority** > 70 % of ALL ticks | **Passes at every stage.** Collection (F1) ≈ .85–.95 per episode. Test: fa1 .887, F1 .920. Natural: fa1 .749, F1 .728. |
| Effective (physical) authority | Below .70 everywhere: test fa1 .664 / F1 .677; natural fa1 .606 / F1 .599. |
| Skill stacking (new + old on the same model) | **Not shown.** The new fall skill was not established, and retention vs S1 is inconclusive. |

**Plain reading.**
- The loop ran end to end: own experience, then one real weight update, then fresh play, then retention tests.
- The one update did not change how the creature walks near drops. Its offline effect was already tiny: dev fall-walk mass .0191 → .0186
  against a target of .0093, with dev TV to the target moving away. In play, the candidate's Survival walks into near-drop directions went
  slightly up (4.8 % vs 3.7 %).
- The update kept F1's arena behaviour (RETAINED vs F1). Against S1 the frozen rule cannot clear it because of a single death.
- Whole-creature play shows no clear difference. Both arms still die 6–12 times per dusk/night episode, mostly from zombies, skeletons and
  spiders.

## 2. What was built, and why (the inspection, before any registered outcome)

**Problems found:**
1. **No hazard words.** Survival's atomic question never described drops. The model had no fall hazard to observe.
2. **A hand-written fall guard chose the tested behaviour.** The atomic walk uses the pathfinder with default `maxDropDown = 4`.
   - Physics probe (`feas_physics.js`, a scripted probe player, not data): a 9-block drop with limit 4 → detour, 0 damage; with limit 64
     → fell, damage_taken 6 HP. 3-block drop: 0. Water landing: 0. Level walk: 0.
3. **Lingering walk goal** (found in feasibility v2). The walk primitive returned within 1 block of its goal but left the goal set. The
   body then went over an edge during the next decision, which mislabelled the consequence.

**Repairs** (`make_agent.js`, asserted substitutions on served tree `623e3021`, giving tree `05ead800…`). They are env-gated and
identical in every arm:
- `MINDBOT_DROP_SENSE=on`: fact-only ground words per compass walk line (4 blocks), for example "Ground around me: north level; east a
  drop of 9 blocks 2 blocks away; …". No advice, no menu change. Fixture 10/10.
- `MINDBOT_WALK_MAX_DROP=64`: for model atomic walks only. The planner may drop, and the walk's goal is cleared when the walk returns.
  Hand-written moves (flee, border return, wander) keep the 4-block guard (disclosed safety floor).
- Unchanged: reflexes, the "set aside after 3 refusals" rule, Gather (gets no ground words), Make, menus and memories.

**Arranged curriculum** (`scen.js`; disclosed, not evidence of skill):

| Family | Use | Shape |
|---|---|---|
| A "mesas" | collection / dev / in-family test | Stepped mesas over open ground; a harmless staircase (drops of 3) from every start mesa. |
| U "ridges and trenches" | **unseen** family, test only | Sandstone; cells 3 or 5 wide; base height 6; one contained water trench. |
| C | safe-terrain control | No drop ≥ 2. |

- Starting conditions: a pristine region per episode, daytime, mobs off, a fresh player, 90 s of play.
- Ground truth every 0.5 s: RCON Pos, Health, and scoreboard `fall_one_cm` / `damage_taken` / `deathCount`.

**Feasibility** (seeds `feas1`–`feas8`, `feasc1`; consumed):
- v1 (sealed pits) trapped the body.
- v2 (mesas): authority .84–.95.
- v3, after the motor-boundary repair: both falls attributed to the fall walks.
- Family U was never shown to the model before the test.

## 3. Timeline and commands

| UTC | Step |
|---|---|
| 12-03 13:17 | **FR handoff verified** (`e2491f3`): ports closed, no locks, GPU no owner, 4 shas match, live pointers unchanged. |
| 13:20–13:55 | Inspection, physics probe, feasibility v1/v2/v3, repairs, tools (`make_tools.js` derives `fall_nat/fall_genw/fall_score/fall_ret/fall_sp4env` from FR's frozen tools by asserted substitution). |
| 13:55 | `FALL_REF=s1 node fall_ret.js setup`: fidelity 24/24 at seed 6262. |
| 13:56 | `node mk_plans.js; node freeze.js`: **PROTOCOL FROZEN**, commit `e5fa307`. |
| 13:57–15:58 | `node fall_arr.js --run plans/col.json`: **64/64 ok**, F1 acting. |
| 14:04 | `node fall_nat.js --setup; node fall_genw.js`: worlds 1203701–710, no player joins. |
| 15:59 | `node rows_fall.js` (once): 2,029 train / 540 dev rows. |
| 16:00–16:44 | `python train_fall.py` (once, 41 GPU-min, 28 of them target computation): **integrity PASS**. |
| 16:47–19:15 | `node fall_arr.js --run plans/test.json`: **80/80 ok**, 0 lost pairs. 19:16 `node score_test.js`. |
| 19:20–21:09 | `FALL_REF=s1 node fall_ret.js run/score`; `FALL_REF=f1 …`: 24/24 + 24/24 jobs. |
| 21:10 – 12-04 01:32 | `node fall_nat.js --run plans/nat1.json`: **20/20 ok** (one allowed restart: 1203708-C). `node fall_score.js verdict nat1 C F`. |

Commits: `e5fa307` freeze → `8131049` collection → `b811c1e` fit → `8dc1129` test → `454b405` retention → final result/handoff commit.

## 4. Own experience and the one update

**Collection.** F1, argmax, no exploration, 64 family-A episodes, all ok.
- One death, **"slain by Zombie"** in c37: the only hostile in 64 episodes. Mob spawning was off, daytime was fixed and the server log has
  no summon line. The cause is unexplained; it is disclosed and kept as a real outcome.
- Rows: Survival `model_fresh` decisions with their served question. y = damage_taken in the decision window + 20·death − 0.25·moved.
  Censored final decisions: 30.
- Critic (train, by the chosen option's sensed class):

  | Class | Q | n | Mean harm |
  |---|---|---|---|
  | walk:fall (dry drop ≥ 4 within 3 blocks) | **+1.43** | 74 | 2.2 HP |
  | walk:level | −0.53 | 1,575 | — |
  | walk:small | −0.56 | 83 | — |
  | walk:wall | −0.37 | 148 | — |
  | climb / place | 0 | — | — |

  walk:fallfar (n 7) took the base value.
- **Disclosure.** Q is an association under F1's own state distribution. It is confounded, and no single fall is claimed as caused by
  one act.

**Fit.** `train_fall.py` (`FIT-REPORT.json`):
- Parent F1 `16b43460…`; LoRA A/B trainable, 4,980,736 parameters; AdamW lr 2e-4, 300 steps, batch 4F + 2A + 2R.
- Targets:
  - **F:** p_F1 · exp(−Q/2), 1,600 own rows;
  - **A:** 800 F1 natural-play questions from FR's consumed seeds 611–618, distilled to F1;
  - **R:** 800 S1 arena states, distilled to F1.
- Integrity: all 300 steps had gradients, values finite, sha changed. **fa1 sha `73add251c4cf204e91b66a388b7b94ce2c75b2cedd9390dd2eabddd2a7feb551`**,
  registered in `CANDIDATE.json` before any play.
- Offline (recorded, not a gate): dev fall-walk mass .0191 → .0186 (target .0093); dev TV to target .025 → .029; anchor TV vs F1 .036;
  replay TV vs F1 .015.
- **Why it barely moved, in my reading.** F1's fall-direction options already carry little mass. With β = 2 the reweighting is mild, and
  the KL objective with anchors and replay holding 50 % of each batch keeps the model near F1.

## 5. Fall test detail (`FALL-TEST-SCORE.json`)

| Group (pairs) | Fall harm fa1 / F1 | Paired mean (CI), p2 | Cells fa1 / F1 | Survival walks into near drops fa1 / F1 |
|---|---|---|---|---|
| Hazard A+U (32) | 217 / 217 HP | 0.00 (−0.75, +0.75), 1.0 | 51.8 / 55.4 (ratio .94) | .048 / .037 |
| A, in-family (14) | 105 / 93 | +0.86 (−0.48, +2.19), .25 | 62.8 / 62.9 | .042 / .027 |
| U, unseen (18) | 112 / 124 | −0.67 (−1.49, +0.16), .14 | 43.2 / 49.6 | .085 / .067 |
| C, controls (8) | 0 / 0 | 0 | 60.8 / 61.1 | — |

- **Deaths:** 0 vs 0.
- **Stillness:** paired difference +.034 (CI −.005 … +.073).
- **Guards:** usefulness, control and authority all held. Guard (a), the fall-harm effect, failed.
- **Authority:** fa1 .887 (fresh 1,775; idle 213; tie 10; reused 4) vs F1 .920. Explicit stay 0 in both arms.
- **Role mix:** fa1 Survival 1,326 / Gather 449 decisions; F1 1,649 / 203.
- **Source of the falls:** all fall damage came from Survival's own fresh walks (fa1 217 HP; F1 224 HP plus 1 HP from Gather). The
  failure is not a Gather/interface leak.

## 6. Retention detail (SP4E flat arena, unchanged rule, 24 ABBA jobs each)

| Reference | Seed | fa1 / ref mean damage | Mean diff | Upper 95 % | Deaths fa1 / ref | Still fa1 / ref | Verdict |
|---|---|---|---|---|---|---|---|
| **S1** (required) | 5252 | 2.75 / 3.07 | −0.32 | +0.38 | **1 / 0** | .276 / .230 | **INCONCLUSIVE** (deaths guard) |
| F1 (reference) | 9292 | 3.09 / 3.53 | −0.44 | +0.82 | 0 / 0 | .267 / .252 | RETAINED |

- fa1's arena moves skewed north (−z): .50 of moves vs S1's .35.
- This is a flat 2-D arena result and stays narrow.

## 7. Natural fresh worlds (`GAMEPLAY-SCORE-nat1.json`; 10 worlds, 15,000 ticks from dusk, both arms with sensor + model-walk drop limit)

| Metric (fa1 − F1, paired by world) | Mean (95 % CI), p2 |
|---|---|
| primary harm + 20·deaths | −26.1 (−121.8, +69.5), .545 |
| deaths / episode | −0.8 (−3.3, +1.7), .545 |
| harm | −10.1 (−56.3, +36.0), .627 |
| fall-associated harm (tick windows with a y-drop ≥ 4) | +2.9 (−4.7, +10.6), .398 |
| y-drops ≥ 4 | +0.3 (−2.1, +2.7), .852 |
| cells | +5.1 (−16.6, +26.8), .607 |
| eats | +0.9 (−0.4, +2.2), .125 |
| items gained | +4.8 (−0.9, +10.5), .109 |
| Gather fresh share | +.043 (0, +.09), .061 |
| authority / effective | +.015 / .000 |

**Totals per arm:**

| | fa1 | F1 |
|---|---|---|
| Deaths | 78 | 86 |
| Harm | 1,598 HP | 1,699 HP |
| Fall deaths ("fell from a high place") | **4** | **3** |
| Fall-associated harm | 112.7 HP | 83.5 HP |
| Eats | 14 | 5 |
| Crafts | 0 | 0 |
| Logs | 0 | 1 |

- **Fall deaths compared with FR.** FR had 0 fall deaths; here both arms had some. Lifting the planner's drop guard for model walks
  raised natural fall exposure in both arms.
- **Too few natural falls to show transfer.** 3–4 fall deaths per arm, and no clear difference in fall-associated harm.
- **Roles.** Survival made ~2,700 fresh decisions per arm; Gather made 661 (fa1) vs 462 (F1); **Make never acted** (enabled, 0 acts).
- **Measurement failure, disclosed.** The passive scoreboard fall statistic in `fall_nat.js` recorded null: the derived parser did not
  read the RCON reply format. Fall measures in natural worlds come from tick logs and server death lines only.

## 8. Authority across ALL ticks

| Stage | Arm | Decision authority | Effective | Notes |
|---|---|---|---|---|
| Collection | F1 | ≈ .85–.95 per episode | — | — |
| Fall test | fa1 | .887 | .664 | idle_no_model_act .106, tie .005 |
| Fall test | F1 | .920 | .677 | — |
| Natural | fa1 | .749 | .606 | hand_emergency .189, idle .056, hand_survive .003 |
| Natural | F1 | .728 | .599 | hand_emergency .203, idle .066; 3 episodes ≤ .70 |

- Explicit model stay is 0. Physical stillness (fall test, 0.5-s samples): fa1 .579, F1 .546.
- Strictly > .70 is met everywhere on decision authority. It is necessary, not sufficient: effective authority stays ≈ .60–.68.

## 9. Distinct milestones

| Milestone | Reached? |
|---|---|
| Setup and own-experience collection | Reached. |
| A valid target with a real signal | The critic separates walk:fall clearly, but the target shift was small. |
| Changed weights | Yes (fa1 ≠ F1, integrity pass). |
| Narrow arena retention | vs F1 yes; vs S1 inconclusive. |
| New skill | No. |
| Whole-creature improvement | No. |

## 10. Limitations and disclosures

- **One zombie** in the arranged collection (c37): unexplained.
- **One allowed agent restart** in natural play (1203708-C).
- **Passive fall statistic missing** in natural worlds (parser).
- **Body differs from FR.** The repairs change the body relative to FR (sensor words, model-walk drop limit, cleared walk goal), equally in
  both arms. Natural-world fall deaths rose relative to FR.
- **The critic is an association**, confounded by F1's state distribution.
- **The update was small.** Its anchors and replay (50 % of each batch) intentionally limited drift. This both protected retention and
  limited learning.

## 11. Resources, locks and live state (checked 12-04 ~01:35Z)

- **Runtime:** no java or node. Ports 25630–25659 and 3050–3059 are not listening. No `fall-arr.lock`, `fall-nat.lock`, `fall-ret.lock`
  or `logs/layers/write/write.lock`. GPU 0 % (622 MiB desktop). No background task or monitor is active.
- **Python processes left alone:** Hermes 24908 and an unrelated python 22076.
- **Live pointers unchanged:** survivala → a0; gathera → v5+a0; makea → a0.
- **Promotion:** nothing promoted.

## 12. Next decision

The single bounded attempt is complete and negative on the new skill.
- Fall harm was identical.
- Retention vs S1 is inconclusive by one death.
- Natural play shows no clear difference.

A successor brief exists for a conditional multi-cycle loop: `mindbot-multicycle-conditional-execution-20261203.md`. My handoff is
`Documents/mindbot-fall-handoff-20261204.md`. Per the user, this session starts no follow-up experiment.
