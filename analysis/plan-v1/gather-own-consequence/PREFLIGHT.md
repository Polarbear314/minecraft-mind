# Gather own-consequence: Stage A preflight (2026-11-30 04:25–05:30Z)

**Brief:** `C:/Users/hrisch/Documents/mindbot-gather-own-consequence-execution-20261129.md`. Sandbox only. No live change.

## A1. Source-to-server inspection (mindbot-phase2 f7088db)
**Menu** (`modelLayers.menuFor('gather')`):
- `pickup` (nearest item ≤ range);
- `dig log` (nearest log, targeted dig);
- `dig <side>` (the first diggable side block, body-relative);
- `nothing`.

The side block's material is NOT named in the menu text.

**Asked.** Every tick (EVERY 1). PASSES = 2 shuffled orders, averaged. Live `GATHER_RULE=off`.

**Acts when:**
- argmax p ≥ SURE 0.35, or explored (EXPLORE 0.2 takes ranked[1]);
- the pick is still on the current menu (otherwise `gone`).

**Arbitration** (`layers.js` ORDER_THREE): survive > survival > make > gather > wander.
- Gather acts only when the higher layers are quiet.
- If Gather has no fresh answer, the hand-written Gather proposal stays and can act. These ticks are provenance `hand`.

**Body** (`actions.js`):
- Targeted `dig` is fire-and-forget. It returns "breaking the X" (ok) at the START of a dig, and even "breaking the air".
- `dig <at>` (digAt) refuses air/liquid/undiggable, else starts the dig.
- `pickup` sets a pathfinder goal and returns NO result.

**Before this work there was no record of:**
- whether a block actually broke on the server;
- what dropped;
- who collected it.

The only signal was the 10-s inventory proxy (feasibility check: 9.6 % of targeted acts gained their target).

## A2. Instrumentation (sandbox only; branch `claude/gather-oc`; `GATHER_OUTCOME=on`, otherwise absent)
**What it is.** `brain/gatherOutcome.js` observes only; it never proposes, vetoes or alters an act. It is wired after `execute` in loop.js. Records go to `gather-attempts-*.jsonl`.

**Each record holds:**
- a unique attempt id; the episode id from the harness;
- provenance (model / explored / hand);
- the answer's question ts;
- the target cell or entity;
- per-tick results; pre-emption (by which layer);
- server-confirmed break;
- the server-spawned item entity at the target, with its identity read from the entity (no guessed block→drop mapping);
- who collected it, and which layer held the body at collection;
- other pickups; the inventory delta.

The window is 20 s per attempt.

**Server confirmation:**
- A client-side "air" counts only after the server confirms it (sandbox RCON `execute if block … air` 1.5 s later), or when a server-spawned drop appears there.
- Ambiguous drops (two own breaks near one drop) are attributed to neither.

**RED → GREEN:**
- Fixtures were written before the module (RED: module missing, `tests/RED-before.txt`).
- 16 fixtures now GREEN: success, no-drop, unbreakable, unreachable, preemption, another actor's pickup, competing pickup, overlap, server/client mismatch, pickup act, provenance, continuation, and the server-validation regressions.
- Existing brain tests: 21/21 on the branch.

**Real-server validation** (`tests/validate.js`). A raw MindBot body driven by the creature's own executor runs 11 arranged cases on a pad, compared with RCON ground truth (block state, item entities, inventory):

| Run | Result | Fixes found |
|---|---|---|
| Run 1 | 5/11 agreed | (i) a body-relative dig's cell was read too late; (ii) a failed first tick stuck as the attempt's status |
| Run 2 | 10/11 agreed | (iii) mineflayer PREDICTS breaks client-side: when the server refused (adventure mode) the client kept air with no revert packet |
| Run 3 | **11/11 agree** with server ground truth | the server-side check was added |

The executor's own text was false in several cases: "breaking the air" on a successful log break, and "breaking the stone" with no drop.

## A3. Real model opportunity (diag: 12 seeded episodes × 120 s, live-equivalent creature, `results/diag-funnel.json`; diagnostic only, never rows)
**All 938 ticks, classified by who chose the executed act:**

| Category | Share |
|---|---|
| model_argmax (own top choice) | 27.8 % |
| explored (forced second choice) | 11.1 % |
| hand_other (mostly Wander explore) | 60.7 % |
| hand_reflex | 0.4 % |

**Gather funnel:**
- 810 questions (all with ≥ 2 options) → 894 ticks with a standing answer.
- 317 non-"nothing" picks; 232 picks `gone` by the time they could act.
- 104 confident own picks, of which 40 were pre-empted by Survival.
- 83 Gather arbitration wins, 20 of them explored.
- 88 tracked attempts:

| Provenance | Attempts |
|---|---|
| model | 47 |
| explored | 17 |
| hand | 24 |

**Model-own outcomes:**
- 16 acquired (in 9 of 12 episodes);
- 24 pre-empted;
- 3 drop_not_collected; 2 broken_no_drop; 2 client_only_break.

**Act kind (model + explored, resolved):**
- pickup 13/13 acquired;
- dig side 8/15;
- dig log 0 resolved (pre-empted or server-refused).

**Collection layer.** 18 of 21 owned acquisitions were collected while Gather held the body. So the strict ownership label keeps most successes.

**GATE-A** (declared before the full diag, `GATE-A.md`): G1–G5 **PASS**:

| Check | Result |
|---|---|
| Model-own attempts | 117 per h |
| Explored attempts | 42 per h |
| Acquisition share | 0.75 |
| Act-kind gap | 0.47 |
| Episodes with an acquisition | 9 of 12 |

**Not passed and not fixable here:** genuine model authority in this live-equivalent stack is 27.8 % of all ticks (> 70 % required for full-agent acceptance). This is reported as such. No arbiter intervention is made (B1).

## A4. Parent and interface record
**Parent:** gathera v5+a0 = gather-v5.pt (sha e04be66a…, closed-form 2-layer patch, 11-19) + gather-a0-empty.pt (77265102…, B = 0). Bytes are identical to live. The sandbox service on :3016 reports `gathera: v5+a0`.

**Training history** (progress log):
- v5 was fit on the old closed-form route (days ≤ 76).
- Its later adapter descendants a4 and a5 failed the water gate and were never served.

**Interface:**
- observation schema v2;
- the unchanged Gather menu;
- the unchanged arbiter;
- the instrumentation, which observes only (an engineering epoch for logging, not a policy change).

**Reproduction check** (`tests/repro_check.py`):
- The training code reproduces the service's letter probabilities exactly for a given menu order.
- A served answer averages 2 random, unlogged orders. Letter-position bias moves logged probabilities a lot, so the fit's parent reference is the parent's own 6-order distribution.
