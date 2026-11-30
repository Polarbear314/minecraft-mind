# Learned-avoidance integration: S1 ↔ full-creature compatibility (gate A)

**Brief:** `C:/Users/hrisch/Documents/mindbot-learned-avoidance-full-creature-execution-20261129.md`.
- Sandbox only. No training. No live change, even on PASS.
- SP5 and control-v2 stay terminal FAILs.

This file was written and committed BEFORE any development gameplay. Section 4 adds the development results afterwards.

## 1. Frozen checkpoint and served identity
- **S1** = `sandbox/sp4/frozen/S1-survival-sp3-a1.pt`, sha `3706c477…`. **a0** = `a0-survival-empty.pt`, sha `7726510…` (byte-identical to the live `survival-a0-empty.pt`). Both match `MANIFEST.sha256`.
- **Isolated sandbox service** :3015 (`sandbox/la-int`, `SERVICE-SETUP.json`).
  - Code: the live `layer_service.py` plus the exact SP3/SP4 `rot` read-out (taken from `sandbox/sp4/code`), plus one view entry `survivals1 → gather`.
  - Patches are byte copies of the live pointers: survivala a0, gathera v5+a0 (gather-v5.pt + empty adapter), makea a0. Plus survivals1 → the frozen S1.
  - The live :3010 service, its patches and its counters are never touched.
  - GPU: one owner via `logs/layers/write/write.lock` (by la-integration, inference only).
- **`identity_check.js` → `identity-check.json`: PASS.**
  - `/health` reports survivala a0, survivals1 S1, gathera v5+a0, makea a0.
  - 48 of 48 logged SP4 Stage-1 Qwen steps (24 S1 = trained, 24 a0 = init, on terrain O, from 6 files) replayed through the BRIDGE's own request builder. All reproduce the logged probabilities exactly (largest |diff| = 0) and the logged argmax. So the frozen bytes answer, through the same prompt and read-out.
  - Influence: S1 vs a0 on the same situations has mean TV 0.434, with a different argmax on 8 of 12. The adapter is not an alias for empty weights.
  - Isolation: a0 answers before and after a burst of S1 requests are identical (max diff 0).
  - Live `/health` was unchanged across the check.

## 2. What is compatible and what is not (actual source)

| Element | S1 training/eval (SP2–SP4 arena) | Full creature, M controller (claude/control-v2 @ 7795492) | Status |
|---|---|---|---|
| Base model / view | Qwen3-1.7B, `layer:'gather'`, view survivala (a0) / S1 adapter | Survival is asked on `SURVIVAL_SERVICE=gather`, `SURVIVAL_VIEW=survivala` (live .env) | **compatible** (same base, same prompt builder `prompt_for('gather')`) |
| Job sentence | "I am the part of MindBot that keeps its body safe from harm." | `JOB.survival` (food, dusk, digging in, bed) | **different** |
| Situation | Arena template: "It is night on flat ground. A zombie is D blocks away: … My health is H/20. A block is in the way … / Nothing blocks me …" | `situationWords()` narration plus items words; v2 liquids for Gather | **different** |
| Memories | none | 3 retrieved vault notes | **different** |
| Menu / acts | 5 canonical world-axis acts: stay, ±x, ±z (half-second walks); no "nothing" | shelter/food acts (dig below, step up, place, bed, stay, eat, pickup, harvest, hunt, look for food) + "nothing" | **different** |
| Read-out | `rot`: the mean over 5 cyclic menu rotations, canonical order, greedy | 2 random shuffles averaged, greedy (M) | **different** |
| Observation | nearest entity named `zombie`, horizontal offset, health, 4 collision flags (feet/head solid in the adjacent ±x/±z cell) | `nearbyEntities` (3-D distance, ≤ 16), hostiles of every kind; no collision flags | **missing facts** |
| Motor | 0.5 s look along the axis + forward, then stop; 'stay' = 0.5 s still | pathfinder goals (flee, explore, seekFood …); no axis step | **missing act** |
| Decision timing | synchronous: observe → ask → act every ~0.5 s + latency | asynchronous: the answer arrives ≈ 0.5–1 s later and stands up to 15 s; tick ≈ 1.55 s | **different** |
| Hostile reflex | none (the arena had no hand rules) | survive layer: hand **flee** when fear > threshold and a hostile is ≤ 10 blocks away, or at evening with a hostile on top; creeper reflex; border; hazards; eat | **pre-empts Survival** |
| Situation support | zombie 3.1–7.1 blocks at start (120 S1 training episodes), always night, flat or natural ground | any hostile, day and night, caves/pit | partial |

**The key incompatibility: the retained flee shadows the learned skill.**
- In the 7 completed control-v2 M episodes (frozen M controller, 8,157 ticks), a zombie was within 10 blocks on 529 ticks. The hand flee acted on 513 of them (97 %); Survival acted on 15.
- With a zombie 10–16 blocks away, Survival acted on 200 of 228.
- S1's entire training support (a zombie ≤ ~10 blocks) is therefore where the retained emergency rule takes the body.

## 3. Bridge B1 (minimal, versioned, identical for M0 and M1; branch `claude/la-bridge`, commits 1ea76be + 36f46b9)
**Flag:** `MINDBOT_AVOID_BRIDGE=s1`. Patcher: `bridge/apply_bridge.py`.
1. **Perception:** `avoidRaw` = the arena's own facts: nearest entity named `zombie` (by 3-D distance), its position, the horizontal distance, health, and 4 collision flags (the arena's exact solid-at-feet-or-head test). Raw geometry, no advice. Disclosed.
2. **Question router (not an action rule):** while that zombie is ≤ 16 blocks away (the arena observation's range), Survival is asked S1's exact arena question on the arm's FIXED Survival view:
   - job, situation template, 5 canonical acts, no memories, scoring `rot`;
   - otherwise Survival's normal question, unchanged.
   - Which weights answer never switches within an arm (M0 = survivala/a0 throughout, M1 = survivals1/S1 throughout, in both question kinds).
   - Disclosed limitation: M1's S1 weights also answer the normal Survival question, which S1 was never tested on.
3. **Motor:** `stepDir`, the arena's 0.5 s look-and-walk ('stay' = 0.5 s still). Pathfinder goal cleared first.
4. **Freshness:** an avoid answer stands for 3 s (≈ 2 ticks) instead of 15 s, because it describes a moving zombie. Fixed a priori, not fitted.
5. **Logging only:** the tick log keeps `avoid` (raw facts), the stepDir direction, and `prov.roles.survival.kind/view`.
6. **Retained unchanged in M0 and M1** (and in H): border correction, hand flee, creeper reflex, hazard avoid, starving/healing eat, dusk-prep rules as in M, Gather v5+a0 and Make a0 inference/menus/arbitration, wander fallback. No programmed exploration in M0/M1.
7. **H:** the border-fixed hybrid, legacy interface (no bridge), Survival a0, the same sandbox service.

**Tests:**
- `bridge/avoidBridge.test.js`: 19/19 GREEN. Written RED first: 14 failures on 7795492 (`bridge/RED-before.txt`). Covers:
  - the S1 template, byte-exact against a logged training step;
  - menu switching and the unchanged Gather menu;
  - the request (layer, scoring, job, acts, memories, view);
  - M0/M1 requests identical except the view;
  - argmax execution as `stepDir`, `model_argmax`, kind avoid;
  - 3 s staleness;
  - answers that are gone after the zombie leaves;
  - the retained flee pre-empting;
  - perception (nearest zombie, horizontal distance, flags) and no `avoidRaw` with the flag off;
  - the motor (yaw, 0.5 s, stay).
- `controlM.test.js` 23/23.
- **Flag off = 7795492 exactly:** 0/400 differences under H and 0/400 under M (`bridge/diff-bridge-off.txt`).

## 4. Development feasibility (gate A6), declared before running
- **Runs:** 3 × 10 min at night (time 13000) on reproduction starts (`lai.js --dev`): d1 pit M1, d2 pit M0, d3 o1-point M1. These are development data, never evidence.
- **VIABLE only if all hold** (`feas.js`):
  - served patches correct at start and end, and every avoid answer's served patch matches the arm (S1 / a0);
  - no harness errors;
  - unknown ≤ 2 %;
  - ≥ 30 executed avoid acts in M1;
  - **not shadowed:** in M1, executed avoid acts ≥ 25 % of the ticks with a zombie ≤ 10 blocks away (S1's support);
  - the motor moves: median tick-to-tick displacement after an unblocked stepDir ≥ 1.0 block.
- **If shadowed:** this is a STOP/REASSESS (brief A6). No bridge variant is fitted to gameplay. The single required design decision is reported: whether the hand-written flee (and the evening hostile-on-top flee) is released for Survival's model in BOTH M arms.

## 5. Development result (2026-11-29 23:36–00:08Z; `dev-result/`). Gate A = STOP/REASSESS
**What `feas.js` reported (VIABLE):**
- served patches correct (S1 / a0 at start and end; every avoid answer's patch matched its arm);
- no errors; unknown ≤ 2 %;
- 238 executed avoid acts in M1;
- the flee did NOT shadow S1: executed avoid acts took 181 of 242 M1 ticks (74.8 %) with a zombie ≤ 10, the hand flee 61;
- the median free step was 1.82 blocks.

**Why gate A still stops.** The brief's A6 lists "mostly unexecutable choices" and "false motor success" as genuine STOP/REASSESS conditions. My `feas.js` did not encode them; that omission is mine. Measured on the same dev data:
- **Mostly unexecutable:** only 27 of 238 executed S1 steps (11 %) moved the body ≥ 0.5 block by the next tick. 202 of 238 went into a direction flagged blocked. 155 of those were the same act (+z into a wall), with the body in a hole it had dug (y 45, walled on three sides).
- **False motor success:** `stepDir` reported `ok: walked …` on every one of them.
- **Interface mismatch the bridge cannot repair faithfully:** on 260 of 302 exposure ticks (86 %) the zombie was > 1.5 blocks above or below the body (> 3 blocks on 215). S1's input has no height and says "flat ground". Adding height or step facts would be new input that S1 never learned from, i.e. a new learning problem, not a bridge.
- **Opportunity:** both pit runs (copied p4 start, night, 10 min) had 0 zombie ticks; all exposure came from the ordinary start.
- **Outcomes, shown for completeness and not used:** M1 ordinary 1 death ("slain by Zombie"), 6 damage ticks during exposure. Model share: d1 pit M1 68.4 %, d2 pit M0 90.7 %, d3 ord M1 70.8 %.

**Consequence (brief C, "if A fails"):** stop and report the exact problem. No fresh three-arm blocks, no bridge variant, no new training recipe. The six fresh blocks were not run.
