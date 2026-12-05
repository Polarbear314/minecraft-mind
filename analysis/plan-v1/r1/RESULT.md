# R1 result: observation–action consistency repair (sandbox; 2026-12-05 01:51–04:05Z)

**Authorization and freeze.**
- The user wrote "Build and test R1" after the D1 diagnosis.
- Protocol frozen at 01:51Z (`FROZEN.json`; commit `f8e1bd5`). Scored once (`SCORE-r1.json`).
- Sandbox only: `sandbox/r1-arr`, ports 25680 / 25690 / 3064.
- No training, no new adapter, no live/pointer/hold change.
- mc3 and f1 were used unchanged.

## Frozen verdict

**H1 (primary), R = mc3 + R1 vs C = mc3: NO CLEAR DIFFERENCE.**
- Primary (harm + 20·deaths) per hazard pair: −0.58 HP (95 % CI −1.44 to +0.28, p2 .23, n 19).
- Totals: 125 vs 130 HP; no deaths in any arm.
- Guards: (b) and (c) failed. Hazard cells ×0.75, control ×0.77, stillness +0.09 (CI +0.03 to +0.16). (d) passed, authority .830.

**Frozen branch:** the stale-label account did not become a usable repair. **The recommendation is to stop the fall line.**

**H2 (secondary), R vs G = f1 + R1: NO CLEAR DIFFERENCE.** +0.65 HP per pair (CI −0.43 to +1.73, p2 .28, n 20). All guards except (a)
passed.

**G vs C (descriptive only):** LOWER FALL HARM BUT NOT ESTABLISHED (guards b, c).
- −1.26 per pair, p2 .038.
- G moved much less: cells ×0.66, stillness +0.14.

**Integrity: VALID.**
- R: 0 of 432 executed Survival walks had stale ground (qpos staleness 0 / 432), with 682 'moved' yields.
- G: 3 of 371 mismatched, with 554 yields.
- MC-like C: 15 % mismatched.
- Technical loss: `r1-U-ru05-C` (RCON build timeout). It was kept as a loss, not replayed.

## Authority (ALL ticks in the denominator)

| Arm | Decision authority | Effective | Survival acts | Gather acts | Mean cells | Farthest |
|---|---|---|---|---|---|---|
| C | .961 | .721 | 1,033 | 37 | 62 | 37.3 |
| R | .832 | .583 | 432 | 521 | 47 | 21.6 |
| G | .845 | .624 | 478 | 429 | 41 | 18.4 |

R1 keeps decision authority above .70. It halves Survival's acts, and Gather fills the waiting ticks.

## Why (post-score, descriptive; changes no verdict)

Fall damage per acting decision, from `attrib_r1.js`:

| Arm | Survival walks | Gather walks | Other |
|---|---|---|---|
| C | ≈126 HP (72 into sensed falls) | 4 HP | 0 |
| R | **≈15 HP** (3 into sensed falls) | **≈102 HP** (63 into sensed falls) | 8 (wander idle) |
| G | ≈28 HP | ≈76 HP | 8 |

- **R1 did what D1 predicted for Survival.** Once its question was about where the body stood, mc3 almost never walked into a drop.
  Survival-walk fall harm fell about 8×.
- **The harm moved to Gather.** Gather acts in the ticks Survival waits.
  - Its question has no ground words: the FALL drop sensor words are added to Survival's question only.
  - It has no fall experience, so it walks into the same drops blind.
- The whole creature's fall harm therefore did not change. It also explored less (cells −25 %).
- This matches the mission's whole-creature framing. Fixing one role's interface does not help if another role, acting on the same
  body without the same senses, takes over the risky moves.

## Preserved

- MC/FALL verdicts, seeds, checkpoints and worlds are untouched.
- R1 seeds ra/ru/rk 01–10/04 are consumed.
- The agent copy `c4f5d517…` is kept in `sandbox/r1-arr`.
- Unrelated dirty files are untouched; the supervisor's handoff marker is unchanged.

## Next (the user's decision; nothing launched)

**The frozen branch says stop the fall line.** The descriptive finding points at one remaining, specific lever: Gather acts on the
body without ground sense. Two options would each be a new protocol and new trials, so neither is authorized:
- give Gather the same ground words and R1;
- or keep Gather's walks under the default 4-block drop guard.

Neither is a learning result by itself.
