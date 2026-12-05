# DR: retain zombie avoidance, evaluate grounded-dream wood learning, continue the loop (sandbox protocol)

**Authorization.** User brief `C:/Users/hrisch/Documents/mindbot-dream-retention-mission-20261205.md` (sandbox only; ≤120 GPU-min per
fit, ≤360 in total; no live change, no promotion, no push, no Codex). Worktree `.claude/worktrees/dream-retention`, branch
`claude/dream-retention`, cut from GD's final commit `007b624` (GD artifacts read only).

**Ownership checked 12-05 17:40Z:** no java/node; the two python processes were the user's unrelated Hermes gateway (left alone); GPU
only desktop apps; no `write.lock`; ports 25720/25730/3076 (episodes) and 25742/25752/3078 (arena) free. GD recorded release at 15:34Z.
Own resources: homes `sandbox/dr-arr` and `sandbox/dr-ret`, locks `dr-arr.lock` / `dr-ret.lock`, `write.lock` only during fits.

## 1. Diagnosis of the hostile defect (GD logs, before any DR data)

GD eval1 + eval2 Z episodes: with a hostile within 6 blocks, 240 of 274 ticks idled and 255 of 274 had Survival's walk dropped as
stale (`moved`); far from hostiles 0 of 4,348 ticks. The cause is broader than knockback: ask-fresh (GD change 5) deliberately did not
wait for a fresh answer under threat, so the standing answer was always about a position before the last movement (the creature's own
walk or a knockback), and R1 dropped every walk. The creature stood still until killed.

## 2. Body (identical in EVERY registered arm; engineering, never credited to learning)

Agent copy `sandbox/dr-arr/code/agent` (tree `62b2d427…`), built by `make_dr.js` from GD's frozen copy (`b968ef88…`):
8. `MINDBOT_ASK_FRESH_THREAT=on`: ask-fresh also waits under threat. Threat ticks become identical to all other ticks: the model's
   answer is about the current observation. No act is added, nothing chooses for the model (unit test `dr.test.js` 7/7; GD's
   `gd.test.js`, `idle.test.js` and R1's `r1.test.js` still pass on the copy).
9. Provenance only: `prov.settle = { did, ms }` per tick.

Runner `dr_arr.js` (derived from `gd_arr.js` by `make_dr_runner.js`):
- **Mobs are summoned after the body has appeared on its start cell** (GD summoned them ~10 s before the bot joined; pilot S1 drp01
  started with a zombie 0.5 blocks away). Identical in all arms.
- **Snapshots, collection only** (`plan.snapshot`): every 1 s the field's blocks are cloned to a storage slot, and rotation (every 0.5 s),
  inventory, health and food are recorded. Dreams rebuild a state from its own snapshot (blocks, items, yaw, health), not a pristine field.

## 3. Engineering pilots (not registered; never scored as learning or retention)

- `pilot` (seeds drp01–06): F0 (GD body) vs F1 (repair) on creature p0, and reference creatures S1 / A0 with the repair; 2-zombie Z.
- `pilot2` (seeds drq01–04): repaired body + mobs after join; Z (2 zombies) vs Z1 (1 zombie); p0, S1, A0.
- The zombie family for the registered tests is chosen from the pilots **before freezing**, by one rule: the field whose survival
  times are not at a floor/ceiling (the scorer's validity rule) and that separates arms most. Results are reported in RESULT.md.

**Pilot results (engineering; `diag/pilot.json`, `diag/pilot2.json`).**
- Repair, pilot 1 (p0, 2-zombie Z, 4 seeds): threat ticks idle 92.6 % (F0) → 0 % (F1); stale-walk drops 92.6 % → 0 %; Survival walks
  on 100 % of threat ticks; throughput unchanged (≈ 35 ticks/min); ask-fresh wait under threat median 468 ms (p90 532). Survival time
  13.9 → 31.8 s (4/4 seeds longer). **Every episode still ended in death (16/16)**: the repair restores the model's control under
  threat; it does not make the creature able to outrun two zombies.
- Pilot 2 (mobs after join, all arms repaired): every one of 24 episodes died on both fields. Survival seconds, p0 / S1 / A0:
  Z 22.0 / 20.9 / 14.1; Z1 24.8 / 27.1 / 20.5. p0 − A0 per seed: Z +0.6, +15.2, +11.7, +4.1 (4/4 positive); Z1 +18.8, −12.7, +10.2,
  +1.0.
- **Decision (rule above): Z (2 zombies)**: not at a floor in survival time, and it separated a trained creature from the untrained
  A0 consistently. **Deaths are at a floor on both fields** (all die), so death counts cannot discriminate arms; zombie retention rests
  on survival time only, and this is reported as such. Neither field is an escape test.
- **Snapshot smoke** (`snapsmoke` seeds drs01–02 by d2; dream plans `dsmoke-snap` / `dsmoke-prist`, the SAME 2 states × 18 probes rebuilt
  two ways): snapshots 45/45 ok (~125 ms each, no ground-truth rows lost); sensed ground words matched the original question in 36/36
  snapshot probes vs 0/36 pristine; exact match (ground words AND menu keys) 18/36 vs 0/36. The remaining misses came from one state
  whose snapshot was 1.9 s older than its question (side-relative digs rotated) and from dropped items (not restored). Hence the
  snapshot interval was halved to 1 s before freezing. Dropped item entities are still not restored (limitation).

## 4. Registered tests

### 4a. evalA: prospective d2 vs d1 vs p0 (wood + whole creature) and zombie retention, fresh seeds

- Arms B = p0, D1 = d1, D2 = d2 on T (in-family arranged mesas with trees, 30 seeds `dat01–30`) and V (unseen arranged ridges, 10
  seeds `dav01–10`); argmax; arm order rotated over all 6 permutations. Z family (12 seeds `daz01–12`): B, D1, D2 plus references
  S = s1g (Survival S1 + Gather g0) and A = a0g (empty Survival + Gather g0), order rotated.
- **Primary wood measure:** logs mined per episode, paired by seed (X − Y). Comparisons **D2−D1** and **D2−B** (Holm reported).
- **Minimum practically meaningful effect:** +0.25 logs per episode. Planning SD of the paired difference 0.6 (GD eval2, 13 pairs,
  zero-inflated): 40 pairs give ≈ 75 % power at two-sided α .05; a larger true SD lowers it. 40 pairs are what the elapsed budget
  allows (≈ 4.5 h of play). No guarantee of a decisive outcome; no interim look; failed episodes are never replayed; fewer than 34
  complete pairs → INCONCLUSIVE.
- Verdicts and guards: `score_dr.js` header (BETTER needs CI lower > 0, sign-flip p2 < .05, authority > .70, deaths ≤ +2, harm CI upper
  < 4 HP). Secondary (never gating): U, planks, harm, deaths, mobility (cells, stillness), authority, effective authority, T and V apart.
- **Zombie retention (same weights):** survival seconds on the zombie field (death time, or 90 s if alive), paired X − Y; comparisons
  **D2−B** (vs its root, which carried mc3's retained skill), **D2−S** (vs the arena-skilled S1 creature), and the discrimination check
  **B−A**. Validity first: < 90 % of the plan's zombie episodes within any 5-s band, ≥ 10 pairs, SD > 0, else RETENTION UNKNOWN.
  RETAINED if CI lower > −8 s; NOT RETAINED if CI upper < 0; else INCONCLUSIVE. Deaths and harm reported beside it.

### 4b. Arena retention (Survival-only; S1's own harness, rule verbatim)

`dr_ret.js` (from `mc_ret.js`): S1's arena jobs (layouts QA/QB, 96 pairs, 20 × 0.5-s decisions), new layout seeds: d2 vs s1 (8484),
d2 vs mc3 (8585); after cycle 3: d3 vs s1 (8686), d3 vs d2 (9494). RETAINED if upper95 < 1.5 HP and deaths guard; NOT RETAINED if
lower95 > 1.5; else INCONCLUSIVE. Fidelity: the generator at seed 6262 reproduces SP4E's 24 job files byte for byte (checked at setup).

### 4c. Cycle 3 (the learning loop continues on the repaired body)

1. **col3:** d2 plays 24 new T episodes (`dc301–24`; train 01–18, dev 19–24), sampling its own distribution, with snapshots.
2. **dream d3:** states from col3 train by GD's selection rule (16 wood + 8 other, ≤ 2 per episode), each rebuilt from its own
   snapshot (pristine fallback if none, counted apart). Same probe semantics, H = 10 s, measured by RCON. Fidelity is checked exactly as
   GD (sensed ground words and menu keys equal the original question's); only matches become dream rows. The match rate is compared
   with GD's 40 % (descriptive).
3. **rows c3** (`rows_dr.js`): accumulated own experience GD col1 + col2 + DR col3; dreams GD d1 + d2 + DR d3.
4. **fits** (`train_dr.py`, = `train_gd.py` with DR paths): from parent d2, **r3** (R: 6 real rows/step) and **d3** (D: 3 real + 3 dream),
   equal compute (300 steps, lr 1e-4, seed 303, anchors as GD). Integrity only; D needs ≥ 20 valid dream rows.
5. **evalB:** D3 = d3, R3 = r3, D2 = d2 on T 20 (`dbt`), V 8 (`dbv`), zombie field 12 (`dbz`); comparisons wood D3−D2, D3−R3,
   R3−D2 (MIN_WOOD scaled to 24 complete pairs for this plan; disclosed as underpowered for the 0.25 effect), zombie D3−D2, R3−D2.
6. Arena: d3 vs s1, d3 vs d2.

**Cycle 3 runs** unless evalA shows a severe regression of d2 vs p0 (wood WORSE, ≥ 3 more T+V deaths, zombie NOT RETAINED, or
authority ≤ .70); then the loop continues from p0 instead (stated in RESULT). Significance is not needed to continue practising.

## 5. Stops

STOP files (`sandbox/dr-arr/STOP` before the next unit, `STOP-DR` before the next step); agent-tree or adapter sha mismatch; service
not confirming the arm; a held `write.lock`; > 8 consecutive technical failures; a fit failing integrity (no gameplay for that tag);
GPU budget (120/fit, 360 total). Failures stay in the ledger.

## 6. Missing controls (stated in advance)

- No natural-world (non-arranged) wood test; T and V are arranged curriculum fields.
- No replay-only counterpart of d2 itself (cycle 3 adds r3 vs d3 from the same parent d2 instead).
- One sample per dream probe; probe continuations differ from on-policy play.
- Zombie tests are daytime, flat, 2-or-1 fire-resistant zombies; not night play.
