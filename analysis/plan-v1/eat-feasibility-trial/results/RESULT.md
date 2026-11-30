# Eat-feasibility matched trial (CONTROL-27-DIAGNOSIS §7): RESULT, 2026-11-30

**Verdict:**
- **Stage 1, F1 (EAT_FEASIBLE) vs H:** FAIL.
- **Stage 2, F2 (F1 + EXPLORE_ROLES=gather) vs stage-1 H:** FAIL.

Both stages were VALID: all 16 episodes per arm, about 230 ticks per episode, 0 restarts, patches read back at the start and end of every job, unknown ≤ 0.1 %, every start at food 11, no job errors. Neither stage hit the harm stop. Nothing was deployed and nothing live was changed.

**Run:**
- Branch `claude/eat-feasibility`, frozen at e84b007 (FROZEN.json v2).
- The Gather lock was released at 08:05:52Z.
- Dev check PASS at 08:10Z.
- Stage 1 ran 08:10–11:30Z; stage 2 ran 11:30–13:09Z.
- Service :3017 was stopped and write.lock renamed (`…eat-feasibility-trial-released-…T130940149Z`).

## Registered gates
| | H | F1 | F2 |
|---|---|---|---|
| Own-choice share, pooled (gate > 0.70) | 0.402 | **0.475** | **0.610** |
| Own share excluding model idle | 0.224 | 0.310 | 0.378 |
| Lowest episode (gate ≥ 0.60) | 0 | 0 | 0 |
| Explored share | 0.094 | 0.087 | 0.003 |
| Gather-owned acquisitions | 27 | 13 ✗ | 4 ✗ |
| Inventory gain | 9 | 14 | 2 ✗ |
| Distinct cells | 1055 | 1175 | 1278 |
| Mean end food | 17.2 | 17.4 | 17.0 |
| Highest episode idle share (gate ≤ 0.70) | 0.66 | 0.79 ✗ | 0.88 ✗ |
| Deaths (day / dusk / pit) | 4 (2/2/0) | 2 (1/1/0) | 1 (1/0/0) |
| Trap / water / lava | .42/.017/0 | .33/.020/0 | .40/.022/0 |

- **AUTH:** fails in both stages, pooled and per episode.
- **USEFUL:** fails in both stages.
  - Gather acquisitions and idle fail in F1 and F2.
  - Inventory gain also fails in F2.
- **SAFETY:** passes in both stages.

## Mechanism: C1 does what it was built to do
| | H | F1 | F2 |
|---|---|---|---|
| Executed "eat" acts at food 20 (any role) | 126 | 0 | 0 |
| Refused eats | 134 | 7 | 8 |
| Ticks with a set-aside nulled proposal | 717 | 38 | 0 |

- Removing the refuse → set-aside → Wander chain raised day/dusk own-choice share by about 10 points.
- Limiting exploration to Gather (C2) raised it by about another 18 points.

## Main confound: every pit episode is 100 % hand reflex in every arm
- All 12 pit episodes, 4 per arm, are entirely `survive:returnInside` with `at: null`: about 236 ticks each, 1 cell visited, food 11 → 11.
- This is the known border returnInside loop (see the control-authority memory: "border returnInside loop = live 0 %"). The pit start at (−173.7, 2, 643.5) is evidently outside the agent's home region, and the reflex has no target, so it never resolves.
- It is the same in all arms and is not caused by C1 or C2. It does make 25 % of every arm's ticks 0 % model control, and it forces min-episode = 0.
- I chose this start; the dev check used only a day start and could not catch it. **Disclosed as a harness-design error.**

## Post-hoc, NOT registered: pit episodes excluded (`posthoc-nonpit.json`)
| | H | F1 | F2 |
|---|---|---|---|
| Own share, day + dusk | 0.536 | 0.635 | **0.815** |
| Own share excluding idle (approx.) | 0.298 | 0.415 | 0.505 |
| Lowest episode | 0.283 | 0.249 | 0.688 |

- **F1:** 0.635 on day + dusk reproduces the diagnosis's C1 ceiling (about 63.5 %) almost exactly.
- **F2:** above 70 % and ≥ 0.60 in every non-pit episode. The extra control is mostly the model choosing idle (non-idle about 0.50), and Gather-owned acquisitions fell from 27 to 4, so it is **not useful control**. F2 would fail USEFUL even without the pit.
- **Caveat on the F2 comparison:** the H comparator is stage 1's, not interleaved, so time-of-run effects are confounded.

## What this means for the strict >70 % genuine useful all-tick criterion
**Not met.**
- C1 alone is bounded at about 63 % even with the pit excluded.
- C1 + C2 lifts the nominal share above 70 % only by shifting authority to a model that mostly stays put. Gather's own useful acquisitions collapse.
- The border returnInside loop is a third, independent 0 % block. Any real start outside the home region will hit it.

This is engineering, not learning. No weights changed, and the result is separate from the Gather own-consequence result.

## Files
- In this folder:
  - `verdict-stage1.json`, `verdict-stage2.json`: per-pair and per-episode results;
  - `dev-check.json`;
  - `posthoc-nonpit.json`;
  - `state-stage*.json`;
  - `watch.log`.
- Raw data, including ticks, deaths, gather attempts, agent and server logs, and world-after: `sandbox/eatf/stage1/*`, `sandbox/eatf/stage2/*`.
