# Control-authority v2: model-heavy whole-agent controller (H vs M) — fresh pilot protocol

**Authority:** `C:/Users/hrisch/Documents/mindbot-model-heavy-controller-execution-20261129.md` (lead decision, 2026-11-29).
- This is ENGINEERING (a control-path correction), not a new learned behaviour.
- It is a new prospective study of a new treatment bundle. It is NOT a rerun or relabel of the overnight B-vs-H pilot; that FAIL stands.
- The bundle's joint effect is tested, not the separate contribution of each change.

## Arms (differ ONLY by `MINDBOT_CONTROL`)
- **Code:** both arms use one agent code copy, branch `claude/control-v2` @ `7795492` (tree sha `019366be…`; sandbox agent code sha `7db33e6a…` in `sandbox/control-v2/SETUP-DONE.json`; 7795492 = 7948d59 plus a provenance-label-only fix found in development: Make is labelled `inhibited` only when its answer was a real act), with `MINDBOT_BORDER=hard`.
- **H (comparator, undeployed):** `MINDBOT_CONTROL` unset. This is the border-fixed hybrid: original wander, programmed exploration `EXPLORE=0.2`, and the SURE 0.35 gate.
  - Its decisions are byte-identical to 7cdf4cb on 400 seeded scenarios (`diff-h.txt`). Provenance logging is the only addition.
- **M (candidate):** `MINDBOT_CONTROL=model`. Each model role executes its own argmax from its current answer:
  - programmed second-choice exploration is OFF;
  - no SURE gate;
  - a pick no longer on the current menu is replaced by that answer's highest-ranked option still on the menu (category `model_valid_argmax`);
  - "nothing" still yields to the next role;
  - the hand-written wander remains only as the fallback when no model role offers a valid act (categories `hand_wander_fallback` / reason);
  - emergencies (border at ≤ 1 block, creeper, flee, hazard, starving or healing eat) are unchanged;
  - declared selection mode: **argmax** (no own-distribution sampling; stage-4 learned layers stay in shadow in both arms).
- **Same in both arms:**
  - the live model service :3010 (weights by construction: survivala a0 / gathera v5+a0 / makea a0, read back at the start and end of every episode);
  - the live `.env` model configuration, minus nightly, write, dream, teacher, Claude and conversation keys (`DECISION_MODE=rules`);
  - observations, menus, motors and role interfaces.
- No training, critic, teacher, reward, rescue, items, healing or mid-episode teleport. No candidate-only help.

## Provenance (every tick, both arms; `action.prov`, kept in the tick log)
**Closed category set:**

| Category | Meaning | In numerator? |
|---|---|---|
| `model_argmax` | the role's own argmax, still valid | yes |
| `model_valid_argmax` | argmax over the currently valid options, used when the full argmax went stale | yes |
| `model_sample` | own-distribution sample | yes (0 expected under argmax mode) |
| `explored` | programmed second choice | no |
| `tie` | exact top tie broken by menu order | no |
| `hand_emergency` | survive layer: border, flee, avoid, creeper | no |
| `hand_survive` | survive layer: eat | no |
| `hand_wander_fallback` | wander, with a reason: `all_nothing`, `none`, `stale`, `lowp`, `explored_nothing`, `gone`, `unsafe`, `inhibited` | no |
| `hand_other` | other hand layers (hand gather, make, forage; dusk prep) | no |
| `unknown` | missing or inconsistent provenance | no (denominator only) |

- **Also recorded:** answer q, age, use count; fresh = first use of that answer, otherwise reused cached output; raw proposals of every layer; pre-empted layers; per-role status.
- **Scorer cross-check:**
  - A model category on a non-learned act → `unknown`.
  - A learned act whose shadow says explored, but whose category is not `explored` → `unknown`.
  - A missing `prov` → `unknown`.

## Fresh pilot design (8 independent pairs = 16 arm episodes, 30 min each)
- **Order:** fixed prospectively by `makeOrder(20261129)` in `ca2.js`; balanced, with 2 H-first and 2 M-first pairs per condition.
  - Run order: `p1-pit-M, p1-pit-H, o1-ord-M, o1-ord-H, p2-pit-H, p2-pit-M, o2-ord-H, o2-ord-M, p3-pit-M, p3-pit-H, o3-ord-M, o3-ord-H, p4-pit-H, p4-pit-M, o4-ord-H, o4-ord-M`.
- **World:** every episode restores the copied live terrarium (taken 2026-11-29 06:18:12Z) and a fresh vault copy. Initial inventory = the snapshot's.
- **Pit pairs** start in the copied live state (body in the deepslate pit at (−173.7, 2, 643.5), border 2.5):
  - p1 at the copied time; p2 `time set 1000`; p3 7000; p4 13000.
- **Ordinary pairs** start at 4 different surface points inside the 75-wide border centred on (−191.5, 608.5):
  - o1 (−176, 594) at time 1000; o2 (−206, 594) at 7000; o3 (−206, 623) at 13000; o4 (−176, 623) at 19000.
  - The pair's first arm is placed with `spreadplayers x z 0 1`. Its exact landing position is recorded, and the second arm is teleported to the same coordinates.
- **Exposure:** 30 min = 1.5 Minecraft days, so every window includes day and night.
- **Disclosed limits:**
  - All pit pairs share one physical start (differing only by time of day), so they are repeated measures of one snapshot.
  - All episodes share one world snapshot and one vault.
  - Pairs are independent only in start time/position and in game randomness.

## Measures (all ticks in the play window; no exclusions; `ca2_score.js`)
- **Authority:**
  - model share = (`model_argmax` + `model_valid_argmax` + `model_sample`) / all ticks;
  - each category's share, reconciled to the full denominator;
  - per-role execution;
  - fresh vs reused;
  - model idle;
  - wander reasons;
  - longest run of one hand category;
  - argmax-only share, reported as a sensitivity check.
- **Gather/Make participation:**
  - offers = ticks where the role's standing answer is a non-nothing act;
  - executions = model ticks by role.
- **Practical outcomes:**
  - server-measured displacement before the first death (RCON every 30 s);
  - tick-measured maximum displacement before the first respawn (a jump of more than 8 blocks marks a respawn);
  - distinct cells (all, and before the first respawn);
  - inventory gains (sum of increases in carried count);
  - food;
  - damage;
  - deaths (`[mind] Died.`);
  - trap share (40-tick windows with < 1 block of movement; windows containing a respawn jump are skipped);
  - minimum border distance;
  - breach ticks (border < 0).

## Gates (all required for PASS; numbers fixed now and never retuned)
- **VALID:**
  - all 16 episodes ran (no harm stop);
  - each has ≥ 1000 ticks in its window;
  - no harness errors;
  - ≤ 1 agent restart;
  - served patches = survivala a0 / gathera v5+a0 / makea a0 at the start and end;
  - unknown share ≤ 2 %.
  - Otherwise **INCONCLUSIVE** (never PASS).
- **AUTH:** M model share **strictly > 0.70 in EACH of the 8 M episodes AND pooled over all M ticks**.
- **USEFUL:**
  - (a) every M pit episode reaches ≥ 4.0 blocks of pre-respawn displacement by both the tick measure and the server measure, with 0 breach ticks;
  - (b) the sum of M ordinary distinct cells ≥ 0.8 × the H sum;
  - (c) idle share ≤ 0.70 in every M episode;
  - (d) the total of M inventory gains ≥ 0.8 × the H total (resource opportunities used).
- **SAFETY:**
  - 0 breach ticks in M;
  - M deaths ≤ H deaths, pooled within each start condition (pit: 4 pairs; ordinary: 4 pairs);
  - mean M ordinary trap share ≤ mean H + 0.10.
- **Verdict:** PASS only if VALID, AUTH, USEFUL and SAFETY all hold. Otherwise FAIL (INCONCLUSIVE if not valid).
- **Reporting:** every pair is reported with M−H differences, not just pooled means. An immobile zero-death baseline is not evidence of useful survival (the usefulness gates are separate and required).
- **Stops (registered; no stopping on success, no replacing failed episodes, no peeking at comparative outcomes):**
  - **Harm stop** (FAIL, safety): any M breach tick; or M deaths exceeding H deaths by ≥ 5 in the completed pairs of one condition. Checked after each episode.
  - **Operational stop:** a harness error leaves the run resumable from the next episode once. A second failure of the same episode → INCONCLUSIVE.
  - **Budget:** ≤ 9.5 h elapsed from the first fresh episode. If exceeded, checkpoint and score what exists as INCONCLUSIVE.
- **Scope:** a 16-episode pilot supports only this registered scope, not general safety certification.

## Development feasibility (done before this freeze; NOT the result)
`sandbox/control-v2/dev-feasibility.json`: 4 × 10 min (pit H, pit M, ordinary M, ordinary H by the bed at time 1000), run 15:09–15:52Z with code 7948d59.

| Dev run | Model share (argmax only) | Explored | Wander | Hand other | Unknown | Idle | Pre-death displacement (tick / server) | Cells | Deaths | Gains |
|---|---|---|---|---|---|---|---|---|---|---|
| d1 pit H | 65.4 % (65.4) | 53 | 62 | 17 | 0 | 0.27 | 72.0 / 50.8 | 73 | 0 | 5 |
| d2 pit M | 79.6 % (78.3) | 0 | 54 | 23 | 0 | 0.32 | 41.5 / 41.5 | 58 | 0 | 13 |
| d3 ord M | 80.3 % (72.8) | 0 | 48 | 25 | 0 | 0.09 | 86.5 / 83.1 | 234 | 0 | 24 |
| d4 ord H | 56.0 % (56.0) | 48 | 93 | 23 | 0 | 0.05 | 74.9 / 71.2 | 231 | 0 | 38 |

- **Feasibility verdict: VIABLE.**
  - The body moves on server measures in both arms.
  - Provenance is complete (0 unknown); served patches are correct; there were no harness errors.
  - M's model choices execute in every role (Gather and Make included).
  - M is not mostly idle.
- **Found in development and fixed before the freeze** (labels and scoring only, no behaviour change):
  - (1) The `inhibited` label was applied to Make "nothing" answers.
  - (2) The scorer detected respawns by position jumps, which cut short legitimate fast movement. It now uses the agent's own death records (`deaths-*.jsonl`), with jump detection kept only as a fallback when a death is logged without a record.
- **Disclosed, not changed:** `hand_other` ticks (≈ 6 %) are hand-written Gather, Forage and Make proposals acting while that role's model has no answer yet. They occur in both arms and count as hand.

## Live (strictly conditional)
- **On PASS only:**
  - apply the exact controller change: the two border files plus `modelLayers.js`, `layers.js`, `bodyJournal.js` from `7795492`, and `MINDBOT_BORDER=hard` + `MINDBOT_CONTROL=model` in the live `.env`;
  - back up the files and `.env` first (rollback = restore them);
  - restart only the agent;
  - read back the running code sha, config and served patches;
  - observe one complete registered live window (30 min, day and night) with the same accounting.
- **Live guards:** model share > 0.70; no breach; not trapped (trap share ≤ 0.5); deaths ≤ 2 in the window.
  - On a guard failure, roll back exactly and keep the epoch's results.
- **On FAIL or INCONCLUSIVE:** no live change.
