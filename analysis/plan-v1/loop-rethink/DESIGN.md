# Learning-loop rethink: ONE design (2026-11-30)

## Amendment A1: "owned, identified options"
| | Old | New (sandbox flags, default OFF) |
|---|---|---|
| Decision unit | One tick (~1.5 s): every tick re-arbitrates, so a started Gather act is abandoned when Survival's untrained "look for food" speaks next tick | **An option.** A Gather act the MODEL started (own argmax, or the logged EXPLORE second choice) keeps the body until it resolves (`OPTION_HOLD=gather`). |
| Identification | The side-dig option says "break the block right" | The option names the block: "break the grass block right to carry it" (`DIG_NAMES=on`). Up to **2** side digs with different block names are offered (a real choice between executable options). |

**When an option ends.** It ends at the first of:
- its key is no longer on Gather's CURRENT menu (block broken, item collected or gone);
- the body reports `ok:false`;
- 15 s have passed (raised from 10 s after sanity probe 2: bare-hand stone took > 10 s);
- Gather is no longer safe (the existing hand gate: evening or a hostile ≤ 10).

The unchanged Survive reflex floor (border, flee, hazard, starving eat) **always** pre-empts.

**Evidence** (RETROSPECTIVE §2):
- W1: pre-emption, median 1.5 s; 99 of 214 model/explored attempts lost before an outcome.
- W3: block identity decides the outcome (stone 0/32 vs dirt/grass/gravel ≈ 64 %), but the model is never told it.
- W4: sparse menus.

**Scope:** sandbox only, Gather role only. Survival a0 and Make a0 are unchanged and still answer and act. Arbitration order, SURE gate, EXPLORE 0.2, emergencies and Wander are all unchanged.

**Development fixes from the sanity probes** (development data only; none of it becomes evidence):
1. **Probe 1, 16:18Z:** the hold released whenever the dig was no longer *offered*. Fix: release only when it is no longer *executable*.
2. **Probe 2, 16:29Z:** digging turns the head, so a body-relative direction pointed at another cell on the next tick. Fix: hold the ABSOLUTE cell the model chose. The motor (`digAt`) and the tracker use that cell. The hold limit rose to 15 s.

3. **Probe 3, 16:41Z:** the tracker resolved the FIRST tick's cell after the dig had turned the head. Fix: a model dig act carries its decision-time cell from tick 1.

Each fix was a fixture written RED first, then GREEN, with flags off still equal to 70bfe84 on 400/400.

**Rollback:** both flags unset gives the 70bfe84 behaviour exactly; this is checked by a fixture.

### What this is, and is not
- **It is** a body / interface change: the motor completes the act the model chose, and the observation states a fact.
- **It is not** a policy rule. It never chooses for the model, never removes an option the body can perform, and never prefers a block. A stone dig is still offered whenever it is executable.
- **Disclosed:** while an option is held, Survival's model cannot pre-empt it. That is a change in arbitration timing, not a choice of action.

## Learning target
**Task:** the creature's Gather role chooses what to collect by day, from real terrain, so that its own server-confirmed acquisitions rise.

**Why the choice can change the consequence** (verified before any new learning run, on consumed data):
- pickups resolve 43/43;
- bare-hand stone digs 0/32;
- soft digs ≈ 64 %.

A stone dig also costs about 7.5 s of body time when held. A policy that executes soft digs and pickups and declines stone ("nothing" lets Survival move the body on) should acquire more per episode. This is a real game rule, learned from the creature's own outcomes, not told to it.

**Not claimed:** that the hold or the names are learning, or that a Gather gain solves whole-creature control.

## Experience → rows → update (retained mechanism, reasons)
**Rows.** `rows.js` is unchanged: one row per tracked attempt the model executed (own argmax or explored second choice, with behaviour probability 0.8 / 0.2), r ∈ {0, 1} from the tracker. Adverse outcomes are kept.
- **"nothing" has no own row** (no own consequence).
- **Held ticks belong to the attempt** that started them; there is still exactly one row per attempt.

**Update.** `train_goc.py` is reused byte-for-byte except the output name (frozen settings: 150 steps, 4 + 4, lr 2e-4, λ 1, seed 0, LoRA r16 / α32 on the gather-a0-empty parent over the v5 stack, KL-to-parent + 200 replay states).

**Why LoRA:** it is the existing mechanism, preserves the parent, and has a verified prompt and read-out. Nothing in the evidence shows LoRA was the bottleneck: every failed line stopped upstream of the fit. This does **not** claim LoRA is adequate.

**Disclosed:** a human-designed reward (own acquisition); no critic, no teacher, no correct-action labels.

## Three roles and control accounting
**The roles:**
- **Survival a0** (top model role, untrained): keeps acting and moving the body;
- **Make a0:** crafts when it can;
- **Gather:** the learning role.

Each role's answers, wins and executions are reported per arm.

**All-tick provenance.** `funnel.js` classes plus `held` (ticks executing an option the model chose earlier). Held ticks count as model-chosen but are reported separately. The > 70 % criterion is measured honestly and is **expected to fail**: W2 and W6 are untouched by A1.

**Usefulness:**
- owned acquisitions;
- all server-confirmed acquisitions;
- idle share.

## Evaluation questions (kept separate)
1. **Q-learn:** candidate vs unchanged parent (both on the A1 body), fresh untouched starts → owned acquisitions per episode. This is the learning claim.
2. **Q-body:** does A1 raise resolved rows per hour and model-owned execution? Descriptive only: compared with the consumed goc collection, which had different seeds and is not matched. No verdict.
3. **Retention / hazards:**
   - the reserved v1.20 Gather confirmation half (2,004 never-scored cases; restraint + gathering);
   - the 189 schema-v1 water questions (regression evidence);
   - water/lava ticks and health in gameplay.

   S1 / Survival / Make bytes are unchanged (a hash check, **not** a behavioural retention test).

**Not tested here:** night, hostiles, fresh worlds other than the sandbox snapshot, the live body, Survival/Make learning.

## Data families (new seeds, never used before)
| Family | Starts | Role |
|---|---|---|
| dev sanity | seed 7001, 4 episodes | plumbing only, never rows |
| train | seed 7101, west half | rows |
| dev | seed 7201, west half | the signal gate only |
| fresh test | seed 7301, east half | the paired P/C comparison only |
