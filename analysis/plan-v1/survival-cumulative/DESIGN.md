# Survival-cumulative design (SC)

See `RETROSPECTIVE.md` for the evidence ledger and why this route discriminates.

## 1. Second Survival skill: hazard-aware evasion
In a flat fire field (soul fire on soul soil; static), the body must keep away from the zombie **and** not walk into fire.

- **Relation to S1.** It is the same avoidance decision, with an added hazard constraint. S1's preferred "away" walk is often fire-flagged, so a fire-aware descendant must choose a different free direction or a pause.
- **The outcome is real and attributable.**
  - Soul fire deals 2 HP per contact.
  - Sustained contact (about 1 s, e.g. when the body stops in or is knocked into fire) ignites the body for 8 s (1 HP/s).
  - Both appear as server-confirmed health loss inside the step and the next 3 steps (the C1/C3 4-step horizon).
- **The flags are factual.** A direction is flagged if any fire block lies in a cell the body's 0.6-wide box would overlap during the next 2.25 blocks of that axis walk.
  - The first dev probe (ordinary fire, 01:35Z, `sandbox/sc/probe-fire-v0`) verified this: contact 56 % on flagged vs 2.4 % on free walks, and far-from-zombie step damage 0.59 vs 0.02 HP.
  - Because 0.6 HP per flagged move is close to the obstacle line's weak signal, the hazard was switched to soul fire (2 HP per contact) and the reach tightened before any model data. The soul-fire probe is re-run under the same script.

## 2. Same interface for every arm
Every arm shares:
- **Body:** the mineflayer player, flat superflat night, easy difficulty, one summoned zombie 3.5–7 blocks away at a set bearing.
- **Episode:** 20 decisions × 0.5 s.
- **Menu:** stay, ±x, ±z, the same five words.
- **Read-out:** five-rotation `rot`, greedy argmax in evaluation.
- **Job sentence:** the same.
- **Situation text:** S1's text plus the fire and burning sentences, each only when true.

Assistance (identical in every arm): arranged reset (teleport, heal, saturation, burn finished), one zombie, no rescues, no flee or detour rules, and no critic or teacher at evaluation time.

## 3. Learning path (one weight update)
1. **Collection.** S1 itself acts on the training fire fields FA and FB:
   - 160 episodes, seed 6161;
   - it samples its own rot distribution, plus 30 % logged uniform exploration (the SP4/SP5 recipe);
   - every step is logged with the served patch, probabilities, exploration flag, server fire ticks and damage.
2. **C3 critic.** C1 continued, with 5 new zero-initialised inputs (4 fire flags, burning).
   - Fitted on the new rows plus a replay of all C1 rows; same HP and early stopping as C1/C2.
   - Target: real 4-step damage.
   - It starts identical to C1 (checked).
   - C3's 25 % validation episodes are the **dev** set.
3. **Signal gate**, once, on dev, before any policy fit. On **randomised** moves only (uniform exploration), the 4-step damage of moves into flagged directions must exceed that of free moves (episode-cluster bootstrap CI lower bound > 0, ≥ 20 moves each). Otherwise STOP with no fit.
4. **S4.** S1 continued, using the SP4 S2 recipe unchanged:
   - soft targets softmax(−C3/1.0) over all 5 acts on S1's own new training states;
   - 50/50 replay of S1's own SP3 training states, whose situations are byte-identical to S1's interface;
   - 300 steps.
   - Only implementation-validity checks; there is no CE gate (SP4's lesson).
   - **The critic guides training only.** It never selects evaluation actions: provenance requires model probabilities, the served patch matching the arm, and no costs, control or exploration.
5. **Evaluation.** Fresh fire fields FT/FU for the new skill, and fresh hazard-free QE (open) / QF (pillars) for retention.
   - 48 independent base clusters each, each with a 180° twin.
   - S4 vs S1, ABBA blocks.
   - Scored once with the SP5 statistics.

## 4. What this phase can and cannot claim
- **(a) and (b)** are measured in the arena on the real player body, with physics and a server-side damage record. Old-skill retention is a **behavioural** test of the same S4 bytes, on new layouts, with S1's exact interface.
- **(c) Faithful full creature.** S1's arena interface is known to be incompatible with the creature's 3-D world (LA gate A: height, unexecutable walks, motor false success). This phase does **not** solve that, and it will not claim full-creature integration from arena results.
  - If (a) and (b) pass and budget remains, the next bounded step is a frozen-S4-vs-S1 weight-only comparison inside the creature, on a flat sandbox world where the interface assumptions physically hold. Gather v5+a0 and Make a0 stay available, with all-tick attribution.
  - That would be integration on a flat world, not native 3-D ability, and it would be reported as such.
  - If it is not reached, it is reported as NOT TESTED.
- **> 70 % authority** is a full-creature criterion. Arena decisions are 100 % model by construction (every step is the served model's argmax), and they are **not** reported as creature authority.
