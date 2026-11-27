# SP1 status (the one current-scope record; the protocol itself is PROTOCOL-SP1.md, frozen)

## 2026-11-27 21:35Z: Stage A done, continuation live, waiting on the sky check
- **Stage A (CPU, about 15 active minutes of the 90 allowed), commands:**
  - `python analysis/plan-v1/sp1/feasibility.py 2026-11-24T00:00:00Z 2026-11-27T21:20:00Z feasibility-dev.json`
  - `python analysis/plan-v1/sp1/hostile_labels.py <live logs> 2026-11-18T00:00:00Z 2026-11-27T21:25:00Z logs/layers/eval/sp1-dev-labels`
  - Results: `feasibility-dev.json` and `dev-labels-report.json` (development only, never trained on).
- **Selected: H.** Survival's choice with a hostile within 6 blocks; outcome = harm over the next 10 s.
- **Rejected:** D (outcome does not discriminate) and E (support).
- **Data path exercised:**
  - 15,183 hostile-near questions, 187 Survival-controlled;
  - 132 unharmed own-choice rows from 80 encounters;
  - the row schema matches the trainer's.
- **Code (merged into mindbot-phase2 9f22dcd + register script):**

  | File | Purpose | Tests |
  |---|---|---|
  | `agent/src/brain/layers.js` | `SURVIVE_FLEE=off` flag, sandbox only; live leaves it unset and is unchanged | `surviveFlee.test.js` 6/6; `arbitration.test.js` unchanged |
  | `analysis/plan-v1/sp1/sp1.js` | resumable runner | `sp1.test.js` 29/29 |
  | `analysis/plan-v1/sp1/register-task.ps1` | registers the continuation task | |

- **Continuation:**
  - Windows task "MindBot SP1": every 30 min from 21:35Z to 2026-12-01 12:00Z.
  - State: `sandbox/sp1/state.json`. Log: `sandbox/sp1/sp1.log`.
  - First real tick at 21:32Z: "waiting: sky stage running: the sandbox resources stay with it".
- **Resource waits, in order:**
  1. the sky check closes (its window ends 11-28 06:59Z);
  2. outside 04:30–12:30Z, so the earliest SP1 work is 11-28 12:30Z;
  3. `write.lock` free.
- **Next automatic steps:**
  - prepare: the agent copy at phase2, its own patches/server/vault, 22 worlds;
  - practice: ≤ 24 night episodes with the parent a0, EXPLORE 0.2; stop at ≥ 300 rows / 60 encounters; NO-GO under 80 / 25 at the cap;
  - ONE candidate: ≤ 45 GPU min;
  - matched evaluation: 10 untouched seeds × 2 arms, EXPLORE 0, ≤ 4 h;
  - score once;
  - offline preservation.
- **Not yet observed:** episode wall time and question yield. The first practice episode is the pilot, and it is reported when it happens. The caps do not change after it.
