# RG status (session "MindBot — retention and gameplay", branch claude/recursing-colden-0f7e92)
| UTC 2026-12-02 | Event |
|---|---|
| 05:35 | EXU handoff verified (relinquished; no processes/locks/ports; GPU idle; hashes S1/D/a0 match; live pointers a0 / v5+a0 / a0 unchanged). |
| 05:38 | `node rg.js --setup` (tree 623e3021 = EXU served tree), `--gen` (10 worlds from sandbox/exu, hash-equal to MDL manifest), `node rg_ret.js setup` (fidelity 24/24 at 6262). |
| 05:41 | Uncounted serving smoke on used questions: identity a0/s1/d1 verified on every response; TV(S1,D) 0.50 (`SMOKE-SERVING.json`). |
| 05:42 | **PROTOCOL FROZEN** (`PROTOCOL-FROZEN.json`). |
| 05:43–06:39 | Stage B retention ran 24/24 jobs (0 failures, 0 restarts, provenance check passed every job). |
| 06:39 | **Retention scored once → INCONCLUSIVE** (`RETENTION-SCORE-d1.json`): 48 clusters, D − S1 = +0.81 damage/10 s, one-sided 95 % bounds [−0.43, +2.06] straddle δ = 1.5; better 7 / worse 9 / tied 32; deaths 0 vs 0; D still/blocked 0.285 vs S1 0.224; D act mix shifted (−x 3.8 % vs 34 %). Stage A gameplay started automatically. |
