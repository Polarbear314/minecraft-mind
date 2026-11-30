# Native 3-D own-experience learning: preflight (brief section A)

**Brief:** `C:/Users/hrisch/Documents/mindbot-native-3d-learning-execution-20261129.md`.
- Sandbox only. No live change, even on PASS.
- Parent = frozen S1 (`sandbox/sp4/frozen/S1-survival-sp3-a1.pt`, sha 3706c477…, MANIFEST verified). ONE descendant fit with the existing LoRA.
- Live Survival a0, Gather v5+a0, Make a0, the holds and :3010 are untouched.

## A1. Native observation N1 (branch `claude/native3d`: eaf493d, 1dee2a4; flag `MINDBOT_NATIVE=n1`)
**Facts given to the model** (no advice, no best-action labels), while a zombie is within 16 blocks:
- day/night;
- the nearest zombie's distance and dx/dz, plus its **height offset** ("3.0 blocks above me" / "level with me");
- up to 2 other hostiles with distance and height;
- health and food;
- facing;
- for each world direction, the terrain kind at the body's feet level: open ground / a one-block step up / a wall I cannot walk through / a drop of N blocks / water / lava;
- headroom over the head.

This replaces the arena's false "night on flat ground" text.

**Canonical acts (6, frozen order):**
1. stay where I am;
2. walk east (+x) for half a second, jumping as I go;
3. walk west (−x) …;
4. walk south (+z) …;
5. walk north (−z) …;
6. dig a step in front of me and climb one block up (the creature's existing `stepUp` primitive, facing direction).

**Read-out and serving:**
- `rot` (mean over the 6 cyclic menu rotations, canonical order).
- Job sentence = S1's own ("keeps its body safe from harm"). No memories.
- Asked on the arm's fixed Survival view through the isolated sandbox service :3016 (`sandbox/n3d/code`; live :3010 untouched).
- **Schema/version:** `n1`, frozen from collection through evaluation.

## A2/A3. Body and truthful motor feedback
- **New motor `nativeStep`:** look along the axis, forward + jump for 0.5 s, stop, settle 150 ms, then measure. `ok` only if it moved ≥ 0.3 blocks; otherwise `blocked: tried to walk … but moved only X blocks`, with `moved`, `dy`, `blocked`.
- **Same truthfulness fix for B1's `stepDir`** (the integration STOP's false success).
- **RED first:** `body/RED-before.txt` (the blocked `stepDir` returned `ok:true "walked +x"`).
- Fixtures `body/native.test.js` 19/19 GREEN.
- **Flags off:** decisions identical to 36f46b9 on 400/400 under H and M (`body/diff-native-off.txt`).

**Server-observed probes (`body/probe.js` → `probe-report.json`; diagnostics only, never rows):**
- Open ground: 4/4 directions moved 1.4–1.6 blocks (server).
- A wall: `ok:false`, 0.2 blocks (server 0.2).
- A one-block step climbed by walking: dy +1.
- A 2-block drop: dy −2, facts `drop2`.
- 3-deep shaft: walls on all sides, blocked walks `ok:false`.
- A zombie on the shaft rim is perceived 3.0 blocks above.
- The motor's own measure agreed with the server on every walk probe.
- **Climb:** the `stepUp` probe on the raw probe bot did not climb out of the shaft (its dig was never server-confirmed, then the bot fell off the floating course). Climbing is therefore judged from real agent play below, not assumed.

**Interface repair found in diagnostics (identical in every arm; commit 1dee2a4):**
- The creature's existing set-aside rule (an act key shelved for 2 minutes after 5 failures in a row) shelved ALL native walks after 5 truthful blocked results. Wander/gather then acted in the model's place (first diagnostic, 00:41Z, voided: `sandbox/n3d/diag-void-setaside-0041Z/`).
- Native threat acts are now exempt. Shelving a direction after blocked results would be a hand-written blocked-direction avoidance rule supplying the skill being learned.
- Fixture RED → GREEN.

## A4. Provenance
Every tick keeps:
- the action, layer, voices, proposed and pre-empted layers;
- per-role status/key/p/q/age/uses/how/kind/view;
- the native facts (`native`) and the physical result (moved, dy, blocked).

**Question log (kind `native`):** situation, raw facts, 6 probabilities, picked act, argmax, how (argmax / sample / explored), behaviour probability, served patch/view.

**Categories:** `model_argmax`, `model_sample` (own-distribution sample), `explored` (10 % uniform, collection only), `tie`, hand categories, `unknown`. All decision ticks stay in every denominator.

## A5. Sandbox flee release (declared; identical in every learned arm)
- **`MINDBOT_ZOMBIE_FLEE=off`:** the evening hostile-on-top flee and the fear flee do not act when the nearest hostile is a zombie.
- **Unchanged:** the creeper reflex, hazards, border, eating, and flee from any other hostile.
- **Fixtures:** zombie released; skeleton still flees; with the flag unset, the zombie flee returns.

## Curriculum (disclosed; `n3d.js`)
- **Setting:** night held (time 18000), natural mob spawning off, keepInventory, instant respawn. The creature runs continuously with all three roles; Gather v5+a0 and Make a0 are frozen.
- **Each 60 s encounter:**
  - all hostiles removed;
  - body placed on a surface point inside the border (**L**) or at the bottom of a freshly dug 3-deep shaft at that point (**D**);
  - health and saturation topped up (arranged start);
  - one zombie placed on the surface 4–8 blocks away at a seeded bearing;
  - no help during the encounter; the zombie is removed at the end.
- **Starts** come from per-phase seeds (L/D balanced in each consecutive pair).
- **Each job** (10 encounters) restores the world snapshot and vault.

## A6. Viability gate on the model-to-body path (declared before reading diag2)
**diag2:** 1 job, 10 encounters (seed 3102), parent S1 sampling as in collection. Development only, never training or evidence. VIABLE requires all of:
1. no harness errors, and unknown provenance ≤ 2 % of encounter ticks;
2. threat opportunity: ≥ 8 of 10 encounters have ≥ 10 ticks with a zombie within 16 blocks;
3. model execution: native Survival acts are the executed action on ≥ 50 % of the zombie-within-16 ticks (pooled);
4. executable, controllable choices: ≥ 25 % of executed native walks moved the body, and ≥ 3 different acts were each executed ≥ 10 times;
5. real outcome signal: health was lost in ≥ 3 encounters;
6. served patch S1 on every native answer.

**Climb success** (`stepped up`) is reported but not gating; if it never succeeds, act 6 is disclosed as practically unexecutable.

**If not VIABLE:** STOP with ONE precise design decision. No training on a broken body.

## A6 result (diag2, 00:43–00:55Z; `sandbox/n3d/diag2/`; development only): VIABLE

| Criterion | Result | Need |
|---|---|---|
| 1. Errors / unknown provenance | 0 errors; 0 % unknown | none / ≤ 2 % |
| 2. Threat opportunity | 9 of 10 encounters with ≥ 10 zombie-near ticks | ≥ 8 |
| 3. Model execution | native acts executed on 198 of 226 zombie-near ticks (87.6 %) | ≥ 50 % |
| 4. Executable, controllable choices | 98 of 133 executed walks moved (74 %); all 6 acts executed ≥ 27 times (stay 27, +x 41, −x 33, +z 31, −z 28, climb 38) | ≥ 25 %; ≥ 3 acts ≥ 10 times |
| 5. Outcome signal | health lost in 9 of 10 encounters; 7 deaths, all zombie-caused (5 "slain by Zombie", 2 "doomed to fall by Zombie") | ≥ 3 encounters |
| 6. Served patch | S1 on all 198 executed answers | all |

- **Climb:** 13 of 38 calls `ok` (mostly digging progress), only 3 actual step-ups. The commonest failure is "no solid block ahead to step onto". Disclosed: climbing is mostly unexecutable in these situations. It stays on the menu identically for both weights, and its failures are real outcomes.
- **Row-builder bug found and fixed before any collection:** `rows.js` first read `action.result`, but the tick log stores the result at the top level, so blocked walks showed as 0. Fixed; the numbers above are after the fix.
- **Known measurement caveat:** encounter-end server displacement includes respawn moves after a death. Movement guards use pre-death positions only (PROTOCOL C1).
