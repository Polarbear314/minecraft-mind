# MindBot fall-observability and control diagnostic: result, 2026-12-07

**Status: COMPLETE (diagnostic only).** No training, no adapter, no model query in the probe, no GPU, nothing live, no Codex. The completed Survival-only (SO) study and its verdicts are unchanged.

Brief: `Documents/mindbot-fall-diagnostic-mission-20261207.md`

| Item | Value |
|---|---|
| Branch | `claude/survival-only` (worktree `minecraft-mind/.claude/worktrees/survival-only`) |
| Folder | `analysis/plan-v1/fall-diagnostic/` |
| Freeze commit | b8735b3: audit plus the probe protocol, frozen 17:58:30Z, before any trial |
| Checkpoints | Read only: p0 = mc3 Survival (e2c85d3c…), s6 = `survival-so-s6.pt` (918cf0ff…). Neither was loaded by the probe. |
| Probe use | 24 of the 24 allowed trials, 0 failed. 3.2 min of active sandbox time. Total diagnostic about 90 min. |

## Direct verdicts

| Question | Verdict |
|---|---|
| Observation: hazard on the chosen walk line | **Observable sufficiently.** |
| Observation: harm from the route the walker actually takes | **Missing or inaccurate. Mechanism uncertain.** |
| Avoidance actions | **Physically available.** |
| Model choice vs sensed hazards | **Measured: already strongly avoids them.** |
| Cause of the off-line falls (planning vs drift) | **Untested and unresolved.** The probe did not reproduce them and could not have: 4 trials were too few for an event that happens about 17 % of the time. |
| Next fall-learning (training) experiment | **NO-GO now.** One small no-training engineering check is justified, at the user's choice (see the end). |

## 1. Observation (read-only audit of all 165 SO episodes, 4,442 walk ticks)

These numbers come from the completed SO runs, not from new play:
- 2,783 Survival walks in the fall fields (A, U and C families, no zombies, so all damage is fall damage);
- each was joined to the exact question the model saw (via `prov.q`), the sensor reading at tick time, and RCON ground truth every 0.5 s. The walk window runs from the tick to the next tick plus 1 s.

**Is the information delivered, and is it fresh?**
- The question states, for each compass line, the largest drop within the 4-block walk and its distance (`senseGround`, `groundWords`).
- Question age at action was about 1 ms; 0 of 2,783 questions were stale relative to the tick's sensor.
- When the walk moved at least 3 blocks, the sensed harm on the chosen line, max(0, drop − 3), equalled the real damage in 1,547 of 1,592 walks (97.2 %), and was within 1 HP in 1,559.
- Sensed-harmful lines produced harm in 34 of 41 walks; 6 did not; 1 walk stopped early.

**Where the cue fails:**
- 39 of 2,742 walks on a line sensed as safe (1.4 %) caused harm: **213 HP, 49 % of all fall-field harm**.
- In the scored Stage 2 hazard fields the share was **85 %**: parent 92 of 109 HP, s6 100 of 138 HP.

I checked the examples one at a time (e2-A-sea03-P0, e2-A-sea05-S6), comparing RCON positions with the sensor:
- The body was on a ridge with "south a drop of 12 blocks 1 block away".
- It walked east or west, along a line sensed as level.
- Mid-walk it moved about 1.3 blocks sideways within 0.5 s, into the drop column, and fell 12 blocks (8 HP).

So the question describes the straight compass line. It does not describe the route the walker actually executes.

**Is a predictor still visible to the model?** Partly. Among walks on safe-sensed lines:

| Situation | Harmful walks | Rate |
|---|---|---|
| A side direction had a drop of 4+ blocks 1 block away | 32 / 192 (189 HP) | **16.7 %** |
| Side drop 2 blocks away, or a drop 1 block behind | 1 / 253 | 0.4 % |
| Neither | 6 / 2,297 | 0.3 % |

The side-edge cue is in the question text, so the risk can in principle be learned. The route itself is not shown.

Neither of the obvious dynamics explains the falls:

| Factor | Harm rate |
|---|---|
| Previous walk was a reversal | 15.1 % (n 126) |
| Previous walk was in the same direction | 22.6 % (n 31) |
| Start centred in the block | 17.1 % |
| Start off-centre | 15.4 % |

**What logs cannot show:**
- the pathfinder's planned nodes;
- client-side velocity;
- per-tick control state.

So, from logs alone, it cannot be decided whether the sideways step is a planned drop route or physical drift.

Code facts:
- In SO the pathfinder could plan any drop up to 64 blocks (`MINDBOT_WALK_MAX_DROP=64`).
- A drop costs the same as a level step (`getMoveDropDown`: cost 1).
- The goal was `GoalXZ` (any height).

These make a planned drop route possible. They do not prove it happened.

## 2. Control

**Baseline model choices** (no intervention). In questions where both a sensed-hazard walk and a sensed-safe walk were on the menu:

| Arm | Questions | Mean probability per hazard direction | Mean probability per safe direction | Questions where the hazard probability was lower |
|---|---|---|---|---|
| p0 | 722 | 0.060 | 0.269 | 96.8 % |
| s6 | 300 | 0.055 | 0.240 | 95.7 % |

- In 67 of the 73 harmful walks, a sensed-safe walk was on the same menu; `stay` is always on it.
- So the model mostly avoids lines it can see are dangerous already. In the scored Stage 2 hazard fields, choosing a sensed-hazard line cost p0 17 HP (3 walks) and s6 38 HP (10 walks).

**Forced-walk probe** (diagnostic intervention, not model behaviour; protocol `PROBE_PROTOCOL.md`, raw data in `probe/trials.jsonl`):
- Setup: the agent's own `actions.execute` and its own sensor, on a rebuilt 12-block ridge, in 24 fresh regions, body at block centre on the south edge.
- The sensor matched the logged state in 24 of 24 trials.
- 2 walkers × 3 forced walks × 4 repetitions, in seeded random order.

| Cell | Fell | Harm | Forward progress | Reading |
|---|---|---|---|---|
| E64 (as run) INTO (walk south into the drop) | 4/4 | 8 HP each | 4.2–4.5 | Positive control valid |
| E64 PAR (walk east along the edge) | **0/4** | 0 | 3.9–4.5 | **R1 not met** (pre-registered ≥ 2/4) |
| E64 AWAY (walk north, away from the edge) | 0/4 | 0 | 2.89 each | **R3 not met as written** (progress threshold 3.0) |
| E1 (diagnostic: planner drops ≤ 1) INTO | 0/4 | 0 | 0 (stopped at the edge after 0.8) | Acts as a veto, as expected; not a candidate fix |
| E1 PAR | 0/4 | 0 | 3.9–4.8 | — |
| E1 AWAY | 0/4 | 0 | 2.89 each | — |

**Interpretation:**
- Every safe forced walk was physically safe and moved the body 2.9–4.8 blocks. So harmless, useful movement exists on the menu: walking away from the edge, or along it from a still, centred start.
- The as-run walker did **not** step off the side from a static, centred start. So the logged 16.7 % edge falls were **not reproduced**, and R2 (planning vs drift) could not be evaluated.
- **Design limitation, stated plainly:** if the true rate is 16.7 %, the chance of seeing 0 falls in 4 trials is 0.48. The exact 95 % CI on 0/4 is 0–60 %. So the probe could neither confirm nor reject the logged rate. I should have sized it to the logged rate before freezing it.
- The AWAY threshold miss (2.89 against 3.0) is reported as a miss. It comes from the walk ending within 1 block of its goal, with a 1-block sideways offset. It caused no harm.

**Attribution:** measured for the choice itself, from logs, with the menu, probabilities and outcomes. The off-line falls are **not attributable to the model's choice of direction**: the chosen line was sensed and actually was level. They are executor outcomes that the model can at best *predict* from the side-edge cue.

## 3. Why the SO fall update had little to work with (evidence, not proof)

- Classes as SO's critic saw them (chosen-line ground only), on the col split it trained on:
  - line_hazard: 18 of 19 harmful in train (5.95 HP), 6 of 9 in dev;
  - line_safe: about 0 harm.
- The side-edge situation that dominated the Stage 2 harm was nearly absent from training: 11 train walks (3 harmful) and 5 dev walks (0 harmful).
- s6 was trained to lower a probability of choosing a hazard line that was already about 0.06 per direction. The edge-parallel falls were labelled `walk:level`.
- In the Stage 2 hazard fields, s6 actually took *fewer* edge-parallel safe-line walks than p0 (54 vs 121), but more of them ended in harm: 15 (94 HP, 28 %) vs 13 (77 HP, 11 %). Most of s6's non-significant worse trend comes from these walks. Why their hit rate differs is unexplained; it could be position or dynamics, and the counts are small.
- This is consistent with "no target for the dominant harm". It is not a proven cause.

## 4. Mission check for any next learning test

| Requirement | Current interface |
|---|---|
| Observable choices | Yes for chosen-line drops. Route harm only through a side cue with a 17 % hit rate, and rare in the model's own data. |
| Executable choices | Yes: safe walks and `stay` work physically. Probe: 0 harm in 16 safe forced walks. |
| Real outcomes | Yes: RCON-measured. |
| Model control > 70 % | Already met in SO: 0.88–0.96. |
| Zombie retention on the same weights | Required again; SO showed it is achievable (RETAINED). |
| No script or veto | E1, or any drop cap, is a hand-written veto and must not be used as the fix. |

A sensor or motor repair would be engineering, not learning, and must be reported that way.

## Smallest justified next decision

**NO-GO for another fall-learning (training) experiment in this interface now.**
- About 85 % of scored fall harm came from walks the model could not see as dangerous on the line it chose.
- The mechanism of those off-line drops is unresolved.
- The model's own experience barely contains them.

A fit now would repeat SO's situation: little target, and an executor confound.

**Single smallest successor, if the user wants one (engineering, no training, no model, no GPU):**
- **What:** one passive instrumentation check. Log the pathfinder's planned path nodes and the per-tick position and velocity for each walk, then replay the logged edge-parallel situations with matched dynamics: the start position and previous walk taken from the real log rows, rather than a still, centred start.
- **Size:** large enough to see a 17 % event, for example 30 trials (P(0 falls | 17 %) < 0.005).
- **Question:** are the side drops planned routes or drift?

Only after that would the user decide between:
- (a) making the walker follow the sensed line faithfully — an engineering repair, to be disclosed as such, that removes no drop the model chose; or
- (b) adding the side-edge cue to the learning target.

Either must then pass the same obligations before any fall-learning test:
- the model's own real experience only;
- the same updated weights evaluated on fresh fall scenarios **and** fresh zombie retention;
- authority above 70 % of all ticks;
- fresh independent seeds;
- no skill-specific script or veto.

## Files

- **Audit:** `audit_fd.js` → `audit.json`, `walks.jsonl` (4,442), `questions.jsonl`; `edge_fd.js` → `edge.json`; `reversal_fd.js` → `reversal.json`; `target_fd.js` → `target.json`.
- **Probe:** `PROBE_PROTOCOL.md`, `PROBE_FROZEN.json`, `probe_fd.js` → `probe/probe_order.json`, `probe/trials.jsonl` (24, with full 100-ms traces and sensor readings), `probe/probe.log`; server log at `sandbox/so-arr/probe-fd/server.log`.
- **Commands:**
  - `node audit_fd.js`
  - `node edge_fd.js`
  - (freeze)
  - `node probe_fd.js` (17:58:39–18:01:50Z; server started and stopped by the harness)
  - `node reversal_fd.js`
  - `node target_fd.js`
- **Resources:** the java server is stopped and so-arr.lock was never taken; no GPU use.
