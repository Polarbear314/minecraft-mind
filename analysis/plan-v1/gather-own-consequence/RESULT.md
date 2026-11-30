# MindBot Gather own-consequence learning: RESULT (2026-11-30)

**Verdict: STOPPED at the B3 signal gate. No candidate was trained. Nothing was learned and no weights changed.**
- The own-experience collection ran to completion: 72/72 episodes, 9/9 jobs, no job errors.
- The frozen signal gate (run once at 08:05:25Z) returned **INVALID**:
  - gate (a), row count: **failed**;
  - gate (c), act kind explains outcome on dev: **failed**;
  - gate (b), both outcomes present: passed.
- Under the frozen protocol, a failed gate means STOP before the fit. So there was no fit, no stage C fresh gameplay and no preservation scoring.
- There was no second collection, relabelling, threshold change or retry.

**Owner.** The collection ran under the old owner, session local_677521a6 ("MindBot Plan v1 (clean slate)"). From the handoff trigger at 08:04:56Z, the successor owned it: session local_a6ec8259 ("MindBot — overnight continuation 2026-11-30"). Everything ran in the sandbox only; nothing changed live.

## 1. What ran
| Stage | Status | Evidence |
|---|---|---|
| A: tracker + preflight | done earlier (GATE-A PASS, tracker 11/11 vs server ground truth) | `PREFLIGHT.md`, `GATE-A.md` |
| Protocol freeze | 05:27:30Z, before any collection | `PROTOCOL-FROZEN.json`; all 9 shas re-verified equal at 06:30Z and 08:05Z |
| B collection | **complete**: 05:27Z–08:04:49Z, 72 × 120 s episodes (train t6101-j1..j6 = 48; dev v6201-j1..j3 = 24) | `sandbox/goc/state-collect.json` finished: true; `collect.out` errors [] on every job |
| B2 rows | built 08:05:22Z with frozen rows.js (d2c8f44b…) | `results/rows/rows-meta.json` |
| B3 signal | **INVALID**, 08:05:25Z, run once with frozen signal.js (1feb6d5c…) | `results/rows/signal.json` (sha 543fb45f…) |
| B4 fit | **not run** (gate) | — |
| C fresh / C3 preservation | **not run** (gate) | `FRESH-FROZEN.json` never written; candidate never existed |

**Interrupted epoch** (disclosed). A Windows restart/shutdown attempt at 06:02:42Z killed the first job-3 attempt. That attempt is kept at `sandbox/goc/collect/t6101-j3-interrupted-at-shutdown`, and job 3 reran in full. The interrupted folder contains no attempt or question files, so it contributed no rows.

## 2. The signal gate in numbers
**Rows:**

| Split | Rows | r = 1 | Episodes with rows | sha256 |
|---|---|---|---|---|
| train | **60 (needs ≥ 100)** | 35 | 39 of 48 | 3c7ff039… |
| dev | 33 (needs ≥ 25) | 22 | 18 of 24 | 882be516… |

**By act kind (train / dev):**

| Kind | Train (r1 / n) | Dev (r1 / n) |
|---|---|---|
| pickup | 30 / 30 | 10 / 10 |
| dig side | 5 / 25 | 12 / 22 |
| dig log | 0 / 5 | 0 / 1 |

**Provenance (train / dev):**
- model's own argmax: 45 / 25;
- programmed exploration: 15 / 8.

**Gates:**
- **(a)** train 60 < 100: **FAIL**.
- **(b)** both outcomes present in train and in dev: PASS.
- **(c)** on dev, within-episode permutation (5,000 permutations, seed 1301): statistic 0.4167, **p = 1.0**: **FAIL**.
  - Only 5 dev episodes had more than one act kind (14 rows), so they were the only informative ones.
  - Descriptive train version: p = 0.555, 11 informative episodes.

**Interpretation** (descriptive, not a gate; nothing was relabelled):
- Pooled across episodes, pickups were always owned acquisitions (40/40). Digs mostly were not: side 17/47, log 0/6.
- The frozen test asks whether act kind explains the outcome WITHIN an episode. Too few episodes contain a mix of kinds for that test to have power.
- So any fit would have been learning mostly "prefer pickup", from 60 rows. The gate stopped exactly that thin-data case, as it was registered to do.

**Exclusions** (pre-registered, counted):

| Reason | Attempts |
|---|---|
| pre-empted before an outcome | 121 |
| hand-written Gather | 31 |
| acquisition collected while another layer held the body | 21 |
| no episode id | 3 |

**Why there were so few rows (observed):**
- The tracker logged 269 Gather attempts in 2.4 gameplay-h, about 112 per hour, close to the preflight's 117 per hour.
- But **122 were pre-empted** before an outcome: 90 by Survival, 28 by Wander, 22 by another Gather proposal.
- Only 93 model-executed attempts resolved under Gather ownership. The protocol's 100-train-row minimum needed about 2× this yield.

## 3. All-tick model control during collection (separate from the learning verdict; parent weights, sandbox)
`results/collect-funnel.json`, frozen funnel.js, 5,738 ticks across the 9 jobs:

| Category | Share |
|---|---|
| **Genuine model own-choice (argmax)** | **58.4 %** (strict criterion is > 70 %: **FAIL**) |
| Programmed exploration second choice | 8.1 % (never counted) |
| Hand-written (Wander, hand Gather, Shelter) | 33.1 % |
| Hand reflex (Survive floor) | 0.4 % |
| Unknown | 1 tick |

**Wins by layer:** Survival 3,537, Wander 1,859, Gather 307 (268 of them model), Survive 23, Make 11.

**Gather funnel:**
- 2,400 non-"nothing" answers;
- 672 confident own picks, of which 458 lost arbitration to Survival;
- 1,659 picks went stale ("gone") before acting;
- 268 arbitration wins.

**Comparison with the Stage A diagnostic (27.8 %).** Authority here is higher. The 12-episode diagnostic was dominated by the eat-at-full-food set-aside chain (CONTROL-27-DIAGNOSIS). The same arranged saturation top-up applied here and is disclosed.

**Usefulness.** 89 server-confirmed tracked acquisitions in 72 episodes:
- 78 from model-executed attempts (57 Gather-owned rows + 21 collected under another layer);
- 11 from hand-written Gather.

That is about 1.2 items per 2-minute episode: low.

**Safety.** 1 death (job t6101-j6). One episode dropped to 8.3 hp (t6101-025). No harm stop applies to collection.

## 4. What is NOT claimed
- No learning: there is no candidate, so no changed weights and no gameplay comparison.
- No retention claim: nothing was updated.
- Parent hashes (unchanged; live bytes identical): gather-v5.pt e04be66a…, gather-a0-empty.pt 77265102….

## 5. Runtime state at stop (08:06Z)
- `logs/layers/write/write.lock` was released by rename to `write.lock.gather-own-consequence-released-20261130T080552Z`.
- The sandbox model service :3016 (PID 17784) was stopped.
- No sandbox Minecraft server is running (25569 is closed).
- Live: MC :25565, model service :3010 and the agent are all **down** since the 06:02Z Windows shutdown attempt. Nothing live was restarted or changed.
- No hold lifted, no deployment, no promotion, no push.

## 6. ONE next decision (mission level)
**Should the user authorise ONE new, separately pre-registered Gather collection-and-fit, run on the eat-feasibility body (C1), and only if the queued C1 matched trial shows it safe?**

**Design** (fresh seeds; these rows are never reused for training):
- Size the collection from this run's measured yield (about 1.3 eligible rows per 2-min episode). For ≥ 150 train rows that means about 120 train episodes, about 4 gameplay-h. This exceeds this brief's 3-h cap, so it needs the user.
- Replace gate (c) with a test that has power with mixed-kind support. Declare it before collection.

**Rationale:**
- The blocker is not the outcome signal. Owned acquisitions are tracked faithfully, and pickup vs dig differ sharply.
- The blocker is support. Survival pre-empts Gather (90 of 122 pre-emptions), and the arranged full-food start feeds Survival's infeasible "eat" loop.

**If the user prefers not to**, the honest alternative is to stop the Gather line here.

END_GATHER_OWN_CONSEQUENCE_RESULT
