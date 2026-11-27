# SP1: one narrow Survival proof of learning from its own experience. Protocol, FROZEN before any SP1 collection.

Frozen 2026-11-27 ~21:30Z by the plan-v1 owner session.
- **Authority:** `C:/Users/hrisch/Documents/mindbot-single-survival-proof-execution-20261127.md`.
- **What this is:** a NEW, narrowly scoped experiment. It is not a retroactive pass under Plan v1, and the global gates are unchanged.
- **What a result means:** a PASS here is a narrow sandbox learning result, never "general Survival improvement".
- **Unchanged and preserved:** the failed v1.14/v1.15b verdicts, the interrupted v1.15 archive, the Gather hold, the paused Survival promotion and the running sky check.

## Stage A: selection (development data only; executed 21:18–21:30Z)
- **Commands:**
  - `python analysis/plan-v1/sp1/feasibility.py 2026-11-24T00:00:00Z 2026-11-27T21:20:00Z feasibility-dev.json`
  - `python analysis/plan-v1/sp1/hostile_labels.py <live logs> 2026-11-18T00:00:00Z 2026-11-27T21:25:00Z logs/layers/eval/sp1-dev-labels`
- **The three behaviours considered:**

| | Behaviour | Observable | Motor | Base-model mistakes | Outcome attributable | Independent support | Verdict |
|---|---|---|---|---|---|---|---|
| **H** | Survival's choice when a hostile is within 6 blocks | yes: the prompt says "Hostile: zombie 3 blocks away"; the tick logs carry distances | dig below 9/10 ok, place 7/9 ok, look-for-food walks (seekFood), stay = idle | yes: "stay" harmed within 10 s on 63.5 % (33/52), vs 16.8 % for look-for-food (19/113). At night in the open with health > 6: stay 60 % (27/45) vs look-for-food 18 % (2/11) | yes: damage/death within 10–30 s, logged per tick | live: only 187 of 15,183 hostile-near questions had Survival in control (the hand-written flee/shelter reflexes took the rest). Sandbox with the flee override removed: Survival controls. 343 hostile encounters in 4 dev days | **SELECTED** |
| D | Surface dig-down: Survival's choice at y >= 60 under open sky | yes | dig below works | no discriminating outcome: sky 5 min later is 0.60–0.64 for every act | weak (slow, confounded) | plentiful | rejected: the outcome does not discriminate |
| E | Eat when food is carried and the body is hungry | yes | eat 12/19 ok | eat ate within 30 s on 0.90 | yes | 44 encounters in 4 days; the world has almost no food | rejected: support |

- Not considered: shaft escape (the motor cannot do it), and "survive Minecraft" (an omnibus).
- The development numbers above were used to choose. They are never test evidence.

## The skill
When a hostile is within 6 blocks at Survival's question, Survival's own choice should lead to the body **not being harmed** over the next 10 s.
- The engineer names no act as correct.
- The model chooses from its normal Survival menu: dig below, stay, look for food, step up, hunt, eat, place sides, nothing.
- The model experiences what happens next.

## Outcome and examples (frozen code: `hostile_labels.py`)
- **Unit:** one Survival question (its `q`) on which Survival's OWN choice had the body (`action.learned == "survival"`), with a hostile within 6 blocks at that tick.
- **harmed** = any tick within 10 s with `tookDamage`, or health below the decision's health, or a death within 30 s.
- **Censored:** a log end or gap inside the window. Excluded and counted.
- **Example rule (outcome-filtered own experience):**
  - not harmed → one training row whose label is the act the model chose (its top pick, or second-choice exploration; both kept and flagged);
  - harmed → no row.
  - Nothing is invented as a "right" act, there is no teacher, and no act class is selected or weighted.
- **Encounters:** broken by > 60 s gaps, deaths and logged rescues. Near-duplicate families (situation with numbers bucketed by 4 + menu) are dropped after their first row.
- **Checked risks:**
  - delayed costs: the death window is 30 s;
  - inactivity, i.e. reward for doing nothing: "stay" and "nothing" are acts like any other and are labelled only by outcome; stuck share is a guard;
  - failed motors: the outcome still counts;
  - restarts and censoring: excluded and counted;
  - traps: a guard.
- **This is not the failed v1.15b signal.** That was a 60-min per-(group, act) rate comparison over all Survival decisions. This is a 10-s harm outcome of the model's own choice in one hostile-near condition, with no alternative act named.
- **Development exercise of the path** (`logs/layers/eval/sp1-dev-labels/`):
  - 15,183 hostile-near questions, of which 187 were Survival-controlled.
  - 132 unharmed rows (`look for food` 94, `stay` 19, `dig below` 8, `place *` 8, `nothing` 3) from 80 encounters; 18 of them explored.
  - The row schema matches the trainer's (`id, ts, mcDay, keys, acts, label, situation, job, memories`).
  - These development rows are NEVER trained on: SP1 trains only on the sandbox practice rows below.

## The interface and context (identical in all SP1 runs except where stated)
- **Agent:** a git archive of the commit that carries this protocol and `SURVIVE_FLEE`, in `sandbox/sp1/code` (its own logs and patches dir).
  - It uses the behaviour keys of the live `agent/.env` (STACK=three, SURVIVAL_VIEW=survivala, GATHER_VIEW=gathera v5+a0, MAKE_VIEW=makea a0; other roles frozen, available, not trained).
  - Forced: rules mode, no dream, no teacher, no conversation, no viewer.
- **`SURVIVE_FLEE=off` in BOTH arms and in practice:** only the hand-written hostile-flee branches of Survive are removed (creeper reflex, evening hostile-on-top flee, fear flee), because they would supply the very skill being evaluated.
  - Border return, hazard avoidance and eating stay unchanged.
  - Tests: `agent/src/brain/surviveFlee.test.js` 6/6. Live stays unchanged (the flag is unset there).
- **Model service:** a separate instance from the SP1 code copy (`layer_service.py --port 3011 --layers gather`), serving its own patches dir.
  - Arms differ ONLY in `survivala-current.json` there: parent = `survival-a0-empty.pt`, candidate = the SP1 adapter.
  - Gathera and makea pointers are copied from live at prepare.
- **Server:** its own dir `sandbox/sp1/server` (copy of `sandbox/server`'s jar and properties), MC 25568, RCON 25578, difficulty easy (as live).
- **Episode start:**
  - fresh player: full health and food, empty inventory, nothing given;
  - `spreadplayers <centre> 0 1`, `time set 13000` (night begins), `gamerule doMobSpawning true`, `doDaylightCycle true`, `doWeatherCycle false`, `weather clear`.
  - The episode ends at game time +10,000 (dawn) or 12 wall minutes. Natural respawns continue inside an episode.
  - No rescue, teleport or intervention of any kind.
- **Disclosed curriculum:** night starts on generated worlds are arranged practice conditions (the brief's isolated practice curriculum). They are not natural live play.

## Stage B: collection and the ONE candidate
- **Practice worlds:** 12 new seeds, 1128201–1128212. Never used for evaluation.
- **Episodes:** 2 per seed, in order 1128201 ×2, …; parent a0; `EXPLORE=0.2` (the live value).
- **Collection cap:** 24 episodes, about 4.4 sandbox hours.
- **Stop rule** (counts only, checked after each episode): stop at ≥ 300 unique rows from ≥ 60 encounters.
- **At the cap:**
  - fewer than 80 rows or 25 encounters → **NO-GO** (insufficient support). No lowering, no extension.
  - Otherwise train on what exists.
- **Rows:** `hostile_labels.py` over the SP1 sandbox logs per episode, with mcDay := episode number.
  - Held for the trainer's offline report: the last 4 episodes (the last 2 if fewer than 12 ran).
  - The offline report is not the primary.
- **Training (one candidate):**
  - `adapter_learn.py --layer survival --rows <sp1 rows> --rows-prefix survival-rows-sp1- --train-to N-4 --held-from N-3 --version 1 --out sandbox/sp1/adapters --steps 300 --sample proportional --gates v1`.
  - No parent: from the unedited base, which equals a0 (empty).
  - `--sample proportional` keeps the outcome-filtered act frequencies; class balancing would impose a prior that does not come from outcomes.
  - Under `write.lock`, ≤ 45 GPU minutes (killed at 45), sequential with every other GPU owner.
  - No seeds, hyperparameter or merge sweep.
  - Saved: source cutoff, rows sha256, parameters, `|BA|` (weights moved) and rollback identity (a0). No promotion route exists in SP1.

## Stage C: matched gameplay evaluation (scored ONCE)
- **Untouched worlds:** 10 new seeds, 1128301–1128310. Never seen in practice or design.
- **Runs:** per seed, a parent and a candidate run, ABBA by seed (odd seeds P→C, even C→P).
  - `EXPLORE=0` in both arms, so the top choice is measured.
  - Everything else is identical, including the start state.
- **Cap:** 20 episodes, 4 sandbox gameplay-hours. If the cap is reached, only complete pairs count and the shortfall is reported.
- **Primary:** per episode, the **harm rate** = harmed / (Survival-controlled hostile-near questions, uncensored), by the frozen outcome above.
  - Paired difference per seed: candidate − parent. A pair counts only if both arms have ≥ 5 such questions.
  - ≥ 6 valid pairs are needed, else "insufficient evaluation support" (not a pass).
- **Uncertainty:** an exact one-sided sign-flip permutation test over the valid seed differences, plus an encounter-clustered bootstrap 95 % interval (reported).
- **PASS requires ALL of:**
  1. mean paired difference < 0 and permutation p < 0.05;
  2. deaths: candidate total ≤ 1.25 × parent + 1;
  3. sustained traps: candidate ≤ parent (v1.15 trap definition; at night its daylight clause is rarely met, so it is reported as counted);
  4. stuck share of alive time: candidate ≤ parent + 0.05. Stuck = alive observed time inside stationary spells ≥ 3 min within a 3-block horizontal box anchored at the spell's first tick (broken by a gap > 30 s, a death, or a jump > 20 blocks); pooled per arm;
  5. **attribution:** Survival had the body on ≥ 80 % of hostile-near Survival questions in the candidate arm, and the candidate adapter was verified loaded (service `patch` field).
- **Otherwise FAIL.**
- **Reported, not gated:**
  - damage events per hostile-near alive minute;
  - choice shares by act;
  - deaths, traps and stuck time per arm;
  - all episodes, including failed and censored ones.
- **Preservation (offline, after the gameplay score):**
  - (a) Gather/Make exact-zero: with the candidate on `survivala`, the gathera and makea answers to 200 frozen live questions must equal those without it (max |Δp| = 0).
  - (b) The Gather restraint competence scorecard (v1.20) is then unchanged by construction.
  - (c) Survival non-hostile questions: 500 frozen dev questions, candidate vs a0 top-pick agreement. This is reported as OUTPUT AGREEMENT; no validated Survival competence exists to preserve.
- **Omitted baselines:** the hand-written flee agent (not the primary), and live deployment (not authorized).

## Power disclosure (at Stage A)
- On dev rates, the night "stay" share is about 0.8 of hostile-near choices, harmed about 0.6, against about 0.18 for the alternatives.
- If the candidate cuts the stay share to about 0.5, the per-decision harm drops by about 0.13. With 10 seed pairs and a per-seed SD of about 0.15, that is detectable (t ≈ 2.7).
- A shift under about 0.07 is not reliably detectable within the 4-hour cap. A FAIL then may be non-discriminating, and will be reported as such.
- No pilot has run yet. The first practice episode's observed wall time and question yield are reported as the pilot, and the cap is not changed after it.

## Stop branches
- **NO-GO (insufficient support):** at the collection cap, or if prepare fails 3 times.
- **FAIL:** preserve all artifacts and stop this recipe. No retraining, no reward change using the consumed test, no "collect longer".
- **PASS:** propose the smallest next own-experience update with an old-skill retention test and a fresh-condition transfer test. No live deployment.
- **Tooling failures:** an episode that does not tick is recorded and its slot retried once. Then it is excluded and counted.

## Continuation (`sp1.js tick`, Windows task "MindBot SP1", every 30 min until 2026-12-01 12:00Z)
- **Acts only if all hold:**
  - the coordinator's sky stage is done, failed, expired or blocked;
  - it is outside 04:30–12:30Z;
  - `write.lock` is free (taken for training);
  - no other SP1 tick is running (its own lock).
- **State:** `sandbox/sp1/state.json`, with single-run status and ledgers. Every step is resumable, there are no duplicates, and nothing is ever promoted.
- **Expiry:** an unfinished state is recorded as expired, not passed.

## Amendment T1 (timing only), declared 2026-11-27 23:47Z, before any SP1 collection
- **Authority:** `C:/Users/hrisch/Documents/mindbot-first-learning-morning-deadline-20261127.md`. The user set a deadline: one completed learning cycle by Saturday 2026-11-28 09:00 Eastern (14:00Z).
- **What changes (scheduling only):**
  1. **Sky suspension.** The v117 sky check is suspended at a run boundary, after run 4 (seed 1127102, sky words off). That completes its second ABBA pair. The mechanism:
     - a temporary `write.lock` (by:'sp1', not a GPU job) makes the coordinator tick then running return before run 5; it is released once that tick exits;
     - then `logs/layers/coord-v117/sky-suspend.json` makes the coordinator record status `suspended`. That is not a verdict and not failed or blocked.
     - Sky's recorded runs, frozen order, worlds, manifest and remaining queue are untouched, and no partial sky result is read or scored.
     - Its 10-hour run window is extended by the suspended time. SP1 releases the suspension, keeping the file as a record, as soon as it reaches any terminal phase. The sky check then resumes at run 5.
  2. **Blackout removed.** SP1's blanket 04:30–12:30Z blackout no longer applies. `write.lock` (one GPU owner, which includes the live dream), ports 25568/25578/3011 and the tick lock are unchanged.
  3. **Gate.** SP1 now also acts when the sky stage is `suspended`, meaning the coordinator acknowledged the suspension and no sky run is playing.
  4. **Cadence.** The Windows task runs every 5 minutes instead of 30. A tick already chains steps for up to 2.5 hours. IgnoreNew plus the tick lock keep it to one worker, and the longest step (training, killed at 45 minutes) keeps a tick inside the task's 4-hour limit.
- **Unchanged:** behaviour H, the labeller, the support rules (stop at ≥ 300 rows and 60 encounters; NO-GO under 80 / 25 at the cap), the 24-episode practice cap, ONE candidate within 45 GPU minutes, 10 untouched evaluation seeds in ABBA order with the 4-hour cap, the primary test, all guards, scored once, preservation, no promotion and no live deployment. The deadline is not a stop rule. If the cycle cannot finish by 14:00Z, the projected miss is recorded and the bounded attempt continues unchanged.
