# SC status (survival-cumulative)

| Time (UTC) | Event |
|---|---|
| 12-01 01:15 | Takeover verified: no processes, locks or tasks; live pointers a0 / v5+a0 / a0; S1 lineage verified by bytes |
| 01:34 | `sandbox/sc` created (copy of the SP5 world and service); fire v0 layouts built |
| 01:35–01:41 | Dev probe, ordinary fire: flags truthful, cost weak (0.6 HP); archived as `probe-fire-v0` and `server-flat-fire-v0` |
| 01:41 | Fresh world copy; soul-fire layouts built (FA 425, FB 455, FC 427, FT 453, FU 453; QE open; QF 814 pillars) |
| 01:42– | Dev probe, soul fire (same jobs) |

| 01:54:20 | PROTOCOL frozen (`sandbox/sc/PROTOCOL-SC-FROZEN.json`, commit e669da3). Dev: soul-fire probe flagged 1.28 vs free 0.01 HP/step; S1 need check NEEDED (into-fire 17.5 % of moves vs 35 % flagged options, 8.7 contact steps/ep) |
| 01:54–02:45 | Collection 160 eps (4 × ~12.5 min, 0 errors, provenance clean), merged sha 03a0ecd6… |
| 02:45:43 | C3 2006f1a5… (rows new 2308/778, old 2400/800); dev fire flagged pred 4.68 / obs 4.84 vs free 2.99 / 3.23 |
| 02:45:44 | **Signal gate VALID** (explored only): flagged 4.62 vs free 3.73, +0.89 [0.17, 1.62], n 81/99 |
| 02:5x–03:06 | S4 trained (ONE fit, write.lock survival-cumulative); validity PASS (TV vs S1 on dev 0.041) |
| 03:06 | **Offline descriptive, recorded BEFORE any eval outcome:** on 556 fire-flagged dev states S4's p(fire acts) 0.392→0.385 and argmax-into-fire 0.326→0.326 (unchanged); on old hazard-free val S4's argmax shifted strongly (−x 188→15, +z 16→216). Prognosis: new skill unlikely; retention uncertain. Frozen gameplay decides. |
| 03:06 | 48 eval jobs written, hashed, read-only; evaluation started |
| 03:12 | **Teacher-strength diagnosis (CPU, s4-targets.json; computed before any eval outcome):** on 1,608 fire-flagged training states the C3 soft targets (β 1) put 0.368 on fire-flagged acts vs S1's own 0.392 (dev 0.357); target argmax itself goes into fire on 29.5 % (dev 26.8 %); mean predicted cost gap flagged vs best free = 1.09 HP. The teacher requested only a ~0.03 probability shift: the hazard contingency was weakly transmitted by the critic-softmax target, not merely under-fitted by the LoRA. |
| 05:05:15 | **Scored once: FAIL.** New skill NOT LEARNED (−0.39 [−2.04, 1.27], p .32, 48 clusters); retention INCONCLUSIVE (+0.73, bounds [−0.33, 1.79] vs δ 1.5). Runner exit clean (0 errors), no locks, no processes. (c) not run per protocol. TERMINAL. Report `C:/Users/hrisch/Documents/mindbot-survival-cumulative-result-20261130.md` |

**Resume (finished; would refuse).** `node analysis/plan-v1/survival-cumulative/run_sc.js` (state in `sandbox/sc/state.json`, single instance via `sandbox/sc/run_sc.lock`).
**Rollback.** Delete `sandbox/sc`. No other world, weights or pointer is written.
