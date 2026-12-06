# MindBot post-retention follow-on (PR): result

Status: **TERMINAL, COMPLETE**. The orchestrator logged `PR COMPLETE` at 12-06 20:25:39Z, and resource release was verified at 20:27Z. This report is final.

Sandbox only. No live, pointer or hold change, no promotion, no push, no Codex.

- **Brief:** `C:/Users/hrisch/Documents/mindbot-post-retention-continuation-20261205.md`.
- **Session:** the same Claude Code session that owned DR (transcript `995eddf9-a244-4c4e-a102-abb9fe741636`). No second owner was started.
- **Worktree:** `minecraft-mind/.claude/worktrees/dream-retention`, branch `claude/dream-retention`, folder `analysis/plan-v1/post-retention/`.
- **Commits** (branch only, not pushed):
  - `b382ec4`: queue record and preliminary diagnosis;
  - `789dc46`: DR terminal;
  - `5c8ce5a`: PR protocol frozen;
  - the PR terminal commit, which adds the scores, `STATE.json`, `pr.log`, the post-hoc diagnosis and this report's copy.

## Contents

0. [What this found](#0-what-this-found)
1. [Ordering: queued, adopted, running, released](#1-ordering-queued-adopted-running-released)
2. [Protocol, inputs and commands](#2-protocol-inputs-and-commands)
3. [Cycle 4: new experience, dream, fits](#3-cycle-4-new-experience-dream-fits)
4. [evalP: registered outcomes](#4-evalp-registered-outcomes)
5. [Post-hoc diagnosis: why c0 did not mine wood](#5-post-hoc-diagnosis-why-c0-did-not-mine-wood)
6. [Uncertainty and limits](#6-uncertainty-and-limits)
7. [Resources and ownership](#7-resources-and-ownership)
8. [Next decision (user)](#8-next-decision-user)

## 0. What this found

**The wood skill and the zombie survival did not coexist in the combined creature.** The study's three predeclared summaries:

| Summary | Result | What it means |
|---|---|---|
| Coexistence (c0) | **NOT SHOWN** | c0 mined 1 log in 40 tree episodes, against 25 for d2. W1 (c0 vs p0 on wood) found no clear difference. |
| Increment (c1) | **NO GAIN SHOWN** | The new dream cycle added no clear wood (W3). Zombie survival was retained (Z3). |
| Dream vs replay | **NO CLEAR DIFFERENCE** | W4 found no clear difference. |

The test went wrong in one specific way. The study bet that the wood gain lived only in d2's **Gather** weights. That is half right:
- **Gather's half:** c0 carries d2's Gather, and that Gather still prefers "dig log" when wood is near (163 of 171 questions).
- **Survival's half:** under argmax play, p0's Survival never makes "nothing" its top choice, so it never deliberately hands the turn to Gather. d2's Survival does: 80 times with wood within 4 blocks, 17 with wood further off.

So d2's wood gain needs **both** of its adapters, and d2's Survival is also where its zombie cost sits. This trade-off is now measured, not guessed.

This corrects the preliminary diagnosis. It said Survival "yields at the same rate in all three". That was true of the average probability of "nothing", but not of what argmax play actually executes (section 5).

**Results that replicate DR:**
- d2 is again better than p0 on wood (W5: +0.625 logs per episode, p .004).
- d2 again survives zombies significantly shorter than p0 (Z5: −5.2 s, CI −9.5 to −0.8).
- The earlier DR result stands as reported.

**Model authority** was above 0.70 for every arm and every episode: all-tick 0.90 to 0.94, effective 0.76 to 0.87, and no episode at or below 0.70.

## 1. Ordering: queued, adopted, running, released

| Time (12-06) | Event |
|---|---|
| ~00:05Z | Brief received. **Queued**, not started (`QUEUE.md`). DR was at its first arena test. The continuation mechanism was an in-session background watcher only: it launched nothing itself and would not survive an app restart. |
| 00:10–00:40Z | Read-only CPU diagnosis on DR evalA logs (`DIAG-prelim.md`). No GPU, no service, no gameplay. |
| 09:49:27Z | DR logged `DR COMPLETE`, with no stop and no error. |
| 09:50Z | **DR release verified:** no java or node processes, DR locks gone, no `write.lock`, DR ports in TIME_WAIT only. |
| ~09:55Z | **Adopted** by the same session. Engineering: PR tools, a one-episode serving pilot and a 10-step trainer smoke (9.6 GPU-min). |
| 10:13Z | Protocol frozen (`FROZEN.json`). Orchestrator `run_pr.js` **running**: Windows pid 32252. |
| 10:13–10:57Z | col4: c0 plays 24 new tree episodes; 23 ok. |
| 10:57–12:50Z | States (24, all with snapshots), then dream d4. |
| 12:50–13:25Z | Rows, fit-CR, fit-C1. Both pass, and both tags are registered. |
| 13:25–20:25Z | evalP (260 episodes, 259 ok), then scoring. `PR COMPLETE` at 20:25:39Z. |
| 20:27Z | **PR release verified** (section 7). |

The orchestrator never stopped, halted or failed, and no STOP file was used.

## 2. Protocol, inputs and commands

**Protocol:** `post-retention/PROTOCOL.md` (sections 1–8a), frozen before any registered outcome.

**Hashes:** `FROZEN.json` holds the sha256 of 11 defining files, the creature entries and agent tree `62b2d427…`. `run_pr.js` re-checked these hashes before every step, and none changed.

**Immutable inputs (read only):**
- GD col1 and col2 runs, and GD dreams d1 and d2;
- DR col3 runs and DR dream d3;
- DR's `score_dr.js`, GD's `rows_gd.js` and `score_gd.js`;
- the adapters `survival-mc-mc3.pt` (e2c85d3c…), `gather-gd-d2.pt` (674bdbcc…) and d2's Survival (f49fcb1c…).

DR's files, verdicts and p0 fallback were not touched. Original d2 is intact.

**Commands**, all run by `node run_pr.js`:
- `pr_arr.js --run plans/col4.json`
- `states_pr.js d4 c0 16 8 <col4 train dirs>`
- `pr_arr.js --dream plans/dream-d4.json`
- `rows_pr.js`
- `train_pr.py 4 R c0 cr`
- `train_pr.py 4 D c0 c1`
- `pr_arr.js --run plans/evalP.json`
- `score_pr.js evalP`

**Raw evidence:**
- `sandbox/pr-arr/runs/{col4,evalP}/*` (tick and question logs per episode);
- `sandbox/pr-arr/episodes.jsonl` (285 ledger lines, including the pilot);
- `sandbox/pr-arr/dreams/d4/probes.jsonl`;
- `sandbox/pr-arr/fit/c4/{rows,cr,c1}`;
- `post-retention/{pr.log, STATE.json, logs/*.out, scores/SCORE-evalP.json}`.

## 3. Cycle 4: new experience, dream, fits

**col4.** c0 played 24 new T (tree) episodes, sampling from its own choices, with snapshots. 23 completed. `col4-T-pc419-P` (a dev-split seed) failed; it stays in the ledger and was not replayed.

**States.** 24 states were selected by GD's rule (16 with wood, 8 other). All 24 have a snapshot.

**Dream d4.**
- 385 probes; 374 ok, 1 failed.
- 311 of 374 rebuilt the original moment faithfully (**83 %**, against DR d3's 86 % and GD's about 40 %).
- 23 factual matches.
- The dream gave 39 rows: 17 Gather and 22 Survival.

**Rows c4.**
- Real rows: train 2,749 (Gather 203), dev 799 (Gather 62).
- Dream rows, accumulated over d1–d4: 132 in total, 64 of them Gather.

**Fits.** Both are role-scoped: only the Gather adapter trains.

| | cr (replay) | c1 (dream) |
|---|---|---|
| Integrity | PASS (all five checks) | PASS (all five checks) |
| GPU-min | 14.2 | 14.3 |
| Survival file sha after fit | e2c85d3c… (unchanged) | e2c85d3c… (unchanged) |
| Survival max TV, 150 dev questions | 0.0 | 0.0 |
| Gather dev "dig log" mass, wood in view (40 questions) | 0.647 | 0.871 |
| Dev TV to target | 0.112 | 0.241 |
| Registered | yes | yes |

The "dig log" masses are dev-split numbers, not gameplay results.

**GPU total for PR:** 9.6 (smoke) + 14.2 + 14.3 = **38.1 of 360** minutes. The original study's budget was not used.

**Arena retention** for c0, c1 and cr was not re-run. They serve Survival from the byte-identical mc3 adapter, whose arena retention was already measured (protocol §4.5). This holds by weight identity and was not re-measured.

## 4. evalP: registered outcomes

260 planned episodes; 259 ok. The one failure, `evalP-Z-pz08-C0`, was an RCON timeout while building the scenario, before the bot played. It stays in the ledger, was not replayed, and is listed under `lost`. No arm was dropped.

### Wood (logs per episode, T + V pairs, n = 40)

| Test | Comparison | Mean | 95 % CI | p2 | Holm | Verdict |
|---|---|---|---|---|---|---|
| **W1** | C0 − P0 | +0.025 | −0.024 to 0.074 | 1 | 1 | **NO CLEAR DIFFERENCE** |
| **W2** | C0 − D2 | −0.600 | −1.186 to −0.014 | .008 | – | **LOST** (significantly lower) |
| **W3** | C1 − C0 | +0.075 | −0.128 to 0.278 | 1 | 1 | NO CLEAR DIFFERENCE |
| **W4** | C1 − CR | −0.025 | −0.310 to 0.260 | 1 | 1 | NO CLEAR DIFFERENCE |
| W5 | D2 − P0 | +0.625 | 0.039 to 1.211 | .004 | – | BETTER (replicates DR evalA +0.525) |
| W6 | CR − C0 | +0.100 | −0.096 to 0.296 | 1 | – | NO CLEAR DIFFERENCE |

### Zombie (survival seconds, Z field; validity ok: n 59, every episode died, median 27.6 s)

| Test | Comparison | Mean | 95 % CI | n | Means | Verdict |
|---|---|---|---|---|---|---|
| **Z1** | C0 − P0 | −3.4 s | −9.7 to 2.9 | 11 | 26.1 vs 29.5 | **INCONCLUSIVE** |
| Z2 | C0 − D2 | +1.9 s | −4.0 to 7.7 | 11 | 26.1 vs 24.2 | RETAINED |
| **Z3** | C1 − C0 | −1.6 s | −6.0 to 2.7 | 11 | 24.4 vs 26.1 | RETAINED |
| Z4 | CR − C0 | +1.0 s | −4.8 to 6.7 | 11 | 27.1 vs 26.1 | RETAINED |
| Z5 | D2 − P0 | −5.2 s | −9.5 to −0.8 | 12 | 24.9 vs 30.0 | NOT RETAINED, significantly shorter (replicates DR) |

Z1 is puzzling, because c0's Survival is byte-identical to p0's. A −3.4 s mean with that identity points to run-to-run variance in a 12-seed field. The test only tells the two apart beyond the 8 s margin.

### Per arm (T + V unless stated)

| Arm | All-tick authority | Effective | Episodes ≤ .70 | Fresh / reused / tie / idle | Logs | Picked | Planks (Make) | Harm (HP) | Deaths | Cells | Z survive (s) | Z deaths |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| P0 | 0.899 | 0.760 | 0 | .899 / .069 / .002 / .031 | 0 | 0 | 0 | 248 | 0 | 1,358 | 30.0 | 12/12 |
| D2 | 0.940 | 0.873 | 0 | .941 / .052 / .001 / .007 | 25 | 18 | 4 | 242 | 0 | 1,495 | 24.9 | 12/12 |
| C0 | 0.943 | 0.829 | 0 | .943 / .055 / .001 / .001 | 1 | 0 | 0 | 268 | 0 | 1,562 | 26.1 | 11/11 |
| C1 | 0.937 | 0.826 | 0 | .937 / .063 / .001 / 0 | 4 | 4 | 0 | 272 | 0 | 1,498 | 25.1 | 12/12 |
| CR | 0.931 | 0.823 | 0 | .931 / .067 / .002 / 0 | 5 | 3 | 0 | 266 | 0 | 1,556 | 26.7 | 12/12 |

Role ticks over all families:

| Arm | Survival | Gather | Make |
|---|---|---|---|
| P0 | 1,735 | 91 | – |
| D2 | 1,755 | 171 | 2 |
| C0 | 1,833 | 167 | – |
| C1 | 1,806 | 143 | – |
| CR | 1,842 | 154 | – |

The strict >70 % criterion holds for every arm, both overall and per episode.

## 5. Post-hoc diagnosis: why c0 did not mine wood

This is read-only, on CPU, and done **after** scoring. It is never used to fit or select anything. Scripts: `diag_gpick.py` and `diag_syield.py`. Outputs: `diag/gpick-evalP.json`, `diag/syield-evalP.json` and `diag/roles-evalP.json`. The counts are over T + V questions.

| Arm | Gather argmax "dig log", wood ≤4 blocks | Gather argmax "dig log", wood >4 blocks | Survival argmax "nothing", wood ≤4 / >4 / none | Gather executed "dig log" | Gather executed "walk north" | Survival questions with wood ≤4 |
|---|---|---|---|---|---|---|
| P0 | 1 / 191 | 5 / 237 | 0 / 0 / 0 | 0 | 78 | 191 |
| **D2** | 416 / 473 | 231 / 261 | **80 / 17 / 5** | **99** | 94 | 474 |
| **C0** | 163 / 171 | 196 / 229 | **0 / 0 / 0** | **5** | 168 | 171 |
| C1 | 149 / 149 | 238 / 238 | 0 / 0 / 0 | 15 | 134 | 149 |
| CR | 149 / 155 | 183 / 199 | 0 / 0 / 0 | 19 | 152 | 155 |

How to read this:
- **c0's Gather wants the wood.** Its argmax is "dig log" when wood is near, as in d2. The dream (c1) and replay (cr) updates strengthened this further, up to 100 %.
- **c0's Gather rarely gets the turn while wood is near.** mc3 Survival never puts "nothing" first, at any distance to wood. d2's Survival hands over specifically near wood: 80 of 474 near questions, against 5 of 1,182 with no wood.
- **When c0's Gather does act, it mostly walks north.** The route by which it gets turns without a Survival hand-over was not examined here.
- **Mean probability hides the difference.** The mean p("nothing") near wood is close across arms (0.097 to 0.141). The difference is whether "nothing" is the argmax.

**Consequence.** In d2, the wood behaviour is a two-adapter skill: Survival learned to hand over near trees, and Gather learned to dig. d2's Survival is also the adapter that carries the zombie cost (Z5, and DR evalA).

This does not show that the hand-over itself causes the zombie loss. Under threat, Survival acted on 100 % of ticks in DR, so a different change in d2's Survival may be responsible.

## 6. Uncertainty and limits

- **Underpowered tests.**
  - Wood counts are sparse: d2 mined 25 logs, on few seeds.
  - The W2 non-inferiority test was underpowered by design, but it came out LOST clearly (CI upper −0.014).
  - Z1 is inconclusive even with byte-identical Survival weights, which shows the zombie field's noise at n = 11.
- **Post-hoc analysis.** Section 5 is descriptive. It identifies a mechanism consistent with the data, but tests no causal claim.
- **Not measured:**
  - Arena retention for c0, c1 and cr (weight identity only).
  - The natural world.
  - Night, food and shelter play.
  - Escape: deaths are at a floor of 59 of 59.
- **Evidence handling.** The failed episodes (col4 pc419, evalP pz08-C0) stay in the ledger and were not replayed. Nothing was excluded silently.

## 7. Resources and ownership

- **Orchestrator.** pid 32252 exited after `PR COMPLETE`. Neither STOP file was used.
- **Locks.** `write.lock` was held by "post-retention" only during the fits (pids 29964, then the c1 fit), and released after each. `pr-arr.lock` is absent.
- **Release check at 20:27Z:**
  - no node or java processes;
  - port 3082 in TIME_WAIT only; 25760 and 25770 free;
  - the only python processes are the user's Hermes tools: 24908 (`hermes_cli gateway`) and 49720 (a Hermes helper started 20:26Z by its own parent 11588). Neither belongs to PR.
- **Budget.** GPU used 38.1 of 360 minutes; no fit took more than 14.3 of its 120.
- **Nothing outside the sandbox changed:** no live state, pointers, holds, pushes or Codex.

## 8. Next decision (user)

The composite line does not work as a free lunch. The wood skill needs d2's Survival hand-over, and d2's Survival carries the zombie cost. Possible next steps, each needing your go-ahead:

1. **Stop here** and keep p0 as the fallback, with d2's wood result valid as reported.
2. **Composite the other way, as a measurement:** d2's Survival + p0's Gather (or d2 entirely) is already measured. A more useful bounded test is a **role-scoped Survival update from p0** that trains only on wood-in-view rows (the hand-over), with p0's Gather frozen. It would be scored on wood and on zombie survival. Survival updates have cost zombie seconds before (r3, d2), so the outcome is uncertain.
3. **Port the natural-world test** (about 13 min per episode) before any further skill work, so retention is checked outside arranged fields.

My recommendation is option 2 only if the zombie-retention margin is the gate, and otherwise option 1.
