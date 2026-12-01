# SC status (survival-cumulative)

| Time (UTC) | Event |
|---|---|
| 12-01 01:15 | Takeover verified: no processes, locks or tasks; live pointers a0 / v5+a0 / a0; S1 lineage verified by bytes |
| 01:34 | `sandbox/sc` created (copy of the SP5 world and service); fire v0 layouts built |
| 01:35–01:41 | Dev probe, ordinary fire: flags truthful, cost weak (0.6 HP); archived as `probe-fire-v0` and `server-flat-fire-v0` |
| 01:41 | Fresh world copy; soul-fire layouts built (FA 425, FB 455, FC 427, FT 453, FU 453; QE open; QF 814 pillars) |
| 01:42– | Dev probe, soul fire (same jobs) |

**Resume.** `node analysis/plan-v1/survival-cumulative/run_sc.js` (state in `sandbox/sc/state.json`, single instance via `sandbox/sc/run_sc.lock`).
**Rollback.** Delete `sandbox/sc`. No other world, weights or pointer is written.
