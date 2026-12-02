# PROTOCOL: model-directed own-experience learning loop (prospective)

**Freeze rule.** `PROTOCOL-FROZEN.json` records the sha of this file and of every listed script. It is written before the first collection episode. After the freeze, the only allowed edit is an amendment appended at the end, with its time and reason, made before the data it affects.

**Pilot context (written before the freeze).** The frozen pilot failed all three of its parts:
- A pooled authority was .740, but one episode was .678;
- A had 16 deaths vs H 8;
- walks moved the body on only .58 of attempts.

The body and the code are unchanged after the pilot. Per PILOT.md §Use, collection proceeds. The eval gates SAFE, USEFUL and AUTH carry the burden.

## 1. Code, weights, world
**Agent:** `claude/model-directed` @ 7d25fc3, copied byte-exact to `sandbox/mdl/code`, with the tree sha in the manifest.
- The atomic body is DESIGN §2.
- Two DEV fixes were made after smoke s1: walk and dig-at complete before the next decision, and the atomic job texts are neutral.

**Service:** `sandbox/mdl` :3023, Qwen3-1.7B 4-bit:
- `survivala` → a0 (7726510…) in arms A and AP, and the candidate d1 in arm D only;
- `gathera` → v5 + a0;
- `makea` → a0.

Served identity is read from `/health` at the start and end of every episode.

**Episode:** as PILOT.md (same arrangement, `time set 10000`, 15,000 game ticks, no runner intervention). One restart is allowed; more than one makes the episode `failed`. A failed episode stays in the ledger, is never replaced, and gives no rows.

**Seeds (fresh, never played):**
| Set | Seeds |
|---|---|
| COLLECT | 1201321–332 (train 321–329, dev 330–332) |
| EVAL | 1201341–350 |

## 2. Collection (`plans/collect.json`)
- Arm **AP** = A with `SURVIVAL_SAMPLE=on`: Survival's executed act is ONE draw per answer from its own averaged distribution over the acts still on the menu.
- Gather and Make act by argmax.
- There is no programmed exploration.

## 3. Rows, critic, gate (`gate_mdl.js`, run ONCE before any fit)
**Rows:** fresh `model_sample` Survival decisions, joined to the exact logged question.

**State, as the model was told it:**
| State | Condition |
|---|---|
| T | a hostile ≤ 8 blocks |
| N | otherwise, tod 12500–23500 |
| D | otherwise (day, no threat) |

- F rows are the T and N decisions.
- Anchors are the D questions.

**Outcome:** health lost over the next 60 s of the body's own ticks, plus 20 for a server death line inside that window. A row is censored if the window passes the play end.

**Critic.** Q(class, state) is the self-normalised IPW mean outcome on train rows.
- Propensity is the logged own probability of the chosen key, clipped to [0.05, 0.95].
- A cell with fewer than 10 rows falls back to its state mean.
- The class is the menu key, except: in T, walks are classed away / toward / side relative to the nearest hostile's stated bearing; in N, walks are one class; side digs and side placements are grouped.

**Target:** t(a) ∝ p0(a) · exp(−Q(class(a), s) / 2) over the asked menu.

**Gate:**
1. **HEADROOM** (dev): mean TV(p0, t) ≥ 0.05. Otherwise **NOT NEEDED**.
2. **SUPPORT** (train): ≥ 150 F rows from ≥ 6 episodes, and in T or N at least 2 classes each chosen ≥ 10 times.
3. **SIGNAL** (dev, cross-fitted): the self-normalised IPW value under the targets minus the logged mean must be ≤ −0.3 HP, with the 2,000-draw episode-cluster bootstrap 90 % upper bound < 0.
4. **PASSIVITY** (dev): the mean target-minus-parent mass on "stay" + "nothing" must be ≤ +0.10. This guards against an objective that rewards hiding or idling.

The verdict is **GO** only if all four pass, otherwise **NO-GO** (or NOT NEEDED).

## 4. The ONE fit (`train_mdl.py`, only on GO)
This is the whole-survival recipe with serving parity, unchanged.
- **F targets:** a0's 4-order-averaged probabilities × the gate weights exp(−Q/2).
- **Anchor targets:** a0's 4-order-averaged probabilities.
- **Loss:** KL(t ‖ model), batch 4 F + 4 anchors.
- **Recipe:** LoRA from a0 (r16/a32/8 blocks); 300 steps; AdamW lr 2e-4; clip 1.0; seed 0; 45-min cap.
- **Ownership:** single GPU owner (the service is stopped); `write.lock` held by model-directed.

**Validity:**
- the sha changed;
- all values finite;
- a gradient on every step;
- dev F mean TV to target falls by ≥ 25 %;
- dev anchor TV vs a0 ≤ 0.15.

If validity fails: REJECT, with no D arm.

## 5. Evaluation (`plans/eval.json`, frozen by `EVAL-FROZEN.json` before its first episode; only if the candidate is valid)
**Design:** seeds 1201341–350 × {A, D}. The order alternates by seed (A first on odd positions). D differs from A only in the Survival adapter.

**Scoring:** `mdl_score.js` (the per-episode all-tick categories and outcomes), scored ONCE after the plan ends.

**Primary outcome** per episode: summed health drops + 20 × server deaths over the whole play window.

| Gate | Rule |
|---|---|
| **LEARNED** | mean D − A primary < 0, AND exact one-sided sign-flip p < 0.05 over complete seed pairs |
| **AUTH** | D pooled `model_fresh` > 0.70, and at most 1 D episode ≤ 0.70 |
| **SAFE** | D deaths ≤ A deaths + 1 |
| **USEFUL** | D mean cells ≥ 0.8 × A mean cells, AND D model-"stay" share ≤ A + 0.10 |
| **SERVING** | every D episode served d1 at start and end; every A episode served a0 |

- **Verdict:** LEARNED only if all five hold. Otherwise NOT LEARNED. A SERVING failure is INVALID. Fewer than 6 complete pairs is INCONCLUSIVE.
- **Harm stop:** D − A deaths ≥ 8 over completed pairs stops the plan and records FAIL on safety.
- **Mechanism, reported:** in T decisions, the share of walks away / toward / side, and of attack and stay, D vs A.

**Mission authority.** It is reported for every arm with the strict all-tick > 70 % rule, plus the per-episode distribution, the model-"stay" share and the non-model categories.

## 6. Retention
- **Survival lineage a0 → d1:** a0 holds no learned skill, so same-lineage old-skill retention is **NOT TESTED**.
- **Gather v5+a0 and Make a0:** bytes unchanged. That is persistence only.
- **S1:** frozen and not served. Nothing here claims S1 stacking.
- **Non-target drift:** dev anchor TV (fit validity) and the D-vs-A day-time act mix.

## 7. Budgets and stops
- Collection: 12 × about 13 min ≈ 2.6 gameplay-h.
- Fit: ≤ 60 GPU-min.
- Eval: 20 × about 13 min ≈ 4.3 gameplay-h.
- `sandbox/mdl/STOP` stops a plan between episodes.
- No retuning after scores, no second fit, no rescoring with changed rules, no reuse of eval seeds.
- Nothing live: no start, restart, pointer, hold, promotion, push or merge. No Codex. No external teacher. No Claude-authored labels.

## Amendment 1 (2026-12-02T01:17Z, before the gate is run; no gate output has been seen)
**Defect.** Server-log death lines carry the local wall clock and no date. Both `gate_mdl.js deathTimes` and `mdl_score.js` dated them on the UTC day of `playStart`. They only corrected forward, never back. So for episodes that started after UTC midnight (k-1201328 to 332), every death fell outside the window, and those episodes scored 0 deaths against 6, 9, 10, 10 and 10 journal death events.

**Fix.** Each line now takes the date that puts it within ±12 h of `playStart`.

**Verified:**
- server deaths equal journal death events in all 12 collect episodes;
- pilot counts are unchanged;
- `gate_mdl.test.js` passes.

**Effect on scripts.** Only the death time changed. New shas: `gate_mdl.js` 5ff1834b…, `mdl_score.js` a862865f…. No rule, threshold or design changed.

**Execution.** The rows were rebuilt with the fix, then the gate ran once.
