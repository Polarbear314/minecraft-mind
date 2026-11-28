# SP1 status (the one current-scope record; the protocol itself is PROTOCOL-SP1.md, frozen)

## 2026-11-27 23:47Z: Amendment T1 (timing only, user deadline 2026-11-28 14:00Z), handoff in progress
- The user set a deadline: "at least one learning experience done by tomorrow morning", with encouragement ("I know this is hard but I believe in it"). The brief is `mindbot-first-learning-morning-deadline-20261127.md`.
- **Amendment T1, declared before any collection** (see PROTOCOL-SP1.md):
  - the sky check is suspended at a run boundary after run 4 (completes pair 2);
  - SP1's 04:30–12:30Z blackout is removed;
  - the gate accepts sky `suspended`;
  - 5-minute watchdog cadence;
  - every scientific rule is unchanged.
- **Handoff:**
  - 23:44:35Z: a temporary `write.lock` (by:'sp1', not a GPU job) makes the running coordinator tick (pid 7988) return before sky run 5;
  - `sky-suspend.json` is written;
  - sky run 4 is let finish (expected about 00:10Z), with no episode killed.
- **Tests:** `sp1.test.js` 36/36 (7 new); `coordinator.test.js` 43/43 (5 new suspension tests).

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

## 2026-11-28 00:10–00:25Z: handoff done; a runner tooling fault, repaired and disclosed
- 00:10:03Z: sky run 4 recorded. The running coordinator tick stopped at the handoff `write.lock` (no run 5 started), and the lock was released (kept as `write.lock.sp1-handoff-released-*`).
- 00:10:22Z: a coordinator tick on the new code recorded sky as `suspended` (4/8 runs, no verdict).
- 00:10:33Z: the first SP1 tick hit a TOOLING fault. `prepare` piped `git archive | tar` through `shell:'bash'`; under Task Scheduler that resolved to WSL's `bash.exe`. All 3 prepare tries ran within 0.3 s (no backoff), so the runner wrote phase `nogo` and released the sky suspension.
  - No world, episode, row, label or weight existed, so this is not a scientific NO-GO.
  - The sky suspension was rewritten within a minute; no coordinator tick ran in between, so sky stayed `suspended`.
- **Repair:** `git archive -o` plus Windows `tar.exe`, with no shell (smoke-tested with a PATH like the task's). Prepare retries are now 5 minutes apart. Tests: `sp1.test.js` 38/38.
- **State:** phase reset `nogo` → `prepare`, with the fault recorded under `incidents` in `state.json`. No protocol, gate or support rule changed.

## 2026-11-28 00:35Z: prepared; the pilot (practice episode 1) measured
- **Prepare:** 00:12–00:27Z, 22 worlds. The manifest was frozen at commit 4617b593. Served in the SP1 service: survivala a0, gathera v5+a0, makea a0, on 1.5 GB of GPU.
- **Correction to a protocol description, not a change:** PROTOCOL-SP1 says "doMobSpawning true". The agent's own world keeper (`brain/thinMobs.js`, the live "nature", the same in both arms) turns natural spawning off and tops up night hostiles to the brain-map cap. So hostile density equals the live creature's.
- **Pilot, practice 1 (seed 1128201, parent a0, EXPLORE 0.2):**
  - 6.9 wall minutes in total, 5.0 of them playing;
  - 101 hostile-near questions, 7 encounters (60 s gap rule), 42 unharmed and 42 harmed own choices;
  - 19 near-duplicates dropped; 23 rows (stay 20, look for food 2, step up 1), all from 1 encounter. "stay" was harmed 40 of 82 times (0.49).
- **Time estimate:**
  - about 7 minutes per episode, so 24 practice episodes ≈ 2.8 h (to about 03:15Z) if the stop rule isn't reached first;
  - training ≤ 45 min (to about 04:00Z);
  - 20 evaluation episodes ≈ 2.3 h (to about 06:30Z);
  - scoring and preservation about 15 min.
  - So about 07:00Z, inside the 14:00Z deadline, if support is reached.
- **Risk, stated now:** at 1 encounter with rows per episode, 24 episodes give about 24 encounters, under the frozen NO-GO floor of 25. A support NO-GO is a real possibility. It will not be avoided by changing the rule.

## 2026-11-28 01:02Z: projected support shortfall, recorded early (deadline brief item 6)
- **After 4 of the 24 practice episodes:**
  - 37 rows from 3 row-bearing encounters, 0.75 per episode;
  - episode 3 was a 23-death night in which 158 of 162 labelled choices were harmed, so it gave 0 rows;
  - about 8.5 minutes per episode.
- **Projection:** about 18 encounters and about 220 rows at the 24-episode cap. The rows would clear the 80 floor; the encounters would miss the 25 floor. So the frozen rule projects **NO-GO (insufficient support)** at about 03:50Z, with no candidate trained.
- **Exact bottleneck:** row-bearing ENCOUNTERS. Hostile-near questions are plentiful (100–180 per episode). But the rows that remain come from a few unharmed stretches: most of the body's choices at night (mostly "stay") are harmed within 10 s, and the near-duplicate filter folds repeats.
- **No change:** collection continues unchanged to the frozen stop or cap. No rule, threshold, cap or labeller is changed. If it ends NO-GO, that is the result, and any next scope change needs an explicit, evidence-logged decision by the lead.

## 2026-11-28 04:18Z: practice done (at the cap), ONE candidate trained
- **Practice:** 24/24 episodes, 00:27–04:08Z, about 8.5 minutes each.
  - Merged: 251 rows from 45 row-bearing encounters (frozen floor 80 / 25 cleared; 300 / 60 stop not reached), sha 412e7d1a0b69.
  - The early 01:02Z projection of an encounter shortfall did not hold: episodes 9–24 were richer.
- **Training:** 04:08–04:18Z (9 GPU minutes, under `write.lock` by sp1, released). `adapter_learn.py`, 300 steps, proportional sampling, gates v1; train on episodes ≤ 20, held out ≥ 21.
  - Train labels: stay 167, look for food 10, step up 3, dig below 2, nothing 1. Held: stay 49, look for food 1, nothing 1.
  - Chosen step 50; norm 1.278; plain KL vs parent 0.0006 (a very small behavioural change).
  - Offline gates: A0 weights moved true; A1 held-out false (balanced 0.333 vs parent 0.306; its stay recall went 0.918 → 1.0 and the others stayed 0); A3 drift true; yields false. They govern promotion only, and SP1 never promotes.
  - Candidate: `sandbox/sp1/adapters/survival-a1.pt`, served only as `survival-sp1-a1.pt` in the SP1 service.
- **Disclosed property of the recipe:** keeping only unharmed own choices from a parent that mostly chooses "stay" gives mostly-"stay" rows. The candidate therefore leans further toward the parent's dominant act. This was visible before evaluation and changes nothing in it.
- **Next:** 20 matched evaluation episodes (seeds 1128301–310, ABBA, EXPLORE 0), about 2.9 h, to about 07:15Z; then scored once; then preservation.

## 2026-11-28 07:30Z: FINAL. FAIL (scored once), preservation done, sky released
- **Evaluation:** 20/20 episodes ok, 04:19–07:25Z, 0 interventions.
- **Primary:** mean paired harm difference −0.033, sign-flip p = 0.38 ✘.
- **Guards:** deaths 132 vs a limit of 147 ✔; traps 0 / 0 ✔; stuck 0.509 vs 0.348 + 0.05 ✘; authority 1.0 ✔. **Verdict FAIL.**
- **Mechanism:** the candidate chose "stay" 0.995 of the time, against 0.921 for the parent. In the sandbox, every act was harmed 84–93 % of the time, so there was no safer act to learn.
- **Preservation:** gathera and makea exact zero; survivala non-hostile agreement 0.64.
- The sky suspension was released at 07:30:02Z; the sky check resumes at run 5.
- Report: `C:/Users/hrisch/Documents/mindbot-first-learning-deadline-result-20261128.md`.
- This recipe is stopped (FAIL branch). No retraining.
