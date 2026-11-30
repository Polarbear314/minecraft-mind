# Learning-loop rethink: end-to-end retrospective (2026-11-30, stage 1)

**Scope:** read-only CPU work.

**Sources:**
- the eight reports named in the brief;
- the code on `claude/gather-oc` @ 70bfe84, which is the live f7088db plus the observe-only tracker: `brain/layers.js`, `brain/modelLayers.js`, `brain/gatherOutcome.js`, `perception/affordances.js`;
- the Gather own-consequence pipeline (`analysis/plan-v1/gather-own-consequence/*`);
- the **consumed** collection data `sandbox/goc/collect/*`: 72 episodes, 5,738 ticks, already used once by the B3 gate;
- the eat-feasibility trial attempts `sandbox/eatf/stage1|2`.

All of this data is consumed. Here it is used only diagnostically, to choose a design. None of it becomes rows, gate evidence or test evidence below.

Scripts: `retro1.js` and `retro2.js` (session scratchpad), reproduced in §5.

## 1. The loop as it is actually implemented (VERIFIED from source)

| Link | What the code does |
|---|---|
| Observation | `narrator.situationWords` (health, food, drives, enclosure, inventory, border) + items in reach + liquid facts (obs v2) + 3 retrieved memories. |
| Gather menu | ≤ 4 options: `pickup` (the first item ≤ 8 blocks), `dig log` (the nearest log, **named**), ONE `dig <side>` = the first diggable non-up/down direction, **block not named** ("break the block right to carry it"), `nothing`. |
| Survival menu | Shelter acts (dig below, step up, place, bed, stay) + eat (carried food) + pickup food + harvest + hunt + **"look for food" (always offered)**. |
| Answer | 2 shuffled-order passes → averaged letter probabilities. Asynchronous: the body acts on the latest standing answer (≤ 15 s old), re-read against the current menu ("gone" if the option vanished). |
| Exploration | EXPLORE 0.2 per answer: the second choice is executed and logged `explored`. |
| Arbitration | **Every tick (~1.5 s), fixed order** `survive (hand reflex) > survival > make > gather > wander (hand)`. A role wins if its pick is not "nothing", p ≥ 0.35 and still on the menu. |
| Execution | One body act per tick. A multi-tick act (dig, pickup walk) continues only if the same layer wins again with the same act; otherwise it is abandoned. |
| Outcome | `gatherOutcome.js`: server-confirmed break → drop entity → collected by the body; ambiguity and ownership recorded. Validated 11/11 (GATE-A). |
| Rows → fit | `rows.js` (one row per model-executed attempt, r ∈ {0,1}) → `train_goc.py` (REINFORCE-like r − b with unlikelihood, KL-to-parent + replay, LoRA r16 on Gather v5+a0). Smoke-tested, **never run** (B3 STOP). |

## 2. Weakest links, quantified (VERIFIED on consumed data)

| # | Defect | Evidence |
|---|---|---|
| W1 | **Decision unit ≠ outcome unit.** A started Gather act is re-arbitrated on the very next tick. | 137 of 269 tracked attempts were pre-empted; median 1,509 ms after start (p25 1,502 ms). For model attempts, 74 of 99 pre-emptions were by Survival and 21 by Wander. |
| W2 | **The top-priority role holds the body with an unproductive act.** Survival a0's "look for food" at **full food** won **2,549 / 5,738 ticks (44 %)**. | Survival: 3,537 wins, 2,582 of them seekFood, 99 % at food 20. These count as "genuine model choice" in the 58.4 % although they gain nothing. (The arranged saturation top-up keeps food at 20; disclosed earlier.) |
| W3 | **The observation hides the fact that decides the dig outcome.** The side-dig option never names the block. | Resolved bare-hand digs by broken block (goc + eatf): stone/andesite/granite/cobblestone/deepslate **0 / 32 acquired**; dirt/grass/gravel ≈ 72 / 112. A bare hand gets no drop from stone (game rule), and the model cannot see that the block is stone. |
| W4 | **Sparse choices.** Usually 2 options (one dig, nothing). | Only 5 of 24 dev episodes contained two act kinds; that is why gate (c) had no power (p = 1.0). |
| W5 | **Credit for Survival's own decisions is not attributable.** | The native-3D 6-s harm signal: the scored act fills 16 % of its window. The probe showed real effects exist (attack +10.6 health), but only harmful ones. |
| W6 | **Hand Wander** fills every tick where all roles are quiet. | 1,859 ticks (32 %) in collection; 56 % in the 12-episode diagnostic. |
| W7 | **Pit/border loop** (returnInside with no target). | 100 % of the eatf pit episodes; live was observed motionless on it. |

**What resolved model Gather attempts achieve when not pre-empted:**
- pickups 43 / 43 acquired;
- digs 19 / 61 (stone accounts for much of the failure).

So the signal is strong where the option is owned and identified. It is lost to pre-emption (W1) and hidden by the observation (W3).

## 3. Failed gates: impossible, miscalibrated or underpowered? (no relabelling)

**Gather B3**
- (a) failed on support: 60 < 100 rows, because of W1.
- (c) was underpowered by construction: within-episode, with W4.
- The pickup-vs-dig contrast itself was sharp.
- Verdict stays INVALID / STOPPED.

**Native-3D B3(c):** p = .37. Plausibly dilution (W5), plus a body whose moves were 28.6 % blocked. Verdict stays STOPPED.

**Action-consequence probe:** "detected, not actionable". The 19 % invalid trials and the degenerate omnibus test stay disclosed.

**Eat-feasibility F1 / F2:** FAIL as registered. The post-hoc non-pit numbers stay post-hoc.

**Consumed sets** (never reused as fresh evidence):
- goc collect t6101 / v6201;
- the goc fresh seed 6301 starts were never played, but were listed in a frozen plan (not reused anyway);
- eatf stage 1/2;
- n3d train/dev;
- acp main;
- la-int dev.

**Still untouched:** the v1.20 reserved Gather confirmation half (2,004 cases, never scored) and the S1 frozen bytes.

## 4. What is VERIFIED vs HYPOTHESIS

**VERIFIED:**
- the counts above;
- the code path;
- the tracker validity (GATE-A);
- train_goc.py reproduces the served letter probabilities for a given order (repro_check).

**HYPOTHESES (to be tested, not assumed):**
- H1: letting a started model Gather option keep the body until it resolves (from 1.5 s to the act's own end) roughly doubles resolved own rows per gameplay-hour;
- H2: naming the block makes the dig outcome predictable from what the model sees;
- H3: a fit on such rows changes which options the model executes, toward ones that yield (less bare-hand stone);
- H4: that raises owned acquisitions per episode in fresh starts.

**Neither H1 nor H2 is a learning result.**

## 5. Reproduction
```
node retro1.js  # status/prov/kind/pre-emptor tallies + tick winners (sandbox/goc/collect)
node retro2.js  # resolved dig outcomes by broken block (goc collect + eatf stage1/2)
```
Both are copied in this folder as `retro1.js` and `retro2.js`.
