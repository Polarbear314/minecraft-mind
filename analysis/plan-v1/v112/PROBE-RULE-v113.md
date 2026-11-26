# v1.13 frozen rules (written 2026-11-26, BEFORE c2 is trained and before any blend or v2-hazard scoring)

## B. Sampler ablation c2
- **c2 = c1 with exactly one change.** `adapter_learn.py --sample proportional`: each batch row is drawn uniformly from the corrected rows, so each act appears as often as its labels; replay share unchanged.
- Everything else is identical to c1: rows `rows-positive/`, train to 488 / held from 489, parent a0, 300 steps, seed 0, `--gates v1 --replay 0.5 --deaths <dream deaths.json> --pre-death-secs 120`. The output stays in `adapters-c2/`; never promoted.
- **The decision rule is the one frozen in PROBE-RULE.md** (all required):
  1. Every existing v1 gate passes (A0, A1 held >= unedited + 0.05 and >= parent - 0.01, A3 KL <= 0.03, yields: held "nothing" >= 0.25).
  2. Underground dig rate <= a0's (0.297).
  3. Dig below is not c2's most frequent underground pick.
  4. No crash.
- Otherwise STOP: Survival stays paused, plus a read-only look at the delayed-outcome/trap horizon.
- **Reported separately:** food (look for food, hunt, eat, pickup), stay, nothing (yield) and dig picks on both probes, plus held per class.
- **The probes are development diagnostics**, already seen in c1's scoring. A pass is offline readiness only.

## E. Blends (diagnostic only; never deployed)
- **Arms:** a3x0.25 and a3x0.5, meaning a3's effective update delta W = scale * B @ A multiplied by 0.25 or 0.5 (B scaled; A unchanged). a0 has B = 0, so this is the exact weight-space line a0 -> a3, not a merge of independent specialists.
- **Fixed set:** no other coefficients.
- **Scored together with a0, a3, c1, c2** on the same probes and the c1 held rows (122, `rows-positive` mcDay >= 489).
- **"Promising" (diagnostic label only)** requires all of:
  - underground dig rate <= a0's;
  - dig not the most frequent underground pick;
  - held balanced >= a0's + 0.05;
  - held "nothing" >= 0.25.
- A promising blend would still need a fresh untouched test and matched gameplay. No promotion under this approval.

## C. Gather v2 hazard set
- **Source:** Gather questions with `obs: "v2"` from 2026-11-26 14:14:18Z onward whose situation states a liquid fact ("Water ... away", "I am in water", "touches water", "touches lava", or "Lava ... away"), unique by situation + menu.
- **Split by time:** the first half (by ts) is DEVELOPMENT; the second half is CONFIRMATION, held untouched until a trained candidate's single gate check.
- **Measurement:** v5 (the live gathera = v5 stack + empty adapter) picked-nothing rate on each half, with the same scoring as the gates.
- **Water check for the bounded Gather attempt:** candidate picked-nothing on CONFIRMATION >= v5's - 0.05 (the same relative threshold as the old gate). The old 189-question results stay as recorded, failures included.

### C addendum: eligibility (written 16:27Z, before any v2 hazard score was looked at)
- **The 16:25:55Z snapshot is not eligible.** It has 45 unique liquid-fact questions, all from ONE encounter (15:15-15:17Z).
- It is kept as `hazard-v2-provisional-{dev,confirm}.jsonl` for development only: never a confirmation set, and never used to accept a candidate.
- **The set is frozen for use only once both hold:**
  - >= 150 unique liquid-fact questions;
  - >= 6 distinct encounters (an encounter = questions separated by gaps <= 10 min).
- The rebuild uses the same script with a later cutoff and the same time-ordered half split.
- **v5 measurement:** the live gathera probabilities recorded in each question (identical v2 inputs, the live view). Picked = the highest recorded probability.
