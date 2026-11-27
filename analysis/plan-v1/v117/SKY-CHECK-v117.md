# SKY-CHECK-v117: frozen matched sandbox no-harm check of the sky-word correction

Frozen 2026-11-26 ~23:55Z, before any run. Authorization: part B of
`C:/Users/hrisch/Documents/mindbot-sky-validation-and-bounded-execution-authorization-20261126.md`.
Code: `skyCheck.js`. Tests: `skyCheck.test.js`. Inputs pinned in `sandbox/sky-v117/manifest.json` (written by `prepare`).

## What is compared
- **Arms:** `OBS_SKY=off` (today's words) vs `OBS_SKY=on` (the 24-block scan decides "Open sky above").
  - Both arms use the agent at commit **748047c** (`claude/v116-sky-words`). Off reproduces today's prompts exactly
    (`skyWords.test.js`).
  - Against the live code (6328737), 748047c differs only in `narrator.js` and two test files.
- **Identical in both arms:**
  - the agent tree (sha in the manifest);
  - every behaviour key copied from the live `agent/.env` at freeze (manifest `env`);
  - the model service and serving weights (survivala a0, gathera v5+a0, makea a0; recorded at freeze);
  - the vault snapshot, copied fresh before every run;
  - the live brain-map with that world's centre;
  - the server jar;
  - start time 1000 (morning), clear weather with no cycle, start at the world's spawn.
- **No rescue, teleport, gift or intervention of any kind** during a run, in either arm.
  - The live rescue policy has no sandbox counterpart; "no rescue" is the same policy in both arms.
- **Off in the sandbox:** nightly dream, weight writes, teacher, conversation and the viewer.
- **Seeds:** 1127101, 1127102, 1127103, 1127104 (new worlds, generated once at freeze and snapshotted with sha256).
  - Both arms of a seed start from the same files.
- **Order (counterbalanced, ABBA):** 1127101 off, on; 1127102 on, off; 1127103 on, off; 1127104 off, on.
  - 8 runs; the ceiling is 8, with no reruns for any reason.
- **Length:** 2 Minecraft days per run (48,000 game ticks by `time query gametime`), capped at 60 wall minutes.

## When it may run
Only after v1.15 is closed (scored). The coordinator runs one run per tick:
- outside the dawn-dream window (04:30-12:30Z);
- never while `write.lock` is held or the Gather attempt runs (no GPU competition);
- only if all 8 runs fit before the coordinator's expiry (2026-11-28 22:00Z). A partial check is not started.

## Measures (per run, from the sandbox agent's own tick and question logs)
- **Alive observed hours:** the sum of tick intervals <= 30 s while alive.
  - A death (health <= 6 then 20), a gap > 30 s or a jump > 20 blocks is not counted.
- **Deaths:** `[mind] Died.` lines in that run's agent log.
- **Sustained trap** (v1.15 `measure_audit.js` definition):
  - a stationary spell: a 3-block horizontal box anchored at its first tick, broken by a death, gap or jump;
  - lasting >= 15 min with >= 5 min of daytime in it;
  - counted once per spell.
- **Stall alert, sandbox scale** (disclosed adaptation):
  - stall_watch's STALL needs 60 min and STUCK needs 45 min, and neither fits in a ~40-min run;
  - here: >= 20 min within 6 blocks x/z of the spell's first tick, inventory text unchanged, >= 10 min of daylight;
  - counted once per spell.
- **Reported, not gated:**
  - real-sky share and daylight real-sky share; covered digging (any, and dig below);
  - food pickups and successful eats; wood newly carried and wood-carried share;
  - Make: ticks with a Make pick of an act, Make executions, successful ones;
  - unaided exits: >= 60 s under cover, then >= 60 s under real sky;
  - model-chosen vs hand-written share of ticks; agent restarts and errors.
- **Words actually shown:** counts of "covered higher up" and "Open sky above" in each run's questions.

## Frozen verdict rule
- **Guards, pooled per arm over all runs, per alive observed hour:**
  - G1: (deaths + stall alerts) on <= 1.2 × off;
  - G2: sustained traps on <= off.
- **Zero denominators:** each guard is an inequality between rates, never a ratio.
  - If off has 0 events, the guard holds only if on also has 0.
- **INCONCLUSIVE (never a pass)** if any of these holds:
  - fewer than 8 runs are recorded;
  - any run has < 30 observed alive minutes or < 80 % of 2 days of game time;
  - either arm has < 2.0 alive hours in total;
  - a tooling check fails: the off arm shows the corrected words, or the on arm never shows them despite > 100
    covered ticks;
  - a guard is undefined.
- **PASS** = supported and both guards hold. **FAIL** = supported and either guard fails.
- **Every run stays in the primary ledger** (`sandbox/sky-v117/runs.jsonl`), including failed or interrupted runs,
  with restarts and errors. Missingness is reported.
- **Also reported:** seed-paired results, and a conditional-binomial 95 % interval for the on/off rate ratio of
  deaths + stalls (not gated).
- This small pilot is a safety screen, not proof of equivalence, and not learning.

## After the verdict
- **PASS:** the authorization allows deploying ONLY the factual sky-word correction (OBS_SKY=on) at a recorded new
  baseline/observation version after v1.15 closure.
  - Record: commit, process restart, actual observed prompts, serving weights, rollback.
  - Predeclared live rollback: set OBS_SKY off and report if, over the first 6 alive hours after deployment,
    deaths + stall alerts per alive hour exceed 1.2 × the 24 h before deployment, or a sustained trap occurs at a
    higher rate than in those 24 h.
  - **The coordinator does NOT deploy** (it would need a git merge of the live branch, an .env change and a live
    restart). Deployment is a separate, recorded step.
- **FAIL / INCONCLUSIVE / tooling blocker:** the fix stays isolated. No new sweep, no covert live experiment. Negative
  results are kept.
- **Not changed by any outcome:** the grouping labeller's roof/sky conflation (see `PROBE-PHYS-v117.md`).

## Amendment v1.18 (2026-11-27 ~01:20Z): operating window only (the science is unchanged)
Authorization: s2 of `mindbot-evidence-first-continuation-and-go-no-go-20261126.md`.
- **What did not change:** runs, seeds, order, length, versions, weights, guards, comparisons and verdict rules.
- **Launch:** at the first tick where `write.lock` is free and no Gather job runs, AFTER v1.15 closes, and within 2 h
  of the closure. Otherwise the stage is recorded BLOCKED and stops. It is not extended.
- **Window:** <= 10 h from launch for the 8 runs, up to 3 runs per tick (<= 2.5 h of runs per tick, under the task's
  4 h limit). When the window is exhausted, the stage stops and the frozen rule is applied to the recorded runs:
  fewer than 8 runs = INCONCLUSIVE.
- **Expiry:** the sky stage may continue past the coordinator's 22:00Z expiry. Every other stage keeps that expiry.
  The task's end moved to 2026-11-29 08:30Z for this reason only.
- **Dream window:** no longer avoided. The dawn dream cannot use the GPU now (Gather held + preflight; Make below its
  rows; Survival excluded). If it ever takes `write.lock`, the sky check waits.
