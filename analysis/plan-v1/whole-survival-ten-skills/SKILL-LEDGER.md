# Ten-skill evidence ledger (2026-12-01, before this increment's gameplay)

**What this ledger is.** It records evidence only, not aspirations. It covers the user's ten foundational skills. "Role" means which part of the body acts now:
- a model role: Survival (Qwen3-1.7B + adapter view `survivala`), Gather (`gathera` v5+a0) or Make (`makea` a0);
- or hand code.

**Verdicts:**
- **DEMONSTRATED:** learned or model-chosen, executed, and shown in matched real gameplay.
- **PARTIAL:** shown only in an arena, only zero-shot, or only as an act without a downstream outcome.
- **NOT TESTED.**
- **BLOCKED:** a known body or interface defect prevents a test.

## Whole-creature audit numbers
Source: control-authority-v2 fresh pilot, 14 whole-creature episodes, 30 min each, 16,269 ticks, live a0/v5+a0/a0 weights. Re-tallied here by `scratchpad roles.js` and `night.js`, reproducible from `sandbox/control-v2/fresh/*/ticks-*.jsonl`.

**Survival dominates the body.** Survival executes about 80 % of all acts. In H:
| Act | Ticks |
|---|---|
| "stay" (idle) | 2,372 |
| "look for food" | 1,951 |
| dig | 863 |
| step up | 526 |
| place | 164 |

**Gather and Make barely get ticks:**
- Gather executed 456 acts in H and 209 in M (dig and pickup together): 2.6 to 5.6 % of ticks.
- Make executed about 15 acts per arm over 7 hours of play: planks, a button, coarse dirt. **Zero tools ever crafted.**

**Night shelter never happens.** Over the night ticks of all 14 episodes (tod 12,500 to 23,300; about 7,400 ticks):
- The body was **enclosed on 5 ticks**.
- Survival's night answer was "stay" on 70 to 85 % of its answers, mostly "stay where I am" **in the open**.
- Survival's "dig below" was executed 9 to 34 times per night, but "step up" was chosen about as often. The two undo each other, and no dig was ever completed into a sealed shelter.
- Deaths per 30-min episode were 0 to 11, all at night. Zombies were the main cause in M.

**Authority:**
- H (live-like hybrid): about 63 %, with programmed exploration 13 % and hand Wander 16 %.
- M (model-first controller): 78.8 % pooled. It failed night safety (13 pit deaths against 3).

## Ledger

| # | Skill | Who acts now | Real evidence (source) | Model opportunity / execution | Outcome attribution | Verdict | Next bottleneck |
|---|---|---|---|---|---|---|---|
| 1 | Resource gathering | Gather model (`dig log`, side dig, pickup), hand Wander digs | Pickups 40/40 owned; side digs 17/53 acquired; bare-hand stone 0/32 (gather-oc, loop-rethink) | 2.6–5.6 % of ticks; pre-empted by Survival "look for food" (74/99 attempts) | Item gain is attributable (loop-rethink tracker); later use is not tracked | **PARTIAL** (model-chosen acquisition, no downstream use) | Survival's arbitration starves it. gather-lr1 learned "dig less" (NOT LEARNED). |
| 2 | Food acquisition | Survival model (`look for food`, hunt, pickup, eat) + hand forage/eat reflexes | "look for food" is about 25 % of executed acts; executed eats at food 20 went 126 → 0 under C1 (eat-feasibility); hunting is rare | Opportunity is high; "look for food" is a hand-written motor walk whose result is rarely food | Food gained per seek is not measured; starvation is not observed in 30-min windows | **NOT DEMONSTRATED** (act chosen, outcome unproven) | The seekFood motor is unproductive; there are few animals inside the border |
| 3 | Crafting | Make model (recipe-book menu) | About 15 crafts or places per 7 h; no tool, no use of a made item (control-v2) | Make is asked every 5 ticks; it answers "nothing" mostly; inhibited by Survival and hostiles | Craft success is logged; downstream use is never observed | **PARTIAL / near absent** | Few logs carried (Gather starved), so the menu is empty; no consequence signal |
| 4 | Shelter building | Survival model (dig below, place above or sides, stay, bed); hand shelter reflex in the 6-stack | **Enclosed 5 of about 7,400 night ticks**; dig ↔ step-up oscillation; a3 dig-down traps 11-26 (v1.11 rollback) | Survival is asked every tick at night; the shelter acts are offered; "stay in the open" wins | Night harm is real (deaths), but shelter is never achieved, so the effect is unmeasured in the creature | **NOT DEMONSTRATED** | A multi-step dig-dig-seal is never completed by atomic per-tick choices; "stay" prior |
| 5 | Combat | Hand (flee); `hunt` (swingAt) for animals only | Forced bare-fist attack on zombies: **+10.6 HP** harm vs stay at 20 s (action-consequence probe) | No model combat act against hostiles | n/a | **NOT TESTED** (model) / harmful by hand | No weapon (Make never crafts tools) |
| 6 | Threat avoidance | Hand flee reflex; S1 (arena) | **S1 learned state-conditioned zombie avoidance in the flat arena**, fresh terrain transfer replicated (SP3/SP4); lava avoided zero-shot (SDC) | In the creature: 89 % of S1 steps unexecutable (la-bridge); native 3-D acts did not change 6-s harm (p = .37) | Arena: yes. Creature: no lever shown. | **PARTIAL (arena only)** | Native 3-D motor/observation mismatch; no height input |
| 7 | Navigation | Hand Wander/explore, pathfinder, border reflex | Border `returnInside` loop held 100 % of ticks live on 11-28/29; MINDBOT_BORDER=hard ends it (sandbox) | No model navigation act; no memory of places used by models | Coverage measured (cells), not owned by a model | **NOT TESTED (hand only)** | No model-owned navigation interface |
| 8 | Movement | Hand motor; N1 truthful motor (native3d) | Walk/sprint blocked 69–81 % by terrain (probe); N1 truthful 87.6 % execution; earlier motor falsely reported success | Movement is a primitive under other roles' acts | Displacement measured server-side | **PARTIAL (body scaffolding, not a skill)** | False success fixed only on the native3d branch |
| 9 | Resource management | Survival eat, hand eat reflexes, inventory facts in prompt | Eat at full food 126× (pre-C1); C1 filter works (0) but cuts Gather opportunity | Inventory and food are in the prompt every tick | Health/food logged; durability is not modelled | **NOT DEMONSTRATED** | Same arbitration and starvation of other roles |
| 10 | Environmental awareness | Prompt facts (day/night, roof/walls/sky, liquids v2, hostiles); hand hazard avoid | Prompt states day/night and enclosure truthfully (narrator.situationWords), yet "stay in the open" wins at night; S1 reads named lava zero-shot | Facts are present; the decision ignores them | Night deaths observed | **PARTIAL (perceived, not acted on)** | Decision quality at dusk, not perception |

## Honest summary
- **No skill is DEMONSTRATED as a learned whole-creature ability.**
- The single learned positive (S1 avoidance) lives in the arena interface.
- The clearest whole-creature, life-or-death and multi-skill gap is **#4 shelter at night**. It needs:
  - #1 (blocks: digging into dirt yields the block that seals the roof);
  - #10 (dusk awareness);
  - #6 (threat);
  - #9 (health).
- It is attributable: choice → dig/seal → enclosed → hostiles cannot reach → night harm.
- It has a measurable outcome (night harm and death).
- It is the target of this increment (DESIGN.md).
- Skills 2, 3, 5, 7 and 8 are **not attempted now**. This is stated so the increment is not read as covering them.
