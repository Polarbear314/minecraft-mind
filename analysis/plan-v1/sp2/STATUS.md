# SP2 status (current-scope record; protocol PROTOCOL-SP2.md, frozen before any SP2 run)

## 2026-11-28 08:30Z: Stage A VALID (physical controllability), pipeline launched
- **Prep:** world prepared at 08:11Z (superflat night arena; layout B 862 pillars), checked by block queries. Smoke episode at 08:12Z.
- **Disclosed concurrency:** prepare, the smoke episode and the probes (08:11–08:28Z) ran on SP2's own server and ports while sky run 5 was playing on its own (12 cores). Sky is suspended at its run-5 boundary.
- **Probes:** 50 forced-action episodes, engineering controls only, never training or test data. Report: `sandbox/sp2/probe-report.json`.
  - **Motor:** every walk action moves 2.10–2.13 blocks per 0.5 s step in its own direction, by the server's own position reading; ≥ 1 block on 99–100 % of steps. "stay" moves 0.44 per step (knockback).
  - **Layout A damage by zombie bearing** (2 repeats each): "stay" 22.5 every time. Walking toward the zombie 2.5–7.5. The other walks mostly 0.
  - **Layout B:** pillars block most directions (10–19 still steps of 20). Damage 0–22.5 depending on the direction.
  - **Criteria:** c1 motor ✔, c2 best action depends on the situation ✔, c3 something beats stay at every bearing ✔.
- **Honest qualification:** in open ground the decisive choice is mostly "move, and not toward the zombie". Layout B adds blocked directions that must be avoided.
