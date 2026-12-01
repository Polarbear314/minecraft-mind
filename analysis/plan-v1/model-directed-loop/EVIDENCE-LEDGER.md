# Evidence ledger: how decisions become actions (read from code, 2026-12-01)

Source: whole-survival e745a5f, which is the parent of `claude/model-directed`.

## Path from model to body
The path is `loop.js` → `decide()` (`brain/layers.js decideByLayers`) → `execute()` (`actions/actions.js`).
- There is no other actor: `loop.js:291` is the only call to `execute`.
- Stage-4 learned layers default to `shadow`, and the sandbox env pins `LEARNED_LAYERS=shadow`.

**Model roles** (`brain/modelLayers.js`):
- Each role builds a menu of currently feasible acts, plus "nothing".
- The question (job, situation words, 3 recalled memories, menu) goes to `layer_service.py /choose`.
- It is asked twice with the options shuffled; the probabilities are averaged.
- The answer stands for at most 15 s and is re-read against the current menu.
- With `MINDBOT_CONTROL=model`: argmax, or a valid argmax when the pick has left the menu. There is no SURE gate and no programmed exploration.
- With `SURVIVAL_SAMPLE=on`: one own-distribution sample per answer.

**Arbitration** (`layers.js`): the reflex floor Survive, then Survival, Make, Gather and Wander. The first one that proposes an act wins.

**Provenance:** `act.prov.cat` is logged on every tick. The questions log records the exact prompt and probabilities.

## Scripted and hand-chosen behaviour in the hybrid (WSS P/C, control-v2)
| Source | What it does | Measured (WSS P, 4 ep, 2,003 ticks) |
|---|---|---|
| `digInStep` held option | After a model "dig in", code chooses 3 digs down, then which block to set where. | 8.3 % of ticks |
| Survive fear flee (≤ 10, fear > threshold) | Code chooses the direction directly away. | 411 ticks (20.5 %) |
| Survive night hostile-on-top flee (≤ 3) | Emergency. | 108 ticks (5.4 %) |
| `seekFood` / `explore` | A model "look for food" becomes a random point 24 blocks off, chosen by `Math.random`. | about 13 % of ticks, counted as model in WSS |
| Wander fallback / hand Gather / hand Make | Hand policies run whenever a role has no fresh answer or yields. | 3.9 % |
| Gather hand gate (`gatherSafe`) | Code decides WHEN Gather may act (day, no hostile ≤ 10). | Gather took 0.4 % of ticks |

## Motor primitives that faithfully execute one model-chosen act (`actions.js`)
- **`dig {at}`** — breaks one adjacent block. Fires `bot.dig`; "still breaking" keeps the dig going rather than restarting it.
- **`place {at, item}`** — sets one carried block against a solid neighbour.
- **`climb`** — jumps and sets a block under the feet.
- **`stepUp`** — clears head room, then jumps onto the block ahead.
- **`eat {item}`** — judged by whether the food bar rose.
- **`craft {item}`** — a named recipe, with a crafting table if one is near.
- **`swingAt {target}`** — attacks if within 3.5 blocks, else sets a pathfinder goal near the target.
- **`pickup`** — pathfinder goal onto the item.
- **`dig {target}`** — walks to a named block, then breaks it on a later tick.
- **New `walk {dir}`** — pathfinder `GoalXZ` 4 blocks in a world compass direction, clamped inside the border.

Each primitive returns `{ok, did | reason}`, which is logged in `tick.result`.

## Weights (sha-256, read only)
| Weights | File | sha-256 |
|---|---|---|
| S1 (frozen) | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | 3706c477… |
| a0 | `survival-a0-empty.pt` | 7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a |
| Gather v5 | `gather-v5.pt` | e04be66a… |

- `make-a0-empty.pt` and `gather-a0-empty.pt` are byte-identical to a0.
- The sandbox serves copies of these; their sha values are recorded in `sandbox/mdl/manifest.json`.

## S1 and the 3-D gap (disclosed)
**What S1 learned.** S1 (SP3) learned state-conditioned zombie avoidance in the SP2 flat arena:
- 5 acts (stay, ±x, ±z);
- a 0.5 s look-and-walk;
- a 5-rotation letter read-out.

It transferred to fresh flat and natural arenas in SP4 Stage 1.

**What has not been established:**
- S1 has not been established in the full-creature body. Earlier work found that 27 of 238 attempted steps materially moved, and that height was missing.
- S1 is not served here.
- The atomic body's compass walks are the same action space as S1's ±x/±z, but the prompt and read-out differ. Any S1 effect in this body would need its own test, and none is claimed.
