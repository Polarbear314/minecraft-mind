# PROTOCOL: first-night whole-creature survival (prospective)

**Freeze rule.** This file is frozen by `PROTOCOL-FROZEN.json`, which records the sha of this file and of every listed script. That happens after the DEV smoke (§3) and **before any collection outcome**. After the freeze, the only allowed edit is an amendment appended at the end, with its time and reason, made before the data it affects.

## 1. Code, weights, world
- **Agent:** `claude/whole-survival` @ 92fca95. It is control-v2 @ 7795492 plus `SHELTER_OPTION=digin`, `SURVIVAL_SAMPLE=on` and journal fields; the flags default off.
  - Fixtures: `digIn.test.js` 23/23, plus the 7 existing brain fixtures.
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
**A row** is a Survival decision executed from a **fresh** answer (first use), drawn from its own distribution (`model_sample`) on the P body, joined to its exact logged question.

**Family F:**
- "dig in" is on the asked menu;
- the body is not enclosed at the acting tick.

**Outcome:** health lost in the next 120 s, plus 20 for a death in that window.
- Censored if the window runs past the play end.
- Failed episodes give no rows.

**Anchors:** every other Survival question.

### 5.2 Gate (`gate_wss.js gate`, run ONCE, before any fit)
1. **NEED** (dev F): a0's mean probability of "dig in" < 0.5, AND a0's argmax ≠ "dig in" on ≥ 50 % of dev F rows. If this fails: **NOT NEEDED**, and no fit.
2. **SUPPORT** (train F): ≥ 100 rows, ≥ 30 "dig in", ≥ 30 other, from ≥ 8 episodes.
3. **SIGNAL** (train F): the self-normalised IPW contrast (logged own probabilities as propensities, clipped to [0.05, 0.95]) of 120-s harm, "dig in" minus other, must be ≤ −0.5 HP. Its 2,000-draw episode-cluster bootstrap 90 % upper bound must be < 0.
4. **EFFICACY** (train episodes): sealed ÷ dig-in starts ≥ 0.5.
5. **DEV SIGN:** the dev IPW contrast is < 0, with ≥ 5 "dig in" and ≥ 5 other dev rows.

The verdict is **GO** only if all five pass, otherwise **NO-GO**.

### 5.3 Fit (`train_wss.py`, only on GO; ONE run)
Full objective and recipe are in the script docstring.
- **Recipe:** KL to `t(a) ∝ p0(a)·exp(−Q(a)/2)` on train F rows, plus an a0-own-distribution anchor on train anchor rows (4 + 4 per batch). LoRA from a0; 300 steps; lr 2e-4; seed 0; 45-min cap.
- **Ownership and lock:** single GPU owner (the service is stopped); write.lock by whole-survival.
- **Validity** (implementation, not skill):
  - the sha changed;
  - all values finite;
  - a gradient on every step;
  - dev F mean P(dig in) rises by ≥ +0.10;
  - dev anchor mean TV ≤ 0.10.
- **If validity fails:** REJECT, with no D arm.

## 6. Evaluation and verdicts (`wss_score.js`, scored ONCE after the eval plan ends)
**Authority, all ticks.** The denominator is every journal tick in the play window. The model numerator is `model_argmax`, `model_valid_argmax` and `model_sample`, cross-checked against `action.learned`.

These count in the denominator only, each reported separately:
- `held_option`;
- `explored`;
- `tie`;
- every `hand_*`;
- `unknown`.

Also reported: per-role shares, model-idle share, and the held share.

**Night outcome** (per episode): Σ health drops on consecutive night ticks (tod 13000–23000), plus 20 per death at night. Respawn rises are not harm. The observer harm is reported beside it.

### Engineering: C vs H, paired by seed
| Gate | Rule |
|---|---|
| **AUTH** | C pooled authority > 0.70; at most 1 C episode ≤ 0.70; C unknown ≤ 2 % |
| **SAFE** | mean paired night-outcome difference C − H ≤ 0, AND total C deaths ≤ H deaths |
| **SHELTER** | mean C night-enclosed share > H |

- **Verdict:** PASS only if all three hold. Fewer than 5 complete pairs is INCONCLUSIVE. A harm stop is FAIL.
- **Reported, not gated:** usefulness (cells, Gather acquisitions, placements, crafts, eats), end-of-episode enclosure (trap risk at morning), dig-in starts and seals, and the exact one-sided sign-flip p.

### Learning: D vs C, weights only, paired by seed
| Gate | Rule |
|---|---|
| **PRIMARY** | mean D − C night outcome < 0, AND exact one-sided sign-flip p < 0.05 |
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
