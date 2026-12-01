# PROTOCOL: first-night whole-creature survival (prospective)

**Freeze rule.** This file is frozen by `PROTOCOL-FROZEN.json`, which records the sha of this file and of every listed script. That happens after the DEV smoke (§3) and **before any collection outcome**. After the freeze, the only allowed edit is an amendment appended at the end, with its time and reason, made before the data it affects.

## 1. Code, weights, world
- **Agent:** `claude/whole-survival` @ e745a5f. It is control-v2 @ 7795492 plus `SHELTER_OPTION=digin`, `SURVIVAL_SAMPLE=on` and journal fields; the flags default off.
  - DEV fix 18:20Z: the option digs **3** deep (at 2 the roof cell has no side support) and never sets a falling block overhead (`no_roof_block`). The option text is "dig in for the night: dig down three blocks where I stand and seal a block over my head".
  - DEV fix 2, 18:30Z (from d4): the hold's step rules (`layers.js digInStep`):
    - Only solid full blocks seal (sugar cane had been set overhead in vain).
    - Seal as soon as 4 sides are closed and the roof can be set.
    - Never dig on in a closed shaft with nothing solid to seal it (`no_roof_block`). d4 had dug 32 blocks down through repeated re-starts.
    - A re-choice continues the same hold.
    - A same-tick release is kept as `digIn.after`.
  - Fixtures: `digIn.test.js` 31/31, plus the 7 existing brain fixtures.
  - Copied byte-exact to `sandbox/wss/code/agent/src`, with the tree sha in `sandbox/wss/manifest.json`.
- **Service:** `sandbox/wss/code/agent/src/cortex/layer_service.py --layers gather` on :3021. It is Qwen3-1.7B, 4-bit, and its views are:
  - `survivala` → `survival-a0-empty.pt` (7726510…; d1 only in arm D);
  - `gathera` → `gather-v5.pt` + `gather-a0-empty.pt`;
  - `makea` → `make-a0-empty.pt`.
  - Served identity is read back from `/health` at the start and end of every episode.
- **Server:** `sandbox/wss/server` (the sandbox jar), MC 25569 / RCON 25579, difficulty easy (as live).
- **Worlds:** one freshly generated world per seed (`sandbox/wss/worlds/wss-<seed>`), hashed in the manifest:
  - DEV 1201001–002;
  - COLLECT 1201101–118 (train 101–112, dev 113–118);
  - EVAL 1201201–209.
  - None of these seeds was ever used before.
- **Nature:** the live creature's `brain-map.json` nature, with `fixedCenter` set to the world spawn. That means a world border 75 wide around spawn, animal restock (cows/pigs 5, cap 30) and a hostile cap of 10. This is the creature's standard environment, identical in all arms. It is disclosed because restock and cap are environment management, not the creature's own doing.
- **Memory:** the vault is a read-only copy of the live vault, refreshed before every episode. Recall is by words (`EMBED_MODEL` empty; Ollama is not running), in every arm.

## 2. Episode (identical in all arms)
**Start, all disclosed arrangement:**
- a new player's first spawn in a fresh world: empty inventory, health 20, food 20, recorded from RCON at the start;
- weather clear and fixed; mob spawning and daylight cycle on; keepInventory false;
- `time set 10000` once at the play start (late afternoon).

**Play:** 15,000 game ticks (10000 → 25000: dusk, the whole night, morning), with a 14.5-min wall cap.

**No runner interventions:** no teleport, heal, item, kill or rescue mid-episode. An agent crash is restarted and counted; more than one restart makes the episode `failed`.

**A failed episode:**
- stays in the ledger;
- is never replayed or replaced;
- its pair is dropped from paired statistics and reported.

**Ground truth:** RCON health, food and position every 10 s (`gt.jsonl`), plus the server log (death lines). The agent's own tick journal is the per-tick source; observer harm is reported beside it.

## 3. DEV smoke (unscored, never rows, never evidence)
`plans/dev.json`: d1 C on 1201001, d2 P on 1201002, d3 H on 1201002.

Readiness checks:
- service identity;
- tick provenance present (unknown ≤ 2 %);
- questions logged with `ts == prov.q`;
- `digIn` start/held/release appear in C or P when chosen;
- a held step physically changes the body (y drops on a dig, a block appears on a place);
- the observer runs.

Any plumbing fix found here is made before the freeze and applies to all arms.

**What DEV found (both fixed before the freeze; d1 is dev data only):**
1. **18:20Z, body.** At 2 deep the roof could not be placed. Fixed to 3 deep, with no falling blocks overhead.
2. **18:25Z, runner.** The observer and the episode clock shared one RCON connection concurrently, and replies are not matched to requests. A crossed reply ended d1 at about 8,700 real game ticks.
   - Fix: every command goes through one serial queue (fixture: serial order).
   - Clock replies must read "The time is N".
   - A reading implying more than 25 ticks/s is ignored and logged.
   - The dev plan was stopped after d1.
   - `dev2` ran d4 (C), which exposed DEV fix 2. It was stopped after d4.
3. `dev3` ran d7 C, d8 P and d9 H on 4a69670.
   - d7 sealed in 4.5 s / 3 steps at tod 11,896. It sealed 3 of 11 times, but a0 then broke out of its own shelter itself (step up, dig below), so F was broadened (§5.1).
4. **Fact fix, all arms (e745a5f, 18:55Z).** The prompt said "Open sky above" in a covered shaft with an air gap under its roof (d7). It now says so only when the sky is actually open (`affordances.skyOverhead`).
   - Verified by fixture (32/32) only. No full smoke was run on e745a5f, because this is a wording-only change to the existing narrator.
   - The first collection episode is checked by `devcheck.js` before the rest proceeds.

## 4. Plans (written by `makeplans.js`)
| Plan | Seeds | Arm order |
|---|---|---|
| `collect` | 18 P episodes, seeds 1201101–118 | — |
| `eval-hcd` | 1201201–206 × {H, C, D} | Latin orders HCD, CDH, DHC, CHD, DCH, HDC |
| `eval-hc` | 1201201–209 × {H, C} | H-first on odd positions |

- `eval-hcd` is used **only if** the dream candidate passed validity.
- `eval-hc` is used **otherwise**: gate NOT NEEDED or NO-GO, or validity REJECT.
- Eval is frozen by `EVAL-FROZEN.json` before its first episode. That file records the candidate's sha, or "none".

## 5. Learning (conditional, ONE dream, Survival only)

### 5.1 Rows (`gate_wss.js rows`)
**A row** is a Survival decision that meets all of:
- it was executed from a **fresh** answer (first use);
- it was drawn from Survival's own distribution (`model_sample`) on the P body;
- it is joined to its exact logged question (job, situation, memories, menu, a0's probabilities).

**Family F:** decisions acted at tod 12000–23500 (dusk and night). F covers getting in and staying in.
- DEV d7 showed a0 breaking its own sealed shelter ("step up", "dig below") at dusk. So F was broadened before the freeze from "exposed with dig-in offered" to every dusk and night decision.
- **State:** s = enclosed at the acting tick (0 or 1).

**Outcome:** health lost over the next 120 s of the body's own ticks, plus 20 for a death in that window.
- Censored if the window runs past the play end.
- Failed episodes give no rows.

**Anchors:** every Survival question asked outside dusk and night (day).

**Splits:** train = seeds 1201101–112; dev = 1201113–118.

### 5.2 Critic, targets, gate (`gate_wss.js gate`, run ONCE, before any fit)
**Critic.** Q(a, s) is the self-normalised IPW mean 120-s harm of choosing act a in state s, on train rows.
- Propensities are a0's logged own probabilities, clipped to [0.05, 0.95].
- A cell with fewer than 10 chosen rows gets its state's mean (no reweighting).

**Target.** t(a) ∝ p0(a)·exp(−Q(a, s)/2), over the asked menu. The gate writes the train and dev targets once (`rows/*-targets.jsonl`).

**Gate:**
1. **HEADROOM** (dev): mean TV(p0, t) ≥ 0.05. If this fails: **NOT NEEDED** (a0 is already where its own outcomes point), and no fit.
2. **SUPPORT** (train): ≥ 150 F rows from ≥ 8 episodes, and in some state at least 2 acts each chosen ≥ 10 times.
3. **SIGNAL** (dev, cross-fitted: critic from train, estimate on dev): the self-normalised importance-weighted (t/p0) mean 120-s harm under the targets, minus the logged a0 mean harm, must be ≤ −0.3 HP. Its 2,000-draw episode-cluster bootstrap 90 % upper bound must be < 0.
4. **EFFICACY** (train episodes): sealed ÷ dig-in starts ≥ 0.5.

The verdict is **GO** only if all pass, otherwise **NO-GO**.

### 5.3 Fit (`train_wss.py`, only on GO; ONE run)
**Serving parity (verified before the freeze).** For the same question and the same option order, the trainer's scorer and the sandbox service give identical probabilities (6 rows, max |diff| 0.0; `parity.py`). The 1.7B is strongly letter-position biased, so a0's distribution is taken as its **average over 4 fixed option orders**.

**Targets** (computed once, before any step):
- **F rows:** a0's order-averaged probabilities × the gate's own-outcome weights exp(−Q(a, s)/2), normalised.
- **Anchors:** a0's order-averaged probabilities (self-distillation).
- The logged 2-order probabilities remain the IPW propensities in the gate, because they are what was actually sampled.

**Data (seeded subsamples, for the GPU budget):** 1,200 train F rows; 800 train anchors; 300 dev F rows and 200 dev anchors for validity.

**Recipe:** KL(target ‖ model) per row with a random option order, batch 4 F + 4 anchors. LoRA from a0 (r16/a32/8 blocks); 300 steps; AdamW lr 2e-4, wd 0; clip 1.0; seed 0; 45-min cap.

**Ownership and lock:** single GPU owner (the service is stopped); write.lock by whole-survival.

**Validity** (implementation, not skill; four fixed orders, identical before and after):
- the sha changed;
- all values finite;
- a gradient on every step;
- dev F mean TV to target falls by ≥ 25 % relative to a0;
- dev anchors mean TV vs a0 ≤ 0.15. (Raised from 0.10 before the freeze, because order noise alone moves 2-order averages.)

**If validity fails:** REJECT, with no D arm.

**Self-test** (DEV rows from d8, 3 steps, never served): the plumbing runs. Toward-target was +0.39 after 3 steps. Anchor TV was 0.34 after 3 steps, which is a warning that the anchor half must hold drift. The guard decides.

## 6. Evaluation and verdicts (`wss_score.js`, scored ONCE after the eval plan ends)
**Authority, all ticks.** The denominator is every journal tick in the play window. The model numerator is `model_argmax`, `model_valid_argmax` and `model_sample`, cross-checked against `action.learned`.

These count in the denominator only, each reported separately:
- `held_option`;
- `explored`;
- `tie`;
- every `hand_*`;
- `unknown`.

Also reported: per-role shares, model-idle share, and the held share.

**Primary outcome** (per episode; changed in DEV before the freeze, because d1's first death was a drowning at dusk, before the night window): Σ health drops on consecutive journal ticks over the WHOLE play window, plus 20 per death (any time). Respawn rises are not harm.

Also reported: the night-only outcome (tod 13000–23000) and the observer's night harm.

### Engineering: C vs H, paired by seed
| Gate | Rule |
|---|---|
| **AUTH** | C pooled authority > 0.70; at most 1 C episode ≤ 0.70; C unknown ≤ 2 % |
| **SAFE** | mean paired outcome difference C − H ≤ 0, AND total C deaths ≤ H deaths |
| **SHELTER** | mean C night-enclosed share > H |

- **Verdict:** PASS only if all three hold. Fewer than 5 complete pairs is INCONCLUSIVE. A harm stop is FAIL.
- **Reported, not gated:** usefulness (cells, Gather acquisitions, placements, crafts, eats), end-of-episode enclosure (trap risk at morning), dig-in starts and seals, and the exact one-sided sign-flip p.

### Learning: D vs C, weights only, paired by seed
| Gate | Rule |
|---|---|
| **PRIMARY** | mean D − C outcome < 0, AND exact one-sided sign-flip p < 0.05 |
| **AUTH** | D pooled > 0.70 |
| **SAFE** | D deaths ≤ C deaths + 1 |
| **SERVING** | every D episode served `d1` at start and end; every other episode served `a0` |

- **Verdict:** LEARNED if all hold, otherwise NOT LEARNED. A SERVING failure is INVALID. Fewer than 5 pairs is INCONCLUSIVE.

### Harm stop
Evaluated after every eval episode: in completed pairs, C − H deaths ≥ 5 (or D − C deaths ≥ 5). If it triggers, stop the plan and record FAIL on safety.

### Retention
- **Same-lineage retention:** a0 holds no learned skill, so it is **NOT APPLICABLE**.
- **S1:** bytes untouched. That is persistence only, not across-update retention.
- **Non-target drift** (reported): D vs a0 mean TV on dev anchor questions (from fit validity), and the day-time Survival act mix D vs C in eval.

## 7. Budgets and stops
- DEV ≤ 90 min.
- Collection: 18 × 12.5 min ≈ 3.75 gameplay-h.
- Fit ≤ 60 GPU-min.
- Eval: ≤ 18 episodes ≈ 3.75 gameplay-h.
- `sandbox/wss/STOP` stops a plan between episodes.
- No retune after scores, no second fit, no rescoring with changed rules, no reuse of eval seeds for training.

## 8. What is never done
- No live start, restart, world, pointer or hold change.
- No promotion, push or merge.
- No Codex or external teacher.
- No secret dump.
- S1, v5, a0 and every earlier checkpoint stay byte-identical.
