# RG status (session "MindBot — retention and gameplay", branch claude/recursing-colden-0f7e92)
| UTC 2026-12-02 | Event |
|---|---|
| 05:35 | EXU handoff verified (relinquished; no processes/locks/ports; GPU idle; hashes S1/D/a0 match; live pointers a0 / v5+a0 / a0 unchanged). |
| 05:38 | `node rg.js --setup` (tree 623e3021 = EXU served tree), `--gen` (10 worlds from sandbox/exu, hash-equal to MDL manifest), `node rg_ret.js setup` (fidelity 24/24 at 6262). |
| 05:41 | Uncounted serving smoke on used questions: identity a0/s1/d1 verified on every response; TV(S1,D) 0.50 (`SMOKE-SERVING.json`). |
| 05:42 | **PROTOCOL FROZEN** (`PROTOCOL-FROZEN.json`). |
| 05:43–06:39 | Stage B retention ran 24/24 jobs (0 failures, 0 restarts, provenance check passed every job). |
| 06:39 | **Retention scored once → INCONCLUSIVE** (`RETENTION-SCORE-d1.json`): 48 clusters, D − S1 = +0.81 damage/10 s, one-sided 95 % bounds [−0.43, +2.06] straddle δ = 1.5; better 7 / worse 9 / tied 32; deaths 0 vs 0; D still/blocked 0.285 vs S1 0.224; D act mix shifted (−x 3.8 % vs 34 %). Stage A gameplay started automatically. |

## 2026-12-02 13:13Z Stage A finished: 30/30 episodes ok (0 restarts), 0 served-patch mismatches
## 13:13:58Z Stage A scored ONCE (`node rg_score.js verdict d1 D P U` → GAMEPLAY-SCORE-d1.json): **D LESS HARM than P**
- primary D − P −136.1/episode, t95 [−232.6, −39.6], sign-flip p2 0.021 (8/10 seeds favour D); deaths −3.5/ep (p2 .023); harm −66 (p2 .023)
- D − U primary −147.7 [−268.6, −26.9] p2 .031; P − U −11.6 [−107, +84] p2 .80
- authority pooled (model_fresh / all ticks): D 0.793, P 0.781, U 0.740 (all > 0.70; 1/1/2 episodes ≤ 0.70);
  physically-effective: D 0.638, P 0.703, U 0.625 (D − P −0.064, p2 .041)
- D vs P costs: cells −65 (p2 .012), walk-moved −0.15 (.002), act-fail +0.08 (.006), crafts −0.9 (.031); items/logs/eats n.s.
- mechanism in T: walk-toward share D 0.054 vs P 0.167 (p2 .002); 1-tick harm after T decisions unchanged (0.84 vs 0.85); T decisions −31.5/ep
- menu truncation (> 12 acts) D 15 %, P 11 %, U 4 % of Survival questions
## 13:15–13:18Z Stage C design exploration (used Stage A data; scratch scripts explore_d*.js in the session scratchpad)
- D walk failures: 25 % (P 11 %); 53 % within 6 blocks of the world edge (direction not told) → interface blocker, not a target
- D own T outcomes by class → on-policy critic signal (walk away lowest; dig below / walk toward highest)
## 13:18:38Z Stage C design FROZEN (F-FROZEN.json, PROTOCOL §12), commit 0370784; rows built once (582 train / 100 dev F rows,
   1993/399 anchors, 2000/400 replay); fit (train_f.py) and world generation (rg_genf.js) started
## 13:57Z F1 fit integrity PASS (34 GPU-min), candidate 16b43460… registered (commit 611abff); worlds 1202401–410 generated 13:25Z
## 14:53Z arena retention f1 (seed 8383) 24/24 jobs; 19:15Z plan f1 20/20 ok, 0 restarts, 0 mismatches
## 19:15:51Z scored ONCE: retention F1 vs S1 RETAINED (−0.37, upper 0.79 < 1.5, 48 clusters, deaths 0 vs 1);
   gameplay F vs D NO CLEAR DIFFERENCE (primary −83.7 [−168, +0.7], p2 0.051; D gain KEPT); mechanism toward −0.027 (p2 .023), 1-tick harm −0.27 (p2 .004)
## TERMINAL. No processes/locks left; live pointers a0 / v5+a0 / a0 unchanged. Result: RESULT.md (= Documents/mindbot-retention-gameplay-result-20261202.md)
| handoff | RG relinquished runtime+GPU ownership to fresh-world replication successor; HANDOFF.md |
