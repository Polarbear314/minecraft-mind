# Design: first-night whole-creature survival (2026-12-01)

## Goal
From a natural, disclosed start in a **fresh generated world**, the whole creature acts with all three roles available. The start is:
- a new player at the world spawn;
- an empty inventory;
- full health and food;
- late afternoon.

The roles are:
- Survival (Qwen3-1.7B + `survivala`);
- Gather (`gathera` v5+a0);
- Make (`makea` a0).

The creature should **get through the night alive by building and using a shelter**. Shelter means:
- digging into the ground, which also yields the dirt block (resource);
- sealing the opening (building);
- staying enclosed while hostiles spawn (threat avoidance and environmental awareness);
- keeping health (resource management).

This is a **practical one-night subtask, not self-sufficiency**. Food production, tools, combat and navigation are not targeted (SKILL-LEDGER.md).

## Why this target (evidence)
- In 14 prior whole-creature episodes, the body was enclosed on 5 of about 7,400 night ticks.
- Survival's night answer was "stay where I am" in the open on 70–85 % of answers.
- Deaths were 0–11 per 30 min, all at night.
- The prompt already states the truth (night, open sky, 0 of 4 sides closed). The gap is decision and execution: an atomic "dig below" is undone by "step up" and never completed.

## Arms
All arms share the same agent tree (`claude/whole-survival` @ 92fca95), the same worlds, starts, service, Gather and Make weights, and the same nature.

| Arm | What differs | Survival weights | Role |
|---|---|---|---|
| **H** | Live config as is: hybrid arbitration, EXPLORE 0.2 (live value), hand Wander fallback; `MINDBOT_BORDER=hard` (a known hand-bug fix, as in control-v2 H) | a0 | Baseline |
| **C** | `MINDBOT_CONTROL=model` (own argmax, no programmed exploration, no SURE gate) + `SHELTER_OPTION=digin` | a0 (frozen) | Engineering candidate |
| **P** | C + `SURVIVAL_SAMPLE=on` (Survival's acting pick is drawn once per answer from its own averaged probabilities; logged `model_sample`) | a0 | Collection body only |
| **D** | C body, Survival served as the ONE dream candidate `survival-wss-d1.pt` | d1 | Learning candidate; exists only if the gate passes |

## The engineering change: body scaffolding, disclosed
`SHELTER_OPTION=digin` adds ONE option to Survival's evening menu, and only when the body is open and can dig below. Its text: "dig in for the night: dig down two blocks where I stand and seal a block over my head".
- **The model decides whether and when.** Its choosing tick is a model tick.
- **The steps are scripted.** The layer stack then executes the physical steps: dig below to depth 2, place a carried block above, then any open side.
- **Held ticks are not model choices.** Every held tick is logged `prov.cat = held_option` and counted in the denominator, never as a model choice.
- **When the hold ends:**
  - the body is enclosed;
  - any Survive reflex fires (creeper, hostile on top, fear flee, border, hazard, starving eat);
  - it is day;
  - nothing more can be done (`no_blocks`, `cannot_seal`);
  - the body has moved up;
  - 30 s or 24 steps have passed.
- **It is not a survival policy.** No rule chooses to shelter. The model's existing per-tick choices (stay closed in, step up in the morning, and so on) resume after release. Atomic dig, place and step-up stay on the menu.

## Learning (conditional, ONE dream, Survival only)
- **Collection.** On the P body (frozen a0 + own-distribution sampling), 18 fresh worlds: 12 train and 6 dev.
- **Pre-fit gate (PROTOCOL §5).** It must show all of:
  - **NEED:** a0 does not already choose dig-in in exposed evening states;
  - **SIGNAL:** dig-in choices are followed by less 120-s harm than other choices, episode-clustered;
  - **SUPPORT;**
  - **dev sign agreement.**
- **If the gate passes,** ONE LoRA fit on Survival:
  - The fit is KL to own-outcome-reweighted soft targets on exposed-evening rows, `t(a) ∝ p0(a)·exp(−Q̂(a)/β)`, where Q̂ is the per-act mean 120-s harm measured in the creature's own train episodes.
  - It is anchored to a0's own distribution on all other Survival questions.
  - No hand label and no external teacher.
- **If the gate fails,** precise NO-GO or NOT NEEDED, and no fit.

## Evaluation (fresh seeds 1201201+, never used before)
- **Engineering:** C vs H. Authority > 70 % all ticks, night outcome, deaths, night enclosure, plus usefulness and traps reported.
- **Learning:** D vs C (same body, weights only). Night outcome, one-sided exact sign-flip p < 0.05.
- **Retention:**
  - a0 has no learned skill, so **same-lineage skill retention is NOT APPLICABLE** and is reported as such.
  - S1 is untouched (bytes = persistence only, not retention).
  - A non-target drift check (D vs a0 on held-out day and enclosed Survival questions) is reported.

## Attempted now vs later
- **Now:** shelter at night (#4) through #1, #6, #9, #10; the authority requirement; one conditional Survival dream.
- **Later:** food (#2), tools (#3), combat (#5), navigation (#7), movement (#8), Gather/Make weight learning, S1 integration, multi-day self-sufficiency.
