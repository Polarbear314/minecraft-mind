# Retrospective (brief, evidence-led), 2026-12-01

## What the record actually shows
1. **The only learned positive is arena-bound.**
   - S1 (Qwen Survival adapter, SP3 critic soft targets) learned state-conditioned zombie avoidance in the flat arena, and transfer to fresh arena terrain replicated (SP4).
   - Its interface (named axis moves, flat floor, no height) does not exist in the creature. 89 % of its bridged steps could not be executed there, and the motor falsely reported success (la-bridge).
   - S1 stays a preserved sandbox checkpoint (3706c477…), not used here.
2. **Every later arena line stopped upstream of learning.** S4 fire NOT LEARNED; C3 critic not useful; AWR pre-fit gate; lava NOT NEEDED; cobweb support FAILED. Per the brief, these are not repeated.
3. **Creature-level learning attempts failed on data shape, not on compute:**
   - SP1 learned to copy the parent's "stay" (outcome-filtered own choices from a stay-dominant parent).
   - loop-rethink's gather-lr1 learned "dig less" (constant baseline).
   - Native 3-D had no harm-reducing lever (p = .37).
   - Gather own-consequence had too little support (60 < 100 rows), because Survival pre-empts Gather.
4. **Control:**
   - H (live-like hybrid) is at about 63 % authority, because programmed exploration and hand Wander take about 30 %.
   - M (own argmax, no exploration) reaches 78.8 %, but dies at night.
   - The pit/border loop is a hand-rule artefact (border = hard fixes it in sandbox).

## New audit facts (this session, from control-v2 fresh ticks; SKILL-LEDGER.md)
- **Survival is about 80 % of the body.** About 30 % is "stay", about 25 % is "look for food", and about 17 % is dig and step-up.
- **At night:**
  - Survival says "stay" (mostly in the open) on 70–85 % of answers.
  - The body was **enclosed on 5 of about 7,400 night ticks** across 14 episodes and both controllers.
  - "dig below" is chosen, but each one is a single atomic step and is undone by "step up" a few ticks later.
  - The multi-step dig → dig → seal is never completed.
- **The prompt already states the truth** ("Open sky above, 0 of 4 sides closed", "It is night"). So the gap is **decision and execution**, not perception.

## What this implies for the increment
- The highest-leverage, whole-creature, user-listed gap is **#4 shelter at night**, with #1, #6, #9 and #10 as its inputs.
- It has a physical lever with a plausible large effect: an enclosed body cannot be reached by zombies.
- It has a real outcome: night harm and death.
- It is native to the creature's own interface. No arena and no named artificial hazard.
- **Two separable questions:**
  1. **Engineering (frozen weights).** The body cannot execute a shelter as one decision, because the model must pick three correct atomic steps in a row while its own other answers (step up, stay) undo them. A *model-chosen* multi-step option ("dig in for the night"), whose motor steps are transparent body scaffolding counted as held ticks and not as model choices, makes the model's shelter decision executable. M removes programmed exploration so the model's own choices hold > 70 %.
  2. **Learning (conditional).** If, with the option available, Survival a0 still prefers "stay in the open" at dusk, and own experience shows dig-in nights cost less harm, then ONE dream on Survival's own outcomes can teach it to choose shelter. If a0 already chooses dig-in at dusk, the learning question is NOT NEEDED (no headroom), as with lava. That is reported, not forced.

## What is NOT attempted now
- Food production (#2).
- Crafting tools (#3).
- Combat (#5).
- Model navigation (#7).
- Movement learning (#8).
- Gather/Make weight learning.
- S1 integration.
- Multi-day self-sufficiency.

These are later work. The one-night horizon is a **practical subtask**, not self-sufficiency.
