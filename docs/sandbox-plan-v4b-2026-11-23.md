# Sandbox trial v4b: v4 again, with the hand-written night's bugs fixed (pre-registration)

Written 2026-11-23 about 17:30 UTC, after v4 finished and its night deaths were read tick by tick, before any v4b episode ran.

**What v4b tests:** the same question and design as v4 (`docs/sandbox-plan-v4-2026-11-23.md`). Does the learned Survival layer by day, plus the hand-written night, feed the creature better than the hand-written layers alone, without dying more?

**One change:** three bug fixes in the hand-written night, which **both arms share**. The learned layer, its patch (r8replay), its options, the start, the size, the order and every rule are v4's.

## Why: what killed the creature at night in v4

v4 did not pass. fedAlive L − H was −0.95 (−3.17 to +1.57) and deaths were 8 vs 5. All 13 deaths were at night, under the hand-written night. By day, the learned arm fed clearly better (eats +3.4, mean food +1.7, both intervals above 0). The v4 write-up left the cause of the bad night open. Reading every death's last ticks (sandbox tick logs, and `server.log` for the cause) settles most of it:

| Cause (server log) | L | H |
|---|---|---|
| Drowned | **3** (episodes 3, 7, 11) | 0 |
| Slain by zombie | 4 | 3 |
| Slain by spider | 1 | 1 |
| Fall (creeper) | 0 | 1 |

Two defects in the hand-written Shelter account for the L-only deaths.

1. **Digging in beside water drowns the body (episodes 3 and 7).**
   - At dusk, Shelter's dig-in dug down at sea level (y 62–64) next to water. Water flowed into the hole.
   - Underwater, the body kept hand-breaking stone ("still breaking the stone below" or "coal ore below", 20 or more ticks). Its health ran from 20 to 0 with no mob near.
   - Nothing in Shelter looked for water. The affordances had no water fact at all.
2. **A ladder counted as a wall (episodes 10 and 11, both never enclosed).**
   - In both, the learned day ended chasing a pig at the same ladder structure (−200, 70, 625). Shelter broke a ladder and then set it down "ahead" as a wall: once in episode 10, and **54 times in a row** in episode 11.
   - A ladder closes nothing. Episode 10 waited, unsealed, and died to zombies. Episode 11 drowned later.
   - `placeable` counted any registry block, so ladders, glass, leaves and beds all counted as walls.

**Why these hit L, not H.** The hand-written night is identical in both arms. What differs is where the day ends: the learned day hunts to the end, its last 150 ticks before dusk are mostly "swingAt", and it ended next to water or at that structure. H's last 150 ticks are exploring and making. This is a reading of 8 deaths, not a test.

**Not fixed, the same in both arms:** fleeing at night after mobs found the body (L 12 flee ticks from an enclosed spot, H 14), and zombie and spider deaths in the open. These were not L-specific in v4.

## The change (in `agent/`, committed with this file, before any v4b episode)

- **`perception/affordances.js`:**
  - New facts: `wet` (water or lava at the feet or head) and `waterBeside` (water or lava beside the feet, or beside the block under them).
  - `placeable` now holds only solid, full, non-transparent blocks (registry `boundingBox` 'block' and not `transparent`).
- **`decision/reflexes.js` (Shelter):**
  - It does not dig down when `waterBeside` is true.
  - When `wet`, it gives the body back to the other instincts instead of digging.
- **Also in the copy, from earlier today (be0d890):** in a closed shaft that can't be roofed, wait instead of digging deeper. That bug was found live, not in v4.
- **Tests:** `simulate.js` has three new checks, and all pass. The only failure is the pre-existing "skill feeds back into the decision prompt", unchanged.
- **One side effect, reported:** the learned layer's options use `placeable` too ("place above", "place side" are offered only when a block is carried). With a ladder only, they are no longer offered. That is the same correction the hand-written side gets. The model is unchanged.

## Arms, size, order (v4's)

- **H:** `SURVIVAL_MODE=shadow`.
- **L:** `SURVIVAL_MODE=on`, sandbox view r8replay, act scoring, `SURVIVAL_NIGHT=hand`, `SURVIVAL_REACH=border`.
- **Episodes:** the snapshot is restored each episode, then a teleport to `-157.6 71 634.4` at time 1000. Episodes are 20 minutes, with no Claude, no writes and `EXPLORE=0`.
- **24 episodes, H L L H ×6, a fixed number with no early stop.** About 8.2 hours. The real creature is paused for it, as in v1 to v4.
- **Runner:** `node src/tools/sandboxRun.js --v4b --run`. It writes `episodes-v4b.jsonl`, `report-v4b.md` and `episodes/v4b-NN-ARM`.

## Decided before running

- **Primary, unchanged:** fedAlive, the food bar with every tick from the first death counted as 0.
  - **Success for point 3:** the 95% bootstrap interval of L − H lies above 0, **and** L does not die significantly more (one-sided permutation test; p < 0.05 counts as failure).
- **Mechanism, secondary (the fix should show here):**
  - drownings: predicted 0 in each arm;
  - non-solid placements by Shelter (a ladder, torch and so on): predicted 0;
  - L episodes never enclosed at night: predicted 1 or fewer (v4: 3);
  - night deaths by arm, and night sheltered share.
- **Other secondary measures, reported whatever they show:** eats, mean food, deaths, minutes alive, starving share, swing→return-inside, swings landing, and the D1–D3 diagnosis (`v3Diagnose.js`).
- **Exclusions:** infrastructure failures only, as in v4. Lag and kicks are flagged and given as a sensitivity check, never excluded.
- **Machine load:** no other CPU or GPU jobs from these sessions while it runs.

## Honest accounting, decided now

- **Third attempt.** This is the third counted run of this question (v3, v4, v4b), after two failures. The fixes were found by reading v4's failures, so they are aimed at them. v4b runs fresh episodes, so v4's own episodes aren't re-scored. Still, a v4b pass would be reported as "passed on the third attempt, after fixing the night's bugs," never as a clean first result.
- **What a pass would and wouldn't mean.**
  - It means: learned by day, plus a hand-written night with its bugs fixed, beats the hand-written layers from this one start.
  - It is not yet enough for the real creature. Before anything learned acts there, a confirmation run from a **different start** would be pre-registered, and the user's approval, a watched trial and a stop rule are still required.
- **If it fails:** report it plainly. If the drownings and the ladder loop are gone but L still dies more, the learned day's end point itself is the problem (it ends next to danger). That would be a target for the night-teaching write, not for more rules.
- **The night fixes are engineering, not learning.** They are proposed for the real creature whatever v4b shows, because they fix ways to die that the real creature can hit too. Deploying them is a hand-written change, like the shaft fix, and nothing learned goes with it.

## Log

- **About 17:30 UTC:** pre-registration written. The fixes, tests and runner flag are committed with it.
- **17:21 UTC, the real creature paused**, as before v3 and v4:
  - the supervisor windows were stopped first, then the bot;
  - then RCON `save-all flush` and `stop`;
  - port 25565 was confirmed closed.
- **The code was copied into `sandbox/agent`**: `reflexes.js` and `affordances.js`. After that, the only differences from the main checkout's `agent/src` are the test file and runner (unused there) and two Python tools.
- **17:21–17:46 UTC, wiring check (not counted)**, 12 minutes per arm from time 1000:
  - **L:** no errors, no deaths, 9 meals. Night sheltered 1.00. Survival answered 0.94 and acted 0.46.
  - **H:** no errors, no deaths, 5 meals. Night sheltered 1.00.
  - Neither arm had a drowning or a ladder placement. Proceed.
- **About 17:47 UTC, R15 (a separate pre-registration) runs on the GPU first**, about 15 minutes. The counted v4b run starts after it, so the two never overlap.
- **About 18:30 UTC, the user's direction for after v4b, relayed by a peer session:**
  - finish v4b as pre-registered;
  - then, whatever it shows: no v5, no more sandbox runs, and no hand-written fixes around the learned layer;
  - report the result plainly; a pass is labelled "learned day + hand-written night";
  - deploying the night fixes to the real creature needs the user's explicit approval.
- **Done accordingly:**
  - The night fixes were taken back out of the live code (commit on `mindbot-phase2`, merge 9b8ab11). They stay on branch `night-fixes-v4b` and in `sandbox/agent`, so the running v4b is unchanged.
  - The "proposed for the real creature whatever v4b shows" line above is superseded: they wait for the user's approval.

## Stopped (2026-11-23, 18:25 UTC)

**v4b was stopped before results by the user's decision, because the mission was clarified (learning only), not because of any outcome.** The direction was relayed by a peer session. It replaces "let v4b finish".

- **How it was stopped:**
  - The runner was stopped during episode 1 (H), about 17 minutes in; no counted episode had finished. Then the sandbox bot was stopped.
  - The sandbox server exited with the runner before an RCON save could reach it, so its world (`sandbox/server/terrarium`) is as of its last autosave.
- **Kept on disk, nothing deleted:** `sandbox/episodes/v4b-01-H`, `sandbox/server/logs`, `sandbox/run-v4b.log`, and the wiring-check episodes.
- **Not reported.** As directed, the partial episode and the wiring check aren't analysed or reported as results.
- **From here:** no more sandbox runs and no hand-written fixes. The night fixes stay off the real creature (branch `night-fixes-v4b`) unless the user explicitly approves them.
