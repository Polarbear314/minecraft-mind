# R1: observation–action consistency repair (sandbox test protocol)

**Authorization.** The user wrote "Build and test R1" on 2026-12-04, after the MC follow-up diagnosis D1
(`../multicycle/diag/DIAGNOSIS.md`).

**Scope:**
- Sandbox only. No live deployment, pointer or hold change, or promotion.
- No training, no fit and no new adapter.
- Existing adapters only: mc3 (`e2c85d3c…`) and f1 (`16b43460…`).
- One model service on the GPU, inference only.

## What R1 is

`MINDBOT_WALK_FRESH=on`, env-gated in the sandbox agent copy. It is built by `make_r1.js` from the frozen MC tree (`05ead800…`) by
asserted substitution.

**The rule:**
- A Survival answer is always to an earlier observation, because questions are asked fire-and-forget.
- If the body has moved more than 0.5 blocks (horizontal or vertical) since that question's own observation, a Survival **walk**
  answer does not act this tick (`yieldWhy 'moved'`).
- The layer's next answer is asked where the body is now.

**What it does not do:**
- Nothing about ground, drops or any target skill.
- No hand-written act replaces the dropped walk. The rest of the stack runs exactly as it does whenever Survival yields: Gather may act,
  else the body idles.
- Non-walk picks are unchanged.
- With the flag off, behaviour is the MC tree's.

**Unit test.** `r1.test.js` passes 10/10, with a mock service:
- off: the walk acts;
- on and not moved: the walk acts;
- on and moved 3 blocks, or fallen 4 in place: the walk is dropped;
- on, moved, non-walk pick: unchanged;
- the position is copied at question time (`o.position` is a live vector).

## Design

**Arranged ledge fields.** These are MC's `scen.js` families, in a new home `sandbox/r1-arr`, MC 25680 / RCON 25690 / service 3064.
- 24 new seed triplets: A ra01–10, U ru01–10, C rk01–04 (safe controls).
- One episode per arm per seed; arm order rotates through all six permutations.
- Argmax; Gather and Make enabled.
- `ARM_ENV` as in MC: model control, atomic acts, drop sensor, walk drop limit 64.

| Arm | Survival adapter | R1 |
|---|---|---|
| C | mc3 | off (the creature as MC confirmed it) |
| R | mc3 | **on** |
| G | f1 | **on** |

- 72 episodes, about 2.3 h.
- Smoke: one R episode on seed `r1smoke1`, which is outside every split. It is never data and is run before the freeze.

## Measures and verdicts (`score_r1.js`; FALL's frozen rule, unchanged)

**Matched pairs and the primary.**
- The unit is a matched seed pair.
- The primary per episode is fall damage HP + 20 × deaths.
- Statistics: t 95 % CI on the paired difference, and exact sign-flip p2.

**ESTABLISHED requires all of:**
- (a) CI upper < 0 and p2 < .05;
- (b) hazard cells (candidate) ≥ 0.8 × reference, and paired stillness CI upper < +0.10;
- (c) control cells ≥ 0.8 × reference;
- (d) candidate **decision authority over ALL ticks > 0.70**.
  - The denominator counts every tick: R1's 'moved' yields, idle, emergency, failure, held, tie and unknown.

**The other verdicts:**
- (a) alone: LOWER FALL HARM BUT NOT ESTABLISHED (with the failed guard named).
- CI lower > 0: WORSE.
- Otherwise: NO CLEAR DIFFERENCE.
- Fewer than 16 complete hazard pairs: INCONCLUSIVE.

**The comparisons:**
- **H1 (primary): R vs C.** Does the repair reduce fall harm for the same learned weights?
- **H2 (secondary): R vs G.** Under the repaired body, does MC's learned avoidance (mc3) beat its starting parent (f1)?
- **G vs C:** descriptive only.

**Integrity (implementation, not outcome).** In R and G, the class-mismatch share of executed Survival walks must be ≤ 0.03. This is
the question's ground class vs the acting tick's, about 0.18 in MC. At least one 'moved' yield must also occur.
- If either fails, every comparison is reported as **R1 INVALID**, with the numbers shown and no verdict.

**Mechanism (descriptive):**
- executed walks into sensed drops;
- harm on mismatched walks;
- 'moved' yields;
- qpos staleness, using the previous tick's pos as the decision position (approximate);
- effective authority;
- Gather and Make acts.

## Decision branches (frozen)

- **H1 ESTABLISHED:** R1 is a validated sandbox body repair: less fall harm, still useful, with authority > .70.
  - The next step offered to the user is own-experience learning on the repaired body.
  - It is not deployed anywhere.
- **H1 LOWER BUT NOT ESTABLISHED:** R1 lowers harm at the named cost. It is not adopted as is; the cost is reported, for example
  authority ≤ .70.
- **H1 NO CLEAR DIFFERENCE or WORSE:** the stale-label account does not become a usable repair. The recommendation is to stop the fall
  line.
- **H2** is reported by the same rule. It does not change H1's branch.
- **INCONCLUSIVE or INVALID:** reported as such, with no replay and no extension.

## Stops and integrity

- Each seed is run once. Failures stay in the ledger and are never replayed.
- `STOP` file, agent-tree change, adapter sha mismatch, service not confirming the arm's adapter, or a held `write.lock`: the run stops
  before the next episode.
- More than 8 consecutive technical failures: stop (resources).
- No significance gate blocks scoring. The plan is scored once.
- Preserved and untouched: all MC/FALL seeds, checkpoints, worlds and verdicts; unrelated dirty files; the supervisor's handoff marker.
