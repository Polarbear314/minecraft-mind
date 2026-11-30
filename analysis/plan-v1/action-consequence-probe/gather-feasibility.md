# Gather own-experience learning: feasibility from existing logs

2026-11-29. Read-only check. Nothing was trained, no service or bot was touched, and no repo file other than this one was written. Counting scripts live outside the repo, in the session scratchpad (`count_gather.py`, `pass2.py`, `pass3.py`).

## Verdict: NOT JUSTIFIED (as a training attempt on the existing logs)

The chain exists in the logs at scale, but that only shows the data is **available**, not that a training attempt is **justified**. Three things block it:

1. **No outcome that belongs to the Gather choice.**
   - A `"breaking the X"` result only means a dig started. It never confirms the block broke.
   - In the v5+a0 days, only **479 of 5,013** executed acts with a named target (9.6 %) were followed within 10 s by a rise in that target's count. Most digs are stone or deepslate by hand, which drops nothing.
   - The only broad proxy is "total inventory rose within 10 s". Pickups by other layers and auto-collection muddy it.
2. **"Nothing" (restraint) has no outcome of its own.**
   - When Gather says nothing, a different layer acts, and the next 10 s show that layer's consequence.
   - 34 % of answers (68,963 of 200,825) picked an act that never ran: it was preempted, gone or unsure. Those rows have no Gather consequence either.
3. **The only clean comparison is randomized, and its effect is tiny.**
   - EXPLORE=0.2 makes Gather take its second choice on answers whose top pick was "nothing".
   - But exploration was followed by execution only **10.1 %** of the time.
   - Intention-to-treat effect (96 hour clusters): inventory-rise rate **+0.78 pp** (SE 0.22), damage **−0.25 pp** (SE 0.15, not significant).
   - So there is a real but very small signal. It supports a pre-registered consequence **analysis**. It does not support a fit whose label would mostly be the proxy "act more".

Other blockers:
- The policy kept changing: patches 1, 2, 5, then v5+a0, plus obs v2 from 11-26.
- Live on 11-29 had **0** Gather executions: Survive owned 50,323 of 50,323 ticks.
- The Gather writer is still held (`logs/layers/dream/hold.json`, per `docs/plan-v1-progress.md` line 503). The earlier recount was NOT ELIGIBLE (line 670).

## Sources

**Live**
- Question logs: `logs/questions-2026-11-18..29.jsonl`.
- Tick logs: `logs/ticks-2026-11-16..29.jsonl`. The 11-29 file runs to 2026-11-30T03:06Z.
- Code: `agent/src/brain/modelLayers.js` (ask, actFor, explore, gone) and `agent/src/brain/layers.js` (lines 414–438: shadow, learned, layer, source). `EXPLORE=0.2` in `agent/.env`; only that line was read.

**Sandbox** (`ticks-*.jsonl` and `questions-*.jsonl`)
- `sandbox/n3d/collect/{train-0..7,dev-0,dev-1}` and `sandbox/n3d/diag2/diag2-1`. `prev-ticks` is excluded from totals.
- `sandbox/control-v2/{dev,fresh}/*`, `sandbox/border/episodes/*`, `sandbox/la-int/dev/*`.
- `sandbox/sp1/code/logs` (11-27/28), `sandbox/sky-v117/code/logs` (11-27/28), `sandbox/logs` (11-22..25).

**Context:** `docs/plan-v1-progress.md`.

**Not opened:** any reserve, held-out or hold file. `hold.json` and the held Gather sets were noted from the progress doc only.

## Counting rules

| Stage | Rule |
|---|---|
| Offer | A question-log line with `"layer":"gather"`. These are only logged when the menu has ≥ 2 options and the safety gate passed. In ticks: `action.shadow.gather` is present. |
| Distinct answer | A unique `action.shadow.gather.q` (the answer timestamp). This field exists from 11-19 on. Gated answers are excluded. |
| Model choice / provenance | The tick where `action.layer==='gather'` was the first one carrying that answer. Then:<ul><li>`action.learned==='gather'` and `shadow.gather.explored` → **model_explored**.</li><li>`learned==='gather'` without explored → **model_argmax** (p ≥ SURE).</li><li>No learned flag → **hand**: the answer was stale or the service was down, so the hand-written proposal acted.</li></ul>In n3d, control-v2 and la-int, `action.prov.cat` gives this directly (model_argmax, model_valid_argmax, tie, explored, hand_other). |
| Not executed | Top pick `nothing` and not explored → **nothing**. An act was picked but Gather never ran it → **act-picked-not-executed**. |
| Executed action | `action.layer==='gather'`. |
| Outcome window | From the executed tick (or the answer's first tick if nothing ran) to the last tick ≤ 10 s later. |
| Outcome: inv-rise | Total inventory count (parsed from `inv`) at the window end > at its start. |
| Outcome: target-gained | The count of the item picked up, or of the block named in `result.did`, rose within 10 s. This is strict: stone→cobblestone and grass→dirt count as not gained. |
| Outcome: damage | Any `tookDamage` within 10 s. |
| Encounter (dedupe) | Consecutive answers < 30 s apart, ≤ 4 blocks apart (L1), with the same stratum. Repeated asks inside one encounter count once. |
| Stratum | menu class (`pickup` if items lie near, else `side-dig` if a side dig is possible, else `none`) × day/night × hostiles yes/no × health ≤ 6. |

## Chain counts

"Model-executed" means argmax plus explored.

| Stage | Live 11-16..29 | Live v5+a0 11-25..28 | n3d collect+diag2 | control-v2 / border / la-int | sp1 + sky-v117 | sandbox/logs 11-22..25 |
|---|---|---|---|---|---|---|
| Ticks | 543,503 | 218,784 | 4,492 | 23,681 | 27,617 | 75,432 |
| Gather questions logged | 391,374 (11-18..29) | 204,374 | 4,112 | 1,476 (border: none) | 24,689 | 68,654 |
| Distinct answers (q) | 366,798 (11-19..29) | 200,825 | 4,070 | 21,715 | 24,373 | 67,571 |
| Picked nothing | 225,273 | 124,751 | 2,544 | 15,421 | 14,128 | 50,003 |
| Picked an act, not executed | 129,099 | 68,963 | 1,351 | 5,646 | 9,430 | 15,234 |
| Gather-executed ticks | 22,841 | 9,385 | 176 | 1,111 | 943 | 2,545 |
| … model_argmax ticks | 9,754 | 3,825 | 176 (161 argmax, 14 valid_argmax, 1 tie) | 449 | 585 | 2,043 |
| … model_explored ticks | 5,998 | 3,392 | 0 | 219 | 239 | 0 |
| … hand ticks | 7,089 | 2,168 | 0 | 443 | 119 | 502 |
| Model-executed distinct answers | 12,426 | 7,111 | 175 | 648 | 815 | 2,026 |
| … with an outcome window | ≈ 99 % | ≈ 99.9 % | 165 | ≈ 98 % | ≈ 95 % | ≈ 95 % |
| Executed ticks with inv-rise (all provenance) | 8,082 / 22,778 (35 %) | 2,428 / 9,373 (26 %) | 67 / 176 | 264 / 1,110 | 375 / 935 | 1,027 / 2,535 |
| Executed with a named target / target gained | 8,827 / 777 (8.8 %) | 5,013 / 479 (9.6 %) | 54 / 6 | 406 / 47 | 386 / 55 | 668 / 120 |
| Encounters (all answers) | 81,338 | 45,388 | 1,163 | 4,105 | 6,446 | 22,437 |
| Encounters with model_argmax executed | 4,864 | 2,545 | 134 | 254 | 458 | 828 |
| Encounters with model_explored executed | 2,842 | 1,812 | 0 | 138 | 209 | 0 |
| Encounters with nothing chosen | 48,694 | 29,000 | 885 | 2,767 | 4,596 | 17,054 |

Notes:
- Live 11-22: inventory never changed across 681 executions, so no outcome is measurable that day.
- Live 11-29: 0 executions. Gather was proposed (it was in `voices`) on 15,493 ticks, but Survive won every tick.
- Rows are not additive across columns that share time spans (live all vs v5+a0).

## Train/dev independent units

**Split by day (strict).**
- Live model-executed days: 11-18..11-28 (10 days with outcomes; 11-22 has none, which leaves 9).
- The current policy (v5+a0) covers only **4 days** (11-25..28), with a prompt change mid-11-26 (obs v2).
- A 3-day train / 1-day dev split is possible. But one dev day is one regime (border pit, stuck periods), not a generalization test.

**Split by encounter.** v5+a0 has 2,545 argmax-executed and 1,812 explored-executed encounters. Encounters close together share the same stuck place and hour, so encounters are not truly independent; the day remains the real unit.

**n3d sandbox.** Executed model choices are 175 answers / 134 encounters.
- Collect train-0..7: 125 executed ticks. Dev-0/1: 35.
- Of these, only 6 have the target gained.
- This is far too thin.

## Direct consequence comparison (same stratum, different executed choices)

**Supported only through the exploration slice, and only for weak outcomes.**

On answers whose top pick was "nothing", exploration randomly assigns the act. This gives an unconfounded intention-to-treat comparison. Live v5+a0, 11-25..28:

| Arm | Answers | Encounters | inv-rise in 10 s | damage in 10 s |
|---|---|---|---|---|
| Not explored (nothing) | 124,738 | ≈ 21,098 | 8.6 % | 4.0 % |
| Explored, all (ITT) | 31,149 | ≈ 9,204 (sum of the two sub-arms; they overlap) | 9.4 % | 3.8 % |
| … explored and executed | 3,157 | 1,272 | 15.0 % | 1.4 % (selected: ran only when no higher layer took the body) |

- Hour-clustered ITT: inv-rise **+0.78 pp ± 0.22**, damage **−0.25 pp ± 0.15**.
- The "explored and executed" row is not randomized. Execution depends on no higher layer preempting, so its low damage reflects safe moments, not the act.

Executed choices per stratum (live v5+a0, model-executed, n with an outcome window):

| Stratum | Acts executed (argmax + explored) | Nothing |
|---|---|---|
| side-dig, day, no hostiles, ok health | 922 | 23,229 |
| side-dig, night, no hostiles, ok health | 796 | 18,987 |
| pickup, day, no hostiles, ok health | 1,126 | 5,160 |
| night, hostiles, ok health (pickup + none + side-dig) | 317 | 12,440 |

- Every listed stratum has both arms executed, so a comparison is possible.
- But the "nothing" arm's consequence belongs to another layer, not to Gather's restraint.

The earlier v1.20 finding ("only Gather restraint above chance") was scored on a held set (not opened here). Nothing in these logs gives restraint its own measurable consequence that could confirm or extend it.

## What would make an attempt justified

1. **Pre-register one Gather-owned outcome**, for example "a block or item was actually added to inventory within N s of the act, with the drop mapping (stone→cobblestone etc.)" or "the dig completed".
2. **Log dig completion.** Today only `breaking` / `still breaking` is logged.
3. **Raise compliance on the exploration slice**, so the randomized arm actually executes (currently 10 %).
4. **Hold the policy and prompt fixed** for ≥ 2 new days of live data, split strictly by day.
5. **Get a lead decision on the Gather hold** before any writer runs.
