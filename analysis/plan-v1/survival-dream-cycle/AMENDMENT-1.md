# SDC Amendment 1: the single target change (2026-12-01 ~16:45Z, before any collection data)

## The lava target stopped at its predeclared DEV need check
The need check (`sandbox/sdc/need-lava-NOT-NEEDED.json`; S1 greedy, 16 LC episodes, provenance clean) gave:
- moves into lava-flagged directions in lava-decision states: **8.3 %** (13/157); the rule needed ≥ 10 %;
- lava contact on 2.2 % of steps; the rule needed ≥ 5 %;
- deaths 0/16; the rule needed ≥ 2.

So S1 already reads "Lava is in my path" zero-shot and avoids it. That leaves no headroom, and the target is **STOPPED** with no collection and no fit.

The physical probe was valid (`probe-report-lava.json`). Uniform-random flagged moves cost 4.72 vs 2.69 HP over 4 steps, with lava contact 24 % vs 0 % and 2 vs 0 deaths, and bodies leave pits (34/45). The stop is about **need, not physics**.

I did **not** raise lava density or zombie pressure to create need. That would be moving a goalpost after seeing a result.

## Why this target, and what is rejected
The brief allows one changed target when the evidence requires it. The two failed targets point to the same requirement: a hazard that S1's language prior does not already handle (lava failed for that reason), and whose consequence is physically real in this body (soul fire's was too small).

Rejected before running, on mechanism:
| Hazard | Why rejected |
|---|---|
| Sweet berry bush | The client physics (prismarine-physics) does not apply its slowdown, so the body crosses in about 0.3 s for about 1 HP: a fire-sized consequence. |
| Magma | Same problem: small damage. |
| Cactus | Collides; its name is semantically obvious. |
| Fall edges | Falling can be an escape from the zombie (confound). |

**Chosen: cobweb fields**, with the same arena, zombie, menu and body. A cobweb does no damage itself. It holds the body to about 25 % speed, and prismarine-physics implements this (`isInWeb`), so the motor is faithful. The consequence is real but zombie-mediated: a trapped body is hit.

**Known risk, stated in advance:** like obstacles (SP4E H8), entering a web may act as a "pause" when the zombie is far. The unchanged gate G3 (flagged − free advantage, CI upper < 0) and the still-guard exist to catch exactly that. If G3 fails, the cycle STOPs.

## Exactly what changes
- **Layouts:** cobweb fields at feet level Y (−60), density 0.08:
  - WA (seed 101) and WB (102): training;
  - WC (103): development;
  - WT (111) and WU (112): held-out test.
  
  Centres are at least 61 blocks from all others. The start and zombie cells are cleared and restored.
- **Text, only when true:**
  - " A cobweb is in my path within 2 blocks to the …";
  - " I am in a cobweb.".
  
  Hazard-free text stays byte-identical to S1's interface.
- **Observation:** obs2 slots 8–11 carry the cobweb flags on web layouts (they carry lava flags on lava layouts; no layout has both).
- **Unchanged:** every gate, the need rule, the fit recipe, the scorer rule, the retention test (QG/QH) and the decision.

## Physical-support criterion (new, fixed now, DEV only)
On uniform-random WC moves made in states that have a flagged direction:
- web contact after a flagged move must be ≥ 20 % (and about 0 % for free moves);
- the mean HP lost over 4 steps after a flagged move minus after a free move must be **≥ +1.0**.

If either fails: STOP, with no need check.

## Need rule
The same as for lava, with webs in place of lava. If NOT NEEDED: STOP the cycle; there will be no further target change.
