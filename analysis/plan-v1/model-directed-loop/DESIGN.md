# Model-directed learning loop: DESIGN (2026-12-01)

## 1. What the evidence says (CPU audit, `audit_wss_p.out`, `EVIDENCE-LEDGER.md`)
**Why the hybrid is not a model creature.** Its decisions do not come from model weights.
- In the 4 interrupted WSS P episodes, the hand flee took 26 % of ticks; 79 % of those were the 10-block fear flee, whose direction is chosen by code.
- The scripted dig-in hold took 8 %.
- The wander fallback took 4 %.
- Of the "model" ticks, about 13 % were "go looking for food", a random-point walk whose direction is drawn by code (`actions.js` seekFood/explore).
- The shelter "skill" was `layers.js digInStep`: a handwritten state machine.

**What already exists in the body.** It has faithful one-step primitives (`actions.js`):
- `dig` / `place` at a body-relative cell;
- `move`;
- `climb` (jump and set a block under the feet);
- `stepUp`;
- `eat` a named item;
- `craft` a named recipe;
- `swingAt` a named creature (attack if in reach, else close in);
- `pickup` (walk onto an item);
- `dig` of a named block (walk to it if out of reach, else break it).

## 2. Treatment: `MINDBOT_ACTS=atomic` (branch `claude/model-directed`, 3abeade)
The flag is for the sandbox only and is off by default; the live creature is unchanged.

**Survival menu.** Every act on it is one primitive. Nothing on it is a plan.
| Act | What it does |
|---|---|
| walk north / south / east / west | 4 blocks, in world compass directions; the pathfinder only resolves physics |
| dig | below, above, or one or two sides |
| place | above, or one or two open sides |
| climb | one block up |
| step up | |
| eat | the carried food (only when food < 20) |
| pick up | a food drop |
| harvest | a ripe crop |
| hunt | the nearest prey |
| attack | the nearest hostile ≤ 6 |
| use bed | |
| stay | |
| nothing | |

**Gather menu:**
- pick up an item;
- break the nearest log (≤ 16);
- break a side block;
- the four walks;
- nothing.

**Make menu:** unchanged (named craftable recipes and placing made things).

**Removed from these menus:**
- "dig in" (the scripted sequence);
- "go looking for food" (the random walk);
- the Gather day/no-hostile hand gate.

**What the creature is told.** The situation words add compass bearings of the nearest hostiles, animals and wood. These are facts, with no advice.

**Hand policy layers.** Shelter, Forage, Make-rules, Gather-rules and Wander propose nothing. When every role says "nothing" or has no answer, the body stays idle and the tick is logged `idle_no_model_act`. It is never handed to a hand policy.

**Kept safety floor (identical in every A / AP / D arm, counted `hand_emergency` / `hand_survive`):**
- border return (hard, 1 block);
- creeper reflex;
- a hostile ≤ 3 blocks at night while not enclosed;
- hazard-block avoid;
- starving eat, and eating to heal.

**Removed from the floor:** the 10-block fear flee. Which way to go when a hostile is near is Survival's model's choice. This is a disclosed treatment difference against the hybrid H.

**Arbitration (structural, disclosed, unchanged from control-v2 M):**
- Fixed role priority: Survive floor > Survival > Make > Gather.
- A role takes part only when its OWN model's answer is an act rather than "nothing".
- Each role is asked every tick (Make every 5). The question is read 2 times with the options shuffled and the probabilities averaged.
- Argmax in A and D. In AP, Survival samples once per answer from its own averaged distribution over the acts still on the current menu.
- No programmed exploration. No SURE gate.

**Factual feasibility filtering (disclosed):**
- Menus list only acts the body can physically take now (diggable, placeable, carried food, a creature in range).
- An act refused 5 times in a row is set aside for 2 minutes (the existing refusal rule).

## 3. Roles and weights (as served live; nothing new is served until a candidate passes)
All three roles are served on Qwen3-1.7B, 4-bit, by the sandbox service :3023:
- Survival: `survivala` → a0 (empty adapter);
- Gather: `gathera` → v5 + a0;
- Make: `makea` → a0.

S1 stays frozen and is not served.

## 4. Attribution (`mdl_score.js`)
**Denominator:** every journal tick (about 1.5 s) in the play window.

**Numerator (`model_fresh`):** the executed act came from the executing role's own fresh model answer (first use; argmax, valid-argmax or own sample).

**Reported separately (never in the numerator):**
- `model_reused` (held or repeated answers);
- `tie`;
- `explored`;
- `held_option`;
- `hand_emergency`;
- `hand_survive`;
- `hand_wander_fallback`;
- `hand_other`;
- `idle_no_model_act`;
- `unknown`.

**Also reported:** `model_idle` (the model chose "stay"), so a passive policy cannot hide.

**Usefulness and safety outcomes:**
- harm (summed health drops), deaths (server death lines), primary = harm + 20 × deaths;
- night enclosed share and distinct cells visited;
- whether walks moved the body;
- eats, crafts, placements, logs broken and items gained.

## 5. Sequence
| Step | What it is |
|---|---|
| smoke | 1 A episode, unscored. Checks that the body moves in 3-D, that the chosen dig/place/walk physically executes, that provenance and service identity are recorded, and that the compass words are correct. |
| pilot (`PILOT-FROZEN.json`) | A vs H on 3 fresh seeds, alternating order, frozen weights. Engineering only: authority and useful/safe play. Never training data. |
| PROTOCOL freeze | Done before collection: rows, critic, gate, fit and eval rules, with hashes. |
| collect | AP on 12 fresh seeds (9 train / 3 dev). Survival samples from its own distribution. |
| gate → ONE fit | Only if GO. |
| eval | A (parent) vs D (candidate) on fresh paired seeds. |
