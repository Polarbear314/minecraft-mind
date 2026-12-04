# FALL status

- **13:17Z — Handoff verified.** FR relinquishment commit `e2491f3`. Ports closed, no locks, GPU has no compute owner, 4 checkpoint
  shas match, live pointers unchanged.
- **13:20–13:50Z — Inspection and feasibility** (feasibility seeds only).
  - Found: no hazard words in Survival's question; a hand-written pathfinder drop guard of 4.
  - Physics probe: done.
  - Feasibility runs v1/v2/v3: done.
  - Repairs (`make_agent.js`): sensor, model-walk drop limit, motor boundary. Tree `05ead800`.
- **13:56Z — PROTOCOL FROZEN**, commit `e5fa307`.
- **13:57Z — Collection started:** `plans/col.json`, 64 F1 episodes.
- **14:04Z — Natural sandbox ready.** `sandbox/fall-nat` set up; worlds 1203701–710 generated after the freeze, with no player joins.
  `sandbox/fall-ret` setup done earlier: fidelity 24/24 at seed 6262.
- **15:58Z — Collection done.** 64/64 ok; 1 death (c37). That death was **"slain by Zombie"**: the only hostile in 64 episodes. Its source is
  unexplained (mob spawning off, daytime fixed, no summon line); it is disclosed and kept as a real outcome.
- **Rows (`node rows_fall.js`, once):**
  - 2,029 train rows, 540 dev rows, sha in `ROWS-REPORT.json`.
  - Critic: walk:fall Q +1.43 (n 74, mean harm 2.2 HP); walk:level Q −0.53 (n 1,575); walk:small Q −0.56 (n 83);
    walk:wall Q −0.37 (n 148).
  - walk:fallfar has n 7 < 10, so it takes the base value.
- **~16:00Z — Fit started:** `train_fall.py`.
- 16:44Z fit done: ONE update, 300/300 steps with gradient, integrity PASS, 41 GPU-min (28 of them target computation); fa1 sha 73add251 registered in CANDIDATE.json before any play. Offline (recorded, not a gate): dev fall-walk mass F1 .0191 -> fa1 .0186 (target .0093); dev TV to target .025 -> .029 (moved away); anchor TV vs F1 .036; arena-replay TV vs F1 .015.
- 16:47Z fall test started (plans/test.json, 80 episodes).
- 19:16Z fall test 80/80 ok, 40/40 pairs, scored once (FALL-TEST-SCORE.json): NO CLEAR DIFFERENCE. Hazard pairs n32: fall harm C 217 vs F 217 HP, diff 0 (CI -0.75..+0.75, p2 1.0), 0 vs 0 deaths. A +0.86 (p2 .25), U -0.67 (p2 .14), C 0 vs 0. Guards b/c/d held (cells ratio .94/.99, C authority .887 vs F .920). Mechanism: Survival walks into near-drop directions C .048 vs F .037. All fall damage came from Survival fresh walks (sensor-informed role).
- 19:20Z arena retention started (FALL_REF=s1, seed 5252), then FALL_REF=f1 (seed 9292).
- 20:12Z arena retention vs S1 (seed 5252, 24/24 jobs, scored once): INCONCLUSIVE by the registered deaths guard (fa1 1 death vs S1 0 in 96 episodes each); damage bound passed: mean -0.32, upper +0.38 < 1.5, 48 clusters. Arena moves skewed to -z (fa1 .50 vs S1 .35).
- 21:09Z arena retention vs F1 (seed 9292, 24/24, scored once): RETAINED (mean -0.44, upper +0.82, 48 clusters, deaths 0 vs 0, still .27 vs .25).
- 21:10Z natural stage started (plans/nat1.json, 20 episodes).
- 12-04 01:32Z natural 20/20 ok (1 allowed restart), scored once: NO CLEAR DIFFERENCE (-26.1/ep, p2 .545); authority fa1 .749 / F1 .728.
- 01:40Z TERMINAL. RESULT.md + HANDOFF.md written; all runtime/GPU ownership relinquished. No follow-up started.
