# v4 hand-off note (written during v3, 2026-11-22)

The user approved this plan. It applies after v3 finishes. v3 itself must finish exactly as pre-registered: no changes mid-run.

## What we saw during v3 (interim, episodes 1 to 6)
- Both learned-arm deaths (episodes 2 and 6) came after dusk, under the hand-written Shelter.
- **Episode 6:** at dusk, Shelter was in a spot with 4 walls, no roof, **0 blocks** carried, and no way to dig below. It idled ("nothing to seal with; waiting here") for about 3 minutes, and a mob killed it at about 19:31 UTC. Right after respawning, it dug in and sealed within seconds.
- **Episode 2:** it was sealed in, a mob reached it, it fled and couldn't re-dig. This looks like bad luck.
- **Hypothesis:** the learned Survival layer forages by day but doesn't keep the roughly 8 blocks that the hand-written Gather keeps for sealing a shelter (`ENOUGH_BLOCKS` in `agent/src/brain/layers.js`). So it reaches dusk unprepared. The problem is preparation, not distance from home.

## Plan (in order)
0. **Check first, using data already logged.** From `sandbox/logs/ticks-*.jsonl` (`aff.blocks` and `aff.enclosed`), compare blocks carried at dusk and how quickly each arm gets enclosed after dusk, H vs L, across all 24 v3 episodes. If L isn't short on blocks, the hypothesis is wrong: look at its position at dusk instead, and don't build the reserve.
1. **v4: block reserve.** In the late afternoon, if blocks are under about 8, the hand-written Gather tops them up before Shelter takes over. Everything else by day stays learned, and night stays hand-written as in v3.
   - Gate it behind an env switch like `SURVIVAL_NIGHT=hand`. Unset means no change to the real creature.
   - Write a pre-registration doc before running, with the same rule style, smoke test and counterbalanced order as v3.
   - Report honestly that this is "learned by day plus hand-written safety rules", not pure learning.
2. **Later: teach night preparation.** Fold "gather blocks before dusk" and night shelter into the R11 night-teaching write once about 200 fresh labelled cases exist. Then run the A/B test **without** the reserve. v4 is the bar it has to match. This targets mission point 2: it learns, and it keeps its foraging gain.

## Standing rules
Never push. Don't loosen the gate. Use a sandbox world only. Restart the real creature by hand after each run. Never print the RCON password.
