# SP2: is a hostile-avoidance choice physically real and learnable? (frozen 2026-11-28 ~08:15Z, before any SP2 Minecraft run)

## Authority and scope
- **Brief:** `C:/Users/hrisch/Documents/mindbot-overnight-engineering-learning-execution-20261128.md`. The user delegated the lead overnight and approved the recommendation: prove controllability, replace positive-only cloning with an outcome-comparative learner, test a simple learned baseline, and run fresh gameplay evaluation.
- **SP1 stays FAILED** and its records are untouched (`sandbox/sp1`, `analysis/plan-v1/sp1`).
- **Isolation:**
  - code in `analysis/plan-v1/sp2/`, data in `sandbox/sp2/`;
  - its own server copy (`sandbox/sp2/server`, ports 25568/25578, idle since SP1 ended) and its own bot connection;
  - no live world, logs, vault, weights, or Qwen service;
  - the three live roles (Survival a0, Gather v5+a0, Make a0) stay unchanged and keep serving.
- **Sky check:** suspended at the run-5 boundary through `logs/layers/coord-v117/sky-suspend.json` (by:'sp2'). SP2 releases it by hand when SP2 ends.

## The task (identical for every arm)
- **World:** a superflat night arena (time 18000, no daylight cycle, no natural spawns, easy difficulty).
- **Two layouts:** A is open ground around (0,0). B is a pillar field around (300,0): 862 two-high cobblestone pillars, a seeded 22 % of the 61×61 cells.
- **Episode:** the body is teleported to the scenario start and healed (instant health + saturation; an arranged start, not a rescue). One ordinary adult zombie is summoned at the scenario bearing and distance (3.5–7 blocks). Then exactly **20 decisions × 0.5 s = 10 s of fixed exposure**, or until death.
- **Actions (neutral):** stay, or walk 0.5 s toward a fixed world direction (+x, −x, +z, −z). No action reads the zombie or steers by it. Collision and footing are ordinary Minecraft physics, the same in all arms.
- **Observation (facts only):**
  - zombie offset dx/8 and dz/8 (clipped to ±2) and distance/8;
  - own health/20;
  - for each direction, whether a solid block occupies the feet or head cell next to the body.
  - No advice, no outcome label, nothing only one arm sees.
- **Outcome:** damage actually taken, from the client health stream (sum of health drops), and deaths.

## Stage A: physical controllability (engineering controls; never training or test data)
- **Forced-action probes from matched states:**
  - layout A, zombie at bearings 0/90/180/270 at 5 blocks, each of the 5 actions held for the whole episode, 2 repeats;
  - layout B, 2 starts × 5 actions.
- Server-side position (`data get entity`) is read before and after every step to verify real displacement.
- **Valid if all hold:**
  1. each walk action moves the body ≥ 1 block per step server-side in its own direction in open ground;
  2. within a bearing, the actions' mean damage differs, the best action (lowest mean damage) depends on the bearing, and the bearing is in the observation, so identical inputs do not demand contradictory choices;
  3. at least one action reaches clearly lower damage than "stay" for every bearing.
- If invalid: fix the motor or setup, or record **NO-GO**. Cap: 75 active minutes.

## Stage B: learn from all outcomes
- **Collection:** `collect-1`, 160 episodes (seed 101, alternating A/B, random start, bearing 0–360°, distance 3.5–7), behaviour **uniform random** over the 5 actions (eps = 1.0). The behaviour probability (0.2) and the "explored" flag are logged on every step.
- **Learner:** `train.py`, a small MLP of (8 observations + 5-action one-hot) → 64 → 64 → 1, predicting the cost = real damage over the next H = 4 decisions (2 s).
  - Fitted on every step, harmed and unharmed. Policy = argmin of the predicted cost over the 5 actions.
  - Hyperparameters are frozen in the code (Adam lr 1e-3, wd 1e-4, batch 256, ≤ 400 epochs, early stop with patience 40 on validation MSE).
  - Split by episode: 25 % validation, seed 0. No sweep, and the evaluation set is never read.
- **Saved:** initial weights (`weights/init.json`, seed 0, sha256 f8d5e99a…) and trained weights, with the data sha and weight-change norm in `weights/train-report.json`.
- **Not done:** no action-class balancing, no hand-labelled direction, no external teacher, no fabricated counterfactuals.

## Stage C: matched gameplay (one score)
- **Arms:** **trained** vs **initial**, the same network with its seed-0 initial weights. Same architecture, inputs, actions, body and exploration (eps = 0).
- **Qwen a0 comparator: omitted.** Its decision interface (the Survival menu through layer_service) is not this neutral 5-action interface. Wrapping it would be a new interface built tonight, so it is reported as not compared.
- **Scenarios:** 40 untouched ones (seed 303, disjoint from training seed 101), 20 per layout. Every bearing appears with its 180°-rotated twin (a check against memorising a fixed direction). Four blocks of 10 with ABBA arm order across blocks.
- **Primary:** per-scenario paired damage over the fixed 10 s, trained − initial. One-sided sign-flip permutation test (200,000 draws, seed 424242). **PASS needs mean < 0 and p < 0.05.**
- **Support:** ≥ 30 valid pairs (both arms complete, zombie present at the first decision). Otherwise **INCONCLUSIVE**.
- **Guards, both needed for PASS:**
  - deaths trained ≤ initial;
  - still-step share (< 0.2 block per step) trained ≤ initial + 0.05, so standing still cannot pass as improvement.
- **Reported, not gated:** by layout; base vs rotated twins; action shares; distance moved; zero-damage episodes; an approximate 95 % CI.
- Scored once (`score.js` refuses a second score). Tested in `score.test.js`.
- **Verdicts are separate:**
  - the physical verdict (Stage A);
  - the small-controller learning verdict (Stage C);
  - a Qwen verdict: **NOT TESTED** unless Stage D runs under its own frozen protocol.

## Stage D (conditional)
- Only if C passes and enough measured time remains before 14:00Z: one Qwen Survival adapter under its own separately frozen protocol and fresh evaluation.
- Otherwise reported as **QWEN NOT TESTED / NEXT BOTTLENECK**.

## Retained assistance and scaffold
- Retained: the arranged start, heal and zombie summon at reset (the same in both arms); the 0.5 s motor primitive (look plus walk forward); Minecraft physics.
- Not used: the creature's hand-written reflexes, its brain, layers, Qwen, or a flee policy, in any arm.
- **Retention and transfer:** untested beyond the second layout and the rotated twins.

## Terminal outcomes
PASS / FAIL / INCONCLUSIVE / NO-GO / MISSED. All raw episode logs are kept in `sandbox/sp2/{probe,data,eval}`.
