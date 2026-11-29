# Model-heavy controller (control-authority v2): result, 2026-11-29

**Verdict: FAIL (registered harm stop, safety). No live change.**
- The pilot stopped after 14 of 16 episodes (7 of 8 pairs), at 23:04:54Z.
- The trigger was the registered harm rule: in the completed pit pairs, M deaths exceeded H deaths by 10 (13 vs 3; the threshold is ≥ 5).
- The scorer printed `INCONCLUSIVE` because its VALID gate requires all 16 episodes. The frozen protocol classes a harm stop as a FAIL on safety, so this is reported as FAIL.
- On either label the rule is the same: no live change and no variant sweep.
- Raw data: `fresh-result/` (verdict, state, runner log, per-episode `episode.json`, death records and server death messages). Full tick logs and worlds are in `sandbox/control-v2/fresh/`.

## 1. Model authority
- **M** made **78.8 %** of decisions as genuine model selections, pooled over all M ticks (argmax plus valid-argmax; 0 sampled).
- **Per M episode:** 86.9, 59.7, 80.8, 83.7, 89.4, 80.0, 71.0 %.
- **AUTH failed:** "strictly > 70 % in every episode" broke in o1-ord-M (59.7 %). That episode spent 317 ticks in hand emergencies (fleeing zombies in a respawn loop).
- **H** reached 53.6 to 73.3 % (pooled about 63 %). H's programmed exploration was 11 to 16 % of its ticks; M had none.
- **Provenance:** unknown 0 to 0.9 % per episode (≤ 2 % cap; the largest was 11 ticks in p4-pit-M, during repeated deaths). Model argmax, valid-argmax, sampled and every hand category are counted separately in the tick log.

## 2. Useful and safe play (M − H per pair)

| Pair | M share | H share | Deaths M / H | Cells M / H | Gains M / H | Pre-death displacement M / H | Trap M / H |
|---|---|---|---|---|---|---|---|
| p1 pit | .869 | .628 | 0 / 1 | 157 / 181 | 20 / 24 | 73.1 / 45.2 | .39 / .11 |
| o1 ord | .597 | .580 | **6 / 2** | 211 / 419 | 21 / 66 | 44.1 / 49.5 | .56 / .19 |
| p2 pit | .808 | .637 | 1 / 0 | 111 / 132 | 7 / 14 | 65.8 / 72.8 | .29 / .64 |
| o2 ord | .837 | .536 | 1 / 3 | 296 / 545 | 58 / 54 | 64.5 / 54.1 | .25 / .08 |
| p3 pit | .894 | .676 | 1 / 2 | 67 / 106 | 25 / 27 | 42.1 / 69.3 | .63 / .42 |
| o3 ord | .800 | .648 | 1 / 2 | 33 / 130 | 1 / 26 | 0.3 / 1.0 | .50 / .41 |
| p4 pit | .710 | .733 | **11 / 0** | 63 / 31 | 6 / 13 | 42.9 / 41.9 | .40 / .59 |
| o4 ord | not run (stopped) | | | | | | |

- **Pit progress passed:** every M pit episode moved ≥ 4 blocks before its first death.
- **Ordinary coverage failed:** M 540 cells vs H 1094 (0.49×; the gate needs 0.8×).
- **Resources failed:** M 138 gains vs H 224 (0.62×).
- **Ordinary trap share failed:** M 0.44 vs H 0.22 (more than the +0.10 margin).
- **Breaches:** 0 in M.
- **Deaths:** pit M 13 vs H 3; ordinary M 8 vs H 7 (three pairs).
- The IDLE gate shows false only because o4-M is missing. Every completed M episode was ≤ 0.44 idle.
- **How M died:** in both large-loss episodes (p4-pit-M, o1-ord-M) M was "slain by Zombie" again and again at night. In p4, 10 deaths came about 12 s apart after respawn, which looks like zombies camping the respawn point. H's deaths were mixed (drowning, falls, a spider, suffocation).
- **What I can't tell from this pilot:** how much is the controller (Survival's own argmax keeping the body in danger at dusk) and how much is spawn-point chance. In p4, H at the same start and time (13000) had 0 deaths.

## 3. Which weights controlled actions
The live weights, served by :3010 and read back at the start and end of every episode: **survivala a0, gathera v5+a0, makea a0**. There was no learned checkpoint, no training, and no critic or teacher. Stage-4 learned layers stayed in shadow.

## 4. What changed live
**Nothing.**
- The live `agent/src/brain` and `reflection` files have no diff.
- The live `.env` has no `MINDBOT_CONTROL` or `MINDBOT_BORDER`.
- `mindbot-phase2` is unchanged by this experiment.
- **Correction carried from earlier:** the 06:21:59Z live agent restart (the 01:22 Eastern restart) was the supervisor reconnecting after a keep-alive timeout ("disconnect.timeout", 06:21:34Z). It coincided with my overnight sandbox copying the live world and vault (06:18:12 to 06:21:36Z), which is the likely cause (not proven). No code, config, weight or world change resulted. The overnight report's "nothing changed live" should read "no deliberate change; one supervisor reconnect, probably caused by my world copy".

## 5. Limitations
- 7 of 8 pairs. All pit pairs share one physical start, and every episode shares one world snapshot and vault.
- The bundle was tested as one unit (exploration off + valid-argmax + no SURE gate). Which part causes the night deaths is not identified, and was deliberately not swept.
- About 3 % `hand_other` ticks (hand roles acting before their model answers) in both arms.
- The death clustering is heavy-tailed (two episodes hold 17 of M's 21 deaths), so a 16-episode pilot is noisy on deaths. But the registered rule is the rule.

## 6. One next mission-level decision
Exploration-off authority is reachable (about 79 % pooled) with the current weights. But the current Survival a0 policy, executed as its own argmax, does not keep the body alive at night. The obvious candidate is the learned avoidance checkpoint (SP3/SP4, Survival S1, transfer replicated).

**The decision for you:** whether to authorize one bounded, **sandbox-only** test of that checkpoint as the Survival weight inside the M controller.
- Arms: M + avoidance vs H, with the identical frozen harness.
- Starts: night pit and ordinary, including the p4 and o1 starts.
- Gates: the same AUTH, USEFUL and SAFETY gates and the same harm stop.
- Constraints: the learned checkpoint stays non-live, with no live change unless a later pilot passes and you approve.

If you don't authorize it, the live creature stays as it is (original controller, a0 weights) and the M controller is shelved.
