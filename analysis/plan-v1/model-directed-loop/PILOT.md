# PILOT: model-directed atomic body (A) vs live-like hybrid (H), frozen weights. Engineering only, not learning.

**Freeze.** `PILOT-FROZEN.json` records the sha of this file, of `mdl.js`, `mdl_score.js` and the plan, and the agent commit and tree. It is written after the smoke check and before the first pilot episode.

## Setup
**Weights.** Identical in both arms, served by the sandbox service :3023 (Qwen3-1.7B, 4-bit):
- Survival a0;
- Gather v5 + a0;
- Make a0.

**Seeds.** Fresh worlds 1201311, 1201312 and 1201313, never played before. Both arms play each seed; the order alternates by seed (A–H, H–A, A–H).

**Episode.** The same arrangement in both arms, unchanged from the WSS PROTOCOL §2:
- a new player's first spawn: empty inventory, full health and food;
- border 75 around spawn, animal restock, hostile cap;
- clear weather, easy difficulty;
- `time set 10000`, then 15,000 game ticks (dusk, the whole night, morning);
- no runner intervention.

## Arms
**H** (live-like hybrid, as WSS H):
- hand layers;
- programmed exploration (EXPLORE 0.2) and the SURE gate;
- fear flee from 10 blocks;
- the Gather hand gate;
- "look for food" as a random walk;
- no dig-in option.

**A** (`MINDBOT_CONTROL=model`, `MINDBOT_ACTS=atomic`): see DESIGN §2.

## Read-out (`mdl_score.js`, scored once after all 6 episodes; descriptive, n = 3 pairs, no significance claim)
**AUTHORITY (A)** is met only if all of these hold:
- pooled `model_fresh` share > 0.70;
- every A episode > 0.70;
- `unknown` ≤ 2 %.

The A model-idle share ("stay") and the `idle_no_model_act` share are reported beside it.

**SAFE (A vs H)** is met only if both hold:
- A deaths ≤ H deaths;
- the mean paired primary difference (harm + 20 × deaths) A − H ≤ 0.

**USEFUL (A vs H)** is met only if all of these hold:
- A cells ≥ 0.5 × H cells (mean);
- walks that moved the body ≥ 0.7;
- A action-failure share ≤ 0.25.

Items gained, eats, crafts, placements, logs broken and night-enclosed share are reported, not gated.

**Labels:**
- **PILOT PASS** only if AUTHORITY, SAFE and USEFUL all hold.
- Otherwise **PILOT FAIL**, with the failing part named.

**Use of the result.**
- The pilot is engineering evidence about the A body. It never supplies training rows.
- A pilot failure on SAFE or USEFUL does not stop collection by itself, because collection is how the model learns from its own consequences. It is reported, and the eval guards carry the safety burden.
- A harm stop applies: if A deaths − H deaths ≥ 8 over completed pairs, the pilot stops early and records FAIL on safety.
