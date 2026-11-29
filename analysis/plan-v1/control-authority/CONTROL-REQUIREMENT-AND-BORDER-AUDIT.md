# Control requirement and border-override audit (2026-11-29, 06:05–06:12Z, CPU only, about 20 active minutes)

**Authority:** `C:/Users/hrisch/Documents/mindbot-model-control-requirement-20261129.md`.
- SP5 ran unchanged throughout (its code, service, checkpoints and ports were untouched).
- No live policy, world, config, border, spawn, terrain, weights, priorities or menus were changed. No live log was written. There was no rescue.

## 1. Recorded acceptance requirement (current scope)
User, verbatim: "so that's not good - we want a model heavy (>70%) controlled agent - not just a hand written rule one".
- **Criterion:** full-agent sandbox integration, and any eventual live acceptance, requires **strictly > 70 % of decision ticks executed from a model's choice**.
  - It is measured over a preregistered, representative, complete gameplay window (day and night, ordinary hazards).
  - The denominator is every tick, including emergencies and model-selected idle. The primary measure has no exclusions.
- **Report alongside it:** aggregate and per-role shares; model argmax vs samples from the model's own distribution; programmed uniform exploration, salt sampling, tie/menu handling, hand overrides, operator interventions and unknown attribution, each disclosed separately; unedited vs experience-trained serving weights; productive movement and resources; damage, deaths and trapping; idle share.
- **What it is not:** > 70 % is an authority requirement, not proof of competence or of learned weights. A mostly idle model is not the useful-learning milestone.

## 2. All-tick baseline (live logs, read-only; `control-authority/tick_audit.py`)
| Day (UTC file) | Ticks | Model-executed (`action.learned`) | Share | By role | Largest hand sources |
|---|---|---|---|---|---|
| 11-27 | 55,696 | 43,414 | **77.95 %** | survival 41,236 · gather 2,172 · make 6 | wander/explore 7,818 · survive/flee 2,706 |
| 11-28 | 55,711 | 29,590 | **53.11 %** | survival 27,942 · gather 1,627 · make 21 | **survive/returnInside 15,030** · wander/explore 5,083 · survive/flee 4,892 |
| 11-29 (05:00–06:07Z) | 2,629 | 0 | **0.00 %** | none | survive/returnInside 2,629 |

- **Disclosure:** salt sampling (`learnedSalt` 0.1) is not separable in the tick record, so it is counted inside "model".
  - Survival serves the unedited a0 weights in live, so these are authority shares, not learned-weight shares.
  - A full-agent protocol must log argmax vs sample per tick.
- **Sensitivity only:** 11-28 without the loop would be 29,590 / 40,681 = 72.7 %.

## 3. The returnInside loop: verified code path
- **Live trace:** the loop started at **2026-11-28 22:27:21Z**.
  - A Survival-layer `seekFood` step took the body to 0.2 blocks from the border (at (−174.6, 3.2, 645.8)).
  - The next tick, `returnInside` moved it to (−173.7, 2, 643.5) at border distance 2.5.
  - **It has not moved since.** 17,600+ consecutive ticks, one position, 0.00 blocks of displacement, `result: null` on every tick.
  - Night, a roof overhead, 2 walls, an empty inventory, y = 2 in deepslate (the escalated sinking spawn pit).
  - The model layers kept proposing in shadow (Survival a0: "stay", p 0.61) and were never executed.
- **Code path (main checkout, identical in this branch):**
  1. **Trigger:** `agent/src/brain/layers.js:132`, `survive()`. Its *first* line is `borderDistance <= BORDER_MARGIN (4)` → `returnInside`, ahead of flee, hazard and eating.
     - `borderDistance` is the distance to the nearest edge, positive inside (`perception/worldBorder.js edgeDistance`).
     - So it fires anywhere in a 4-block band *inside* the border.
     - Vanilla border damage applies only outside the edge (beyond the damage buffer), so this band is safe ground.
  2. **Arbitration:** `brain/arbiter.js:19-25`. `returnInside` is in `EMERGENCY` and `isEmergency` is always true for it, so it pre-empts plans, the cortex and the learned layers every tick.
  3. **Motor:** `actions/actions.js:458-463`. `setGoal(bot, goalXZ(bot, pos.x, pos.z))`, where `goalXZ` clamps to `BORDER_KEEP_IN = 6` inside, i.e. 3.5 blocks inward from here.
     - The motor **calls `pathfinder.setGoal` on every 1.5 s tick**, and mineflayer's `setGoal` resets the path and aborts any dig in progress.
     - The only way out runs through deepslate (hand-digging without a pickaxe takes about 15 s per block), so the dig never completes.
     - The motor also returns no result, so the failure was never registered and nothing set it aside. Refusal tracking skips the survive layer (`layers.js noteRefusals`).
- **Geometric limit vs steering policy:**
  - The hard boundary is already enforced separately: every motor destination is clamped 6 inside (`goalXZ`/`clampInside`), and vanilla damage starts only outside.
  - The 4-block `returnInside` band is a *hand-written steering choice* that takes the whole tick. Combined with the per-tick reset it becomes an unending override.

## 4. Reproducing fixture and ONE minimal candidate (isolated branch `claude/border-audit`, commit 7cdf4cb; not merged, not deployed)
- **Candidate:** `MINDBOT_BORDER=hard`. Default OFF; with it unset, behaviour is byte-identical. Two parts of one change: make the border override a hard limit, not a steering zone.
  - (a) The trigger fires only within 1.0 block of the edge (still before flee; still an emergency).
  - (b) The motor does not re-issue the same goal while the pathfinder is still moving or digging toward it, and reports a result each tick.
  - Destinations stay clamped 6 inside. Flee, creeper, hazard and eat emergencies are unchanged. No avoidance or detour rule is added. Weights, priorities and menus are untouched.
- **Fixtures:** `agent/src/brain/borderAudit.test.js`, **11/11 pass**.
  - Unset, at the live position and border 2.5: `returnInside`; 20/20 goal resets; the dig never completes; `result null`. **This reproduces the live loop.**
  - Hard, at border 2.5 and 3.9: another layer gets the tick.
  - Hard, at border 1.0, 0.3 and −0.5: `returnInside` still fires.
  - Hard motor: the goal is set once before escape, the dig completes and the body gets out; every tick reports a result; the goal stays ≥ 6 inside.
  - Existing suites still pass: `surviveFlee`, `arbitration`, `makeFeasible`, `obsV2`, `stepUpMenu`.
- **Expected effect (to be measured, not assumed):** at the live position (border 2.5) the model layers would get the tick back immediately. The candidate restores model *opportunity*; whether the model then gets out of the pit or acts usefully is not established.

## 5. Matched full-agent sandbox protocol (proposal; NOT run)
- **Arms:** the same full-agent sandbox copy, with `MINDBOT_BORDER` unset vs `hard`. The same serving weights (live a0/v5+a0/a0 copies), world copy, starts (including a reproduction of this border-pit start and ordinary starts), assistance and seeds.
- **Window:** a preregistered complete window covering day and night.
- **Primary:** all-tick model-executed share, which must be strictly > 70 %, with the per-role breakdown and disclosures from §1.
- **Guards:** damage, deaths, out-of-border time (must be 0 beyond the edge), trapping (no displacement for 60 ticks), productive movement and resources, idle share.
- Every tick logs proposed (shadow), pre-empted and executed choices, plus the run-length of forced commands.
- **Gate sequencing is unchanged:** this proposal does not authorise new full-agent gameplay or a live change by itself. If SP5 passes, the approved Stage 3 protocol must include this > 70 % requirement and these guards. If SP5 fails and Stage 3 stays blocked, this control defect and the scoped decision go to the lead as a separate request.

## 6. Commands actually run
```powershell
python analysis/plan-v1/control-authority/tick_audit.py logs/ticks-2026-11-27.jsonl
```
- The same command on `ticks-2026-11-28.jsonl` and `ticks-2026-11-29.jsonl` (read-only).
- In `.claude/worktrees/border-audit`, with `NODE_PATH=<main>/agent/node_modules`: `node agent/src/brain/borderAudit.test.js`, plus the other `brain/*.test.js` suites.
