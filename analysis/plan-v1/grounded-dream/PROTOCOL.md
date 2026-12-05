# GD: grounded dreaming in a full own-experience learning loop (sandbox protocol)

**Authorization.** User brief `C:/Users/hrisch/Documents/mindbot-grounded-dream-mission-20261204.md` (bounded sandbox experiment; ≤120
GPU-min per fit, ≤360 total; no live change, no Codex). Session "MindBot grounded dream" in worktree `.claude/worktrees/grounded-dream`,
branch `claude/grounded-dream` (from R1's frozen commit `f23163a`).

**Ownership checked 12-05 04:12Z:** no java/node, no MindBot ports, no `write.lock`, no study locks; GPU only desktop apps; the MC/R1
session idle. Own resources: home `sandbox/gd-arr`, MC 25700 / RCON 25710 / service 3066, lock `gd-arr.lock`, `write.lock` only during fits.

## 1. Why this task (evidence, before any data)

- R1 found that harm moved to Gather, which walked on stale questions without ground words. Smoke 1 (GD body without the fix in §2.5)
  showed that with R1 on both roles every other tick idled (model share .63).
- Smoke 2 (with §2.5): authority 1.0, but **Survival acted on every tick** (47/47 walks); Gather never acted.
- Smokes 2–4: logs placed near the body were **never perceived**: the body's block scan stopped at the 32 nearest positions of any
  "interesting" block, and grass/dirt/stone filled them (§2.6).
- With perception fixed, Gather is offered "dig log" but gives it p ≈ .05, and Survival yields ("nothing") ~7–11 % of the time. So the
  creature gathers no wood. Wood needs **both** roles to change. This is a whole-creature coordination task, balancing safety (falls) and
  gathering (wood → Make can craft planks).
- **Useful goal:** more wood mined, without more harm, on ledge fields with trees. Old skill tested on the same model: zombie fields.

## 2. Body (identical in EVERY arm; engineering, never credited to learning)

Agent copy `sandbox/gd-arr/code/agent`, built by `make_gd.js` from R1's frozen copy (tree `c4f5d517…`) by asserted substitutions. All
env-gated (`ARM_ENV` in `gd_arr.js`); unit tests `gd.test.js` (all ok), `idle.test.js` (3/3), R1's `r1.test.js` (10/10) on the copy.

1. `MINDBOT_GATHER_GROUND`: Gather's question gets the same fact-only ground words as Survival's.
2. `MINDBOT_WALK_FRESH_GATHER`: R1's stale-walk rule also for Gather walks. R1 itself (`MINDBOT_WALK_FRESH`) stays on.
3. `GATHER_SAMPLE`: own-distribution sampling for Gather in collection, as `SURVIVAL_SAMPLE` for Survival.
4. `MINDBOT_DREAM_CTL`: dream probes only (§4); never set in collection or evaluation.
5. `MINDBOT_ASK_FRESH`: before a tick decides, a Survival/Gather answer to a position the body has left is replaced by awaiting a fresh
   answer about where the body is now. No tick is skipped; the choice is the model's. It never delays a tick with a hostile within 6.
6. `MINDBOT_SCAN_ALL`: the block scan (8 blocks, nearest of each kind, 5 kinds) no longer stops at 32 positions.
7. `MINDBOT_IDLE_FIX`: the pathfinder's `stop()` left a flag that cancelled the next goal. In GD smokes and in R1's own episodes, 19 of
   19 walks right after an idle tick failed. An idle tick with nothing moving now clears the goal directly.

Make a0 is enabled and unchanged in every arm. Hand reflexes and memories are unchanged.

## 3. Scenarios (`scen_gd.js`, deterministic from family + seed; a disclosed curriculum)

- **T:** MC family A mesas plus 8 oak trunks in rings 1–2 around the start (in sight from the start in 40/40 checked seeds). Used for
  collection, dreams and in-family test.
- **V:** MC family U ridges/trenches plus 8 trunks. Unseen family, test only.
- **Z:** flat field plus 4 trunks plus 2 fire-resistant zombies 8–11 blocks away. The old skill on the whole creature, test only.
- Day, easy, no natural spawning, 90 s per episode, border 75. Each episode is built pristine at its own region and never reused.

## 4. Grounded dreams (`gd_arr.js --dream`; measured, never imagined)

**States.** Real decision ticks from the creature's OWN train collection episodes, where Survival's and Gather's questions were about the
same body position (`states_gd.js`, seeded). Wood states (Gather offered "dig log") are taken first; at most 2 states per episode.

**Each probe** (one state × one role × one menu key):
- The field is returned to pristine with minimal block changes. The body is healed, its inventory cleared and it is teleported to the
  question's own position (qpos). After 1.8 s, that key is executed from the role's **current** menu.
- **Continuation (H = 10 s):**
  - a position act (walk, dig/place at a side, climb) runs once and the body then holds;
  - a target act (dig log, pickup, hit) is pursued while it stays on the menu;
  - a forced Survival "nothing" means Survival keeps yielding and the rest of the creature (Gather, Make) acts by its own sampled policy.
- **Measured by RCON:** damage, death, movement, logs mined and picked.

**Fidelity.** A probe is used only if its forced tick sensed exactly the original question's ground words and menu keys. Teleport
deviation is recorded. The yaw is not restored (side-relative digs can differ; the key check catches menu changes).

**Limitations (stated in advance).**
- Inventory is cleared and health is full, rather than the original values.
- One sample per probe.
- Probe continuations differ from on-policy real windows (hold/pursue vs. the policy re-deciding).

## 5. Rows (`rows_gd.js`)

**Real rows** (both roles):
- A role's own fresh, sampled choice that had a consequence:
  - Survival acted, or chose "nothing";
  - Gather executed, or chose "nothing" while Survival also yielded.
- Outcome over [t, t + 10 s) from server ground truth: **y = harm + 20·death − 0.1·moved − 3·logsMined**.
- Windows censored by the episode end are dropped.

**Critic (both arms).** Q(role, class) is the mean y of accumulated train rows; n ≥ 10, else the role mean.

**Dream rows (D only).** For each state × role with ≥ 2 valid measured options, the value is the measured y_probe; Q(class) is used for
unmeasured shown options.

**Targets.** target = p_parent · exp(−value / 2.0).

## 6. Fits (`train_gd.py`; one joint update of the Survival and Gather adapters)

- **Equal compute in both arms:** 300 steps, AdamW lr 1e-4, clip 1.0, seed 300 + k.
- **Batch of 8:**
  - **R** (replay): 6 real rows + 1 Survival anchor + 1 Gather anchor.
  - **D** (dream): 3 real + 3 dream + 1 + 1 anchors.
- **Row draws** are proportional to TV(p, target) + 0.01 within their pool.
- **Anchors** are distilled to the parent's own probabilities (cached per parent):
  - Survival: FALL's F1 natural / S1 arena questions;
  - Gather: MC natural-world Gather questions, worlds 1204901–905 (dev 906–910).
- **Integrity only:** both shas changed, finite, gradient on every step, ≤ 120 GPU-min.
- **Stop:** D with fewer than 20 valid dream rows does not fit.
- **Pre-freeze smoke** (disclosed, not data): 10 steps on smoke rows, integrity PASS, nothing registered, about 9 GPU-min including the
  p0 anchor cache. Gather natural-anchor TV was .42 after 10 steps at lr 2e-4 on 12×-repeated rows, so lr was set to 1e-4 before the
  freeze.

## 7. Plan (orchestrator `run_gd.js`; seeds in `splits.json`, plans in `plans/`, all written before any registered outcome)

**Cycle 1, from parent p0 (Survival mc3 + Gather g0):**
1. Collection `col1`: 36 T episodes (train 01–28, dev 29–36). Both roles sample.
2. Dream d1: 22 wood + 10 other states.
3. Rows c1.
4. Fit **r1** (R) and **d1** (D).
5. Evaluation `eval1`: arms B = p0, R = r1, D = d1; argmax; T 10 + V 8 + Z 8 seeds; arm order rotated through the 6 permutations
   (78 episodes).
6. Score.

**Cycle 2: the dream lineage practises again with NEW own experience.**
1. Collection `col2` by d1: 24 T episodes (train 01–18, dev 19–24).
2. Dream d2: 16 + 8 states, d1 continuing.
3. Rows c2, accumulated from col1 + col2 and d1 + d2.
4. Fit **d2** (D) from d1.
5. Evaluation `eval2`: arms B = p0, D1 = d1, D2 = d2; T 8 + V 6 + Z 6 (60 episodes).
6. Score.

There is no equal-compute replay arm in cycle 2 (stated omission).

## 8. Measures and verdicts (`score_gd.js`; each plan scored once)

**Per episode.** U = 3·logsMined − (damage + 20·deaths). All-tick provenance: model_fresh, model_reused, tie, hand_*, idle, held,
unknown, failed, with every tick in the denominator.

**Primary (T + V pairs, ≥ 14).**
- **BETTER:** paired CI lower > 0, exact sign-flip p2 < .05, and both guards hold:
  - (g1) X's decision authority over ALL ticks > .70;
  - (g2) X's T+V deaths ≤ Y's + 2.
- **BETTER, NOT ESTABLISHED:** the effect is there but a guard failed.
- **WORSE:** CI upper < 0.
- **NO CLEAR DIFFERENCE:** otherwise. This is never a claim of equivalence.

**Retention (Z pairs, ≥ 6; per pair harm + 20·deaths).**
- RETAINED if CI upper < 4 HP;
- NOT RETAINED if CI lower > 0;
- else INCONCLUSIVE.

**Holm** across a plan's three comparisons is reported beside the raw p2.

**Comparisons:**
- Cycle 1: **D vs B** (does the loop with dreams improve the creature?), **D vs R** (do dreams add over equal-compute replay?), R vs B.
- Cycle 2: D2 vs D1, D2 vs B, D1 vs B.

**Descriptive:** logs, planks, harm, deaths, cells, stillness, effective authority, roles, Survival yield reasons, dream fidelity, and
offline target movement (never gating).

## 9. Decisions and stops (predeclared)

**Cycle 2 runs unless d1 shows a severe regression vs p0** in eval1, i.e. any of:
- primary WORSE;
- 3 or more extra T+V deaths;
- Z NOT RETAINED;
- authority ≤ .70.

Significance is not required to continue practising. Continuing is not a claim of skill.

**Stops:**
- a STOP file;
- an agent-tree or adapter sha mismatch;
- the service not confirming the arm;
- a held `write.lock`;
- more than 8 consecutive technical failures;
- a fit failing integrity (no gameplay for that tag).

Failures stay in the ledger and are never replayed.

**Nothing is promoted.** Live pointers, MC/R1/FALL artifacts and other worktrees are untouched.

## 10. Budget

- **GPU (fits):** about 25–45 min each × 3, plus the anchor cache. Hard caps 120 per fit, 360 in total.
- **Wall clock (estimate, not a promise):** cycle 1 about 7 h, cycle 2 about 5 h.
