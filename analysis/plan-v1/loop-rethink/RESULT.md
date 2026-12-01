# MindBot learning-loop rethink: RESULT (2026-11-30 15:50Z → 2026-12-01 01:03Z)

**Session:** "MindBot — learning-loop rethink 2026-11-30".
- Worktree `.claude/worktrees/recursing-colden-0f7e92` (docs/runner).
- Agent-code branch `claude/loop-rethink` (worktree `.claude/worktrees/loop-rethink`).
- Everything ran in the sandbox. Nothing live was changed, restarted, deployed or promoted, and no hold was lifted.

## (a) Native task, control and learning outcome vs the parent

**Verdict: NOT LEARNED.**

The end-to-end loop **ran completely for the first time**:
- the creature's own experience;
- the signal gate (VALID);
- ONE fit;
- fresh paired gameplay;
- preservation.

The fixed candidate did **not** gather more than the unchanged parent.

**Fresh comparison:** 48 untouched east-half starts (seed 7301), each played by parent P (Gather v5+a0) and candidate C (v5 + gather-lr1.pt), ABBA jobs, 0 errors, scored once.

| Primary: owned server-confirmed acquisitions per 2-min episode | P | C | C − P [95 % CI] | sign-flip p |
|---|---|---|---|---|
| | 1.625 | 1.292 | −0.33 [−0.79, +0.13] | 0.19 |

**Secondary** (all confirmed acquisitions, including hand-written Gather): P 2.13 vs C 1.33, −0.79 [−1.25, −0.31]. So the candidate was **worse** on total yield.

**Mechanism** (what the candidate actually learned):
- It executed fewer Gather options: 116 vs 189 own attempts.
- It dug soft blocks far less: 34 vs 86.
- It succeeded more often per attempt: 0.53 vs 0.41.
- It did **not** selectively avoid bare-hand stone. The HARD share of its digs was 0.32 vs 0.24.
- It moved probability toward "nothing" and pickups.

**Why** (verified in the train rows): the reused objective (r − b with one constant baseline b = 0.62) gave **every** dig kind a negative advantage, because pickups succeed 76/76:

| Option kind | Advantage (rate − b) |
|---|---|
| Soft side digs (0.58) | −0.05 |
| Hard digs (0.21) | −0.41 |
| Log digs (0.29) | −0.34 |
| Pickups (1.00) | +0.38 |

So the update learned "dig less", not "dig the right block". It got the ordering right (hard below soft), but its credit design was blind to which options were actually available. This is a **credit-design defect in the one human-designed objective**, found after the fact. It was not changed, and the candidate was not refit.

**What the loop amendment itself did** (A1 "owned, identified options": a model-started Gather option keeps the body until it resolves, and dig options name their block). Descriptive comparison with the earlier goc collection (different seeds, not matched):

| | A1 collection | goc collection |
|---|---|---|
| Resolved own rows per gameplay-hour | 81 | 39 |
| Pre-empted share of model attempts | 0.16 | 0.52 |
| Gather wins (share of ticks) | 12.7 % | 5.4 % |
| Rows | 230 train / 94 dev | 60 / 33 |

**Signal gate VALID** (frozen, run once). On dev, soft options succeeded 0.65 vs bare-hand stone-type digs 0.07; cluster-bootstrap 95 % CI of the difference [0.39, 0.74]; descriptive within-episode p = 0.011. So the choice the model made **did** determine the real outcome, and that was established before any learning.

**Learning claim: none.** The candidate's behaviour changed measurably, but it was not a better gatherer.

## (b) Retention and hazards
Reserved v1.20 Gather confirmation half, scored once (never scored before), candidate vs incumbent:

| Bucket | Incumbent | Candidate | Δ [95 % CI] | Rule |
|---|---|---|---|---|
| Restraint (1,621) | 0.626 | 0.713 | +0.088 [+0.065, +0.108] | RETAINED |
| Gathering (383) | 0.572 | 0.577 | +0.005 [−0.046, +0.042] | RETAINED |
| Water (189, schema v1, regression evidence) | picks "nothing" 0.757 | 0.905 | | RETAINED |

- **Disclosed:** the frozen `preserve_lr.js` looked up the wrong bucket keys and printed NOT ESTABLISHED. The unchanged addendum rule applied to the real keys gives RETAINED (`results/preserve/preserve-verdict-AMENDED.json`). There was no re-scoring.
- The restraint gain is consistent with the candidate's general shift toward "nothing". It is not a new skill.
- Gameplay hazards (descriptive):
  - deaths P 0 / C 2, both during Wander/Survival acts with no death message (likely falls); harm stop (+3) not reached;
  - water ticks P 91 / C 53;
  - health lost P 9.3 / C 17.8.
- **Untested:** night, hostiles. Survival/Make/S1 are byte-unchanged (hash check only, not a behavioural retention test). The reserved cases were rebuilt from rewritten sources (ids exact; labels may differ).

## (c) Whole-creature genuinely model-selected share, usefulness and safety

| | P | C | Collection (parent) |
|---|---|---|---|
| Genuine own-choice share | 0.628 | 0.554 | 0.601 |

The strict > 70 % criterion **FAILS in every arm**.
- **Remainder:**
  - hand Wander and other hand layers 25–32 %;
  - programmed exploration 11–13 %;
  - Survive reflex 0.3 %.
- **Role wins** (P / C): Survival 2,274 / 2,310; Gather 575 / 299; Make 20 / 6.
- **Usefulness: low.** About 1.3–2.1 acquisitions per 2-minute episode.
- **Survival a0 still holds most ticks** with "look for food" at full food (arranged saturation). A1 deliberately did not touch it.
- **All three roles were available and acted.** Make had almost nothing to craft.

## (d) Exactly what changed (sandbox only)
**Code:** `claude/loop-rethink` = 70bfe84 + 5be9456, d3eafa0, 8e9867b, 6da9d14 (flags `OPTION_HOLD=gather`, `DIG_NAMES=on`; default off).
- Flags off = 70bfe84 on 400/400 seeded scenarios.
- Fixtures `optionHold.test.js` RED → GREEN 28/28; existing brain and tracker suites pass.
- Files: `layers.js` (hold), `modelLayers.js` (named / two-choice digs), `affordances.js` (digNames / digCells), `actions.js` (`digAt` fixed cell), `gatherOutcome.js` (cell attribution).
- **Not merged anywhere; not live.**

**Weights:** ONE candidate `gather-lr1.pt` sha 255d99b1… (18.6 GPU-min, LoRA from parent gather-a0-empty.pt 77265102… over gather-v5.pt e04be66a…).
- It exists only in `analysis/plan-v1/loop-rethink/results/fit/` and the sandbox service copy.
- The decision-level check confirmed C's Gather questions were all answered by lr1 and P's all by v5+a0. Survival and Make were a0 in both arms.

**Records:** `analysis/plan-v1/loop-rethink/` (RETROSPECTIVE, DESIGN, PROTOCOL, PROTOCOL-FROZEN, FRESH-FROZEN, FRESH-FROZEN-AMENDMENT, STATUS, results/*). Raw data is under `sandbox/lr/`.

**Disclosed deviations:**
1. Sanity probes 1–3 failed and drove three plumbing fixes before the freeze; probe 4 passed.
2. The frozen fresh scorer's job filter matched 0 directories (a JS `\d` escape bug). Its invalid zero-data verdict is kept. A one-line fix was applied before anyone saw any P-vs-C outcome, then scored once.
3. The preservation bucket-key miss (above).
4. The preserve stage was run directly with its unchanged frozen script, because the pipeline (correctly) refuses after the scorer fix.
5. The preserve_eval scratch lock was left stale by its own release check; it was set aside.

## (e) State and ONE next decision
**Terminal.** Pipeline COMPLETE.
- write.lock released 01:03:01Z (`write.lock.loop-rethink-released-…`).
- No sandbox server, service or agent running.
- Live (MC :25565, :3010, agent) is **still down**, untouched since 06:02Z 11-30. Restarting it is the user's call.

**ONE next decision:** should the user authorise ONE new pre-registered fit **on the same frozen A1 train rows** (no new collection), with a corrected credit design, evaluated on **new** fresh seeds?
- **The fix:** an option-aware baseline, i.e. advantage relative to the expected outcome of the options actually offered in that situation. Pickups would then no longer make every dig "below average".
- **For:** A1 now delivers attributable experience at twice the rate, and the signal is real and strong. The failure is in the one objective, and it is diagnosed.
- **Against:** even a Gather win stays narrow. Whole-creature control remains under 70 %, held back by Survival a0's unproductive "look for food" and hand Wander. The next branch for the other roles is Survival's own arbitration choice, learned from creature-level outcomes.

END_LEARNING_LOOP_RETHINK_RESULT
