# SP2 Stage D: ONE Qwen Survival adapter on the same neutral body (frozen 2026-11-28 ~08:40Z, before any Stage D data)

## When it runs
- **Only if Stage C scores PASS** (the small controller learned in gameplay) and enough measured time remains before 14:00Z for collection, training and evaluation.
- Otherwise the report says **QWEN NOT TESTED / NEXT BOTTLENECK**. Runner: `sp2d.js`, started only after the C verdict.

## Interface (the same body, task and arena as SP2 Stage C)
- **Facts in words:** the zombie's distance and its east/west and north/south offsets, health, and the directions blocked by a block. No advice. See `situationText` in `sp2env.js`.
- **Five acts:** stay, or walk east / west / south / north for half a second. These are the same motor primitives.
- **Model:** Qwen3-1.7B, 4-bit, view `survivala`, asked through SP2's own copy of `layer_service.py` on port 3012 with its own patches dir (`sandbox/sp2/code/logs/layers/patches`).
- **Parent:** a0 = `survival-a0-empty.pt`, copied from the SP1 sandbox copy, which equals the live pointer's file.

## Own experience
- **Collection:** 120 episodes (seed 505, alternating layouts A and B) with **Qwen a0 acting**. It samples from its own act probabilities, with 30 % uniform exploration. Every step logs the behaviour probability, the explored flag and Qwen's probabilities.
- **Labels** (`label_qwen.py`, outcome-relative; replaces SP1's positive-only filter):
  - Cost c = real damage over the next 4 decisions.
  - Baseline V(s): a small MLP fitted on the training episodes' real costs (first 75 % of episodes).
  - Advantage A = V(s) − c. A step becomes a row labelled with its own taken act only if **A ≥ 1 damage point** (clearly better than usual in that state). A worse or ordinary step gives no row.
  - Explored and sampled sources are both recorded.
  - This departs from AWR (Peng et al. 2019) in two ways: binary weight instead of exp(A/β), and H-step Monte Carlo cost instead of TD(λ).
- **Training:** ONE candidate. `adapter_learn.py --layer survival --sample proportional --steps 300 --gates v1`, trained on episodes 1–90 and held out 91–120. Run under `write.lock` (by:'sp2'), killed at 45 minutes. Never promoted.

## Fresh matched evaluation (not C's consumed test)
- 32 new scenarios (seed 707), 16 per layout. Each bearing appears with its 180° twin.
- **Arms:** Qwen a0 ("init") vs Qwen candidate ("trained"), greedy (argmax, no exploration).
- 4 blocks with ABBA order. The patch is verified through `/health` before every block.
- **The same frozen one-score rule as C** (`score.js`):
  - one-sided sign-flip test on paired damage, PASS needs mean < 0 and p < 0.05;
  - ≥ 30 valid pairs, otherwise INCONCLUSIVE;
  - deaths not worse; still share not worse by more than 0.05.
- Written to `sandbox/sp2/d/verdict.json`, scored once.

## Claims
- A D PASS would be the first evidence in this project that **Qwen's own adapter weights** learned an avoidance choice from its own outcome contrasts. It would hold in one isolated neutral task, not the live creature.
- It says nothing about retention or transfer, which are not tested.
- No live deployment.

## Addendum 2026-11-28 09:20Z (lead decision, before any D data)
- C scored FAIL: the primary was significant (p = 0.000045) but the still-share guard failed.
- D runs anyway as an EXPLORATORY test, as logged in STATUS.md. Its frozen design and one-score rule are unchanged.
