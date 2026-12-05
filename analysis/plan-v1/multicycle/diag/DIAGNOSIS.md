# MC follow-up D1: fall-path diagnosis (2026-12-04, offline, read-only)

> **Correction (2026-12-04, same day).** The tick log's `pos` is written by the journal *after* the act (`bodyJournal.observe()` runs
> after acting and reads the live entity vector). `ts` and `aff.ground` are from decision time.
> - The first version took the walk's start (and the question's position) from that post-act `pos`. Both scripts now use the previous
>   tick's `pos` as the decision position.
> - The class-mismatch findings (1, 2 and the 62 %) do not use positions and are unchanged. The median move between the question and
>   the walk is unchanged (3.1 blocks).
> - Sections 3 and 5 were re-run. "Asked 1.16 s before" is the answer's age at use; the question was asked earlier still.

The user chose "Diagnose fall paths" after MC finished. This is an **offline** analysis of the existing MC arranged-episode logs:
plans col1–3, eval1–3 and confirm, all arms.
- No server, GPU, adapter, world, protocol or verdict was touched.
- Scripts: `diag_fallpath.js`, `diag_stale.js`.
- Outputs: `diag/fallpath-*.json*` and `diag/stale-*.json*`.
- Descriptive only.

## Finding: the main cause is decision latency, not compass-line blindness

The MC result (§6) guessed that fall harm comes from walks the compass-line sensor calls level. Likely sources were pathfinder routes
that leave the line, edge geometry, and landings. **That guess is corrected here.**

**1. The sensor is highly predictive when read at the tick the walk runs.** Survival model walks (12,230; the `rows_mc.js` inclusion
rule) were classed by the tick's own `aff.ground[dir]`.

| Ground at execution | Walks | Fall harm | HP per walk |
|---|---|---|---|
| fall (≥4, near) | 422 | 1,457 HP | **3.45** |
| fallfar | 117 | 62 | 0.53 |
| small | 983 | 330 | 0.34 |
| wall | 2,211 | 139 | 0.06 |
| level | 8,486 | 154 | **0.02** |

Walks the sensor truly calls level carry 7 % of walk fall harm.

**2. The model is asked about an earlier position.**
- Survival questions are fire-and-forget. `modelLayers.js` `consider()` says: "the body doesn't wait"; "an answer is always to an
  EARLIER observation".
- Each answer is used once (uses = 1 on all 12,230 walks). The answer was a median 1.16 s old (p90 2.7 s) when the walk ran; the question was asked before that.
- In that gap the previous walk was still moving the body: median 3.1 blocks (p75 4.0, p90 4.7) between the asking tick's decision
  position and the walk's decision position.
- The question's ground words (the critic's class, `rows_fall.classOf`) agree with the ground at execution on only 82 % of walks.

**3. The disagreeing walks carry most of the harm.**
- 2,182 walks (17.8 %) had a question class that differs from the class at execution. They carry **1,333 of 2,147 HP (62 %)**.
  Of these, 1,705 walks (841 HP) have a measured move of ≥ 0.5 blocks between the question and the walk.
- Walks whose question said "level" but where the ground at execution was a sensed ≥4 drop: 171 walks, 760 HP, **4.44 HP per walk**.
- This is the critic's "level walks ≈ 0.14–0.25 HP" cell in §6. The cell was not level ground; it was mislabelled by latency.

**4. Learning worked on what the model saw; latency undid it.** Drop share by plan and arm:

| Plan:arm | Drop share as asked | Drop share at execution | Walk fall HP | HP on stale-mismatch walks |
|---|---|---|---|---|
| confirm:f1 | 5.4 % | 5.1 % | 125 | 53 |
| confirm:mc3 | **0.4 %** | 2.8 % | 129 | **93** |
| eval3:mc2 | 0.9 % | 3.6 % | 135 | 116 |
| eval3:mc3 | 0.4 % | 2.9 % | 124 | 112 |

- mc3 almost never chooses a walk into a drop it is told about. About 3 % of its walks still execute into drops it was never told
  about, and the harm moved to them.
- The class critic, the fits and the scoring were sound for the question the model was shown. The question was about a place the body
  had already left.

**5. Path geometry is real but secondary to labelling.**
- Over all 446 fall-damage events (2,379 HP), 92 % follow a Survival model walk.
- Fall onset was measured relative to the walk's start and compass line. For walks sensed as a fall at execution: 53 events (325 HP) in
  the corridor, 199 (994 HP) off-line (lateral > 0.8), 36 behind, 7 overshoot.
- So the pathfinder (an XZ goal with the raised drop limit 64) often reaches the sensed drop off the exact line. The sensor still told
  the body that this direction drops.
- Sensor blindness alone (no compass direction sensed any drop) accounts for 21 events / 79 HP.

## What this implies (not acted on)

A both-arms, isolated **interface repair** is evidence-backed: observation–action consistency for Survival walks. Options:
- **R1 (preferred):** if the body has moved more than 0.5 blocks (or changed Y) since the question's observation, the walk answer does
  not act. The layer asks again from the current position, and the body waits.
  - This is not a handwritten skill. It decides nothing about drops; it only keeps the question and the act about the same place.
  - Cost: more wait/held ticks, which count in the authority denominator. Fewer, slower model walks.
- **R2:** ask synchronously for every Survival walk. Simpler, but slower.
- Not supported by this evidence: path-drop sensing (secondary), or any change to the critic.

**Caveats:**
- These are associations under each parent's own state distribution. They do not show that R1 would cut harm.
- Waiting has costs, such as idling near zombies at night.
- Testing R1 needs new arranged episodes on both arms. That is a new trial, not authorized by the MC brief, and is awaiting the user.
