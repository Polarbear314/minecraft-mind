# FR PROTOCOL: fresh-world replication of F1, D, S1 and a0, plus F1's arena retention (registered before any outcome)

Session "MindBot — fresh-world replication". Brief: `C:/Users/hrisch/Documents/mindbot-fresh-world-replication-execution-20261202.md`.
This is an evaluation of EXISTING frozen weights in the sandbox only. There is no training, no promotion, no live restart, no change to pointers or holds, and no change to sensors, the menu or the controller.
Every earlier verdict stands as recorded, including EXU's rejection of D and RG's one-look results. This protocol is a separate, **exploratory** confirmation with ten independent worlds.

## 1. Ownership and resources (verified before any runtime/GPU work)
- **RG handoff**: commit fcb1633 (`../retention-gameplay/HANDOFF.md`, = `Documents/mindbot-retention-gameplay-handoff-20261202.md`).
  - RG explicitly relinquished runtime and GPU ownership of `sandbox/rg` and `sandbox/rg-ret`, their ports and the GPU. It confirmed this by message too.
  - RG holds no reserved seeds.
- **Host state at verification**:
  - No java or node process.
  - `rg.lock`, `rg-ret.lock` and the main-checkout `write.lock` are absent.
  - Ports 25592/25593/25602/25603/3035/3036 and this protocol's 25610/25611/25612/25620/25621/25622/3040/3041 are closed.
  - GPU (RTX 3060): ≈ 700 MiB used by desktop apps, with no compute owner. A Lunar Client (the user's Minecraft client) is open. That is host load, not a competing job, and it is left alone.
  - Hermes python processes 24908/52316 are unrelated and left alone.
- **Own homes**: `sandbox/fr` (gameplay) and `sandbox/fr-ret` (arena). RG's sandboxes and records are only read. One GPU owner (this session), used in sequence: serving smoke, then arena retention, then gameplay.

## 2. Arms (exact identities; sha256 checked at setup, at every arm switch and per request)
| Arm | Lineage | Source (read only) | sha256 |
|---|---|---|---|
| **F** = F1 | D + one on-policy own-consequence update from D's own Stage A play (RG Stage C) | `sandbox/rg/f1/fit/survival-rg-f1.pt` | 16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1 |
| **D** | S1 + one own-consequence update from a0's play (EXU; rejected by EXU validity) | `sandbox/exu/fit/survival-exu-d1.pt` | 7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965 |
| **P** = S1 | a0 + SP3 arena training (critic soft targets on a0's arena experience) | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c |
| **U** = a0 | Empty adapter (all 56 B matrices = 0; meta version 0, parent none) over Gather v5. This is the unedited baseline and the current live Survival. | live `logs/layers/patches/survival-a0-empty.pt` | 7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a |

- **Lineage check (CPU)**: F1 meta parentSha = D, and D meta parentSha = S1. Every adapter has 56 finite LoRA pairs with the same config (r16, α32, blocks 20–27, 7 targets). The A-matrix distance from a0 grows along the chain: S1 2.75, D 4.56, F1 6.03.
- **Identical in every arm**:
  - Gather `v5+a0` (gather-v5.pt e04be66a…) and Make a0.
  - Base Qwen3-1.7B 4-bit and view `survivala`.
  - Agent tree 623e3021 (`claude/model-directed` @ 7d25fc3, = RG/EXU/MDL served tree, checked by `fr.js --setup`).

## 3. Body, runner and safety (identical across arms; unchanged from RG Stage A/C)
- **Runner**: `fr.js` is generated from RG's frozen `rg.js` by asserted substitutions only (`make_fr.py`). The substitutions cover:
  - home, ports and seeds;
  - the four hard-coded adapter shas, plus copying F1 into the fr patches;
  - freeze file `FR-FROZEN.json`.

  World import is replaced by fresh generation (`fr_genw.js`, = RG `rg_genf.js` with home/ports/seeds substituted).
- **Body**: `MINDBOT_ACTS=atomic` and `MINDBOT_CONTROL=model`. The env is RG's: argmax, no sampling, no coded exploration, no critic at run time, no scripted multi-step skill.
- **Episode**:
  - Start state: a fresh copy of the seed's generated world (hash-checked against the manifest every episode), the bot's first spawn, an empty inventory, full health and food, and a fresh vault/memory copy from the same snapshot.
  - Settings: `time set 10000`, difficulty easy, clear weather, mob spawning and daylight cycle on, border 75 centred on the world spawn.
  - Length: 15,000 game ticks (≈ 12.5 min, dusk and most of a night).
  - Runner limits: no runner help, teleport, heal, items or kills. One agent restart is allowed. There is no harm stop: deaths are outcomes.
- **Equal safety floor**: the agent's own `hand_emergency` / `hand_survive` reflexes, counted as hand ticks. Nothing is added or removed.
- **Interface caveat (unchanged)**: the question tells the distance to the world edge but not its direction (RG §5 finding). This is reported, not fixed, because a fix needs separate authorization.

## 4. Seeds (fresh; collision-checked against ALL prior usage before generation)
- **Gameplay worlds**: **1203611–1203620**, generated by `fr_genw.js` after freezing. No player joins (checked in the generation logs). Each world is hashed into `sandbox/fr/manifest.json`.
- **Arena layout**: **4747**.
- **Collision check (recorded in `SEED-CHECK.json`)**:
  - Method: a full no-ignore ripgrep over the repo root, all worktrees, `sandbox/` (all text, logs, manifests, server.properties; binaries/venv/embeddings excluded) and `Documents/`. Pattern: exact standalone numbers, not inside decimals or longer numbers.
  - Rejected candidates: 9595 (used by Gather manifests) and 6464 (RG warning).
  - Excluded because consumed or used: 1201321–332, 1201341–350, 1202401–410, 6161, 6262, 6363, 8383.

## 5. Gameplay plan (`plans/fr1.json`, written by `fr_plan.js` before freezing)
- **Size**: 4 arms × 10 seeds = **40 episodes** (the cap).
- **Arm order per seed**: one row of a 4×4 Williams square over (F, D, P, U), with rows assigned to seeds by a fixed seeded shuffle (mulberry32(20261202)). Assigned rows: 2,1,0,3,2,1,0,0,3,3.
- **Order**: the runner plays seeds in order and is resumable. Every attempted episode stays in the ledger and is never replayed.
- **Failures**: a failed episode (server/agent did not start, < 90 % ticks, > 1 restart) drops only that seed's pairs involving that arm.
- **Never grounds for exclusion**: deaths, trapping, failed movement and low control.

## 6. Contrasts and analysis (unit = independent world; paired by seed; no tick-level inference)
- **Primary: F1 vs S1 (F − P) on primary = harm + 20 × deaths**, mean of paired differences, t 95 % CI, exact two-sided sign-flip p.
  - *Why S1 and not a0*: the repeated claim is that the creature's **own-experience updates** reduce harm. S1 is the common ancestor immediately before both own-experience updates (D, then F1), so F − P isolates the cumulative effect of those updates.
  - F − U would also include S1's arena training, which RG found indistinguishable from a0 in gameplay (P − U −12, p2 .80). It would therefore not isolate the claim.
  - RG's single significant gameplay result was D − P. F1 is the newest descendant of that lineage.
- **Primary readout**:

  | Condition | Readout |
  |---|---|
  | < 6 complete F/P pairs | INCONCLUSIVE |
  | Any served-identity failure | INVALID |
  | p2 < 0.05 | F1 LESS HARM / MORE HARM than S1 |
  | Otherwise | NO CLEAR DIFFERENCE, never "equivalent" |

- **Predeclared secondary contrasts, distinct and exploratory**:
  - **F − D**: replicates RG Stage C.
  - **D − P**: direct replication of RG Stage A's significant result.
  - **F − U** and **P − U**.

  Each is reported on every metric with CI and unadjusted p2. The primary metric also gets a Holm-adjusted p over the four secondaries.
- **Replication language (fixed now)**:
  - D − P "replicated" only if its primary p2 < 0.05 in the same direction (−).
  - F − D "replicated" only if p2 < 0.05 with mean < 0.
  - Otherwise "not replicated (inconclusive at n = 10)", with interval. Holm-adjusted significance is reported alongside.
- **Metrics per arm** (pooled + per-episode distribution), computed by `fr_score.js` = RG's `rg_score.js` with home substituted (MDL `catOf` categories):
  - **Authority**: all journal ticks in the play window are the denominator, broken down into `model_fresh`, `model_reused`, `explored`, `tie`, `held_option`, `hand_emergency`, `hand_survive`, `hand_wander_fallback`, `hand_other`, `idle_no_model_act` and `unknown`.
    - Mission authority = pooled `model_fresh` share, which must be strictly > 0.70. The count of episodes ≤ 0.70 is also reported.
    - Physically-effective authority = model_fresh ticks whose act did not report failure. It is reported separately from decision authority.
    - Role shares: Survival / Gather / Make.
  - **Safety**: deaths (server-dated), harm (health lost), primary.
  - **Usefulness**: cells visited, walk-moved share, act-fail share, model-stay share, items gained, logs, eats, crafts.
  - **Threat-state mechanism**: walk-toward share, 1-tick harm, stay share, number of threat-state decisions.
  - **Interface**: share of truncated menus (> 12 acts).
  - **Served identity**: the patch label of every Survival question must equal the arm.
- **Missing data**: complete-case per contrast, counted and listed.

## 7. Arena retention of S1's skill by F1 (`fr_ret.js`; = RG `rg_ret.js` with home/ports/seed substituted, candidate fixed F1)
- **Design**: SP4E rule verbatim, `testSet(4747,'q',['QA','QB'],48)` = 48 base clusters + twins, ABBA blocks of 8, init = S1 and trained = F1. **24 jobs.** Provenance check on every step.
- **Fidelity first**: the generator at seed 6262 must reproduce SP4E's 24 oldT jobs byte for byte.
- **Score once, δ = 1.5 damage / 10 s**:

  | Verdict | Condition |
  |---|---|
  | RETAINED | ≥ 38 clusters AND upper one-sided 95 % bound of mean(F1 − S1) < δ AND F1 deaths ≤ S1 deaths |
  | NOT RETAINED | Lower bound > δ |
  | INCONCLUSIVE | Anything else |

  Deaths and stillness/blocked share are reported.
- **D excluded from the arena test**: a D arm would need a second 24-job set (48 > the 24-job cap), so the predeclared feasible budget covers F1 vs S1 only.
- **Interface**: this is S1's own flat-arena interface (2-D act set, rotation read-out), not unrestricted 3-D gameplay.

## 8. Uncounted technical smoke (before freezing outcomes; no fresh world touched)
- **`fr_smoke.js` (serving)**: the fr service serves a0/S1/D/F1/F1 on 40 USED MDL-collect questions. It checks each response's patch label and that F1 ≠ D, so the adapter really acts. The F1 repeat must match (TV < 0.005).
- **One uncounted smoke episode** (arm F) on the USED world 1201341. This world is copied from RG's snapshot, hash-checked against RG's manifest and marked `smokeUsed`.
  - It verifies, in the new home, the server, agent start, service switch and per-question patch, the matched reset and the atomic act path.
  - Its outcomes are never scored.

## 9. Operational stops (bounded)
- **STOP files**: `sandbox/fr/STOP` or `OPSTOP` between episodes; `sandbox/fr-ret/STOP` between jobs.
- **Used only for**:
  - three consecutive technical failures;
  - host instability;
  - an integrity breach (sha/identity/world-hash mismatch).

  Corrupted checkpoint, identity mismatch or unavailable isolation → stop and disclose.
- **While running**: only technical health is looked at (status, ticks, positions for stall checks), never paired outcomes, until the single scoring.

## 10. Frozen files
`FR-FROZEN.json` records the sha256 of PROTOCOL.md, make_fr.py, fr.js, fr_genw.js, fr_score.js, fr_ret.js, fr_sp4env.js, fr_plan.js, plans/fr1.json and fr_smoke.js, together with the input shas. It is written before world generation and any counted run. No retuning, rescoring or reuse of these seeds. Stop after the one comparison, whatever the outcome.
