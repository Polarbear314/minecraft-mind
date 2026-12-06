# PR preliminary diagnosis (read-only, CPU; written 12-06 ~00:40Z while DR was still running)

Inputs: DR evalA run folders `sandbox/dr-arr/runs/evalA`, `scores/SCORE-evalA.json` and `lineage-dr.json`.
- These outcomes were already scored and reported. They are used here **to form a hypothesis only**.
- Any follow-on test uses NEW seeds. No evalA outcome is used to fit or select weights.

Scripts: `diag_roles.py`, `diag_escape.py`, `diag_phase.py`, `diag_moved.py`. Outputs are in `diag/`.

**Checkpoint identities** (`lineage-dr.json`, sha prefixes):

| Creature | Survival adapter | Gather adapter |
|---|---|---|
| p0 | mc3 `e2c85d3c` | empty `7726510224` |
| d1 | gd-d1 `9763183c` | gd-d1 `4544747e` |
| d2 | gd-d2 `f49fcb1c` | gd-d2 `674bdbcc` |

d1 and d2 changed **both** adapters relative to p0.

## Wood (T/V)

**Gather questions with wood in view.**

| | p0 | d1 | d2 |
|---|---|---|---|
| Mean p(dig log), T | .054 | .195 | .605 |
| Argmax is dig log, T | 0.8 % | 1.4 % | 87.5 % |
| Argmax is dig log, V | 1.3 % | 0.6 % | 85.1 % |

- **The wood gain coincides with a large change in d2's Gather weights.**
- d1's Gather moved p(dig log) up, but almost never to argmax.

**Survival handing the turn over** (mean p(nothing)): .077 (p0), .079 (d1), .078 (d2) on all Survival questions. With wood in view it is .095 / .099 / .118.
- Survival yields at about the same rate, or slightly more for d2.

**Executed role share on T:** Gather 6.2 % (p0), 4.3 % (d1), 8.8 % (d2).
- Opportunity (Gather getting the turn) is similar across creatures. What changed is what Gather does with its turn.

## Zombie field (Z, 12 seeds)

- **Under threat** (a hostile within 6 blocks), Survival executed 100 % of ticks for p0, d1 and d2, and it walked on 100 % of them.
  - Gather never acted under threat, so d2's Gather change cannot steal threat ticks.
- **Walk quality under threat (tick level):**

| | p0 | d2 |
|---|---|---|
| Share of walks that opened distance from the nearest zombie | .436 | .481 |
| Mean change in distance per walk | −0.20 | −0.21 |
| Paired mean distance change, d2 − p0 | | −0.01 (6/12 seeds positive) |

  - Body moved at least 1 block after a walk: .957 (p0) vs .959 (d2). Mean step: 3.49 vs 3.60 blocks.
- **Phase split:**

| | p0 | d2 |
|---|---|---|
| First threat (s) | 4.0 | 5.0 |
| Contact time, first threat to death (s) | 27.4 | 21.2 |

  - **The loss is in the contact phase.**
- **Early direction mix** (first 6 ticks): p0 walks east 43 / south 27; d2 walks east 48 / west 12 / north 7.
  - The zombie bearings are random per seed, so a fixed directional habit could help or hurt by chance.
- **Conclusion so far:** none of these per-tick measures separates d2 from p0.
  - The −5 s survival difference (CI −9.5..−0.7, n 12) is **not explained** by any measured tick-level mechanism (yielding, Gather stealing ticks, walk direction relative to the zombie, blocked moves).
  - It may lie in multi-tick path structure (e.g. walking into the 4 trunks or into a corner), or partly in sampling variation at n = 12.
  - **No causal explanation is established.**

## Implication for the follow-on (hypothesis only; final choice after DR's complete results)

The wood change lives in the Gather adapter, and threat ticks are fully Survival's. A **weight-controlled composite** could therefore test coexistence without any router or rule:
- p0's Survival adapter (mc3, the one that retained zombie survival) plus d2's Gather adapter (the one that digs logs).
- Each role is still served by its own learned adapter, through the unchanged arbitration.

If the composite keeps d2's wood and p0's zombie seconds, the trade-off is located in d2's Survival update. A further cycle could then update Gather from fresh own experience with Survival frozen.
