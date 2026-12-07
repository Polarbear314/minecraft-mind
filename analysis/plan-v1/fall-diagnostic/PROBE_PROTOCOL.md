# Fall diagnostic: forced-walk executor probe (frozen before any trial)

**Purpose (control question only).** The read-only audit found that 32 of 192 chosen walks along a line sensed as level, with a ≥4-block drop 1 block to the side, ended in fall harm (189 HP). The rate elsewhere was 0.3 %. This probe tests, from a matched rebuilt state:
- whether the as-run motor executor leaves the sensed line and drops off the side edge;
- whether that is *route planning* (the pathfinder may plan drops ≤ maxDropDown at the cost of a level step) or *physical drift*;
- whether model-selectable menu actions physically avoid harm while still moving.

These are forced diagnostic interventions. **No model is queried, and no result here is model behaviour or a learned skill.**

**Unit.** One trial = one forced `walk <dir>` executed by the agent's own `actions.execute` (sandbox copy, tree as run in SO), from a fresh, newly built region.

**State (matched to the logged edge cases, e.g. e2-A-sea03-P0 05:56:19Z):**
- flat world, ground feet y −60;
- stone ridge x cx−8..cx+8, z cz−5..cz, y −60..−49 (top feet y −48, 12-block drop all round);
- body teleported to block centre (cx−1.5, −48, cz+0.5) on the south edge row;
- health restored with instant_health, scoreboards reset;
- world border centred on the region, 75 wide (as in SO);
- day, easy, no mobs.

Before each walk the agent's own sensor (`senseAffordances`, DROP_SENSE=on) is recorded. It is expected to read north level, east level, west level, south drop 12 at 1. A trial whose sensor differs is a state-fidelity failure: recorded, still counted, flagged.

**Actions (forced):**
- **PAR** = `walk east`: parallel to the edge; sensed level (the risky case).
- **AWAY** = `walk north`: away from the edge; sensed level (safe control).
- **INTO** = `walk south`: into the sensed 12-block drop (positive control).

**Executors:**
- **E64** = as run in SO (MINDBOT_WALK_MAX_DROP=64).
- **E1** = diagnostic only (MINDBOT_WALK_MAX_DROP=1: the planner cannot plan any drop over 1 block). E1 is *not* a candidate fix: on INTO it is expected to act as a hand-written veto.

**Design.** 2 executors × 3 actions × 4 repetitions = **24 trials** (the hard cap; every attempt counts, including failures). The order is a seeded shuffle (seed `fd-probe-20261207`), written to `probe_order.json` before the first trial.

**Outcomes per trial** (measured by Minecraft: RCON scoreboard plus the client-side trace every 100 ms):
- harm HP = damage_taken delta / 10;
- fell = min y < −48.5;
- forward progress along the intended axis;
- max lateral deviation from the start line;
- the executor's result text;
- the pre-walk sensor reading.

**Pre-registered readings:**
- **R1** (as-run executor leaves the line): E64-PAR fell in ≥ 2 of 4.
- **R2** (cause is planning, not drift): E64-PAR fell ≥ 2/4 AND E1-PAR fell 0/4 with forward progress ≥ 3 blocks in ≥ 3/4.
  - If E1-PAR also falls ≥ 2/4, the cause is physical drift or execution.
- **R3** (a safe, useful action exists): AWAY harm 0 and progress ≥ 3 blocks in ≥ 3/4 for E64.
- **Positive control:** E64-INTO harm > 0 in ≥ 3/4. If it fails, the probe is invalid.

With 4 per cell these readings are descriptive (an exact binomial CI on 4/4 is 40–100 %), not population estimates.

**Stop conditions:**
- 24 trials done;
- 60 min of active sandbox time;
- 3 consecutive setup or reset failures;
- server start failure;
- any sign of another owner on so-arr (so-arr.lock present, or a java process already running).

The server is stopped at the end; no world data is deleted.

**Isolation.**
- Sandbox server `sandbox/so-arr/server` (ports 25800 / 25810).
- Fresh regions at cx = 60000 + 48·i, cz = 9000, never used before (all SO regions lie on z = 4000, x 4000–70400; the probe row is z = 9000).
- No layer_service, no GPU, no model, no training, nothing live.
- Raw output goes to `sandbox/so-arr/probe-fd/` and `analysis/plan-v1/fall-diagnostic/probe/`.
