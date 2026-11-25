> **SUPERSEDED (2026-11-25 ~04:45 UTC).** The user removed the time constraint for a new angle. The Sunday deadline no longer applies, and no other cutoff replaces it. The current plan is `docs/plan-v1.md` (proposed, awaiting the user's review); evidence is in `docs/retrospective-2026-11-25.md`. Until the user approves plan v1, the live settings stay as they are, and only N1 (already running) continues. This file is kept as history.

# MindBot mission plan to the deadline (decided 2026-11-24 23:47 UTC; this is THE current plan)

**Deadline:** the end of Sunday, November 29, 2026, America/New_York. That is 12:00 a.m. Monday, November 30 ET = **2026-11-30 05:00 UTC**. The user set it on 2026-11-24 and gave the trajectory decision to Claude. It supersedes the earlier "no time cutoff". It also supersedes as plans: the consolidation sequence C0-C4 (22:44 UTC 11-24), the specialist/selector route, and sleep-lite. Those records stay as history.

## The mission (user's words, 11-24)
MindBot is a Minecraft creature run by three open models stacked by job: Survival, Exploration and Creation. By day those models make its decisions, and every moment and its outcome is logged. Each night, while it "dreams", it turns those experiences into lessons and writes them into its own weights. So it gets better from nothing but its own life, with no hand-written rules.

## Where it actually is (measured 11-24, all 41,123 live decisions)
- Learned models decided **1.8 %**, all Gather.
- Everything else was hand-written or teacher-written:
  - hand-written shelter 50.5 %;
  - Make plans written by Claude Opus in its "dreams" 26.1 % (DREAM_MODEL=opus: an outside teacher, not its own life);
  - hand-written forage 11.0 %, survive 7.6 %, wander/gather 3.1 %.
- Survival and Creation models: shadow only.
- The nightly weight write runs live for Survival (closed-form patches, gated) and has run for Gather. **No version has yet been shown to beat the previous one and keep the gain.**

## What "done" means by the deadline (three milestones, stated so they cannot be quietly redefined)
- **M1, models decide (engineering).**
  - Survival (stands in for Shelter + Forage), Exploration (Gather) and Creation (Make) run in `on` mode live.
  - Claude-written plans stop: no new Opus dreams, and Make chooses among its own craft/build acts.
  - **Target: ≥ 80 % of live decisions by the three models**, measured daily from the ticks.
  - The remainder is a *declared* body floor (the emergency flee/escape reflex and the world-border return), reported with its share. Motor primitives and the menu of possible acts are the body, not decisions.
- **M2, the nightly dream writes its own weights (engineering + gates).**
  - Every night from 11-25, each acting layer's weights are written from that day's own outcome labels, with the existing gates (held-out days, retention, water/safety checks).
  - A write that fails its gate is not used, and that is reported.
  - Survival and Gather writers exist. A Make writer does not; if it is not working by Friday 11-27, Make is reported as "deciding, not yet learning".
- **M3, it gets better from its own life (research; pre-declared, NOT promised).**
  - Sunday 11-29: a paired sandbox test on the same seeds. The first acting version (weights after the 11-25 night) against the last (after the 11-28 night), N = 12 episodes each.
  - Primary measure: deaths + traps per in-game day. Secondary: items gathered per day, time alive.
  - Pass rule: last beats first with a 95 % CI excluding 0 on the primary, and no secondary worse by more than its CI.
  - Reported plainly whichever way it falls.

**What can and cannot be promised:**
- M1 and M2 are within reach if nothing breaks badly.
- M3 cannot be promised. Four nights is few. Survival's labels are not yet shown to predict outcomes (V2-confirm pending). Earlier sandbox trials of Survival acting (v3, v4) lost to the hand-written rules. Early days will likely have more deaths.
- If M3 fails, the honest result is: "the loop the mission describes runs end to end on open models; improvement within five days was not shown".

## Schedule (UTC)
- **11-24/25 night (now):**
  - Write this plan.
  - Build the daily scoreboard script: authority share, deaths, traps, items, write outcomes.
  - Check the all-on configuration in `simulate.js` (worktree only, no live change).
- **11-25:** on the user's approval of the live switch:
  - flip SURVIVAL_MODE=on and MAKE_MODE=on (GATHER_MODE is already on);
  - stop Opus plan dreams;
  - watch the first hours (stall watcher + scoreboard), fixing only crashes or stalls.
- **11-25 to 11-28 nights:** four counted dreams; scoreboard each morning.
- **11-26 to 11-27:** Make outcome writer (adapter learner, labels from craft/build success), sandbox-checked before use.
- **11-29:** M3 paired sandbox test, then the final report before 05:00 UTC 11-30.

## Paused until after the deadline
- The specialist selectors (X1-X3) and Gather distillation.
- The consolidation sequence C0-C4.
- Sleep-lite.
- New offline experiments that do not serve M1-M3.
- V2-confirm keeps running automatically (it tests Survival's labels, which M2 depends on).

## Kept
- Never push. Preserve raw data, worlds and checkpoints. One GPU owner. Untouched tests stay untouched. No unvalidated weights live without their gate.
- Rescues only to keep data flowing, logged; a trap stays in the data as a bad outcome (it is now Survival's lesson).
- Report negatives plainly.

## Current status and next step per layer (updated 2026-11-25 ~02:50 UTC; the user: "improve the system as a whole little by little", not perfect one part)
**Live since 11-25 00:39-02:01Z:**
- All three model layers act. Claude plans are off. OWN_LIFE is on (no Claude dreams, teacher or narration; recall only own Experiences/Gists).
- Make's menu is the game's recipe book. Survival is offered only reachable prey. Writes every 36 in-game days.
- Models made about 56 % of decisions (floor about 24 %, hand wander about 15 %).
- Deaths: 3.4 per in-game day (mostly night).

| Layer | Next bounded step | Gate / stop |
|---|---|---|
| **Survival** | **N1: S-a1 night test** in the sandbox. See the design below. | One run, fixed budget. Live L1 (S-a1 acting) still needs the user's explicit OK, whatever N1 shows. |
| **Exploration / Gather** | (a) Measure why it decides only 3 %: how often it says "nothing" versus how often others pre-empt it. (b) A gated own-outcome Gather write with the water check as a gate, so the 11-23 water-edge failure cannot be promoted. | Gather's write is turned on only after its water gate is in code and simulator-tested. |
| **Creation / Make** | (a) Its job text still promises "plans I wrote for myself in dreams", which no longer exist; fix it to describe its recipe-book menu. (b) Turn on its nightly write once it has ≥ 30 own tries since 01:55:28Z. (c) Check that the 4B write fits the GPU before the first real one. | The write runs only with ≥ 30 tries; same gates as Survival's. |

### N1: S-a1 night test (pre-declared; no helper, no hand night rule)
- **Arms** (sandbox only, Survival acting day and night; Gather and Make in shadow in every arm):
  - U = unedited Qwen3-1.7B;
  - L = S-a1 adapter on the same base;
  - C = the live 3B v29.
- **Worlds:** 3 sandbox worlds from new seeds that no run has seen. Each is generated once, snapshotted and restored for every episode.
- **Episode:** starts at dusk (time 11500), 12 min (through dawn).
- **Same for every arm:** the same vault copy, restored every episode; OWN_LIFE on; the same agent code as live.
- **Design:** 3 worlds × 3 arms × 2 = 18 episodes, arm order balanced within each world.
- **Attribution logged per arm:** model, floor and hand-wander shares. The emergency floor and the wander fallback are identical in all arms.
- **Primary:** deaths per episode (one night).
- **Secondary:** health lost, food at dawn, alive at dawn.
- **Pass:** L − U < 0 with a 95 % CI excluding 0 across episodes, and L not worse than C by more than the CI.
- **Budget:** about 5 h of sandbox play beside the live creature (shared model service; the writer lock is held for the run).
- **Stop / reassess:**
  - The run is done once.
  - If L fails, at most one more adapter (outcome-comparison labels only, on the same helper-era rows) is tried in the same design, and only if there is time before Saturday.
  - Otherwise Survival work stops until the M3 test.
  - No live promotion from N1 without the user's OK.
