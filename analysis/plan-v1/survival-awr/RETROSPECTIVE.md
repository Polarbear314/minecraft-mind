# SA retrospective: why the gate stopped this

1. **Every Survival second-skill attempt so far has hit the same wall.**
   - In S1's own play, the target hazard's per-move consequence is small compared with zombie-driven return noise:
     - obstacle: about 0 HP, with the wrong sign when the zombie is far;
     - fire: +0.9 to +1.5 HP over 4 steps;
     - versus a cross-fitted advantage SD of 1.86 HP and an episode SD of about 8 HP.
   - Critic soft targets (SC) turned this into a 0.03 shift.
   - Critic argmin (CD) was not a better policy.
   - Observed-return AWR turns it into a 0.088 shift. That is larger, but still small.
2. **AWR is not the bottleneck, and neither is LoRA.** The gate measures the **target** before any weights move. With the target this close to the parent, the result is independent of the method: a perfectly fitted candidate would still ask for about 9 % less flagged mass under a stochastic policy.
   - **Descriptive arithmetic only (not a test):** about 12.5 fire-decision states per episode × 0.088 × about 1–1.5 HP comes to roughly 1–1.6 HP per episode.
   - A 48-cluster test with cluster SD of about 7.9 has a minimum detectable effect of about 2.8 HP.
3. **More data would not fix G4.** The shift is a point property of effect size against noise, and it is stable between train (−0.088) and dev (−0.094). More collection could narrow G3, but collecting more and re-gating would be a second amendment, which was ruled out in advance.
4. **The lesson for the mission.** A learnable second Survival skill needs a scenario where:
   - the chosen act **dominates** the outcome;
   - no dominant independent threat swamps it;
   - a pause is not trivially optimal.
   - It should be checked with this same CPU target-shift gate before any GPU or gameplay spend.
