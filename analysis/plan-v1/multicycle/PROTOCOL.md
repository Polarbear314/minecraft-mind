# MC — repeated own-experience learning (protocol, frozen before any registered outcome)

Session "MindBot — repeated experience learning" (`local_49107a62-69f8-4fe4-b15f-72f913899840`), 2026-12-04.
Brief: `Documents/mindbot-multicycle-conditional-execution-20261203.md`.
Worktree: `.claude/worktrees/multicycle`, branch `claude/multicycle-learning` (from FALL HEAD `c64bd31`). Tools are in
`analysis/plan-v1/multicycle/`.

**Scope.** Sandbox only. There is no live restart, pointer or hold change, promotion, teacher label, invented reward or counterfactual,
hand-written target skill, Codex use, push or publication. All FALL verdicts and artifacts are kept unchanged and read only.

## 0. Condition and ownership
- **FALL is TERMINAL.**
  - Fall harm was identical: 217 vs 217 HP.
  - Retention vs S1 was inconclusive by one death; vs F1 it was RETAINED.
  - Natural play showed no clear difference (−26.1, CI −121.8 … +69.5).
  - This is the brief's operational "no demonstrated benefit / no compelling positive" branch.
- **FALL relinquished** all runtime and GPU ownership (handoff `mindbot-fall-handoff-20261204.md`).
- **Rechecked 12-04 02:07Z:**
  - no java or node running;
  - no ports 256xx or 30xx listening;
  - GPU 0 % (626 MiB desktop);
  - no FALL locks, no main `write.lock`.
- **Left alone:** Hermes python 24908 and python 50432 (not this study's).
- **Single GPU owner:** this study. Its homes are `sandbox/mc-arr`, `sandbox/mc-ret` and `sandbox/mc-nat`.
- **Ports:** MC 25660–25663, RCON 25670–25673, services 3060–3062.

## 1. Initial parent: F1 (not fa1)
- **F1** (`16b43460…a02a1`): D + one on-policy update. Its narrow arena zombie retention vs S1 was replicated twice (RG seed 8383, FR
  seed 4747).
- **fa1** (`73add251…eb551`):
  - one registered failed new-skill result (NO CLEAR DIFFERENCE);
  - retention vs S1 INCONCLUSIVE (one arena death);
  - a −z arena move skew;
  - offline drift from F1 of only TV .036.
- **The choice.** fa1 adds no demonstrated skill and carries open retention and safety doubt. F1 is the parent with the stronger
  retention evidence.
- **Not cherry-picking.** The choice uses only registered, finished results and is made before any MC outcome.
- **fa1's own experience** (FALL's F1 collection) is reused as accumulated own experience of F1 (§4). fa1's weights are not used.

## 2. Body, sensor and arms (unchanged from FALL; identical in every arm)
- **Agent tree** `05ead800…` (`make_agent.js`, copied verbatim; reproduced exactly at setup).
- **Arm environment:** `MINDBOT_CONTROL=model`, `MINDBOT_ACTS=atomic`, `MINDBOT_DROP_SENSE=on` (fact-only ground words),
  `MINDBOT_WALK_MAX_DROP=64` (model atomic walks only; the walk goal is cleared on return).
- **Disclosed safety floor:** hand moves (flee, border return, wander) keep the 4-block drop guard. They never choose the tested walk.
- **Unchanged:** reflexes (`hand_emergency` / `hand_survive`), the "set aside after 3 refusals" rule, menus and memories.
- **Gather v5+a0 and Make a0 stay enabled** in every arm. Their acts are counted.
- **Runners** are derived from FALL's frozen tools by asserted substitutions only (`make_mc_tools.js`). The changes are:
  - homes and ports;
  - arms taken from `lineage.json` tags;
  - collection plans may set `SURVIVAL_SAMPLE=on`.
- **Sampling** (an existing env-gated feature) is a draw from the model's own averaged probabilities over the acts on the menu, logged
  `model_sample`. It is a genuine model choice. Draws use the agent's unseeded RNG, and every draw is logged.
- **Smoke test, disclosed, not data:** one episode, seed `smoke1`, F1 with sampling, before the freeze. It checked the pipeline:
  - authority .94;
  - 47 Survival rows, all `model_sample`;
  - 40 of 48 draws were not the argmax;
  - the logged key equals the executed act;
  - 0 served-patch mismatches.

## 3. The loop: at most THREE cycles, each with genuinely NEW experience after the preceding update
Cycle k has parent P_k. P_1 = F1; later parents follow §8.

| Step | What | Budget |
|---|---|---|
| 1. Collection | P_k acts with **own-distribution sampling** in 64 NEW arranged family-A episodes: `m<k>a01–52` train, `m<k>a53–64` dev. Seeds are split by scenario. Each episode is a pristine region, a fresh body, 90 s, daytime, mobs off, ground truth every 0.5 s. | 64 episodes |
| 2. Rows and critic | `rows_mc.js k`, once per cycle (§4). | CPU |
| 3. One fit | `train_mc.py k`, once per cycle (§5). Candidate `mc<k>`. | ≤ 120 GPU-min (time stop 110 min); ≤ 360 in total |
| 4. Fresh matched evaluation | `mc<k>` (D) vs P_k (P), 24 NEW pairs: A `e<k>a01–10` (in-family), U `e<k>u01–10` (unseen family, never trained on), C `e<k>k01–04` (safe controls). Argmax in both arms, ABBA order, same scenario, start, inventory, body, menus. | 24 pairs |
| 5. Behavioural zombie retention | `mc<k>` vs S1 on the SP4E flat arena (unchanged rule, δ 1.5 HP, deaths and stillness guards, 24 ABBA jobs, 48 clusters). New layout seeds: c1 6898, c2 7919, c3 9393 (collision-scanned, no prior use). | 24 jobs |
| 6. Decision | §8. | — |

- **Families.** Family U is never collected or trained on. It is only tested.
- **Consumed seeds.** FALL's seeds (feas*, c**, t**, u**, k**, arenas 5252/9292, natural 1203701–710) and all earlier ones are never
  used as fresh.

## 4. Rows, outcome and critic (own experience only)
- **Rows:** every Survival `model_fresh` decision (`model_sample` in collection) with its served question. The served patch is checked
  per question.
- **Outcome over [this tick, next tick):** y = damage_taken HP + 20·death − 0.25·horizontal blocks moved (FALL's rule).
  - Fatal falls are outcomes, never censoring.
  - A last decision with no next tick and no death is censored (counted).
  - No fall is attributed causally to the immediately preceding act. The critic is an association.
- **Accumulated buffer:**
  - FALL's F1 collection (train c01–c52, dev c53–c64; consumed by fa1, reused here only as F1's own experience; disclosed);
  - plus every MC cycle's collection so far (col1 … col<k>).
- **Critic.** Q(class) = mean y of accumulated TRAIN rows whose chosen option had that sensed class. A class needs n ≥ 10; otherwise
  the train mean is used.
  - Classes come from the question's own words: `walk:fall`, `fallfar`, `small`, `water`, `wall`, `level`; other acts by key.
  - It is confounded by the parents' state distributions.
- **Weights:** w = exp(−Q/β) with **β = 1.0**.
- **Training set** (cap 2,400): informative rows first (shown options whose Q differ by > 0.25), then a seeded fill.
- **Dev:** this cycle's dev episodes. Descriptive only.

## 5. The fit (one per cycle)
- **Parent and trainable parameters:** P_k's LoRA r16 A/B on blocks 20–27, Qwen3-1.7B 4-bit, the serving-parity prompt and letter
  read-out, option order shuffled.
- **Optimisation:** loss = KL to soft targets over the shown options; AdamW lr 2e-4; 400 steps; batch 6F + 1A + 1R; clip 1.0;
  seed 100+k.
- **Targets:**
  - **F:** p_Pk(q)·w, renormalised. Drawn with probability ∝ TV(p_Pk, target) + 0.01, a deterministic function of own data.
  - **A:** FALL's anchor questions (F1's own Survival questions from FR natural play; consumed seeds).
  - **R:** S1 arena replay states.
  - Both A and R are distilled to the **original F1's** probabilities (computed once with F1, cached with question hashes) to limit
    cumulative drift.
- **Integrity only** (no offline efficacy gate):
  - sha changed;
  - all values finite;
  - gradients on all 400 steps;
  - no time stop;
  - within 120 GPU-min.
- **On pass:**
  - `mc<k>` is appended to `lineage.json` (file, sha, parent, parentSha, cycle);
  - it is copied, sha-checked and never overwritten, into the mc-arr / mc-ret / mc-nat patches dirs before any play.
- **Recorded, not gating:**
  - dev TV to target;
  - fall mass;
  - fall-argmax share;
  - level-walk and passive mass;
  - anchor and replay TV vs the parent and vs F1.

## 6. Evaluation verdict per pairs plan (`score_cycle.js`, scored once)
- **Primary:** over the 20 hazard pairs (A + U), d = primary(D) − primary(P), where primary = fall damage HP + 20·deaths.
  Reported with a t 95 % CI and an exact sign-flip p2.
- **ESTABLISHED (useful fall avoidance)** requires all of:
  - (a) CI upper < 0 and p2 < .05;
  - (b) hazard cells D ≥ 0.8·P and paired stillness CI upper < +0.10;
  - (c) control cells D ≥ 0.8·P;
  - (d) D's decision authority over ALL ticks > .70.
- **Other outcomes:**
  - (a) alone: LOWER FALL HARM BUT NOT ESTABLISHED;
  - CI lower > 0: WORSE;
  - otherwise: NO CLEAR DIFFERENCE;
  - fewer than 16 complete hazard pairs: INCONCLUSIVE (technical).
- **No exclusions.** Every started case is kept. A pair is lost only on technical failure, and lost pairs are listed.

## 7. Authority and activity (every stage)
- **Decision authority** = `model_fresh` / ALL ticks in the play window. The denominator includes idle, `hand_emergency`,
  `hand_survive`, held/reused, tie, unknown and failed acts.
- **Effective authority** = fresh model acts that did not fail.
- **Reported separately:** explicit stay vs measured physical stillness; cells; farthest distance; fall damage; deaths; role
  contributions (Survival / Gather / Make); walks into sensed drops.
- Strictly > .70 decision authority is necessary, not sufficient.

## 8. Decision after cycle k (conservative, predeclared, `run_mc.js decide()`)
**SEVERE REGRESSION** of `mc<k>` if any of these hold:
- (r1) eval primary CI lower > 0;
- (r2) eval deaths D − P ≥ 3;
- (r3) hazard or control cells ratio < 0.6 (immobility);
- (r4) D eval decision authority ≤ .70;
- (r5) retention vs S1 NOT RETAINED (lower bound > 1.5), or arena deaths D − S1 ≥ 3.

**Branches:**
- **No severe regression → ACCEPT.** P_{k+1} = mc<k>. Significance is not required to continue practice.
- **Severe regression → REVERT.** P_{k+1} = P_k, with fresh seeds. The rows mc<k>'s parent produced stay in the buffer.
- **Two consecutive REVERTs → stop the cycles.**
- **Retention INCONCLUSIVE** (including the deaths guard) is reported. It is not by itself a severe regression.

**Hard STOP** (outputs kept, blocker reported):
- fit integrity failure (no retry);
- fewer than 40 ok collection episodes;
- fewer than 300 new train rows (absent real experience);
- a served-patch mismatch;
- an eval that is technically inconclusive;
- retention that technically failed;
- a host or resource conflict;
- the STOP-MC file.

## 9. Final stages, on the LAST ACCEPTED descendant (none → final stages not run)
| Stage | Design |
|---|---|
| **Independent confirmation** (`confirm`) | Final vs ORIGINAL F1. 24 NEW pairs: A `za01–10`, U `zu01–10`, C `zk01–04`. §6 verdict. |
| **Retention on the same final descendant vs S1** | Its own cycle's test (§3.5). |
| Reference retention vs F1 | Arena seed 4297 (collision-scanned). |
| **Natural fresh worlds** (exploratory) | 10 new worlds 1204901–910 (collision-scanned, generated before any play), F1 vs final, 15,000 ticks from dusk, FALL's scorer (harm + 20·deaths, deaths, cells, eats, items, roles, authority, fall-associated harm). |

## 10. Claims
| Claim | Requires |
|---|---|
| **Learned fall skill (cumulative over cycles)** | Confirmation ESTABLISHED. |
| **Retention** | RETAINED vs S1 on the same final descendant. |
| **Skill stacking** | Both of the above. |
| **Whole-creature improvement** | Natural primary CI upper < 0 and decision authority > .70. CI lower > 0 is worse; otherwise no clear difference. |

- Setup, valid targets, changed weights, narrow arena retention, the fall skill and whole-creature improvement are reported as
  separate milestones.
- A single nonsignificant cycle is not proof of no future. The study stops after at most three cycles, without a sweep.

## 11. Budgets and timing
- **Episodes:**
  - ≤ 3 × 64 collection episodes;
  - ≤ 3 × 24 eval pairs;
  - 24 confirmation pairs;
  - ≤ 4 × 24 arena jobs;
  - 10 natural world pairs;
  - the smoke episode (above).
- **GPU:** ≤ 120 GPU-min per fit, ≤ 360 in total.
- **Expected wall time:** ≈ 24 h. Arranged episodes take ≈ 2 min, arena jobs ≈ 2.3 min, natural episodes ≈ 13 min.
