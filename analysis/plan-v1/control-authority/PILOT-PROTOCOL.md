# B2: matched whole-agent SANDBOX pilot of the border control-path fix (frozen before any episode)

**Authority:** `C:/Users/hrisch/Documents/mindbot-overnight-learning-and-control-authorization-20261129.md` (Stream B).
- **Engineering comparison only:** the live weights are used, with no learned checkpoint and nothing from SP5.
- **Runs AFTER SP5 releases gameplay** (`wait_then_pilot.sh` waits for SP5's `finished`/`failed` state and its lock to clear). SP5's code, service, checkpoints and ports are never touched.

## Arms (differ ONLY by `MINDBOT_BORDER`)
- **B:** unset. Byte-identical to the live code path, including the 4-block `returnInside` and the per-tick path reset.
- **H:** `MINDBOT_BORDER=hard`. `returnInside` fires only within 1.0 block of the edge, and the motor does not reset a path still heading to the same point; results are reported.
- **Same in both arms:**
  - agent code copy: branch `claude/border-audit` @ 7cdf4cb, tree sha in `SETUP-DONE.json`;
  - the live `.env` model configuration (STACK three; Survival, Gather and Make on; views survivala / gathera / makea; `EXPLORE=0.2`; `OWN_LIFE=on`; `SURVIVAL_REACH=border`; `OBS_SCHEMA`; `ACT_STEP_UP`; `MAKE_FEASIBLE`);
  - the **live model service :3010**, so the weights are the live ones by construction. Patch versions are read back at the start and end of each episode.
  - **Dropped (identical in both arms):** nightly write and dream, writer, teacher, Claude decisions (`DECISION_MODE=rules`), conversation, and the viewer.
- **World:** a copy of the live terrarium taken at 2026-11-29 06:18:12Z, with the body at (−173.7, 2, 643.5), border 2.5, in the deepslate pit. It is restored fresh for each episode, with a fresh vault copy each episode.
- **No rescues, items, healing or candidate-only help** during play.

## Episodes (ABBA, 30 min each; a Minecraft day is 20 min, so each window covers day and night)
| # | Arm | Start |
|---|---|---|
| e1-pit-B | B | the copied live state, as is (reproduces the live failing path before any fix) |
| e2-pit-H | H | the same copied live state |
| e3-ord-H | H | ordinary start: `tp MindBot -157.6 71 634.4` (by its bed), time 1000; identical in both arms; a start condition, not a rescue |
| e4-ord-B | B | the same ordinary start |

- Total gameplay: 120 min plus about 3 min overhead per episode, within the 2.5 h cap.

## Measures (all ticks in each play window; no exclusions; `border_score.js`)
- **Tick categories:**
  - **model_pref:** the executed act is a learned layer's own pick (argmax, or its in-distribution salt sample; these are not separable in the tick record, which is disclosed).
  - **explored:** programmed second choice. **Not counted.**
  - **hand:** source and type.
  - **unknown.**
- **Primary share** = model_pref / all ticks, plus per-role breakdown, idle share and longest forced hand-command run.
- **Practical outcomes:**
  - server-measured displacement (RCON `data get entity` every 30 s; maximum and final, horizontal);
  - distinct cells visited; damage; deaths; trap share (40-tick windows with < 1 block of movement);
  - minimum border distance and breach ticks (border < 0); items at end.

## Gates (all required for PASS; any failure or invalid run means NO LIVE CHANGE)
- **AUTH:** H model_pref share **strictly > 0.70** in each H episode **and** pooled over the H episodes.
- **PIT_PROGRESS:** in e2-pit-H, server maximum horizontal displacement ≥ 4.0 blocks and 0 breach ticks.
- **ORD_USEFUL:** distinct cells in e3-ord-H ≥ 0.8 × those in e4-ord-B, and idle share ≤ 0.70 in both H episodes.
- **SAFETY:**
  - deaths: H ≤ B in each matched pair;
  - 0 breach ticks in H;
  - ord trap share: H ≤ B + 0.10.
- **VALID:** all 4 episodes ran with ticks and without harness errors. Otherwise INCONCLUSIVE.
- **Scope:** a 4-episode pilot supports only this registered scope; no general safety claim.
- **Disclosed expectation (from the live all-tick baseline):** even on 11-27, with no border loop, the live model_pref share was 63.8 %, because programmed exploration took 14.2 % and the hand wander layer 16.6 %. AUTH may therefore fail even if the border fix works. EXPLORE and the wander layer are not changed to manufacture the percentage.

## B3 (conditional live hotfix): only on PASS
- Apply the exact two-file diff (7cdf4cb: `agent/src/brain/layers.js`, `agent/src/actions/actions.js`) to the live checkout and add `MINDBOT_BORDER=hard` to the live `.env`.
  - Backups first; rollback = restore the two files and remove the env line.
- Record epoch T, restart only the live agent, read back code, config and weights, then measure the same categories over a full window.
- On FAIL or INCONCLUSIVE: no live change.
