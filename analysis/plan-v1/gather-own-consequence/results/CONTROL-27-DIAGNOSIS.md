# Why the creature's own model choice drove only 27.8 % of ticks: diagnosis (2026-11-30)

**Scope: read-only CPU audit.** No code, configuration, runtime, trial or deployment change came from this question.

**Data:**
- Source: mindbot-phase2 f7088db, the same code the sandbox creature runs (plus an observe-only tracker).
- Trace: the Stage A diagnostic run `sandbox/goc/diag/diag-1` (12 episodes × 120 s, 938 ticks). It is diagnostic only and never training data.
- The running Gather collection and its outcomes were NOT read.

**Scripts.** The commands are inline in this session; the numbers are reproducible from `ticks-*.jsonl` and `agent.log` in that folder.

## 1. Every tick, reconciled (observed)

| Who chose the executed act | Ticks | Share | Detail |
|---|---|---|---|
| **Model own top choice (argmax, p ≥ 0.35)** | 261 | **27.8 %** | Survival 192, Gather 63, Make 6 |
| Model-distribution sampling | 0 | 0 % | not used in this code |
| Programmed second choice (EXPLORE 0.2) | 104 | 11.1 % | Survival 79, Gather 20, Make 5; forced, never counted as model preference |
| Cached answers | (all model ticks) | — | Every model tick acts on a standing answer to an earlier observation (median age 0.87 s, max 15 s). This is how the code works, not a separate category. |
| Ties / unknown | 0 | 0 % | |
| Hand: Wander (explore 456, jump 24, dig 23, place 20, other 3) | 526 | **56.1 %** | Hand-written fallback; acts when every role above it is quiet |
| Hand: Gather (no fresh model answer) | 41 | 4.4 % | The Gather answer was missing or stale, so the hand-written Gather proposal acted |
| Hand: Survive reflex (returnInside, border) | 4 | 0.4 % | Emergency floor |
| Hand: Shelter | 1 | 0.1 % | |
| **Total** | **938** | 100 % | |

The earlier "hand_other 60.7 %" is Wander 56.1 % + hand Gather 4.4 % + Shelter 0.1 %.

**Motor execution, per winning layer.** Wander "explore" sets a walk goal and returns no result (456 ticks unverified by the body).

| Winning layer | ok | failed | no result |
|---|---|---|---|
| Gather | 80 | 0 | 44 |
| Survival | 53 | 53 | 165 (seekFood) |
| Wander | 67 | 3 | 456 |
| Make | 12 | 0 | 0 |

## 2. Why Wander takes 56 % (observed)
Wander wins only when Survive, Survival, Make and Gather are all silent. Of the 526 Wander ticks, **335 (64 %)** have one cause:
- Survival's model answer was a confident, not-gone, not-explored **"eat" while the food bar was full (20/20)**.
- The body refused: all 50 executed eats failed with "I was too full to eat".
- After 5 refusals in a row, the arbiter's set-aside rule (`layers.js` REFUSALS 5, SET_ASIDE_MS 2 min) shelved "eat" for 2 minutes. This happened 10 times in agent.log.
- During those 2 minutes Survival's "eat" answer is nulled, Make and Gather mostly said "nothing", and Wander took the tick.

**Logging gap.** The set-aside is NOT recorded in the tick log (`action.setAside` is never written by the journal). So the trace showed these ticks as "valid Survival pick lost to Wander". This is a logging defect, not a hidden arbiter.

**Why food was full.** 936 of 938 ticks had food 20. That comes from my arranged episode start (saturation top-up every 120 s), a sandbox artifact. In live the creature usually sits at food ~11, where eating is valid.

**But the model choice is also poor.** At full food Survival a0 chose "eat" on 551 of its 894 answers (62 %), although its situation text states the food level. So the menu offers an act the body cannot do, and the untrained Survival a0 picks it anyway.

**The other 185 Wander ticks:**

| Survival | Gather | Ticks |
|---|---|---|
| explored, second choice "nothing" | nothing | 56 |
| nothing | nothing | 43 |
| explored | gone | 17 |
| nothing | gone | 17 |
| explored | explored | 13 |
| gone | nothing | 12 |
| other combinations | | 27 |

These are genuine abstentions ("nothing"), forced second choices that were "nothing", or picks that vanished before acting ("gone").

## 3. Why Survival and Gather choices lose (observed)

### Survival (894 answers on ticks)
| Status | Ticks |
|---|---|
| won with own choice | 192 |
| won with forced second choice | 79 |
| eat shelved by set-aside (the invalid act above), Wander took the tick | 335 |
| eat shelved by set-aside, Gather took the tick | 52 |
| eat shelved by set-aside, the Survive reflex took the tick | 2 |
| second choice "nothing" | 103 |
| chose "nothing" | 83 |
| no fresh answer | 44 |
| pick gone | 30 |
| p < 0.35 | 18 |

All 389 "valid pick lost" ticks were shelved eats. No valid, executable Survival pick lost arbitration.

### Gather (894 answers on ticks)
| Status | Ticks |
|---|---|
| chose "nothing" | 484 |
| pick gone before it could act | 153 (item already collected, block already broken, or body moved) |
| explored second choice lost or "nothing" | 131 |
| won with own choice | 63 |
| won with forced second choice | 20 |
| no fresh answer | 44 |
| confident pick lost to Survival | 40 |
| confident pick lost to Make | 1 |

### Make
"nothing" on 802 ticks: nothing to craft. This is intentional abstention; Make won 11 ticks.

### Intentional abstention vs invalid or inaccessible action

| Kind | Ticks | Examples |
|---|---|---|
| **Intentional abstention** | ≈ 1,369 role-answer ticks | "nothing" picks: Survival 83, Gather 484, Make 802 |
| **Invalid or inaccessible** | | Survival's eat at full food (551 answers, 335 shelved ticks, 50 failed executions); "gone" picks (Survival 30, Gather 153, Make 31); Survival's failed digs and placements (3 of the 53 failures) |
| **Forced exploration ending in "nothing"** | ≈ 274 role-answer ticks | Survival 103, Gather 131, Make 40 |

## 4. Facts vs hypotheses
**Observed** (counts above):
- The 27.8 % split.
- The eat → refusal → set-aside → Wander chain.
- The logging gap.
- Full food on 936 of 938 ticks.
- Exploration at 11.1 % of ticks.

**Hypotheses** (not tested):
- (H1) Without the full-food artifact, or with "eat" offered only when the body can eat, Survival's 335 shelved ticks would go to its next choice. Its other common picks are "look for food" (seekFood) and "nothing", so authority would rise. Productive value is uncertain: seekFood at full food is model-chosen wandering.
- (H2) In LIVE the mechanism differs. Food is ~11, so "eat" is valid. A peer session reports the live body motionless for about 31 h, with the Survive floor's returnInside (border) choosing 2,353 of the last 3,000 ticks and no model decisions. That is a different, floor-level monopoly.

## 5. The smallest plausible SANDBOX-only change (specified, NOT implemented)
**C1 (body feasibility, no policy).** Survival's menu offers "eat" only when the body can actually eat (food < 20). This is the same kind of rule as the existing `MAKE_FEASIBLE` (offer only what the body can do) and is flagged, sandbox-only.
- It removes an impossible option. It does not choose for the model and does not touch any emergency: Survive's reflexes (border return, creeper/fear flee, hazard avoid, starving eat) stay first.
- **Plus logging-only:** write the set-aside list and nulled role into the tick log.

**Upper bound in the diag.** If all 335 shelved ticks became Survival own-choice ticks: (261 + 335) / 938 = **63.5 %**. That is still under 70 %, because forced exploration alone is 11.1 %.

**C2 (only if C1 is insufficient; a learning-design trade-off, declared separately).** Exploration limited to the role being learned (Gather keeps EXPLORE 0.2; Survival and Make 0). Survival's 79 forced wins and 103 forced "nothing" ticks become own choices. Upper bound in the diag ≈ (261 + 335 + 79 + some of 103) / 938 ≈ 72–80 %.
- This is how control-v2 reached 78.8 %. But control-v2 also removed the SURE gate and used valid-argmax, so its harm cannot be attributed to one factor (§6).

**What is not proposed:**
- removing the Wander fallback;
- converting "nothing" into a model-chosen idle to inflate authority;
- removing the SURE gate;
- removing any emergency reflex;
- reusing control-v2's M controller.

## 6. Control-v2 compared (it already failed; no reuse, no relabelling)
**Its bundle, tested as one unit:**
- the M controller (model-first);
- programmed exploration off;
- valid-argmax (best valid act when the argmax is gone);
- no SURE gate;
- the border fix.

**Results:**
- Authority 78.8 % pooled, but one episode at 59.7 %.
- FAIL by the registered harm stop: night pit deaths M 13 vs H 3, mostly repeated zombie kills at respawn.
- Ordinary coverage 0.49× and resources 0.62× of H; trap share 0.44 vs 0.22.

**What it shows:**
- High authority is reachable with these weights.
- Executing Survival a0's own argmax at night is unsafe.
- Which bundled factor caused the deaths is unidentified.

**Difference from C1.** C1 changes no arbitration, gate or exploration. It only removes an act the body cannot perform. C2 overlaps with one of control-v2's factors (exploration off), so it must be tested separately with the same harm rule, including night starts.

## 7. A matched, safe trial for C1 (and C2 only if C1 fails), specified, not run
**Arms:**
- H = unchanged live-equivalent creature.
- F1 = H + C1.
- Optional F2 = F1 + C2, run only if F1's genuine share is ≤ 70 %.

**Starts.** The same seeded starts per arm, ABBA job order, and one world snapshot copy per job. Day starts with food 11 (live-like), not saturation, plus night pit and ordinary starts as in control-v2. 16 episodes per arm.

**Primary (all ticks):** genuine model own-choice share > 70 % per arm pooled and ≥ 60 % per episode. Explored, hand and unknown never count.

**Productive** (must not fall below H × 0.8):
- resource gains;
- coverage;
- Gather owned acquisitions (server-confirmed tracker);
- food at episode end.

**Safety:**
- deaths: the same registered harm stop as control-v2 (excess ≥ 5 stops);
- trap share ≤ H + 0.10;
- water/lava ticks.

**Logging:** the set-aside fix, and every nulled proposal with its reason.

**No live change on any result.**

## 8. What is active or paused, and the effect on collection
**Active:**
- The authorised Gather own-experience collection (sandbox `sandbox/goc`, ports 25569/25579, service :3016 with live-identical weights), resumed 06:06Z after the 06:02Z Windows restart/shutdown attempt. Job 3 of 9.
- write.lock held by gather-own-consequence.

**Not affected by this audit.** Read-only; it read only `diag-1`.

**Relevance to its results.** The collection runs the same frozen arrangement (saturation top-up), so the same eat-set-aside dynamics occur there. Gather's opportunities partly arise in the 2-minute windows when Survival's "eat" is shelved. This is identical for parent and candidate in Stage C. It will be disclosed in the Gather report, not changed mid-protocol.

**Live:**
- The live server and agent have been DOWN since the 06:02–06:03Z restart/shutdown attempt. This session restarted nothing live.
- The live :3010 model service is still up.
- Live weights: survivala a0, gathera v5+a0, makea a0, unchanged.

**Paused / not started:** no C1/C2 code, no trial; this awaits a user decision.

END_CONTROL_27_DIAGNOSIS
