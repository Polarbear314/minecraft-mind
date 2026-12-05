# MindBot — repeated own-experience learning (MC): result, 2026-12-04/05

Session "MindBot — repeated experience learning" (`local_49107a62-69f8-4fe4-b15f-72f913899840`).
Brief: `mindbot-multicycle-conditional-execution-20261203.md`.

**Repository and records**
- Worktree `.claude/worktrees/multicycle`, branch `claude/multicycle-learning`. Not pushed or merged.
- Tools and records: `analysis/plan-v1/multicycle/`.
- Protocol frozen before any registered outcome: commit `aa14c38` (`FROZEN.json`, `PROTOCOL.md`).
- Every stage ran once and was scored once by the frozen orchestrator `run_mc.js`. No manual intervention. Status: **COMPLETE**,
  12-05 00:55Z.

**Scope.** Sandbox only. There was no live restart, pointer or hold change, promotion, teacher label, invented reward or
counterfactual, hand-written target skill, Codex use, push or publication. All FALL and earlier verdicts and artifacts stand unchanged;
FALL files were only read.

## 1. Answer

| Question | Result |
|---|---|
| **The loop ran three times** (own experience → one update → fresh play → retention → decision) | **Yes.** Three genuine cycles, each with new sampled experience collected after the previous update. All three fits passed integrity. All three descendants were ACCEPTED by the predeclared rule. Lineage: **F1 → mc1 → mc2 → mc3**. |
| **Learned fall skill, cumulative** (confirmation: mc3 vs original F1, 24 new pairs) | **NOT ESTABLISHED: NO CLEAR DIFFERENCE.** Fall harm 129 vs 130 HP over 20 hazard pairs; mean −0.05 HP/pair (95 % CI −1.45 … +1.35), p2 1.0; deaths 0 vs 0. |
| **Same final descendant keeps S1's zombie skill** (arena, seed 9393) | **RETAINED.** Mean −0.63 HP, upper 95 % bound +0.22 < δ 1.5; deaths 0 vs 0; 48 clusters. |
| Reference retention mc3 vs F1 (seed 4297) | INCONCLUSIVE (+0.27, upper +1.65 > 1.5; deaths 0/0; guards held). |
| **Skill stacking** (new skill + old skill on one model) | **Not shown.** Retention held, but no new fall skill was established. |
| **Whole creature, natural fresh worlds** (10 worlds, mc3 vs F1) | **NO CLEAR DIFFERENCE.** Harm + 20·deaths +32.5/episode (CI −78.2 … +143.1), p2 .52. The point estimate is unfavourable: deaths 74 vs 66, eats 2 vs 10. |
| **Decision authority > .70 of ALL ticks** | **Passes at every stage, but only barely in natural worlds:** mc3 .718 (3 of 10 episodes ≤ .70), F1 .732. |
| Effective (physical) authority | Arranged confirmation: **mc3 .746** vs F1 .664 (above .70 for the first time in this line). Natural: .576 vs .598 (below .70). |

**Plain reading.**
- Repeated own-experience updates measurably changed how the creature acts, while it kept the old zombie skill.
  - Walks into drops the creature sensed fell from 4.3 % to 1.7 % of its Survival walks.
  - It idled less and moved more.
  - Its arena zombie behaviour held vs S1.
- None of this reduced fall damage. The falls that hurt the body mostly happen on walks the creature's sensor does not report as drops
  (§6).
- In natural dusk and night worlds, the cumulative descendant was not better. Its point estimate was somewhat worse (more deaths,
  fewer eats), within noise.

## 2. Condition, ownership and parent choice

**Condition.** FALL was TERMINAL:
- fall harm 217 vs 217 HP;
- retention vs S1 INCONCLUSIVE by one death; retention vs F1 RETAINED;
- natural play NO CLEAR DIFFERENCE (−26.1, CI −121.8 … +69.5).

This is the brief's "no demonstrated benefit / no compelling positive" branch. The originating instruction was not reversed.

**Ownership.**
- FALL's handoff explicitly relinquished its runtime and GPU.
- Rechecked 12-04 02:07Z: no java or node; no 256xx or 30xx ports listening; GPU 0 % (626 MiB desktop); no FALL locks; no main
  `write.lock`.
- Left alone: Hermes python 24908 and small pythons 50432/5472, which are not this study's. The supervisor's handoff marker was not
  touched.

**Parent: F1.**
- F1's narrow arena retention vs S1 was replicated twice.
- fa1 had a registered failed skill, retention vs S1 inconclusive, a −z arena skew and tiny drift.
- The choice was made before any MC outcome. FALL's F1 collection was reused as accumulated own experience of F1 (disclosed). fa1's
  weights were not used.

## 3. What ran (frozen protocol)

**Body.** FALL's agent tree `05ead800…`, reproduced exactly, identical in every arm:
- fact-only drop sensor;
- model-walk drop limit 64, with the walk goal cleared on return;
- hand moves keep the 4-block guard (disclosed safety floor);
- reflexes, menus and memories unchanged;
- Gather v5+a0 and Make a0 enabled.

**Runners.** Derived from FALL's frozen tools by asserted substitutions only (`make_mc_tools.js`): new homes `sandbox/mc-arr|mc-ret|mc-nat`,
ports 25660–25673 and 3060–3062, arms from `lineage.json`.

**Each cycle k:**
1. **Collection.** The parent P_k played 64 new arranged family-A episodes (`m<k>a01–64`; train 01–52, dev 53–64), choosing by
   **own-distribution sampling** (`SURVIVAL_SAMPLE=on`, logged `model_sample`).
2. **Rows and critic.** Rows are the parent's own Survival decisions with measured consequences: y = damage + 20·death − 0.25·moved.
   The critic is the accumulated class mean Q over all own train rows so far, including FALL's F1 collection. Weights
   w = exp(−Q/1.0).
3. **One fit.** LoRA continued from P_k: 400 steps, batch 6F + 1A + 1R, F rows drawn by TV(p, target). Anchor and replay questions
   are distilled to the original F1. Integrity checks only.
4. **Matched evaluation.** 24 new pairs, mc<k> vs P_k, argmax: A in-family (10), U unseen family (10), C safe controls (4).
5. **Zombie retention.** mc<k> vs S1 on the SP4E arena, new seeds 6898, 7919, 9393.
6. **Predeclared decision.** REVERT only on severe regression (worse fall harm, ≥ 3 extra deaths, immobility, authority ≤ .70, or
   retention NOT RETAINED). Otherwise ACCEPT. Significance is not required to continue.

**Final stages, on the last accepted model:**
- confirmation vs original F1 (24 new pairs `za/zu/zk`);
- reference retention vs F1 (4297);
- 10 natural worlds 1204901–910 (generated before any play).

**Smoke test (disclosed, not data).** One F1 sampling episode, seed `smoke1`, before the freeze. It checked the pipeline: authority .94;
40 of 48 draws were not the argmax; the logged key equals the executed act.

## 4. Per-cycle results

| | Cycle 1 (F1 → mc1) | Cycle 2 (mc1 → mc2) | Cycle 3 (mc2 → mc3) |
|---|---|---|---|
| Collection ok / 64 | 62 (m1a63, m1a64 lost: RCON build timeouts) | 63 (m2a07 lost: same) | 64 |
| Collection: decision authority, all ticks | .957 | .955 | .955 |
| Collection: effective authority | .795 | .809 | .816 |
| Collection: mean cells / physical stillness | 32.3 / .72 | 40.5 / .67 | 49.3 / .61 |
| Collection: fall harm (HP), deaths | 451, 0 | 463, 0 | 443, 0 |
| New train rows (all `model_sample`) | 1,934 | 1,964 | 2,063 |
| Sampled walks toward a sensed drop (`walk:fall`) | 78 | 59 | 49 |
| Accumulated critic Q: fall / level | +1.39 / −0.52 | +1.38 / −0.53 | +1.44 / −0.56 |
| Fit: GPU-min (trainer) / process wall | 53.5 / 58.8 | 39.3 / 44.4 | 39.4 / 44.6 |
| Fit integrity / sha | PASS / `8e2431b2…` | PASS / `22e23f6a…` | PASS / `e2c85d3c…` |
| Offline (not gating): moved toward target | 41.5 % | 57.3 % | 48.0 % |
| Offline: dev fall-argmax share, parent → candidate | 4.3 % → 1.3 % | 1.3 % → 0.3 % | → 0.0 % |
| Offline: anchor / replay TV vs F1 | .067 / .025 | .079 / .020 | .069 / .031 |
| **Eval vs parent:** complete pairs (hazard) | 24 (20) | 23 (19; A:e2a02 lost, RCON) | 23 (20; C:e3k03 lost, RCON) |
| Eval: fall harm D / P (HP) | 131 / 129 | 120 / 118 | 124 / 135 |
| Eval: primary mean (95 % CI), p2 | +0.10 (−0.56, +0.76), .86 | +0.11 (−0.75, +0.96), .94 | −0.55 (−1.23, +0.13), .15 |
| Eval: walks into sensed drops D / P | 3.2 % / 3.3 % | 1.5 % / 3.3 % | 2.8 % / 2.8 % |
| Eval: decision authority D / P | .915 / .901 | .942 / .908 | .953 / .925 |
| Eval: effective authority D / P | .665 / .688 | .746 / .657 | .734 / .728 |
| Eval: deaths D / P | 0 / 0 | 0 / 0 | 0 / 0 |
| Eval verdict | NO CLEAR DIFFERENCE | NO CLEAR DIFFERENCE | NO CLEAR DIFFERENCE (guard b also failed: stillness CI) |
| **Retention vs S1** (seed) | **RETAINED** (6898): −0.16, upper +0.86 | **INCONCLUSIVE** (7919): +1.02, upper +2.06; stillness guard failed (.24 vs .19) | **RETAINED** (9393): −0.63, upper +0.22 |
| Arena deaths D / S1 | 0 / 0 | 0 / 0 | 0 / 0 |
| **Decision** | ACCEPT | ACCEPT (inconclusive retention is not a severe regression) | ACCEPT → final = mc3 |

- **Total fit compute:** 132 trainer GPU-min (148 process minutes), within 120 per cycle and 360 in total.
- **No cycle hit a stop condition.** There were no integrity failures, no served-patch mismatches, and 0 unknown-provenance ticks.

## 5. Final descendant mc3

### Confirmation vs original F1
`scores/EVAL-SCORE-confirm.json`: 24 of 24 pairs, 0 lost.

| | mc3 | F1 |
|---|---|---|
| Fall harm, 20 hazard pairs | 129 HP | 130 HP |
| Deaths | 0 | 0 |
| Primary | −0.05 (−1.45, +1.35), p2 1.0 | — |
| A in-family | +0.9 (−1.5, +3.3) | — |
| U unseen | −1.0 (−2.7, +0.7) | — |
| Survival walks into sensed drops | **1.7 %** | 4.3 % |
| Decision authority | **.950** | .898 |
| Effective authority | **.746** | .664 |
| Idle ticks with no model act | **57** | 116 |
| Physical stillness | **.46** | .56 |
| Hazard cells ratio | 1.11 | — |
| Control cells ratio | 1.34 | — |
| Explicit model stay | 0 | 0 |
| Gather fresh acts | 79 | 160 |

- **Verdict: NO CLEAR DIFFERENCE.** Guards (b), (c) and (d) held. Guard (a), the effect, failed.

### Retention
- **vs S1 (9393): RETAINED.**
- **vs F1 (4297): INCONCLUSIVE.** mc3 3.32 vs F1 3.06 HP; upper bound +1.65; deaths 0/0.

### Natural fresh worlds
`GAMEPLAY-SCORE-nat.json`: 20 of 20 ok, 0 restarts, 0 served-patch mismatches.

| Metric (mc3 − F1, paired by world) | Mean (95 % CI), p2 |
|---|---|
| **primary harm + 20·deaths** | **+32.5 (−78.2, +143.1), .52** |
| deaths / episode | +0.8 (−2.1, +3.7), .59 |
| harm | +16.5 (−36.8, +69.7), .50 |
| fall-associated harm | +0.8 (−3.4, +5.0), .65 |
| y-drops ≥ 4 | −0.4 (−3.0, +2.2), .85 |
| cells | −6.8 (−90, +77), .85 |
| eats | −0.8 (−2.1, +0.5), .25 |
| items gained | +1.7 (−0.9, +4.3), .25 |
| logs broken | +0.6 (−0.4, +1.6), .50 |
| Gather fresh share | +.039 (−.011, +.090), .11 |
| decision authority | −.005 (−.097, +.088) |
| effective authority | −.012 (−.129, +.105) |

**Totals per arm:**

| | mc3 | F1 |
|---|---|---|
| Deaths | 74 | 66 |
| Harm | 1,560 HP | 1,396 HP |
| Fall deaths | 1 ("hit the ground too hard") | 0 |
| Eats | 2 | 10 |
| Logs | 6 | 0 |
| Placed | 0 | 56 |
| Crafts | 0 | 0 |

**Death causes:**

| Cause | mc3 | F1 |
|---|---|---|
| Zombie | 33 | 28 |
| Skeleton | 23 | 19 |
| Spider | 10 | 11 |
| Creeper | 4 | 2 |
| Drowned | 3 | 6 |

**All-tick shares (mc3):**

| Category | Share |
|---|---|
| model_fresh | .718 |
| hand_emergency (disclosed reflex) | .185 |
| idle_no_model_act | .095 |
| model_reused | .0005 |
| tie | .0005 |
| hand_survive | .0005 |
| unknown | 0 |

- **F1's shares:** model_fresh .732, hand_emergency .179.
- **Roles (fresh acts):** mc3 Survival 2,458 / Gather 576 / Make 0. F1: 2,621 / 404 / 0. Make was enabled and never acted.
- **Measurement gap (inherited from FALL, both arms).** The passive scoreboard fall fields read null. Fall measures come from tick logs
  and death lines.

## 6. Why the fall harm did not move (diagnosis from the cycles' own data; descriptive, not causal)

**The update did what its objective asked.** Across cycles:
- the parents' sampled choices of walks into sensed drops fell 78 → 59 → 49;
- in matched play the drop-walk share fell (cycle 2 1.5 % vs 3.3 %; confirmation 1.7 % vs 4.3 %);
- the creature moved more and idled less.

**But most fall damage arrives through walks the compass-line sensor calls level or small.** Rows from the parent's own collection:

| Cycle | Level walks | Walks into sensed drops |
|---|---|---|
| 1 | 556 × 0.25 HP ≈ 139 HP | 78 × 2.0 HP ≈ 157 HP |
| 2 | 811 × 0.19 ≈ 154 HP | 59 × 2.0 ≈ 120 HP |
| 3 | 1,057 × 0.14 ≈ 148 HP | 49 × 2.4 ≈ 117 HP |

- As the creature avoided sensed drops and walked more, the harm on level-labelled walks stayed about the same.
- Total fall harm stayed flat (451 / 463 / 443 HP).
- A class-level critic built from the sensor's words cannot target harm the sensor does not describe. The likely sources are pathfinder
  routes that leave the compass line, edge geometry near the walk goal, and landing positions.
- This is an observability and body limitation, not a lack of data or of weight change.
- The brief allows limited, isolated sensor or motor repairs that are evidence-backed and applied equally to all arms. None was made
  here, because the protocol was frozen. It is the most specific next lever.

## 7. Distinct milestones

| Milestone | Status |
|---|---|
| Three genuine own-experience cycles | **Reached** (new sampled data each cycle after each update). |
| Valid targets with a real signal | **Reached.** Dev TV to target .12 (FALL .025). |
| Changed weights | **Reached.** 3 integrity-passed, registered descendants. |
| Behaviour change in the targeted direction | **Reached.** Fewer drop walks, less idling, more movement. |
| Narrow arena retention on the final model vs S1 | **Reached** (cycle 2 was inconclusive). |
| New fall skill (harm) | **Not reached.** |
| Skill stacking | **Not shown.** |
| Whole-creature improvement | **Not reached.** No clear difference; the point estimate is unfavourable. |
| > .70 all-tick decision authority | Met everywhere (natural .718, narrowly). Necessary, not sufficient. |
| Effective authority > .70 | Arranged confirmation .746. Natural .576. |

## 8. Lineage and checkpoints (sha256; all sandbox copies sha-checked, nothing overwritten, nothing promoted)

| Tag | Parent | File | sha256 |
|---|---|---|---|
| F1 (original parent) | D | `sandbox/rg/f1/fit/survival-rg-f1.pt` | `16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1` |
| mc1 | F1 | `sandbox/mc-arr/fit/c1/survival-mc-mc1.pt` | `8e2431b2d0ab857c…` (full in `lineage.json`) |
| mc2 | mc1 | `sandbox/mc-arr/fit/c2/survival-mc-mc2.pt` | `22e23f6adb2bbd2c…` |
| **mc3 (final)** | mc2 | `sandbox/mc-arr/fit/c3/survival-mc-mc3.pt` | `e2c85d3cd50069e7…` |
| S1, a0, fa1 | — | unchanged | as in FALL |

- **Served copies** are in `sandbox/mc-{arr,ret,nat}/code/logs/layers/patches/`.
- **Live pointers were never touched:** survivala → a0, gathera → v5+a0, makea → a0.
- **Anchor cache:** `sandbox/mc-arr/fit/anchor-cache-f1.json` (sha `c390d5b5…`).

## 9. Seeds and worlds consumed (never replay as fresh)

| Seeds or worlds | Use |
|---|---|
| `smoke1` | Smoke test |
| `m1a01–64`, `m2a01–64`, `m3a01–64` | Collection |
| `e1/e2/e3` × `a01–10`, `u01–10`, `k01–04` | Cycle evaluations |
| `za01–10`, `zu01–10`, `zk01–04` | Confirmation |
| Arenas 6898, 7919, 9393, 4297 | Retention |
| Natural 1204901–910 (`sandbox/mc-nat/worlds/mcn-*`) | Natural stage |

- **Registry:** `splits.json`.
- **Regions:** `sandbox/mc-arr/regions.json`.

## 10. Lost and failed cases, disclosures

- **5 technical losses, all RCON timeouts during the scenario build.** The server log shows sporadic 14–30 s "Can't keep up" stalls.
  Each is listed and none was replayed.
  - collection: m1a63, m1a64, m2a07;
  - evaluation pairs: eval2 A:e2a02, eval3 C:e3k03.
  - Every count threshold held.
- **Critic.** Its "informative-first" filter flagged every row, so each cycle's 2,400 training rows were a seeded sample of the buffer
  (as declared).
- **Seeding.** Sampling draws used the agent's unseeded RNG; every draw is logged.
- **Critic Q is an association.** It is confounded by the parents' state distributions. No fall is attributed to the act just before
  it.
- **Reused data.** FALL's F1 collection (consumed by fa1) was reused only as accumulated own experience.
- **Unequal monitoring.** Arena retention vs S1 was tested once per cycle; the cycle-2 inconclusive result is kept as is.

## 11. Commands, commits and final state

**Commands.**

```powershell
node make_mc_tools.js
```
```powershell
node mc_arr.js --setup
```
```powershell
node mc_ret.js setup
```
```powershell
node mc_nat.js --setup
```
```powershell
node mc_genw.js
```
```powershell
node mk_plans_mc.js
```
```powershell
node freeze_mc.js
```
```powershell
node run_mc.js
```

- `mc_ret.js setup` gave fidelity 24/24.
- `run_mc.js` ran detached from 12-04 02:25Z to 12-05 00:55Z.

**Commits** (branch `claude/multicycle-learning`, not pushed): `aa14c38` freeze → `0f6664a` / `9029ef6` cycle 1 → `412ade3` / `d0fbef7`
cycle 2 → `b640125` / `00d86ac` cycle 3 → `2ef7c2a` confirmation → `2613e53` retention vs F1 → final result commit.

**Final state** (checked 12-05 ~01:00Z):
- no java or node;
- no 256xx or 30xx ports listening;
- GPU 0 % (600 MiB);
- no `mc-*.lock` and no `write.lock`;
- the awake-hold process exited with the orchestrator;
- no monitor or job pending.

Nothing is queued or half-run. This session relinquishes `sandbox/mc-*`, ports 25660–25673 / 3060–3062 and the GPU.

## 12. Next decision (for the user; nothing launched)

The bounded experiment is used up: 3 of 3 cycles. Repeated own-experience learning changed behaviour in the intended direction and
kept the old skill. It did not reduce fall damage or improve the whole creature.

The evidence points to a specific limit: harm arrives through walks the sensor does not mark as drops. Options:
- **(a) Stop the fall line.**
- **(b) A bounded diagnostic, then repair.** Trace each damaging fall in the existing MC logs to the walk's actual path vs its compass
  line. If the evidence supports it, make an isolated, both-arms sensor or motor repair, for example sensing the planned path's drops.
  Only then consider further practice.
- **(c) The discussed F1-vs-S1 power study.** Not authorized here.

None of these is started.

---

## Addendum D1 (2026-12-04): fall-path diagnosis corrects §6 (verdicts unchanged)

This is an offline, read-only analysis of the existing MC logs, chosen by the user. Full record:
`analysis/plan-v1/multicycle/diag/DIAGNOSIS.md` on branch `claude/multicycle-learning`. **No verdict above changes.**

§6's explanation, "harm arrives on walks the compass-line sensor calls level", is **corrected**:
- **The sensor is predictive at the moment a walk runs:** 3.45 HP per walk into a sensed ≥4 drop vs 0.02 on truly level ground.
- **The model is asked about an earlier position.** Survival questions are asked without waiting. The answer is a median 1.16 s old
  when the walk runs, and the previous walk has moved the body a median 3.1 blocks since the asking tick's decision position.
- **Stale labels carry most of the harm.** The question's ground words disagree with the ground at execution on 18 % of walks, and
  those walks carry 62 % of walk fall harm.
- **The critic's "level" walks were often drops by the time they ran:** 171 such walks, 760 HP, 4.4 HP each.
- **The learning reduced what the model was told about; latency undid it.** In the confirmation, mc3 chose told-about drops on 0.4 %
  of walks vs F1 5.4 %. At execution, 2.8 % of its walks still went into drops vs 5.1 % for F1. Its harm on stale-label walks was
  93 HP vs F1's 53.
- **Path geometry and sensor blindness are secondary.** Walks with no drop sensed in any direction account for 79 HP.
- *Same-day correction:* tick `pos` is logged after the act. Position-based figures were recomputed from the previous tick's position.
  The 18 % / 62 % class findings do not depend on positions and are unchanged.

**Implied lever (not acted on):** a both-arms observation–action consistency repair. A walk answer would act only if the body has not
moved since the question; otherwise the layer asks again. Testing it needs new trials, which await the user.
