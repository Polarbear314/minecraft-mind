# Learned avoidance in the full creature: result, 2026-11-30 00:10Z

**Verdict: gate A (compatibility/feasibility) = STOP/REASSESS.**
- The six fresh three-arm blocks were NOT run.
- No transfer claim either way: learned transfer NOT TESTED (not "failed", not "passed").
- Nothing changed live.

## 1. Did existing learning help the full creature?
**Not tested.** The faithful bridge works as plumbing: the exact frozen S1 bytes answered, through S1's own prompt and read-out, and its choices were executed. But in the creature's world most of those choices could not move the body:
- Only **27 of 238 executed S1 steps (11 %) moved the body** ≥ 0.5 block. 202 went into a direction S1 had been told was blocked (155 were the same move into a wall, while the body sat in a hole it had dug).
- On **86 % of the zombie-exposure ticks the zombie was more than 1.5 blocks above or below the body.** S1's arena interface has no height and states "flat ground". Giving it height or step facts would be new input S1 never learned from: new learning, not a bridge.
- The brief names "mostly unexecutable choices" and "false motor success" as STOP conditions. Both held: the motor reported success on every blocked step.
- My scripted feasibility gate (`feas.js`) reported VIABLE because it did not encode those two conditions. That omission is mine; the brief's conditions govern.

## 2. What actually selected actions
- **Survival weights:** M1 = frozen S1 (`sandbox/sp4/frozen`, sha 3706c477…, MANIFEST verified); M0 = a0 (sha 7726510…). Served by an isolated sandbox service on :3015.
- **Gather and Make in every arm:** Gather v5+a0, Make a0, byte copies of the live pointers.
- **Identity:** 48 of 48 logged SP4 S1/a0 steps replayed through the bridge with exactly the logged probabilities. S1 differs from a0 (mean TV 0.43). Isolation between views was exact.
- **Executed provenance:** S1's avoid answers were the executed action on 181 of 242 ticks with a zombie within 10 blocks; the retained hand flee took 61 (control-v2 had predicted ~97 % flee; it did not shadow here).
- **Model share in dev:** 68.4 % (pit M1), 90.7 % (pit M0), 70.8 % (ordinary M1). Argmax only; no sampling, exploration or critic. These are development numbers, not a verdict on > 70 %.

## 3. Practical safety and usefulness, and the > 70 % verdict
- **Not assessed:** no fresh blocks were run.
- **Dev only, not evidence:** M1 died once (zombie) on the ordinary start; the pit starts saw no zombie in 10 night minutes. A pit condition would therefore give little threat support. This should shape any future design.

## 4. What is or is not running or live
- **Live:** unchanged: Survival a0, Gather v5+a0, Make a0, holds and promotion pause. No live code, config, world, weights, rescue or service change. Live :3010 `/health` was read only.
- **Stopped:** the sandbox service :3015. The GPU lock was taken (inference only) and released at 00:09Z.
- **Not merged, never live:** the bridge branch `claude/la-bridge` (1ea76be + 36f46b9). Control-v2 stays terminal and its conditional live permission is void.

## 5. What was built and verified (kept for any future step)
- `COMPATIBILITY.md`: the element-by-element S1 vs creature table. Job, situation, memories, menu, read-out, observation, motor, timing and the reflex differ; only the base model and view are shared.
- **Bridge B1** (identical for M0/M1; flag `MINDBOT_AVOID_BRIDGE=s1`): S1's exact question while a zombie is ≤ 16 blocks away, the arena collision facts, the arena 0.5 s axis motor, and 3 s freshness.
  - Fixtures 19/19, written RED first (14 failures before).
  - Flag off = 7795492 exactly on 400/400 scenarios under both controllers.
- **Retained rules (disclosed):** border correction, hand flee, creeper reflex, hazard avoid, starving/healing eat, dusk prep, wander fallback; Gather/Make menus and arbitration.
- **Raw data:** `dev-result/` (all three dev episodes, ticks, deaths, feasibility JSON), `identity-check.json`, `SERVICE-SETUP.json`.

## 6. Limitations
- Development evidence is one exposure episode, dominated by one stuck-in-a-hole situation. That is enough to show the interface is physically mismatched, but it says nothing about S1's value where the arena assumptions hold (flat, open, same height).
- Earlier failures are unchanged: SP5 and control-v2 FAIL; S1's arena results keep their qualifications (critic-to-policy teaching, blocked directions not learned).

## 7. One next mission-level decision
Arena-trained avoidance does not carry over to the creature's three-dimensional situations (pits, holes, height differences), and a faithful bridge cannot add what S1 never learned. The decision for the user/lead:
- **Either:** stop pursuing transfer of the arena checkpoint, and make the next learning cycle collect the creature's OWN threat experience in its real interface (with height and step facts, under the M controller) and learn avoidance from that. This is new training, which needs its own authorization.
- **Or:** accept that the learned-avoidance line ends at "arena skill, not integrated".

No S1 variant, bridge variant or rule sweep is proposed.
