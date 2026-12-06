# PR: can d2's wood gain and p0's zombie survival coexist in one weight-controlled creature? (bounded sandbox follow-on)

**Authorization.** User brief `C:/Users/hrisch/Documents/mindbot-post-retention-continuation-20261205.md`.
- Sandbox only.
- GPU: at most 120 minutes per fit and 360 in total for THIS study. Fit-time GPU is counted, including smoke fits.
- Not allowed: live change, pointer change, promotion, push, Codex.
- Owner: the same Claude Code session that owned DR (transcript 995eddf9-…).
- Started only after DR logged `DR COMPLETE` (12-06 09:49:27Z) and its resources were verified released (09:50Z; see `QUEUE.md`).
- DR's protocol, verdicts, p0 fallback, files and checkpoints are untouched. PR reads them only.

**Own resources:**
- Home `sandbox/pr-arr`: MC 25760, RCON 25770, service 3082, lock `pr-arr.lock`.
- `logs/layers/write/write.lock`, held only while a fit runs (by "post-retention").
- Worktree `.claude/worktrees/dream-retention`, branch `claude/dream-retention`, folder `analysis/plan-v1/post-retention`.

## 1. Diagnosis (before any PR outcome; `DIAG-prelim.md`, `diag/`)

This uses only already-reported DR/GD evidence. No PR outcome is used.

**Wood.**
- The wood gain coincides with d2's **Gather** weights. With wood in view, Gather's argmax is dig log 87 % (d2) vs about 1 % (p0, d1).
- Survival hands the turn over at the same rate in all three: p(nothing) .077 / .079 / .078.
- In GD's fit reports, the dig-log preference was carried by **dream Gather rows**, where digging was measured to yield a log:
  - d1 fit: 597 of 1,800 draws were dream-Gather; Gather dev dig-log mass .016 → .139.
  - d2 fit: 726 draws; .141 → .593.
  - The real-row targets slightly *lowered* the dig-log mass (.013 / .131).
  - The replay fit r1 moved it only .016 → .041.
  - One dream cycle from p0 (DR d3: .165) did not reach argmax, and evalB found every arm at the wood floor.
- These are associations along the training trace, not an established cause.

**Zombie.**
- Under threat (a hostile within 6 blocks), Survival executed 100 % of ticks for every creature. Gather never acted under threat.
- d2's loss against p0 (−5.1 s) is in the contact phase (21.2 vs 27.4 s from first threat to death).
- Per tick there is no separation in yielding, walking, walk direction relative to the zombie, blocked moves or step length.
- In evalB the replay update r3 (both adapters, from p0) also lost 6.2 s; the dream update d3 and d1 retained.
- Survival updates trained only on tree fields sometimes cost zombie seconds. The mechanism is unidentified.

**Hypothesis to test.** Because threat ticks belong entirely to Survival and the wood change lives in Gather, a creature with p0's
Survival weights and d2's Gather weights may keep both.
- This is a measured ablation (checkpoint composition), not a router. Each role is still answered by its own learned adapter through the
  unchanged arbitration.
- There is no hand-written selector and no scripted skill.

## 2. Body and engineering (identical in every arm)

- `pr_arr.js` is DR's runner derived by `make_pr.js` with asserted substitutions (home, ports, lineage file only).
- Agent tree `62b2d427…`, the same as DR (checked): DR's threat repair (`MINDBOT_ASK_FRESH_THREAT`), mobs summoned after join, the same ARM_ENV.
- Scenarios: DR's `scen_dr.js` (T mesas with trees, V unseen ridges, Z 2-zombie field).
- Snapshots during collection only; dreams rebuilt from snapshots. All of this is DR's method.
- Make stays a0 in every arm, as in DR. Its contribution (planks) is reported.

## 3. Creatures (lineage-pr.json; every adapter sha-checked when served)

| Tag | Survival | Gather | Origin |
|---|---|---|---|
| p0 | mc3 `e2c85d3c` | empty `77265102` | DR root |
| d2 | gd-d2 `f49fcb1c` | gd-d2 `674bdbcc` | GD cycle 2 (kept intact) |
| **c0** | mc3 `e2c85d3c` | gd-d2 `674bdbcc` | **composite, no training** |
| **c1** | mc3 (frozen) | c0's Gather + ONE dream update | cycle 4, arm D |
| **cr** | mc3 (frozen) | c0's Gather + ONE replay update | cycle 4, arm R, equal compute |

## 4. Cycle 4 (a genuinely new practice cycle)

1. **col4:** c0 plays 24 NEW T episodes (`pc401–24`; train 01–18, dev 19–24), sampling its own distribution, with snapshots (as DR col3).
2. **Dream d4:** states from col4 train by GD's rule (16 wood + 8 other, at most 2 per episode), rebuilt from snapshots. H = 10 s, measured by RCON.
3. **Rows c4** (`rows_pr.js`):
   - real: GD col1 + col2, DR col3, PR col4;
   - dreams: GD d1 + d2, DR d3, PR d4;
   - critic and fidelity rule as GD.
4. **Fits** (`train_pr.py`, derived from `train_dr.py` by `make_pr.js`): **role-scoped**, so only the Gather adapter is trainable. Survival is loaded frozen and carried over by file and sha.
   - **cr** (R): 6 real Gather rows + 1 Gather anchor per step.
   - **c1** (D): 3 real Gather + 3 dream Gather + 1 Gather anchor per step.
   - Both: 300 steps, lr 1e-4, seed 304, anchors distilled to parent c0's own probabilities (preservation).
   - Integrity: Gather sha changed; Survival unchanged (file sha equal AND max TV < 1e-3 on 150 Survival dev questions); finite; gradients on every step; within 120 GPU-min. D needs at least 20 valid Gather dream rows.
   - Only a passing fit registers its tag.
5. **Arena retention** (S1's Survival-only harness) is **not re-run**. c0, c1 and cr serve Survival from the byte-identical mc3 adapter (sha `e2c85d3c…`), whose arena retention was already measured (MC, DR). The arena does not load Gather, so its outcome is fixed by weight identity. This is stated, not re-measured.

## 5. Registered evaluation `evalP` (fresh seeds; one plan, scored once)

**Design.**
- Arms P0 = p0, D2 = d2, C0 = c0, C1 = c1, CR = cr.
- Families: T 30 (`pt01–30`), V 10 (`pv01–10`), Z 12 (`pz01–12`). All five arms play every seed.
- Arm order is rotated over permutations. Argmax play, no sampling.
- 260 episodes.
- An arm whose fit did not register is removed before evalP starts (predeclared); its comparisons are reported NOT RUN.
- The evalP outcomes are never used to fit or select anything.

**Wood comparisons** (`score_pr.js`, using DR's frozen `score_dr.js` rule unchanged: logs per episode on T+V pairs, at least 34 pairs; BETTER
needs CI lower > 0, sign-flip p2 < .05 and guards on authority > .70, deaths ≤ +2, harm CI upper < 4 HP):

| Test | Comparison | Question | Rule |
|---|---|---|---|
| **W1** | C0 − P0 | is the wood gain present on p0's Survival? | superiority |
| **W2** | C0 − D2 | is the gain kept? | non-inferiority: KEPT if CI lower > −0.25 logs per episode (DR's minimum meaningful effect); LOST if CI upper < 0; else INCONCLUSIVE |
| **W3** | C1 − C0 | does the new cycle add wood? | superiority |
| **W4** | C1 − CR | dream vs equal-compute replay | superiority |
| W5 | D2 − P0 | replication of DR evalA | descriptive |
| W6 | CR − C0 | | descriptive |

Holm is applied over W1, W3, W4.

**Zombie comparisons** (DR's rule unchanged: survival seconds, validity check, at least 10 pairs, RETAINED if CI lower > −8 s, NOT RETAINED if CI
upper < 0). Each also carries the flag **significantly shorter** when CI upper < 0.

| Test | Comparison | Purpose |
|---|---|---|
| **Z1** | C0 − P0 | |
| Z2 | C0 − D2 | |
| **Z3** | C1 − C0 | |
| Z4 | CR − C0 | |
| Z5 | D2 − P0 | replication of DR's NOT RETAINED; descriptive, DR's verdict stands regardless |

**Predeclared summaries.**
- **COEXISTENCE (C0):**
  - SHOWN if W1 is BETTER, Z1 is RETAINED without the flag, and C0's all-tick authority > .70.
  - PARTIAL if only one of the wood and zombie parts holds.
  - NOT SHOWN otherwise.
- **INCREMENT (C1):**
  - ADDS if W3 is BETTER and Z3 is RETAINED without the flag.
  - NO GAIN SHOWN if W3 is not BETTER and Z3 is retained.
  - HARMFUL if W3 is WORSE or Z3 is NOT RETAINED.
  - INCONCLUSIVE otherwise.

**Power (stated before outcomes).**
- W1: DR evalA D2−P0 had mean +0.525 and SD 1.24. If C0 behaves like D2 on wood, 40 pairs give about 74 % power at α .05 (two-sided t).
- W2 non-inferiority: with a true difference of 0 and SD about 1.2, P(CI lower > −0.25) is about 25 %. **Underpowered**, disclosed.
- W3 and W4: effect size unknown; no power claim.
- Z tests (n 12, SD about 7 s): P(RETAINED | true difference 0) is about 0.95. Death counts are at a floor (every zombie episode has died in DR), so zombie results describe survival time, not escape.

**Reported beside every result (never gating):**
- all-tick authority and effective authority, aggregate and per episode (with the count ≤ .70);
- the provenance categories (fresh argmax, reused, tie, idle);
- role shares (Survival, Gather, Make);
- logs, picked, planks (Make), harm, deaths, cells moved, stillness;
- T and V separately.

## 6. Stops and limits

- STOP files: `sandbox/pr-arr/STOP` halts before the next unit; `STOP-PR` halts before the next step.
- The study stops on:
  - an agent-tree or adapter sha mismatch;
  - a service not confirming the arm;
  - a held `write.lock`;
  - more than 8 consecutive technical failures;
  - the GPU budget (no second fit if more than 240 GPU-min are used).
- Failures stay in the ledger and are never replayed.
- An integrity failure registers no tag, and that arm is removed from evalP (predeclared).

## 7. Missing controls (stated in advance)

- **No natural-world test.** The existing natural runner (`multicycle/mc_nat.js`) uses an older body without DR's threat repair or
  per-creature adapter pairs. Porting it is new engineering (about 13 min per episode); it is left as the next decision.
- **No Survival update is attempted.** The study tests coexistence by role separation, not a fix of Survival's sensitivity to updates.
- Arena retention for c0, c1 and cr is by weight identity, not re-measured.
- The zombie field is not an escape test: deaths are at a floor.
- Food, shelter and night play are not exercised in 90-s daytime arranged episodes.
- One sample per dream probe. The d1/d2/d3 dream rows were already used in earlier fits (accumulated, as in DR).

## 8. Engineering checks before freezing (never scored)

- **Pilot `pilot-T-prp01-C0` (one episode):** the service log shows c0 served as `survival-mc-mc3.pt` (sha e2c85d3c) +
  `gather-gd-d2.pt` (sha 674bdbcc). Both views confirmed the arm; the agent tree matched. Its game outcome was not scored.
- **Trainer smoke:** 10 steps, GD_SMOKE, on a copy of DR's cycle-3 rows at `pr-arr/fit/c99`; nothing registered. Results are in §8a once done.

### 8a. Trainer smoke result (engineering; 12-06 ~10:20Z)

`GD_SMOKE=1 train_pr.py 99 D c0 smokec0`, on DR cycle-3 rows copied to `pr-arr/fit/c99/rows`. Nothing was registered or served.

- **Data:** Gather real 161, Gather dev 50, Gather dream 47 rows. Draws: 30 real, 30 dream, 10 anchor.
- **Integrity PASS:**
  - Gather sha changed.
  - Survival unchanged: file sha `e2c85d3c…` equal, and the largest probability change on 150 Survival dev questions was 0.0.
  - Survival-anchor TV vs parent 0.0.
- **GPU:** 9.6 min, including model load and computing c0's anchor cache (800 questions). This is counted in the 360-minute budget.
- `anchor-cache-c0.json` (sha `24a2f9e0…`) is reused by the real fits. It holds the parent's own probabilities, keyed by question hash.
