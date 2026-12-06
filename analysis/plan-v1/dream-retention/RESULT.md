# MindBot: zombie retention and grounded-dream learning (DR): result

Status: **TERMINAL, COMPLETE.** The orchestrator logged `DR COMPLETE` at 12-06 09:49:27Z, with no stop and no error. Resources were released (verified 09:50Z, see the end).
Sandbox only. No live, pointer or hold change, no promotion, no push, no Codex.

- **Worktree:** `minecraft-mind/.claude/worktrees/dream-retention`, branch `claude/dream-retention`, cut from GD's final commit `007b624`.
- **Study folder:** `analysis/plan-v1/dream-retention/` (`PROTOCOL.md`, `FROZEN.json`, `STATE.json`, `dr.log`, `scores/`, `diag/`).
- **Protocol frozen** at commit `6e4ce4e` (18:47Z), before any registered outcome. Engineering commits before it: `a33ae11`, the pilot-1 commit.
- **Raw data:** `sandbox/dr-arr/` (`runs/`, `dreams/`, `fit/`, `episodes.jsonl`, `dr-arr.log`); arena `sandbox/dr-ret/`.
- **Runner handle:** detached orchestrator `node run_dr.js` (Windows pid 32596, started 18:48:24Z), log `dr.log`, state `STATE.json`.
  Halting: create `sandbox/dr-arr/STOP-DR` (before the next step) or `sandbox/dr-arr/STOP` (before the next episode).

## Ownership and resources (verified 12-05 17:40Z)

- No java or node processes. Two python processes were the user's unrelated Hermes gateway, left alone. GPU idle (desktop apps only).
- No `write.lock` held. GD's resources were released (checked: no gd-arr lock, no processes).
- Own resources: `sandbox/dr-arr` (MC 25720, RCON 25730, service 3076), `sandbox/dr-ret` (arena 25742/25752, service 3078).
- Other worktrees and their dirty files are untouched. GD artifacts are read only; GD's verdicts are not rewritten.

## 1. The hostile defect: diagnosis

**From GD's own logs** (eval1 + eval2 Z episodes, read before any DR run):
- With a hostile within 6 blocks, 240 of 274 ticks idled, and 255 of 274 had Survival's walk dropped as stale (`moved`).
- Far from hostiles: 0 of 4,348 ticks.

**Cause.** The defect is broader than knockback.
- GD's ask-fresh deliberately did not wait for a fresh answer when a hostile was within 6 blocks.
- So under threat, the standing answer was always about a position from before the last movement (the creature's own walk or a
  knockback).
- R1's consistency rule then dropped every walk, and the creature stood still until it was killed.

## 2. The repair and its engineering test (never credited to learning)

**Repair** `MINDBOT_ASK_FRESH_THREAT=on` (agent tree `62b2d427…`, built by `make_dr.js` from GD's `b968ef88…`):
- Ask-fresh also waits under threat, so threat ticks behave like all other ticks: the model answers about the current observation.
- It adds no act and never chooses for the model. No zombie rule is hand-written.
- Unit test `dr.test.js` 7/7. GD's `gd.test.js`, `idle.test.js` and R1's `r1.test.js` all still pass on the new copy.
- It is applied identically in every registered arm.

**Pilot 1** (`plans/pilot.json`, seeds drp01–06; F0 = GD body, F1 = repair; creature p0; `diag/pilot.json`):

| p0 on the 2-zombie field, 4 seeds | F0 (GD body) | F1 (repair) |
|---|---|---|
| Threat ticks that idled | 92.6 % | 0 % |
| Threat ticks with the walk dropped as stale | 92.6 % | 0 % |
| Threat ticks on which Survival walked | 7.4 % | 100 % |
| Ticks per minute | 34.6 | 35.0 |
| Ask-fresh wait under threat (median / p90) | none | 468 / 532 ms |
| Survival time (mean) | 13.9 s | 31.8 s (4/4 seeds longer) |
| Deaths | 4/4 | 4/4 |

- In T (tree mesa) episodes, the repaired body ran normally (2/2, 90 s, no deaths).
- **The repair restores the model's control under threat. It does not make the creature able to escape:** every zombie episode still
  ended in death.

**Second engineering change (all arms):** zombies are now summoned after the body appears on its start cell.
- GD summoned them about 10 s before the bot joined.
- In pilot 1, S1's drp01 episode began with a zombie 0.5 blocks away.

**Pilot 2** (seeds drq01–04; mobs after join; `diag/pilot2.json`). All 24 episodes died, on both fields.

| Mean survival (s) | p0 | S1 creature | A0 (untrained) |
|---|---|---|---|
| Z (2 zombies) | 22.0 | 20.9 | 14.1 |
| Z1 (1 zombie) | 24.8 | 27.1 | 20.5 |

- On Z, p0 outlived A0 on 4/4 seeds (+8 s mean). On Z1 the signs were mixed.
- By the rule fixed before freezing, the registered zombie field is **Z**.
- **Deaths are at a floor on both fields**, so death counts cannot discriminate arms. Zombie retention rests on survival seconds
  only. This is not an escape test.

## 3. Dream fidelity improvement (engineering)

**Snapshots** (collection only): during collection, the runner records the field's blocks every second into storage slots, plus the
body's rotation, inventory, health and food. A dream rebuilds its state from these, instead of a pristine field.

**Matched smoke** (`snapsmoke` drs01–02 by d2; the SAME 2 states × 18 probes rebuilt both ways):

| | Snapshot rebuild | Pristine rebuild (GD method) |
|---|---|---|
| Sensed ground words match the original question | 36/36 | 0/36 |
| Exact match (ground words and menu keys) | 18/36 | 0/36 |

- The remaining misses came from a snapshot taken 1.9 s before its question, which rotated the side-relative digs, and from dropped
  items, which are not restored.
- The snapshot interval was therefore halved to 1 s before freezing.
- This is a tiny smoke (2 states). The real fidelity is measured on cycle 3's dreams (PENDING).

## 4. Registered tests (frozen; results PENDING)

**evalA.** d2 vs d1 vs p0 on fresh seeds.
- Seeds: T 30, V 10, Z 12; on Z, also the S1 (s1g) and A0 (a0g) reference creatures.
- Primary wood measure: logs per episode, D2−D1 and D2−B. The minimum meaningful effect is 0.25 logs per episode. At the planning SD
  of 0.6, 40 pairs give about 75 % power.
- Zombie retention: survival seconds, D2−B, D2−S, D1−B. Discrimination check B−A. Margin 8 s.

**Arena retention** (S1's own Survival-only harness, rule verbatim): d2 vs s1 (seed 8484) and d2 vs mc3 (8585).

**Cycle 3** (repaired body):
1. col3: d2's own 24 episodes, with snapshots.
2. Dreams d3, rebuilt from snapshots.
3. Rows: GD col1 + col2 + DR col3; dreams GD d1 + d2 + DR d3.
4. Fits r3 (replay) and d3 (dream) from d2, equal compute.
5. evalB: d3 vs r3 vs d2. T 20, V 8, Z 12; at least 24 pairs (underpowered for 0.25, disclosed).
6. Arena: d3 vs s1 (8686) and d3 vs d2 (9494).

## 5. Results

**Run ledger (so far):** one technical failure in evalA. At 22:39:36Z, `evalA-Z-daz03-S` failed because an RCON fill timed out during the scenario build. Under the frozen rules it is not replayed, and it stays in the ledger. Its seed loses the S pair, so the comparisons with S have at most 11 pairs.

### 5a. evalA (scored 23:13Z; `scores/SCORE-evalA.json`, `logs/score-evalA.out`)

180 episodes registered, 179 complete, 1 technical failure (`evalA-Z-daz03-S`, in the ledger and not replayed).

**Wood (primary measure: logs per episode, 40 pairs, T+V)**

| Comparison | Mean diff | 95 % CI | p2 (Holm) | Verdict |
|---|---|---|---|---|
| D2 − D1 | +0.525 | 0.141..0.909 | .0036 (.0072) | **BETTER** |
| D2 − B (p0) | +0.525 | 0.141..0.909 | .0036 (.0072) | **BETTER** |

- d2 mined **21 logs** on **9 of 40 seeds**: 7 of 30 T seeds (17 logs) and 2 of 10 unseen V seeds (4 logs). It also picked up 14 and made 8 planks.
- d1 and p0 mined **0** logs. This is why the two comparisons give the same numbers.
- The effect is above the 0.25 minimum meaningful effect, but its CI lower bound (0.14) is below it.
- Every guard passed for D2:
  - authority 0.956;
  - deaths on T+V 0 vs 0;
  - harm CI −1.6..0.6 HP.
- The secondary measure U (wood use) was also positive: +2.05, CI 0.43..3.67.
- This **replicates GD's offline wood signal in prospective play on fresh seeds**. GD's own gameplay result had been NO CLEAR DIFFERENCE.

**Zombie field (survival seconds; all 59 episodes died; validity OK: at most 28.8 % of episodes in any 5-s band, median 24.5 s)**

| Comparison | Mean diff (s) | 95 % CI | n | Verdict |
|---|---|---|---|---|
| D2 − B | −5.1 | −9.5..−0.7 | 12 | **NOT RETAINED** |
| D2 − S (S1 creature) | +9.0 | 4.7..13.4 | 11 | RETAINED |
| D1 − B | −0.9 | −6.4..4.5 | 12 | RETAINED |
| B − A (discrimination check) | +16.4 | 13.7..19.0 | 12 | test discriminates |

- Mean survival times: B 31.4 s, D1 30.4 s, D2 26.3 s, S 16.9 s, A 15.0 s.
- **d2 lost about 5 s of zombie survival relative to its root p0.** The CI excludes 0, so by the registered rule this is NOT RETAINED, even though the loss is within the 8-s margin on the point estimate.
- d2 stays far above the S1 reference creature and the untrained creature.
- d1, the first dream cycle, did retain.

**Authority on all ticks (strictly > .70 required):** B .893, D1 .947, D2 .956, S 1.0, A .894. Effective authority: .745 / .869 / .887 / 1.0 / .5.
- All three registered arms pass. A passes on raw authority but not on effective authority.

**Pre-registered consequence:** because the D2−B zombie verdict is NOT RETAINED, `run_dr.js` continues cycle 3 from **p0**, not d2, by the rule frozen in advance (§4c). This happens even though d2 is the only creature that mines wood. The rule is not changed after seeing the data.



### 5b. Arena retention for d2 (S1's Survival-only arena harness, rule verbatim)

| Comparison | Mean diff (HP) | 95 % CI | Better / worse / tied | Verdict |
|---|---|---|---|---|
| d2 vs s1, seed 8484 | +0.80 | 0.08..1.52 | 4 / 12 / 32 | **INCONCLUSIVE** (upper bound 1.52 > 1.5; the stillness guard failed: d2 0.29 vs s1 0.24) |
| d2 vs mc3, seed 8585 | −0.26 | −1.14..0.61 | 9 / 7 / 32 | **RETAINED** (deaths and stillness guards OK) |

Each comparison has 96 pairs. Files: `RETENTION-SCORE-d2-vs-s1-8484.json`, `RETENTION-SCORE-d2-vs-mc3-8585.json`.

- **In the arena, d2 kept mc3's Survival skill (the lineage root).**
- Against S1 it is inconclusive: the result sits slightly on the worse side, and the margin is not excluded.

**A-decision** (01:06Z, frozen rule): parent = **p0**, because the zombie field gave NOT RETAINED. Cycle 3 is collected by p0. d2 is kept intact.

### 5c. Cycle 3 (parent **p0** by the frozen rule)

1. **col3:** p0 played 24 of 24 episodes with snapshots, no failures (01:06–01:52Z).
2. **Dream d3:** 24 states, all rebuilt from their own snapshot (no pristine fallback). 357 probes: 347 ok, 1 failed.

**Dream fidelity, the registered improvement.** A probe "matches" when its sensed ground words and menu keys equal the original question's.

| Dream | Matched / ok probes | Rate |
|---|---|---|
| GD d1 (pristine rebuild) | 149 / 372 | 40 % |
| GD d2 (pristine rebuild) | 129 / 308 | 42 % |
| **DR d3 (snapshot rebuild)** | **297 / 347** | **86 %** |

- This rate is descriptive: the states come from a different creature (p0 rather than d1/d2), not from a matched comparison. The 2-state smoke matched 18/36 vs 0/36.
- Dream rows contributed: d1 30, d2 22, **d3 41**.

3. **Rows:**
   - Real train: 2,174 (Survival 2,013 / Gather 161).
   - Real dev: 644.
   - Dream: 93.
4. **Fits from p0** (equal compute: 300 steps, lr 1e-4, seed 303):

| Fit | Integrity | GPU min | Gather dev dig-log mass | Survival nothing mass at wood | Gather anchor TV vs parent |
|---|---|---|---|---|---|
| r3 (replay) | PASS | 37.5 | .053 | .091 | .197 |
| d3 (dream) | PASS | 31.8 | .165 | .102 | .257 |

- Total GPU use: 69.3 of the 360 minutes allowed.
- Adapter shas: r3 survival `fbd1efb2c0a7`, gather `bc00bc65158e`; d3 survival `39fde6c22d38`, gather `46e753d23916`.

### 5d. evalB (scored 07:56Z; `scores/SCORE-evalB.json`)

**Arm label note:** the arm labelled `D2` in evalB is **p0** (the parent the frozen rule chose; `plans/evalB.json` arms `{D2: p0, R3: r3, D3: d3}`).
- Episodes: 120 registered, 119 complete. 1 technical failure, `evalB-Z-dbz02-D2`, kept in the ledger.

**Wood: 28 complete T+V pairs**, at least the 24 required.

| Comparison | Mean diff | 95 % CI | Verdict |
|---|---|---|---|
| D3 − p0 | −0.036 | −0.11..0.04 | NO CLEAR DIFFERENCE |
| D3 − R3 | 0 | 0..0 | NO CLEAR DIFFERENCE |
| R3 − p0 | −0.036 | −0.11..0.04 | NO CLEAR DIFFERENCE |

- **Every arm is at the wood floor:** p0 1 log, r3 0, d3 0.
- This comparison is **uninformative** about wood learning. One cycle from p0 did not reproduce d2's wood behaviour.

**Zombie field** (validity OK: at most 48.6 % of episodes in any 5-s band; all died):

| Comparison | Mean diff (s) | 95 % CI | n | Verdict |
|---|---|---|---|---|
| D3 − p0 | +0.08 | −3.5..3.6 | 11 | RETAINED |
| R3 − p0 | **−6.2** | −11.2..−1.1 | 11 | **NOT RETAINED** |

- Mean survival: p0 30.3 s, R3 24.6 s, D3 30.7 s.
- **The replay-only update lost zombie survival, as d2 did in evalA.** The dream update from the same parent with equal compute did not.
- With n 11 per comparison, this is a narrow result under this body and these scenarios, not an established mechanism.

**Authority on all ticks** (strictly > .70 required):

| | p0 | r3 | d3 |
|---|---|---|---|
| Authority | .895 | .945 | .955 |
| Effective authority | .744 | .863 | .875 |
| Episodes with authority ≤ .70 | 0 | 1 | 0 |

All arms pass.

### 5e. Arena retention after cycle 3

| Comparison | Mean diff (HP) | 95 % CI | Verdict |
|---|---|---|---|
| d3 vs s1, seed 8686 | −0.43 | −1.41..0.54 | **RETAINED** |
| d3 vs parent p0, seed 9494 (file `RETENTION-SCORE-d3-vs-p0-9494.json`) | +0.44 | −0.29..1.18 | **RETAINED** |

## 6. Verdict summary (narrow; this body, these arranged fields)

1. **Hostile defect:** diagnosed (ask-fresh skipped waiting under threat, so every walk was stale) and repaired as engineering in all arms. Threat idling fell from 93 % to 0 %. Zombies still kill every arm: deaths are at a floor, and survival seconds are the only discriminating measure.
2. **Wood:** d2 is **BETTER** than d1 and p0 on 40 fresh pairs (+0.525 logs per episode, p .004). Cycle 3 from p0 (d3 and r3) did not produce wood (floor).
3. **Zombie retention:**
   - d2 vs p0: **NOT RETAINED** (−5.1 s).
   - d2 vs S1: RETAINED (+9.0 s).
   - d1 vs p0: RETAINED.
   - d3 vs p0: RETAINED.
   - r3 vs p0: **NOT RETAINED** (−6.2 s).
4. **Arena retention:**
   - d2 vs mc3: RETAINED.
   - d2 vs s1: INCONCLUSIVE.
   - d3 vs s1: RETAINED.
   - d3 vs p0: RETAINED.
5. **Dream fidelity:** snapshot rebuilds matched 86 % of probes, against GD's 40 % (descriptive).
6. **Authority:** above .70 on all ticks for every registered arm, in both evaluations.

## Resources and timing (final)

- Orchestrator pid 32596: 12-05 18:48:24Z → 12-06 09:49:27Z. evalA 4.4 h, arena runs about 56 min each, col3 46 min, dream 1.7 h, fits 69 min, evalB 3.0 h.
- **Release verified 12-06 09:50Z:**
  - no java or node processes;
  - `dr-arr.lock` and `dr-ret.lock` removed, no `write.lock`;
  - ports 25720/25730/3076/25742/25752/3078 hold only TIME_WAIT sockets;
  - GPU shows desktop apps only;
  - the remaining python 24908 is the user's unrelated gateway, present from the start.
- GPU: 69.3 of 360 minutes.
- Omissions:
  - 2 failed episodes (`evalA-Z-daz03-S`, `evalB-Z-dbz02-D2`), RCON build timeout class, not replayed;
  - 1 failed dream probe in each of d1 and d3.

## Remaining tasks

- A natural-world test was not run.
- There is no replay control for d2 itself.
- The zombie field is not an escape test.
- The follow-on is authorized separately: `mindbot-post-retention-continuation-20261205.md`, see `analysis/plan-v1/post-retention/`.

## Commands

```
node make_dr.js; node make_dr_runner.js; node make_dr_ret.js; node make_dr_train.js
node dr.test.js; node ../grounded-dream/gd.test.js <dr agent>; node ../grounded-dream/idle.test.js <dr agent>; node ../r1/r1.test.js <dr agent>
node dr_arr.js --setup; node dr_ret.js setup
node dr_arr.js --run plans/pilot.json; node dr_arr.js --run plans/pilot2.json; node dr_arr.js --run plans/snapsmoke.json
node states_dr.js dsmoke-snap d2 2 2 <snapsmoke dirs>; node dr_arr.js --dream plans/dream-dsmoke-snap.json; node dr_arr.js --dream plans/dream-dsmoke-prist.json
node fid_dr.js dsmoke-snap dsmoke-prist; node pilot_diag.js <runs>/pilot diag/pilot.json
node mk_plans_dr.js Z; node freeze_dr.js; node run_dr.js (detached)
```

Seeds consumed so far: drp01–06, drq01–04, drs01–02; registered: dat01–30, dav01–10, daz01–12, dc301–24, dbt01–20, dbv01–08,
dbz01–12; arena 8484, 8585, 8686, 9494.
