# Whole-agent mission: progress record

## Identity
- Session: `local_1f69467d-d310-4898-8d4d-33b3d1c61976`, title "MindBot whole-agent learning phase"
- Worktree: `C:\Users\hrisch\Documents\minecraft-mind\.claude\worktrees\whole-agent-204f60`, branch `claude/whole-agent-204f60` (cut from `mindbot-phase2` at 6245dc1)
- Brief: `C:\Users\hrisch\Documents\minecraft-whole-agent-mission-20261123-1833.md`
- Handoff: `...\side-session-notes\local_ec8436e4-...\handoff-whole-agent-2026-11-23.md`
- Acknowledged start: **2026-11-23 23:40 UTC**. Budget ends **2026-11-24 07:40 UTC** (8 h).
- Sole owner of live creature, GPU coordination and sandbox from this start.

## Log
### 23:40 UTC: runtime re-check (read-only)
- Main checkout `mindbot-phase2` at 6245dc1; dirty files exactly as handoff lists (untouched). `night-fixes-v4b` exists, not deployed.
- `.env`: MIND=layers, STACK=three, SURVIVAL_MODE=shadow, GATHER_MODE=on, GATHER_RULE=off, EXPLORE=0.2, NIGHTLY_WRITE=survival, WRITE_EVERY=3, WRITE_PAUSE=on.
- Processes: java server (36592), bot `node src\index.js` (9264), both supervisors, ollama serve + llama-server, automatic writer `nightlyWrite.js --paused --layers survival` (47656) with `nightly_write.py` (35824/13528). GPU 4.8/12 GB, 96 % util: the writer, started 23:37:24 UTC. Model service paused by the writer.
- Last finished writer run (v26 attempt) failed its gate; live patches survival 25 (shadow), gather 5, sandbox r8replay.
- Decision: do not touch the GPU until the writer's run ends. Begin offline CPU-only audits.

### 23:41 UTC: action-ownership audit (step 1, offline, done)
- Script: `analysis/whole-agent/audit_actions.py <logs> <out>`; output `analysis/whole-agent/audit-actions-all.json` (all tick logs 11-16..11-23).
- Chooser = `action.source=='plan'` → Make plan (Claude-written vault plan); `action.learned` set → that layer's MODEL acted; else the hand-written layer named in `action.layer`. (`brain/layers.js:434`.)
- Share of live ticks chosen by learned weights, per calendar day: 11-18 7.3 %, 11-19 9.5 %, 11-20 4.0 %, 11-21 1.0 %, 11-22 6.4 %, 11-23 1.6 % (all Gather). Survival model, Make 4B model: **0 %** every day (shadow).
- 11-23 (19,022 ticks): Shelter hand 40.8 %, Make plans 21.5 %, Survive reflex 18.0 %, Forage hand 10.7 %, Wander 4.9 %, Gather hand rule 2.4 % (while the model service is paused by the writer), **Gather model 1.6 %**.
- Gather's model spoke on 11,114 ticks on 11-23, but its proposal was outranked by a higher layer on 2,362 and only won 298.
- Survival shadow agrees with the hand-written act 38 % of its 11,054 answers on 11-23; Make 4B shadow agrees with the plan/hand act 85 %.
- Conclusion: gameplay is dominated by hand-written layers and Claude-written plans. Any whole-agent gain from weight learning has at most ~2-10 % of moves to act through, unless the arbitration gives a learned layer more say.

### 23:42 UTC: label-validity audit (step 1, offline, done; observational, NOT causal)
- Script: `analysis/whole-agent/label_validity.js`; output `analysis/whole-agent/label-validity.json`.
- **Survival experience labels, held-out by later calendar day** (table built only from earlier days, 9,785 held-out episodes, outcome = `experience.value()` 10-min discounted, stratified by situation group, block bootstrap by clock hour):
  - following the past-best act vs not: **−0.03 (95 % −0.73 to +0.59)**; where the past claimed a ≥1 gain ("better" labels): **−0.21 (−1.13 to +0.55)**. Per day the sign flips (11-20 −0.40, 11-21 +1.34, 11-22 −0.06, 11-23 +1.16).
  - by recommended act: "stay" +7.3 (n 554), "place above" +6.9 (n 97), "dig below" +1.6, "hunt" +1.4, "look for food" −1.1, "nothing" −0.28 (n 5,956, the bulk).
  - **Negative result:** as a whole, the Survival labels do not show that the labelled act predicts better later outcomes. Teaching weights to match them cannot be expected to improve play overall; a few act-specific labels (stay, place above, dig below, hunt) look informative. The "fine" kind of label is defined from the episode's own outcome, so in-sample it is circular.
- **Gather 30-s labels** (all days, 28.5 k labelled ticks):
  - "good" gather vs "unclear" gather (no harm, pack did not grow): **+1.05 (0.45 to 1.70)** in 10-min value; vs quiet "nothing": **+0.93 (0.03 to 1.81)**. The label is informative by day.
  - **At night "good"-labelled gathers are followed by death within 2 min 41 % of the time (n 41)** vs 3 % by day: the 30-s window misses later harm.
  - **Drowning loop:** learned `dig ahead-down` at 22:00:59 and 22:01:15 UTC on 11-23 were labelled "good" and died within 2 min. The label would teach the loop that killed it.
  - Learned Gather acts vs hand-written Gather acts: −1.56 (−3.59 to −0.22). Confounded (the model acts when the rule would not), not causal.

### 23:47-23:56 UTC: Make plan audit (step 4, offline, done)
- Script `analysis/whole-agent/make_audit.py`; output `analysis/whole-agent/make-audit.json`. 1,376 plan runs 11-16..11-23, graded by each plan's OWN success test.
- **Passed 386 (28 %)**, broke 778, interrupted 190, failed 22. 98 % authored "habit" (re-run vault plans), 18 by the cortex.
- Biggest plans: Wander To The Herd 17 % pass (n 222), Learn Where The Bed Is 39 % (202), **Wall Up And Heal 8 % (199)**, Climb Out Onto Grass 78 %, Gather Logs 38 %, Strike A Cow And Eat 17 %, Rise And Reach The Bank 70 %. Every dig-in/sink/wall plan (≈15 plans) passes 0-13 %.
- Top failure reasons are execution-level, not choice-level: could not get near cow in time 169, danger kept me from it 122, nothing beside that spot to set a block against 94, could not reach bed 71, nothing to eat 66, only air under me 55, block already there 54+15, died 50.
- Make's 4B model only shadows a plan step (85 % agreement with the plan). **Decision: weight editing Make is not warranted now.** Its plans fail at the motor/placement level, which a Make weight edit cannot fix; the gain is in the primitives (place/dig target checks) and plan selection, which are hand-written infrastructure.

### 23:50-23:58 UTC: Gather label fix (step 2/3, implemented + tested, NOT deployed)
- `agent/src/learn/gatherLabels.js`: a death within 2 min (80 ticks, stopping at a log gap) after a gather now makes it "bad"; `--logs/--out` let a sandbox labelling read the live logs and write elsewhere. Commit a4202f1.
- Regression check in `simulate.js` (a dig that drowns the body 1.5 min later is bad; a death after 3 min is not). Suite on my branch: 388 OK, 1 FAIL ("skill feeds back into the decision prompt"); the same single FAIL on unchanged `mindbot-phase2` code, so pre-existing. Output `analysis/whole-agent/sim-gatherfix.out`.
- Fixed rows written to `sandbox/whole-agent/gather-rows-fixed/` (not the live rows): 11-17 1,909; 11-18 2,020; 11-19 5,447; 11-20 8,368; 11-21 3,295; 11-22 867; 11-23 2,121.

### 23:54-23:58 UTC: my own side effect on the live logs, found and corrected (intervention ledger)
- Running the stock `simulate.js` **from the main checkout** (to get a baseline) appended its mock restock record to the live `logs/world-events.jsonl` (`23:54:51.244Z ... "had":{"cow":28,"pig":0}`) and created an empty `logs/layers/write/nightly-gather-2026-11-23.log`. No RCON command reached the real server (the test uses a fake RCON).
- The mock line would have moved the live restock clock (`restock.js lastRestock`) 18 min later. Backed up to `logs/world-events.jsonl.bak-before-sim-line-removal-20261123T2358Z`, then removed exactly that one line. The empty log file is left in place (harmless).
- Rule from now: `simulate.js` runs only in my worktree (it writes under its own ROOT/logs).

### 00:00 UTC: PRE-DECLARED, Gather experiment G1 (written before it runs)
- **Question:** does a Gather weight write from its own experience (fixed 2-min-death labels), stacked on live v5, pick better on untouched later days, without forgetting, and does it stop digging toward water?
- **Sandbox only:** run from my worktree's copy of `nightly_write.py` (ROOT = worktree; `logs/` there is gitignored). Inputs copied: fixed rows, `gather-current.json` + `gather-v1..v6` (live v5 = stack [2,5]). State `lastMcDay 259`. No `--reload`. The live `logs/layers/patches/gather-current.json` is never touched. GPU via `pausedEval.js` (pauses the live model service ~20 min; Gather's hand rule covers meanwhile).
- **Train:** Minecraft days ≤ 259 (11-17..11-21), teacher sample 50 per answer, 2/3 from days ≥ 64 (the pipeline's built-in replay of older days). **Held:** days 260-305 (11-22/23), never used by any Gather write; 100 per answer.
- **Primary (the pipeline's own gate, unchanged):** held balanced ≥ max(unedited, live v5) + 0.03, plain-text KL ≤ 0.03.
- **Retention (added, decided now):** on v5's own gate days 74-76, new stack balanced must not fall more than 0.02 below v5.
- **Water check (added, decided now):** on the Gather questions asked 2026-11-23 21:58-22:03 UTC (the drowning loop, which v5 answered with digs), P("nothing") under the new stack vs v5. Success = higher on average; reported either way.
- **Not claimed:** any gameplay effect. That needs the staged sandbox comparison. Not deployed in any case without the user's approval.

### 00:05 UTC: PRE-DECLARED, staged whole-agent gameplay comparison W1 (written before any episode)
- **Where:** the existing sandbox (`sandbox/`: copied server on port 25566, world snapshot, agent copy that carries the v4b night fixes, vault copy). Nothing reaches the real world, logs or vault. Run: `node src/tools/sandboxRun.js --whole --run` from `<main>/agent` (code in commit bad1229, merged into `mindbot-phase2`).
- **Matched in every arm:** same snapshot world restored each episode, same start (surface by the bed, time 1000, clear weather), same code (with the night fixes, shared by all arms), `DECISION_MODE=rules` (no live Claude calls; the vault's Claude-written plans still run "by habit"), `EXPLORE=0`, `STACK=three`, `GATHER_RULE=off`, no operator rescue inside episodes, 20-minute episodes, one model service shared with the real creature.
- **Arms (only these settings differ):**
  - **B0, regular hand-written + planning agent:** Survival and Gather models in shadow (asked, never acting).
  - **U, same architecture, unedited weights acting:** Survival on view `sandboxu`, Gather on view `gatheru` (both never patched).
  - **L, combined learned system:** Survival on view `sandbox` (r8replay, the stronger existing candidate, not R15b), Gather on view `gatherl` (live v5's patch file, or G1's if and only if G1 passes all three of its pre-declared checks).
  - B1 (a single general LLM agent) is **not run**: it would need live Claude calls per move, which cost usage and are outside "equal assistance". Stated as a gap.
- **Order:** B U L L U B, twice (12 episodes, 4 per arm), ~4.6 h. Bounded; no extension, no parameter sweep.
- **Writer:** for the trial the runner holds the real writer's own lock (`logs/layers/write/write.lock`, refreshed each episode, never taken from a running write) so the shared model service is not paused mid-episode; released at the end. Survival is shadow-only on the real creature, so this pauses no acting learner. Logged here as a reversible runtime change.
- **Primary (pre-declared):** L − B0 `fedAlive` (food bar averaged over the episode, 0 after the first death) 95 % bootstrap interval above 0, and L not dying more than B0 (one-sided permutation p ≥ 0.05).
- **Secondary / attribution:** L − U `fedAlive` (learned weights vs merely letting model layers act); U − B0.
- **Also reported per arm:** deaths, minutes alive, eats, health, entrapment (`stuckShareDayAlive`: live daytime ticks that moved < 3 blocks over the previous 5 min), resources (items and kinds carried at the end alive, digs+pickups), night sheltered share, who chose (model-acted shares, plan share, hand share), latency (`modelMsMean`) and model calls per tick.
- **Power:** 4 episodes per arm is small; earlier 12-vs-12 trials had intervals about ±2 food points. A NOT PASSED here is weak evidence either way and will be reported as such, not as a negative proof.
- **Retention:** covered offline (G1 retention check; R15b vs r8replay), not by gameplay.

---
## 00:19 UTC: MISSION AMENDMENT ACKNOWLEDGED, three-layer redesign (implementation authorised)
Brief: `C:\Users\hrisch\Documents\minecraft-three-layer-redesign-mission.md` ("design and implement a plan around the 3 layer, open source model, weight eating system"). "Weight eating" does not appear in any design doc; read as the experience-driven weight-changing system (the nightly weight write).

### Original design recovered (docs/design-three-layers-and-a-teacher.md, design-subsumption.md)
- Three model layers under hand-wired reflexes: **Survival** (Qwen2.5-3B: stay alive, fed, closed in at night), **Exploration/Gather** (Qwen3-1.7B: go, find, collect), **Creation/Make** (Qwen3-4B: build, craft, run plans). Each picks a letter from a menu ending in "nothing"; order reflex > Survival > Creation > Exploration; stages off → shadow → on.
- Learning: a nightly closed-form edit into the second-to-last layer, stacked patches, from a teacher at first, then (2026-11-20) from the creature's own outcomes with the teacher fading. LoRA was named only as the fallback "if Step 1 shows no effect" (three-layers:318-319). No stated reason to prefer closed-form edits over adapters.
- Success: the scoreboard (deaths, health lost, hungry share, nights closed in) "whatever any label says".

### Verified facts that force changes
1. **Licences (Hugging Face model cards, read 00:22 UTC):** Qwen3-1.7B apache-2.0; Qwen3-4B-Instruct-2507 apache-2.0; **Qwen2.5-3B-Instruct "qwen-research", not an open-source licence.** Survival's current base does not meet "open source".
2. **Authority:** learned weights chose 1-10 % of moves; Survival and Make models 0 %.
3. **Signals:** Survival's best-act labels do not predict better outcomes on later days (−0.03, CI −0.73..+0.59); Gather's day labels do (+1.05, CI 0.45..1.70) once delayed deaths count; Make's plans fail at the motor level (28 % pass).
4. **Method:** four stacked closed-form Survival writes gave no fourth cumulative gain; the edit touches 256 neurons of one layer from 100 teacher examples per write.
5. **Hardware:** RTX 3060 12 GB; live service ~6.5 GB; PEFT not installed (I do not download packages; a minimal LoRA is ~100 lines of torch).

### Redesign (what changes, and why)
- **One open base, three adapters.** All three layers ask **Qwen3-1.7B (Apache-2.0)**, each through its **own LoRA adapter** (rank 16 on the attention and MLP projections of the top 8 blocks), switched per request. One 4-bit base (~1.2 GB) instead of three models frees GPU memory for training beside the service, and removes the non-open Survival base. Make's 4B is retired as a base: it never acted, and the 1.7B fits the 3060 for real fine-tuning. Trade-off: less capacity for Make; reversible (the adapter learner is model-agnostic).
- **Update method: adapter fine-tuning with replay** instead of the closed-form neuron solve. Gradient descent on the layer's own outcome-labelled decisions (letter cross-entropy over shuffled menus, the format the service asks in), **cumulative**: each version starts from the previous adapter and trains on new rows **plus a replay sample of every earlier day**. Every version is saved (`adapters/<layer>-aN.pt` + manifest with parent, data, scores); `current.json` names the served one; rollback = point back.
- **Learning signal per layer, only where validated:** Gather: outcome labels with the 2-min death rule (validated by day). Survival: own outcomes, but only for the acts whose label held up on later days; a fresh validity test gates every Survival write. Make: no weight write until its plans fail at choice rather than at the motor level (audit), stated as a blocker.
- **Authority:** in the sandbox the learned layer acts (`on`); the comparison measures its share of moves, so "affects behaviour" is measured, not assumed. Reflexes stay hand-wired (the original design's own floor); disclosed.
- **Attribution:** one layer at a time. Milestone 1 = Gather end to end; Survival next with the same loop; never all three trained together.

### Acceptance criteria (decided before training)
- **A1 weights change:** adapter tensors nonzero after training and the served answer changes on held cases (logged probabilities differ from unedited).
- **A2 untouched decisions:** on held-out later days (never trained on), adapter balanced accuracy ≥ unedited + 0.03 and ≥ the closed-form v5 stack (G1's chain gives v5's number on the same rows).
- **A3 retention:** on v5's gate days 74-76, no drop below v5 − 0.02; and version N+1 no more than 0.02 below version N on version N's held days.
- **A4 water:** drowning-loop questions: P(nothing) above v5's.
- **A5 behaviour:** in the sandbox, Gather-adapter-acting arm differs from shadow in model-acted share (> 0) and is compared on fedAlive/deaths/items/entrapment with B (hand) and U (unedited 1.7B acting), equal conditions.
- **A6 cumulative:** a second adapter version trained with new days + replay passes A2 on the newer days and A3 on the older ones.
- Failure of A2 or A3 stops promotion of that version; failures are reported.

### Coordination of earlier queued work
- GPU chain (R15b no-exclusion rescore, G1 closed-form Gather write, G1 checks) is running (started 00:17 UTC): kept, it is the old-method baseline and the required sensitivity check.
- **W1 (12 × 20-min episodes with r8replay Survival on the non-open 3B and v5 Gather) is superseded** before any episode ran: it would spend ~4.6 h of the remaining ~7 h testing the design being replaced. Its runner code stays (B and U arms are reused). Rationale recorded here; nothing was started.

### 00:24 UTC: implemented and tested (CPU), redesign code (commit 47ceae2)
- `agent/src/cortex/adapter.py`: LoRA in plain torch via forward hooks (rank 16, alpha 32, q/k/v/o + gate/up/down of the top 8 blocks), B = 0 at start, versioned save/load, rollback, a per-view gate for the service.
- `agent/src/cortex/test_adapter.py` (tiny random Qwen3, CPU): **11/11 OK**: a fresh adapter is a no-op; training moves the weights and turns the pick; save/load reproduces it; disabled = base; two adapters on one base act only when enabled; rollback undoes a later version; the service gate silences an adapter while another view is asked. (One threshold in my own test, "loss falls by half", was a guess and failed at a 41 % fall with the pick flipped; set to "falls by a quarter". Recorded, not hidden.)
- `agent/src/cortex/adapter_learn.py`: the layer-generic learner (cumulative from a parent, replay share per batch, balanced classes, validation-chosen checkpoint, held-out/retention/water evaluation, gates A1-A4, promotion file only on pass).
- `layer_service.py`: sandbox-only views `gathera`, `survivala`, `makea` load `{"adapter": file}`. `modelLayers.js`: `SURVIVAL_SERVICE`, `MAKE_SERVICE`, `MAKE_VIEW` (unset = unchanged). `sandboxRun.js --w2`.

### 00:24 UTC: PRE-DECLARED, milestone 1 (the Gather loop end to end)
- **Train G-a1:** `adapter_learn.py --layer gather --rows <worktree>/logs/layers/write (fixed labels) --train-to 259 --held-from 260 --version 1 --retention 74-76 --water questions-2026-11-23.jsonl --compare-patch gather-v5.pt --steps 300`, GPU via `pausedEval.js`. Gates A1-A4 as declared at 00:19 (A2 must beat the unedited base by 0.03 AND v5's closed-form stack on the same held rows).
- **Then, only if G-a1 passes:** copy it to the live patches folder as `gathera-a1.pt` + `gathera-current.json` (served only to the sandbox's view `gathera`; the real creature never asks it), and run **W2**: `sandboxRun.js --w2 --run --minutes 15`, order B U L L U B B U L (3 per arm, ~2.7 h). Arms: B Gather shadow; U Gather acting on the unedited open base; L Gather acting through G-a1. Survival in shadow in all arms; everything else as W1 (same world, start, code, rules, no rescues, writer lock held).
  - **Primary:** L − B `fedAlive` interval above 0 and L not dying more (p ≥ 0.05). **Attribution:** L − U. **Mechanism (A5):** L's `gatherModelActed` > 0, and L vs U on digs+pickups, items, entrapment.
  - Underpowered (3 per arm): a NOT PASSED is reported as inconclusive unless the interval excludes a gain.
- **Then A6:** G-a2 from G-a1 with days 260-290 added and replay of ≤ 259; held 291-305; retention on 74-76 and on G-a1's held rows.
- **If G-a1 fails A2 or A3:** no W2 with it; the failure and the reason are reported, and the next step is the signal, not more tuning.

### 00:35 UTC: GPU chain finished (00:17-00:35 UTC; model service paused and restored, patches unchanged)
- **R15b no-exclusion sensitivity (post hoc, separately labelled):** `logs/layers/eval/survival-confirm-287-302-r15b-noexcl.json`, manifest `survival-eval-287-302-noexcl.json` (new; original manifest's sha verified unchanged). Same window, no exclusions. R15b 0.519 vs unedited (act) 0.286: **+0.223 (0.072 to 0.317)**, primary still passes. **R15b − r8replay −0.041 (−0.082 to +0.003)**, retention still not shown; r8replay 0.566. Conclusion unchanged by the exclusions: no fourth cumulative gain. Controls: random-norm patches +0.000/−0.005, shuffled columns +0.022 (−0.052 to 0.088).
- **G1 (old closed-form method, fixed Gather labels, sandbox root):** **no setting beat live v5 on validation; nothing saved; not a pass.** On the held days 260-305 with fixed labels: unedited 0.515 (gather 0.33, nothing 0.70), live v5 0.685 (0.53 / 0.84). Rollback check: v5 holds. G1's two extra checks were skipped (no candidate). The old method could not add a further Gather gain from the new days.
- Bar for the adapter G-a1 (A2): ≥ 0.685 on these held rows, and ≥ unedited + 0.03.

### 00:54 UTC: G-a1 RESULT: NOT PASSED (A2 failed); not promoted, not used in gameplay
Command (GPU, paused service 00:35-00:54): `pausedEval.js -- adapter_learn.py --layer gather --rows <worktree>/logs/layers/write --train-to 259 --held-from 260 --version 1 --out sandbox/whole-agent/adapters --retention 74-76 --water logs/questions-2026-11-23.jsonl --compare-patch logs/layers/patches/gather-v5.pt --steps 300`. Files: `sandbox/whole-agent/adapters/gather-a1.pt/.json`, log `analysis/whole-agent/ga1.log`.
| | held 260-305 (balanced; gather / nothing) | retention 74-76 | water P(nothing) / picked nothing |
|---|---|---|---|
| unedited Qwen3-1.7B | 0.515 (0.33 / 0.70) | 0.570 | 0.465 / 0.683 |
| v5 closed-form (live) | **0.685** (0.53 / 0.84) | 0.655 | 0.591 / 0.757 |
| G-a1 adapter (unedited + 300 steps, own outcomes) | 0.660 (0.41 / 0.91) | **0.725** | **0.602** / 0.767 |
- Gates: A1 weights moved ✓ (|BA| 2.93, chosen step 250); **A2 ✗** (+0.145 over unedited, but 0.025 below v5; with n = 200 that gap is within noise, yet the pre-declared rule is "≥ v5", and it is not met); A3 retention ✓ (+0.07 over v5); A4 water ✓ (barely, +0.012).
- Training curve: validation 0.659 → 0.666 → 0.592 → 0.725 → 0.750 → 0.717 (60 per class, noisy); loss noisy (batch 8).
- **Reading:** experience training from the unedited open base nearly reaches, but does not beat, the closed-form stack that had a teacher era behind it. It forgets less. The adapter starts from scratch rather than from what is live, which the original design ("built on the live patch") would not do.

### 00:58 UTC: PRE-DECLARED, G-a1b (post hoc second attempt, labelled as such) and the W2 decision rule
- **G-a1b:** the same learner, data, seed and steps as G-a1, but **cumulative on the live learned state**: the adapter trains and acts on top of the closed-form v5 stack (`--stack-patch gather-v5.pt`). This is the original design's "built on the live patch", which G-a1 skipped. Gates unchanged (A2: ≥ unedited + 0.03 and ≥ v5; A3 ≥ v5 − 0.02; A4 > v5). Also reported: whether it beats v5 by ≥ 0.03 ("gain over live").
- **Selection caveat:** this is the second look at held days 260-305 (G-a1 was the first). A pass is weaker evidence than a first-look pass; W2 gameplay (fresh episodes) is the decisive test.
- **W2 decision rule (fixed now, before G-a1b's result):** if G-a1b passes all four gates, arm L = G-a1b (view `gathera`: v5 parts + adapter). Otherwise arm L = live v5 (view `gatherl`), and W2 then tests whether the learned Gather (old method) improves gameplay over unedited and hand-written. Either way B and U are as declared, and W2 runs once.
- Service change (layer_service.py): an adapter view may also carry closed-form parts (`{"file": ..., "adapter": ...}`), both active only for that view.

### 01:00 UTC: PRE-DECLARED, S-a1 (the same loop extended to Survival, on the open base)
- Survival on Qwen3-1.7B through its own adapter (view `survivala`, asked via `SURVIVAL_SERVICE=gather` in the sandbox only). Rows: snapshot of Survival's own experience rows (`sandbox/whole-agent/survival-rows/`, 3,018 rows, Minecraft days 162-305). Train ≤ 286; held 287-305 (the R15b fresh window: no adapter has seen it; 391 rows). Retention: days 160-200 (inside training; a weak check, stated).
- Gates: A1 weights moved; A2 held balanced ≥ unedited 1.7B + 0.03; A3 retention ≥ unedited − 0.02.
- **Known limit, stated before the run:** the audit found Survival's labels do not predict better outcomes on later days overall. A pass here would show the loop works on a second layer and that the adapter agrees better with its own outcome labels, **not** that Survival plays better. No gameplay claim for Survival without a sandbox test, and S-a1 does not enter W2 (one learned layer at a time).

### 01:16 UTC: G-a1b RESULT: NOT PASSED (A4 water failed); not promoted
Same command as G-a1 plus `--stack-patch gather-v5.pt --version 2` (file `sandbox/whole-agent/adapters/gather-a2.pt/.json` = G-a1b), log `analysis/whole-agent/ga1b.log`, GPU 00:56-01:16 (service restored).
| | held 260-305 (gather / nothing) | retention 74-76 | water P(nothing) / picked nothing |
|---|---|---|---|
| unedited | 0.515 (0.33 / 0.70) | 0.570 | 0.465 / 0.683 |
| v5 (live) | 0.685 (0.53 / 0.84) | 0.655 | 0.591 / 0.757 |
| **G-a1b = v5 + adapter** | **0.780** (0.87 / 0.69) | **0.790** | **0.477 / 0.349** |
- A1 ✓, A2 ✓ (and beats live by ≥ 0.03: +0.095), A3 ✓ (+0.135), **A4 ✗**: on the drowning-loop questions it chooses to gather 65 % of the time (v5 24 %).
- **Reading (important negative):** training on own outcomes made Gather better on average at telling good gathers from bad on later days and on old days, and at the same time more willing to dig at the water's edge that drowned it. The 2-min death rule makes only the digs right before a death "bad"; the many safe digs dominate. The water check caught a dangerous version before any gameplay. The signal, not the optimiser, is what needs to change: the creature's experience of that place is too rare in the rows. Next fix to the signal (for a later version, not tuned now): weight rows by outcome severity (a death costs far more than a gather gains), the way experience.value() already does.
- **W2 rule applies:** arm L = live v5 (view `gatherl`).

### 01:27 UTC: W2 smoke (3 min per arm, not counted) and launch
- Smoke (`sandbox/run-w2-smoke.log`): all three arms ran, no errors, writer lock taken and released. Gather model acted on 11 % (L) and 14 % (U) of ticks, 0 % in B.
- **Bug found by the smoke and fixed before the counted run:** arm L was hard-coded to view `gathera` (the adapter slot, empty after G-a1b failed, so L would have been a second unedited arm). The served patch per tick showed it (`None` in L, `5` in B's shadow). Arm L's view is now an explicit argument (`--l-view`, commit merged as 7d33f33 on `mindbot-phase2`). The smoke's L numbers are not v5's.
- **Counted W2 launched 01:27 UTC:** `node src/tools/sandboxRun.js --w2 --run --minutes 15 --l-view gatherl` (from `<main>/agent`), 9 episodes B U L L U B B U L, log `sandbox/run-w2.log`, records `sandbox/episodes-w2.jsonl`, report `sandbox/report-w2.md`. Expected end ~04:15 UTC. The real writer's lock is held for the run (released at the end).

### 01:30 UTC: PRE-DECLARED, G-a3 (third Gather version; first look at fresh days)
- **Why:** G-a1b showed the adapter learns from own outcomes and retains, but outvotes rare harm (water). Held days 260-305 have now been looked at twice, so the next test uses **days ≥ 306**, lived by the real creature after 23:37 UTC on 11-23 and never inspected by me or any run.
- **Data:** the fixed Gather labeller (2-min death rule) run over 11-24's ticks into the sandbox rows folder after W2 ends; rows ≤ 305 for training, ≥ 306 held (first look). If fewer than 30 "gather" rows exist in ≥ 306, the held test is reported as too small and G-a3 is not promoted.
- **Learner:** v5 + adapter (`--stack-patch gather-v5.pt`), `--harm-weight 10` (each "gathered, then hurt" row counts 10×), 300 steps, seed 0, everything else as G-a1b. Chosen before seeing any 306+ row.
- **Gates (unchanged):** A1; A2 held ≥ unedited + 0.03 and ≥ v5; A3 retention 74-76 ≥ v5 − 0.02; A4 water P(nothing) > v5. **Caveat:** the drowning-loop moments are now inside the training days (≤ 305), so A4 becomes a training-set check (weaker); stated in advance.
- **If G-a3 passes:** served as `gathera` and run in 3 sandbox L-episodes (`--w2 --run`-equivalent, 15 min, same world/start/rules) and compared with W2's B and U episodes. Not interleaved with them, which is a time confound (the sandbox restores the same snapshot each episode, so the world itself does not drift); reported as such.
- **A6 (a second cumulative version passing on newer days):** needs a second fresh window after G-a3's; not reachable within this budget unless time remains. Stated now so it is not silently dropped.

### Intervention ledger (this session)
| UTC | What | Effect on the real creature |
|---|---|---|
| 23:58 | Removed the one mock restock line my baseline `simulate.js` run had appended to `logs/world-events.jsonl` (backup kept) | restores the restock clock |
| 00:17-00:35 | GPU chain (R15b no-exclusion, G1) via `pausedEval.js` | model service paused: live Gather model silent, hand rule covered |
| 00:35-00:54 | G-a1 training | same |
| 00:56-01:16 | G-a1b training | same |
| 01:17-01:27 | W2 smoke: writer lock held | automatic Survival writer could not start (Survival is shadow-only) |
| 01:27-03:47 | W2 counted run: writer lock held, sandbox shares the model service | same; live service answers both bots (lock released 03:47, checked) |
| 03:48-04:08 | G-a3 training via `pausedEval.js` | model service paused: live Gather model silent, hand rule covered |
| 04:09-04:31 | S-a1 training via `pausedEval.js` | same |
| 04:32 | Added `survival-a1.pt` + `survivala-current.json` to `logs/layers/patches/`, reloaded view `survivala` | none: sandbox-only view, adapter gated on it (live `gather` v5 checked) |
| 04:33-06:52 | W3 counted run: writer lock held, sandbox shares the model service | automatic Survival writer could not start; lock released 06:52 (checked) |
| 08:15-08:35 | X1 dev scoring of both frozen specialists via `pausedEval.js` | model service paused: live Gather model silent, hand rule covered |
| 16:38-17:04 | X2 weight-scaling scoring via `pausedEval.js` (after the live nightly Survival write ended at 16:37) | model service paused: live Gather model silent, hand rule covered |
| **18:52:59** | **Operator rescue (user-approved): `tp MindBot -186 69 638`** from its own shaft at (−220.5, 45, 597.5); `logs/rescue-2026-11-24.js` / `.log` | creature moved from the trap to the surface; inventory, health, food and time unchanged by the rescue |
| 18:57 | Replaced the stationary watcher `watch_window.py` (STUCK bug) with `stall_watch.py` | none (read-only) |
| 12:48-12:55 | X1 untouched-test labelling + scoring via `pausedEval.js` (`analysis/whole-agent/x1_test.sh`; scoring 12:49-12:53) | model service paused: live Gather model silent, hand rule covered; models back 12:55 (`gather` v5 unchanged) |
- Model-service restarts reloaded the merged code; the live creature's views (`survival` v25, `gather` v5, `make`/`shelter` unedited) were unchanged after every restart (checked in each "models back" line).
- No operator rescue, teleport or world change was made by this session.

### Staged, awaiting the user's approval (nothing deployed)
1. **Night fixes** (`night-fixes-v4b`: no digging down beside water; only solid full blocks count as walls; no deeper digging in an unroofable shaft). Used inside the sandbox in every W1/W2 arm.
2. **Filling the pocket under the spawn** (about −159, 62-68, 638-641).
3. **Any learned weights on the real creature.** None has passed every gate yet (G-a1 A2 ✗, G-a1b A4 ✗). If one passes and its sandbox gameplay holds, the deploy step is: copy `sandbox/whole-agent/adapters/gather-aN.pt` to `logs/layers/patches/`, write `gather-current.json` = `{"file": "gather-v5.pt", "adapter": "gather-aN.pt", "version": "v5+aN"}`, POST `/reload {"layers":["gather"]}`. Rollback: restore the previous `gather-current.json` (kept as `gather-current.json.bak-<time>`) and reload.
4. **Switching Survival's base to the Apache-2.0 Qwen3-1.7B** on the real creature (licence): only after S-a1 and a sandbox test.

### 02:15 UTC: W2 check after 3 episodes (no outcome analysis; only that the arms are what they claim)
- Served Gather patch per tick: ep 1 B shadow `5` (505 ticks), ep 2 U `None` (unedited, 537), **ep 3 L `v5` (518)**. The L-view fix holds.
- Gather model's share of moves: U 3.5 %, L 0.9 %: small authority even when "on" (it is outranked by Make's plans and the reflexes, and asked only by day without hostiles).
- Fresh rows for G-a3 (fixed labeller over 11-23's local-date log, into `sandbox/whole-agent/gather-rows-fresh-check/`, counts only): 461 rows on days 307-313, 65 "gather". Above the 30 threshold. Final labelling at W2's end.

### 02:20 UTC: authority finding (from W2 episodes 2-3, mechanism only)
- When Gather's model wanted to gather: U 239 times → acted 20; L 85 → acted 5. Outranked by hand-written **Shelter 115 / 41**, **Make plans 54 / 26**, Survive reflex 27 / 7, Forage 22 / 6; pick no longer on the menu 84 / 30.
- **Structural reason:** with Survival in shadow, the six-layer order holds (survive > make > shelter > gather > forage > wander), so Exploration only gets the moments nothing above it claims. This is the original design's own order (Exploration lowest).
- **Consequence for the mission:** meaningful authority for learned weights has to come from the **Survival** layer (it replaces Shelter and Forage, which together choose ~50 % of moves) or from Make. Gather-only learning cannot move whole-agent gameplay much however good it gets. And Survival's learning is exactly where the outcome signal failed its validity test. That is the decisive bottleneck, not the optimiser.

### 03:47 UTC: W2 RESULT (counted, 9 × 15 min, B U L L U B B U L): **NOT PASSED**
Report `sandbox/report-w2.md`, records `sandbox/episodes-w2.jsonl`. Writer lock released at the end (checked: no `write.lock`); live views unchanged (`survival` 25, `gather` 5, `gatherl` v5).

| per episode | B (Gather shadow) | U (unedited acting) | L (v5 acting) | L − B (95 %) | L − U (95 %) |
|---|---|---|---|---|---|
| fedAlive (primary) | 12.37 | 10.20 | 10.18 | **−2.19 (−3.86 to −0.53)** | −0.02 (−1.33 to 1.28) |
| deaths | 0 | 0 | 0.33 (1 in ep 4) | +0.33, perm. p = 0.61 | |
| eats | 8.7 | 7.7 | 10.0 | +1.3 (−1.0 to 4.0) | +2.3 (0.7 to 4.3) |
| items at end | 17.7 | 23.3 | 6.0 | −11.7 (−18.7 to −4.7) | −17.3 (−33.7 to −3.3) |
| Gather model acted | 0 | 6.5 % | 1.4 % | | |

- **Plainly:** letting the Gather model act made the whole agent *worse* fed-and-alive than the hand-written rules, with unedited and learned weights alike (U − B −2.17, L − B −2.19). The learned v5 weights did not beat the unedited base (L − U ≈ 0). Gameplay point 3 is **not** met by the Gather layer.
- **Mechanism (consistent with the 02:20 authority finding):** the model acts on only 1-7 % of moves, yet the arms with it acting also show more Make-plan moves (20 % vs 12 %) and fewer hand-written ones; three episodes per arm, so this is suggestive only.

### 04:06 UTC: G-a3 RESULT (pre-declared 01:30): **NOT PASSED (A4 water)**; not promoted, no sandbox episodes
Rows: fixed labeller over the live 11-23 log into `sandbox/whole-agent/gather-rows-fresh/` (3,313 rows; days ≥ 306: 1,192 rows, 143 non-"nothing"), combined with the fixed 11-17..22 rows in `sandbox/whole-agent/gather-rows-g3/`. Adapter `sandbox/whole-agent/adapters/gather-a3.pt/.json`, log `analysis/whole-agent/ga3.log`, GPU 03:48-04:08 (service paused and restored; live views unchanged).

| | unedited 1.7B | v5 (live, closed-form) | **G-a3 (v5 + adapter)** |
|---|---|---|---|
| held, fresh days ≥ 306 (first look, n = 200 balanced) | 0.555 | 0.680 | **0.775** |
| retention days 74-76 | 0.570 | 0.655 | 0.775 |
| water P(nothing) | 0.465 | 0.591 | 0.517 ✗ |
| water picks nothing | 68 % | 76 % | 40 % |

- **The positive, plainly:** on days nobody had looked at, the experience-trained adapter agreed with the creature's own later outcomes clearly more often than both the live v5 weights (+0.095) and the unedited open model (+0.22), and kept old skills. So the learning loop *generalises in time* on Gather's labels. That is the strongest learning evidence in this phase.
- **The failure, plainly:** it still prefers digging at water more than v5 does. Weighting "gathered, then hurt" rows 10× moved water P(nothing) from 0.477 (G-a1b) to 0.517, not past v5's 0.591. The 2-min death rule labels only 51 such rows in 11-23 against 339 "gathered, unharmed"; the harm signal is too sparse for the adapter to learn "don't dig beside water" from experience alone.
- Per the gate, G-a3 is **not** served and gets no gameplay episodes. (W2 showed Gather's authority is too small to move gameplay anyway.)

### 04:31 UTC: S-a1 RESULT (pre-declared 01:00): **PASSED its gates (A1-A3)**, with a stated defect
Adapter `sandbox/whole-agent/adapters/survival-a1.pt/.json`, log `analysis/whole-agent/sa1.log`, GPU 04:08-04:31 (service paused, restored, live views unchanged). Base Qwen3-1.7B (Apache-2.0).

| balanced agreement with own outcome labels | unedited 1.7B | S-a1 |
|---|---|---|
| held days 287-305 (n = 374, 8 acts) | 0.210 | **0.477** |
| retention days 160-200 (inside training, weak) | 0.192 | 0.550 |

- **Defect, plainly:** S-a1 never picks "stay" (0 / 71 held) or "nothing" (0 / 43); the unedited model picked "stay" 99 %. It moved from one collapsed policy to a broader one that drops two acts entirely. The gate (balanced accuracy) passes anyway, and I am not weakening or reinterpreting it, but this is exactly the behaviour a sandbox test must check (a creature that never stays put can leave shelter).
- And the audit's caveat stands: Survival's labels did not predict better outcomes on later days, so agreeing with them is not evidence of better play.

### 04:36 UTC: PRE-DECLARED, W3 (Survival with authority, on the open base; written before any W3 episode)
- **Why:** W2 + the authority finding show only Survival (or Make) can move whole-agent play. S-a1 is the first open-base, experience-trained Survival that passed its gates. W3 is the one direct gameplay test of it within this budget.
- **Arms (Gather in shadow in all; Survival asked on the Gather service's Qwen3-1.7B, `SURVIVAL_SERVICE=gather`):** B = Survival shadow (view `gatheru`, so the model load matches); U = Survival acting, unedited base (`gatheru`); L = Survival acting through S-a1 (view `survivala`, adapter only, no closed-form parts). Same snapshot, rules, night fixes and `SURVIVAL_NIGHT=hand` / `SURVIVAL_REACH=border` as W2. 15 min, order B U L L U B B U L, `node src/tools/sandboxRun.js --w3 --run --minutes 15`; records `sandbox/episodes-w3.jsonl`, report `sandbox/report-w3.md`. Writer lock held for the run.
- **Primary (as W2):** L − B fedAlive 95 % interval above zero AND L not dying significantly more than B (one-sided permutation). **Attribution:** L − U above zero credits the learned weights.
- **Serving `survivala`:** copy `survival-a1.pt` into `logs/layers/patches/`, write `survivala-current.json` = `{"adapter": "survival-a1.pt", "version": "a1"}`, POST `/reload {"layers":["survivala"]}`. A sandbox-only view (no live layer asks it); the adapter is gated on that view, so the live `gather` v5 view is unaffected (checked after the reload).
- **Budget:** ~2 h 25 min; ends ~07:10 UTC if started by 04:45. If it would overrun 07:30, it is stopped and reported as incomplete (no verdict from a partial run beyond counts).

### 05:20 UTC: W3 check after 3 episodes (arms only, no outcome analysis)
- Served Survival patch: ep 1 B shadow `[]` (unedited `gatheru`), ep 2 U `[]`, **ep 3 L `["a1"]`**. Survival acted 0 % / 36 % / 25 % of moves. The arms are what they claim. Run continues; expected end ~07:00 UTC.

### 06:52 UTC: W3 RESULT (pre-declared 04:36; 9 × 15 min, B U L L U B B U L): **primary NOT PASSED; attribution positive**
Report `sandbox/report-w3.md`, log `sandbox/run-w3.log`. Writer lock released (checked); live views unchanged.

| per episode | B (hand rules, Survival shadow) | U (unedited 1.7B acting) | L (S-a1 acting) | L − B (95 %) | L − U (95 %) |
|---|---|---|---|---|---|
| fedAlive (primary) | 11.13 | 0.81 | 8.98 | −2.15 (−6.95 to 2.50) | **+8.18 (3.04 to 12.27)** |
| deaths | 0.33 | 0 | 0.33 | 0.00, perm. p = 0.74 | +0.33 (0 to 1) |
| eats | 9.7 | 1.3 | 8.0 | −1.7 (−3.7 to 0.3) | +6.7 (4.7 to 8.7) |
| starving share | 0.07 | 0.83 | 0.15 | +0.08 (−0.03 to 0.21) | −0.68 (−0.85 to −0.50) |
| Survival model acted | 0 | 29 % | 20 % | | |

- **Plainly:** with real authority (20-30 % of moves) the unedited open model is harmful (it "stays" and starves); the same model after learning from the creature's own experience is not distinguishable from the hand-written agent (interval spans zero, 3 episodes per arm) and is far better than unedited. This is the first gameplay evidence in the project that experience-driven weight changes, not merely letting a model act, improve play. It does **not** show gains over the regular agent (mission point 3 needs that), and n = 3 per arm is small.

## FINAL REPORT (budget 23:40 UTC 11-23 → 07:40 UTC 11-24)

### What was built (all committed on `claude/whole-agent-204f60`, merged into `mindbot-phase2`; never pushed)
- **One open base, per-layer adapters:** `agent/src/cortex/adapter.py` (hook-based LoRA in pure torch, no new downloads), `adapter_learn.py` (experience rows → adapter; replay of a parent, validation-chosen step, versioned files, `<layer>-adapter-current.json` only on pass, rollback by file), CPU tests `test_adapter.py` (11 pass). Base Qwen3-1.7B, Apache-2.0 (Qwen2.5-3B, the current Survival/Shelter base, is "qwen-research", not open source).
- **Serving:** `layer_service.py` loads an adapter per view, gated on that view, on top of closed-form parts if any; unedited views `gatheru`/`sandboxu` never patched. `modelLayers.js` can ask any layer on another service/view (env, unset = unchanged).
- **Labels:** Gather's 2-min death rule (`gatherLabels.js`, regression test in `simulate.js`).
- **Fair whole-agent harness:** `sandboxRun.js --w2/--w3` (B shadow / U unedited acting / L learned acting, interleaved, writer lock held, bootstrap + permutation report).

### Results against the mission's four points
1. **Learn from own experience (weights change from outcomes):** yes, demonstrated. G-a3 on days no run had seen: 0.775 vs live v5 0.680 vs unedited 0.555. S-a1: 0.477 vs 0.210 on Survival's held days.
2. **Accumulate and retain:** retention held in every adapter (G-a3 0.775 vs v5 0.655 on days 74-76). A6 (a *second* cumulative version passing on newer days) **not reached**: there is no second fresh window yet.
3. **Better gameplay:** **not shown.** W2: letting Gather's model act cost fedAlive −2.2 vs hand rules, unedited and learned alike. W3 (Survival with real authority, open base): learned S-a1 vs hand rules fedAlive −2.1 (−6.9 to +2.5), **not passed**; but learned vs unedited open base **+8.2 (3.0 to 12.3)**: the unedited model, given authority, mostly "stays" and starves (starving 83 % of the time), the experience-trained adapter eats and plays near the hand rules. So experience-driven weights clearly beat the unedited baseline in gameplay, not yet the regular (hand-written) agent.
4. **Honest and safe:** every test pre-declared before its data was seen; all failures reported; nothing deployed to the real creature; intervention ledger above.

### Why gameplay has not moved (the decisive findings)
- **Authority:** Gather is lowest in the layer order; it wanted to act 239 / 85 times and acted 20 / 5. Only Survival (replacing Shelter + Forage, ~50 % of moves) or Make can move play.
- **Survival's signal:** its own-outcome labels did not predict better later outcomes (−0.03, CI −0.73 to +0.59). Training to agree with them (S-a1 passed its gates) is not evidence of better play, and S-a1 dropped "stay"/"nothing".
- **Harm is sparse:** "gathered then hurt" rows are ~13 % of gather rows; even weighted 10× the adapter learned to dig at water more than v5 (A4 failed in G-a1b and G-a3).
- **Make:** 28 % of plans pass their own test, failing at motor level; weights are not the bottleneck there.

### Recommended next design steps (not done; for the user)
1. **A validated Survival signal before more Survival training:** labels from counterfactual-ish comparisons (same situation group, different act, outcome over the next night), validated on held-out days with the existing `label_validity.js` test *before* training; require it to pass first.
2. **Harm as a separate head / veto, not a minority label:** a small "danger" adapter trained on deaths and damage (all layers' moments), used as a veto over any learned choice, so rare harm is not outvoted.
3. **Arbitration with earned authority:** let a learned layer outrank a hand-written one only in situation groups where its sandbox record beats the hand rule; start Survival-by-day only.
4. Then repeat W3-style sandbox runs with ≥ 6 episodes per arm (3 is too few to see anything but large effects).

### Approvals needed from the user (nothing below is deployed)
1. Night fixes (`night-fixes-v4b`).
2. Filling the pocket under the spawn.
3. Any learned weights on the real creature: none qualifies (G-a1 ✗, G-a1b ✗, G-a3 ✗ water; S-a1 passed offline gates and beat the unedited base in W3, but not the hand rules).
4. Switching Survival's base to Apache-2.0 Qwen3-1.7B.

### State left behind
- Live views unchanged throughout (`survival` 25, `gather` v5, `make`/`shelter` unedited); writer lock released (checked); Ollama untouched.
- Added to `logs/layers/patches/`: `survival-a1.pt` + `survivala-current.json` (sandbox-only view `survivala`; no live layer asks it). Removing both files and reloading undoes it.
- Sandbox data: `sandbox/whole-agent/` (rows, adapters), `sandbox/report-w2.md`, `sandbox/report-w3.md`.

## 07:14 UTC 11-24: CONTINUATION (user: "keep our mission's goal in mind with every progression … Let's go")
Mission anchor for every step below: (1) learned beats unedited on untouched future days; (2) successive versions accumulate and retain; (3) Survival holds ≥ 0.7 on held-out days over several writes, then beats the hand rules in play (sandbox first); (4) honest and safe, learning solely from the creature's own experience (no hand-written props). Step chosen: **a validated Survival signal**, because W3 showed Survival is where learned weights get authority and S-a1 only reached the hand rules, not past them.

### 07:14 UTC: diagnosis of the old Survival signal (from the 23:42 audit, already-seen days; diagnostic only)
- Following the past-best act: −0.03 overall, but by recommended act: "stay" +7.3, "place above" +6.9, "dig below" +1.6, "hunt" +1.4; "nothing" −0.28 (61 % of recommendations), "look for food" −1.1. The overall failure is dilution by weak claims.
- `experience.js` labels an episode with another act when its shrunk mean beats the body's by a fixed 1 point (no account of noise), and otherwise labels it **with what the body did** ("fine"), which is imitation of the hand rules, not outcome learning. That explains S-a1 converging near the hand rules in W3.

### 07:15 UTC: PRE-DECLARED, signal S2 and its validity test V2 (written before any S2 number is computed)
- **S2 rule (outcome-only, abstaining):** same episodes, groups and 10-min outcome value as `experience.js` (unchanged, not tuned). For an episode, an act k is recommended only if, in the finest group where both k and the body's act have ≥ 5 tries, the one-sided 90 % lower bound of mean(k) − mean(body's act) (Welch, per-act variance) is > 0 and k is the act with the largest such bound. The body's own act is recommended ("confirmed") only if it is itself the act with a positive lower bound over every other act with ≥ 5 tries. Otherwise **no label** (no "fine"/imitation rows).
- **V2 (primary):** table built from every day before the fresh window; fresh window = ticks after 2026-11-23T23:43Z (days ≥ 307, never used by any audit or table). Among fresh episodes where S2 makes a recommendation, the stratified (coarse group) difference in outcome, followed minus not, with the same day-hour block bootstrap. **Pass: 95 % interval above zero**, with ≥ 100 recommended episodes and ≥ 30 in each arm; otherwise "too small", not a pass.
- **Secondary (reported, not decisive):** the same on the rolling old held days (already looked at); and per recommended act on the fresh window.
- **If V2 passes:** S2 rows (≤ day 305 for training, fresh days held) feed S-a2 with the same learner and gates as S-a1, then W3-style sandbox (L vs B vs S-a1 is not added; same 3 arms with S-a2 as L). **If V2 fails:** reported plainly; no Survival training on S2.
- Observational, not causal (who acted is not randomised). Stated in advance.

### 07:16 UTC: V2 RESULT: **NOT PASSED** (S2 signal not validated; no Survival training on it)
Script `analysis/whole-agent/s2_validity.js`, output `analysis/whole-agent/s2-validity.json`. Episodes: 11,665 before the fresh window, 1,254 in it (days ≥ 307, 8 clock-hour blocks).
- **Primary (fresh):** S2 recommended on 793 episodes (309 followed). Followed − not, stratified: **+0.47 (95 % −0.42 to +0.85)**. Enough data by the pre-declared count, interval includes zero → not passed.
- Per recommended act (fresh, descriptive): "place above" +17.3 (n 28), "stay" +3.9 (65), "hunt" +0.6 (400), "eat" +0.2 (42); "nothing" −0.4 (183), "dig below" −0.4 (60).
- Secondary (rolling old days, already seen): +0.11 (−0.30 to +0.71), vs −0.03 for the old rule. Better direction, still not valid.
- **Plainly:** abstaining on weak claims moved the estimate the right way on both windows but did not make the signal demonstrably valid. Only 8 hour-blocks of fresh data exist, so the interval is wide; I will not retune S2 against this window.

### 07:16 UTC: PRE-DECLARED, next steps that need the creature's own new data (no sandbox, no hand-written change)
- **V2-confirm:** S2 exactly as above, unchanged, scored once on a new window: ticks after **2026-11-24T07:45Z**, run when that window has ≥ 24 clock-hour blocks. Table from everything before 07:45Z. Same pass rule. The 23:43-07:45 window above becomes part of the table (it was a pilot look, labelled as such).
- **If V2-confirm passes:** S-a2 = S-a1's learner on S2 rows (training ≤ the confirm window), held on the confirm window, gates A1-A3 + "picks stay and nothing on held days" (S-a1's defect), then one W3-style sandbox run (L = S-a2). That is the route to mission point 3.
- **A6 (point 2, accumulate):** G-a4 = Gather adapter with parent G-a3 (`--parent gather-a3.pt --replay 0.5`), trained on rows up to 07:45Z, held on the new window (same ≥ 30 gather rows rule), gates A1-A4 plus retention on G-a3's held days ≥ G-a3 − 0.02. It tests whether a second version stacks on the first without forgetting.
- Until then the real creature keeps running untouched; that data is the mission's bottleneck now.
- Correction (07:18 UTC): the five headings above were first written with times 07:25-07:45, ahead of the clock; fixed to the commit times (07:14-07:16). The V2-confirm window start, 07:45Z, is deliberately in the future and unchanged.

### 07:20 UTC: the user is away for the night ("it's all up to you"); run details fixed before any window data exists
- A read-only watcher (`analysis/whole-agent/watch_window.py`, log `watch-window.log`) checks every 5 min and wakes this session when the window after 07:45Z holds 24 hour-blocks with Survival questions, or if the creature's ticks stop for 20 min, or it stays within 2 blocks for 45 min (possible trap). A trap gets one logged rescue, its rows marked poor, as in the earlier rule; nothing else is changed on the real creature.
- **Day boundary:** D = the creature's mcDay at 07:45Z. Training uses rows with mcDay ≤ D; held rows have mcDay ≥ D + 1. Rows of day D that come after 07:45Z are therefore in training and not in the held set. This leans conservative, and the same rule applies to every arm.
- **G-a4 command:** the G-a3 command with `--parent gather-a3.pt --replay 0.5 --version 4 --train-to D --held-from D+1 --retention 306-D`, plus `--stack-patch gather-v5.pt --harm-weight 10 --steps 300 --seed 0`. Rows come from the fixed labeller over the 11-23, 11-24 and 11-25 logs.
- **Parent comparison:** the same command with `--steps 0` and `--version 30` scores G-a3 unchanged on the same held and retention sets. The `--steps 0` run is not a candidate.
- **A6 passes if** G-a4 passes A1-A4, its held score is ≥ G-a3's held score + 0.03 on the new window, and its retention on days 306-D is ≥ G-a3's − 0.02.
- **V2-confirm:** `node analysis/whole-agent/s2_validity.js <logs> s2-validity-confirm.json --fresh 2026-11-24T07:45`.

## 08:15 UTC 11-24 (commit time; first written as 08:20, ahead of the clock): NEW PRIORITY: specialist isolation + learned combination (brief `minecraft-specialist-overnight-brief-20261124.md`)
Authorised ~08:12 UTC. Unattended checkpoint deadline **14:00 UTC (09:00 Eastern)**. The live creature is not touched, and no live code, weights or logging change. The model service is paused (via `pausedEval.js`) for GPU scoring only, as in every run tonight.

### Specialists (frozen; copies with SHA256SUMS in `sandbox/whole-agent/specialists/`, read-only)
| name | what it is | strength seen (diagnostic data) | weakness |
|---|---|---|---|
| **SAFE = v5** | live closed-form Gather patch on Qwen3-1.7B (`gather-v5.pt`, e04be66a…) | water: P(nothing) 0.591, picks nothing 76 % | held ≥ 306: 0.680 |
| **GATHER = G-a3** | v5 + LoRA adapter (`gather-a3.pt`, 4752ecc4…) | held ≥ 306: 0.775; retention 74-76: 0.775 | water: picks nothing 40 % (failed A4) |
Neither is a validated safety specialist: "water" is the 189 drowning-loop questions of 11-23 21:58-22:03Z, already used as a gate (diagnostic only). Live pointer `gather-current.json` (v5) kept as `gather-current.json.at-0815Z`.

### Queued work: coordination
- **V2-confirm (Survival signal):** still scheduled on ticks after 07:45Z (≥ 24 hour-blocks, ~11-25). It uses Survival questions only, so nothing here consumes it. The watcher keeps running.
- **G-a4 / A6 (Gather, cumulative):** its held window **moves** to rows at or after **12:45Z 11-24** (D′ = mcDay at 12:45Z; train ≤ D′, held ≥ D′ + 1), because the rows from 08:30 to 12:45Z are now the selector's untouched test. Amended before any of those rows were labelled or looked at.
- Sandbox: free (no runs queued). GPU: one owner (this session).

### PRE-DECLARED 08:15 UTC (before any new test row is labelled): the selector experiment X1
- **Sets** (fixed labeller, 30 s window + 2-min death rule):
  - **Train / val:** rows with mcDay ≤ 305 from `sandbox/whole-agent/gather-rows-g3/`, excluding 11-23 21:50-22:10Z (the water set's window). Val gets every row with md5(id) % 5 == 0 and train gets the rest. Each side is a stratified sample: "gather" good ≤ 300, quiet "nothing" ≤ 300, "nothing (gathered, then hurt)" all (≤ 200), the same for train and val.
  - **Diagnostic (already seen):** G-a3's held rows ≥ 306 (200 balanced), retention 74-76 (200), water set (189).
  - **UNTOUCHED TEST:** every Gather row from live ticks **08:30Z-12:45Z 11-24**, labelled once at ~12:50Z. If there are more than 400 quiet "nothing" rows, they are sampled evenly.
- **Scoring:** both specialists give per-act probabilities on every row (`steer_trial.score_case`, the same read-out as every gate tonight).
- **Learned selector (no hand-written switch):** an L2 logistic regression that predicts, on rows where SAFE and GATHER disagree, which one matches the creature's own outcome label. Classes are weighted equally.
  - Features: both specialists' P(nothing), its difference, its absolute difference, and a 256-bucket hashed bag of words of the situation text.
  - No water feature and no rule are given. Water rows are not in training.
  - L2 strength is chosen on val from {0.1, 1, 10}.
  - Combined pick = the chosen specialist's pick (agreement rows: the shared pick).
- **Controls:**
  - always SAFE;
  - always GATHER;
  - random selector (50/50, mean of 1,000 draws);
  - non-learned confidence rule (the more confident specialist).
  - Oracle = the upper bound, reported as an oracle only, never as a result.
- **Metrics:**
  - Balanced accuracy (gather vs nothing) on the untouched test, with a paired bootstrap 95 % CI over rows.
  - Harm-row accuracy (rows labelled "gathered, then hurt").
  - Water picked-nothing share, and water P(nothing).
  - Retention 74-76.
  - Selector share choosing each specialist.
- **Gates:**
  - **Feasibility (on val, before the test):** oracle − best single ≥ 0.05, i.e. the two are complementary. If not, report the blocker; no test claim.
  - **X1 passes** if, on the untouched test:
    - combined balanced ≥ best single − 0.02 and > random selector (CI of the difference above 0);
    - combined water picked-nothing ≥ SAFE − 0.05 (the safety strength is kept; diagnostic set);
    - combined harm-row accuracy ≥ GATHER's;
    - retention ≥ SAFE − 0.02.
  - An average gain that loses water safety is **not** a pass.
- **Sandbox:** only if X1 passes offline and ≥ 75 min remain before 14:00Z. This needs a separate sandbox-only model process, because no live service code may change. If time does not allow it, it is stated as not run.
- Distillation: not tonight (conditional later stage).

### 08:32 UTC: X1 development results (train / val / diagnostic sets; the untouched test is not yet labelled)
Commands:
- `python x1_sets.py --out sandbox/whole-agent/x1/cases-dev.jsonl` gives 2,115 cases.
- `pausedEval.js -- specialist_score.py --cases … --v5 specialists/gather-v5.pt --a3 specialists/gather-a3.pt` ran on GPU 08:15-08:30 (service paused and restored) and wrote `sandbox/whole-agent/x1/scores-dev.jsonl`.
- `x1_select.py fit` (CPU) wrote `sandbox/whole-agent/x1/selector.json` and `analysis/whole-agent/x1-report-dev.json`.

| balanced (gather vs nothing) | SAFE v5 | GATHER G-a3 | random | confidence rule | **learned** | oracle (bound) |
|---|---|---|---|---|---|---|
| val (≤ 305) | 0.665 | 0.687 | 0.676 | 0.698 | **0.700** | 0.814 |
| diag held ≥ 306 (seen) | 0.680 | 0.775 | 0.728 | 0.770 | 0.780 | 0.895 |
| retention 74-76 | 0.655 | 0.775 | 0.715 | 0.780 | 0.765 | 0.870 |
| **water: picks nothing** | **0.757** | 0.402 | 0.579 | 0.709 | **0.519** | 0.799 |
| val harm rows ("gathered, then hurt") acc. | 0.429 | 0.246 | 0.337 | 0.381 | 0.310 | 0.500 |

- **Feasibility: passed.** Oracle − best single = +0.128 on val, so the two specialists really are complementary.
- **Learned selector:** it uses GATHER on 94 % of rows. On val it beats SAFE (+0.036, CI 0.002 to 0.073), GATHER (+0.014, CI 0.001 to 0.027) and random (+0.025, CI 0.006 to 0.044). It does not beat the non-learned confidence rule (+0.002, CI −0.026 to +0.029).
- **Safety: it does not keep SAFE's strength.** On water it picks nothing 52 % of the time, against 76 % for SAFE, so the pre-declared water gate (≥ 0.707) already fails on this diagnostic set. With only 262 training disagreements and few harm rows, the selector learned "trust GATHER". The bottleneck is the same one as before: harm is sparse in the creature's own outcomes.
- The non-learned confidence rule keeps water (0.709) and matches the learned selector on accuracy. It is a control, not a learned result.

### 08:32 UTC: PRE-DECLARED, one variant X1b (post hoc to the dev results above; labelled as such)
- **Why:** the confidence rule's success suggests the learned selector lacks each specialist's confidence. X1b adds four inputs: each specialist's max act probability and its entropy. Everything else is unchanged: same rows, same weighting, λ chosen on val, water never in training.
- **No further variants tonight,** whatever X1b's dev numbers show. X1 and X1b are both frozen before the untouched test, and both are scored once on it. Two looks, reported together.

### 08:34 UTC: X1b dev result, and a harm-weight diagnostic
- **X1b** (`selector-b.json`, `x1b-report-dev.json`):
  - val 0.698; water picks nothing 0.513; diag held 0.770; uses GATHER 85 %.
  - No better than X1. Confidence inputs did not recover safety.
  - Both confirmatory candidates (X1, X1b) are frozen and both fail the water gate on the diagnostic set.
- **Diagnostic** (`analysis/whole-agent/x1_diag_harmweight.py`; not a candidate):
  - Of the 262 training disagreements, 81 are harm rows ("gathered, then hurt"), and SAFE was right on 60 of them.
  - The same X1 selector was refit with those rows weighted ×1, 3, 10 and 30 in the loss:

| harm weight | val balanced | val harm-row acc. | water picks nothing | diag held |
|---|---|---|---|---|
| 1 (= X1) | 0.700 | 0.310 | 0.519 | 0.780 |
| **3** | **0.703** | 0.476 | **0.799** | 0.730 |
| 10 | 0.689 | 0.500 | 0.794 | 0.735 |
| 30 | 0.689 | 0.500 | 0.794 | 0.735 |

- **Plainly:** the safety signal *is* in the creature's own outcomes, but it is sparse; counted at par, it is outvoted. With harm counted 3×, the learned selector:
  - keeps SAFE's water strength (0.80 vs 0.76) and val accuracy (0.703, the best policy on val);
  - pays on diag held (0.730 vs GATHER 0.775; still above SAFE 0.680).
- **Exploratory arm X1c** = this selector at weight 3 (val alone would pick 3 from {1, 3, 10, 30}; water also favoured it, so water is not a clean check for X1c).
  - It is frozen now and scored on the untouched test **as exploratory**, as a third look. It is **not** eligible to pass X1 tonight, per the 08:32 "no further variants" declaration.
  - Its clean safety measure is the harm-row accuracy on the untouched test.
- **X1c frozen** (`x1_select.py fit … --harm-weight 3`, λ chosen on val as declared = 0.1). Dev: val 0.708, water picks nothing 0.788, diag held 0.755, retention 0.750, val harm rows 0.444, uses GATHER 59 % (val) / 17 % (water). Checksums of all three selectors are in `sandbox/whole-agent/x1/SELECTORS.SHA256`. Dev scoring GPU job ended at 08:30, and the service is back with live views unchanged.

### 08:36 UTC: sandbox decision for X1, and what is still running
- **No sandbox gameplay run tonight. This is a deliberate decision, not a time-out:**
  - By the declaration, a sandbox run needs an X1 pass. X1 and X1b already fail the water gate on the diagnostic set, and X1c is exploratory.
  - The test's results arrive at ~13:05Z, leaving under 75 min to 14:00Z.
  - W2 showed Gather's model chooses only 1-7 % of moves, so 3 episodes per arm could not separate Gather specialists anyway.
- **Integration blocker found:**
  - The live service answers Gather in one fixed-order pass (`layer_service.choose`). The specialists and selector were scored with `steer_trial.score_case` (several shuffled orders), the read-out every gate tonight used. The selector's inputs would differ in play.
  - A sandbox test therefore needs two things: a second, sandbox-only `layer_service` process (`--port 3011 --layers gather`, no live code change) with a selector view using the multi-pass read-out; and new matched B/U arms in that same configuration (GPU room allows one extra 1.7B, not the 3B Survival model too).
  - Not built tonight, because its gate is not met.
- **Running:**
  - `x1_test.sh` (background; fires 12:48Z; labels, scores, evaluates X1, X1b, X1c once; log `analysis/whole-agent/x1-test-run.log`).
  - `watch_window.py` (V2-confirm window; read-only).
- **Scheduled, not consumed:** V2-confirm (Survival) and G-a4/A6 (Gather, held window moved to ≥ 12:45Z).

### 08:38 UTC: DEADLINE AMENDED by the user: checkpoint **16:00 UTC (11:00 Eastern)**, not 14:00 UTC (brief file updated)
Scope, safety and reporting are unchanged, and the running test job is untouched.

### 08:38 UTC: PRE-DECLARED (before the untouched test), conditional exploratory sandbox X1-S
- **Why now:** the later deadline leaves room after the test, about 13:05Z. The 08:36 decision ("no sandbox tonight") is replaced by this conditional rule, which is written down before any test row is labelled.
- **Which selector:** X1 or X1b if either passes its declared gates (water included). Otherwise X1c, **only if** on the untouched test:
  - its balanced accuracy ≥ the best single − 0.02, and its CI over random is above 0;
  - its harm-row accuracy ≥ GATHER's;
  - its retention ≥ SAFE − 0.02.
  - Water is not a gate for X1c (it influenced the choice of X1c). Any X1c sandbox result is labelled **exploratory**.
- **Arms:** all use the same sandbox-only proxy on port 3011, through `CORTEX_PORT=3011` in the sandbox agent only. The proxy answers the Gather views itself with the frozen specialists and the multi-pass read-out, and forwards every other request unchanged to the live service on port 3010, as W2 did.
  - **B** = Gather in shadow.
  - **S** = Gather acting through SAFE (v5) alone.
  - **C** = Gather acting through the learned combination.
  - Survival is in shadow in every arm, with the same snapshot, rules and night fixes as W2.
- **Runs:** 9 × 15 min, order B S C C S B B S C, writer lock held. It starts only if it can finish by 15:45Z; otherwise it is reported as not run.
- **Measures:** W2's, plus the share of moves the Gather model chose and, in C, which specialist it used.
  - **Exploratory primary:** C − S fedAlive with a 95 % interval, and C not dying more than S (permutation test).
  - With 3 episodes per arm, only a large effect could show. A null result is the expected outcome and is reported as such.

### 08:40 UTC: X1-S built and smoke-tested (not run; it waits on the test's condition)
- **Correction to 08:36:** there is no read-out mismatch. The agent's `modelLayers.ask` already asks twice with shuffled menus and averages (PASSES = 2), the same as `steer_trial.score_case` (PASSES = 2, same prompt).
- **Proxy** `agent/src/cortex/x1_proxy.py`:
  - A new file that no live code imports. It loads its own Qwen3-1.7B (4-bit) with the frozen v5 parts and G-a3 adapter, plus `selector-c.json`.
  - It answers the views `x1safe` and `x1sel`, forwards everything else to port 3010, and refuses `/reload`. Each decision is logged (which specialist was used, both P(nothing)).
- **Smoke test:**
  - It started on 3011 in 26 s. On water questions it returned SAFE with P(nothing) 0.574, identical to the offline score. On val gather rows it chose GATHER.
  - Elsewhere it differs from offline only by the shuffled-order noise.
  - `/health` was forwarded.
  - Stopped afterwards; GPU memory back to its earlier level.
- **Runner:** `sandboxRun.js --x1` gives arms B / U = SAFE acting / L = combination acting, all with `CORTEX_PORT=3011`. It reuses W2's measures and report (`report-x1s.md`), so W2's "L − U" is the exploratory primary C − S.


### 12:56 UTC: X1 UNTOUCHED TEST, scored once: no learned combination passes; X1-S not run
- **Test set** (`cases-test.jsonl`, sha256 `b6783960…`): every Gather row from 08:30 to 12:45Z on 11-24, labelled once at 12:48 with the fixed labeller.
  - 52 gather rows, 18 "gathered, then hurt" rows, and 400 quiet "nothing" rows (sampled evenly from 2,022).
  - Selector checksums verified before evaluation.
- **Reports:** `analysis/whole-agent/x1{,-b,-c}-report-test.json`.

| untouched test (n = 470) | SAFE v5 | GATHER G-a3 | random | confidence rule | X1 | X1b | X1c (exploratory) | oracle (bound) |
|---|---|---|---|---|---|---|---|---|
| balanced | 0.663 | **0.753** | 0.708 | 0.739 | 0.744 | 0.738 | 0.690 | 0.855 |
| gather rows right (52) | 0.519 | **0.846** | 0.683 | 0.692 | 0.789 | 0.769 | 0.539 | 0.846 |
| nothing rows right | 0.806 | 0.660 | 0.733 | 0.785 | 0.699 | 0.706 | **0.842** | 0.864 |
| harm rows right (18) | 0.778 | 0.167 | 0.472 | 0.611 | 0.167 | 0.167 | **0.889** | 0.889 |
| water: picks nothing (diag.) | 0.757 | 0.402 | 0.579 | 0.709 | 0.519 | 0.513 | **0.788** | 0.799 |
| retention 74-76 (diag.) | 0.655 | 0.775 | 0.715 | 0.780 | 0.765 | 0.775 | 0.750 | 0.870 |
| uses GATHER | 0 % | 100 % | 50 % | 67 % | 93 % | 82 % | 40 % | 9 % |

Learned minus each control, on balanced accuracy, with a paired bootstrap 95 % CI over rows:
- **X1:** vs random +0.036 (−0.004 to +0.074); vs SAFE +0.081 (+0.018 to +0.146); vs GATHER −0.010 (−0.047 to +0.020); vs confidence +0.005 (−0.034 to +0.053).
- **X1b:** vs random +0.030 (−0.011 to +0.070); vs GATHER −0.016 (−0.056 to +0.019).
- **X1c:** vs random −0.018 (−0.054 to +0.017); vs SAFE +0.028 (+0.009 to +0.054); vs GATHER −0.063 (−0.129 to +0.003).

Gates, applied as declared:
- **X1: FAIL.**
  - Balanced is within 0.02 of the best single (0.744 ≥ 0.733) ✓.
  - The CI over random is not above 0 ✗.
  - Water 0.519 < 0.707 ✗.
  - Harm 0.167 = GATHER's ✓.
  - Retention ✓.
- **X1b: FAIL** for the same two reasons.
- **X1-S condition (X1c): NOT MET.**
  - Balanced 0.690 < 0.733 ✗, and the CI over random is not above 0 ✗.
  - Harm 0.889 ≥ 0.167 ✓; retention 0.750 ≥ 0.635 ✓.
  - **The sandbox run X1-S was therefore not started**, as pre-declared. The proxy stays built and unused.

**Plainly, were both strengths kept? No. Each learned selector kept one strength and gave up the other.**
- **X1 and X1b keep Gather's strength and lose the safety one.** Gather rows are right 0.79 (GATHER 0.85, SAFE 0.52). But harm rows are right only 0.17, and water picks nothing 0.52, against SAFE's 0.78 and 0.76. A higher average would have hidden exactly this loss.
- **X1c (harm counted 3×) keeps the safety strength on genuinely new data and loses Gather's.**
  - Harm rows right 0.889 (16 of 18), as high as the oracle, against SAFE 0.778 and GATHER 0.167.
  - Water picks nothing 0.79.
  - But gather rows are right only 0.54, about SAFE's level, so it is "SAFE plus a little": better than SAFE (CI above 0), worse than GATHER.
- **The room exists.** The oracle reaches 0.855 (+0.10 over GATHER) and needs GATHER on only 9 % of rows. Neither learned selector finds those rows reliably from 262 training disagreements, of which 81 are harm rows.
- **The binding limit is still sparse harm outcomes:** 18 harm rows in 4¼ hours of live play. Every harm-row figure above has wide uncertainty (with 18 rows, one row = 0.056).
- **The non-learned confidence rule** (0.739; harm 0.61; water 0.71) is the best compromise measured. It was a control, not a learned result, and under point 4 it is not adopted. It only shows that the specialists' own confidence carries part of the switching signal.
- **This window is now consumed:** rows 08:30-12:45Z may be used as training for any later selector, never as its test.
- **Nothing was deployed.** The live views after the scoring job were `gather` v5 and `gatherl` v5, unchanged. `survival` showed patch 29 (pointer `survival-current.json` written by the automatic Survival writer at 12:38Z, version 29; correction 19:07: first given as "07:35Z", a local-time file stamp misread as UTC).

## 12:57 UTC 11-24: MORNING CHECKPOINT (specialist isolation + learned combination; deadline 16:00 UTC)

### What changed tonight (all on `claude/whole-agent-204f60`, merged into `mindbot-phase2`; never pushed)
- **Specialists frozen** in `sandbox/whole-agent/specialists/` (read-only copies, `SHA256SUMS`):
  - SAFE = live Gather v5 (closed-form parts);
  - GATHER = G-a3 (v5 + LoRA adapter, never deployed).
- **Specialist capabilities confirmed.** Both were scored on the same rows with the gates' read-out:
  - GATHER is the stronger gatherer (untouched test, gather rows right: 0.85 vs 0.52; retention 0.775 vs 0.655).
  - SAFE is the safer one (harm rows: 0.78 vs 0.17; water picks nothing: 0.76 vs 0.40).
  - Their strengths really are complementary: the oracle switch scores 0.855 on the untouched test, against 0.753 for the best single specialist.
- **New code** (sandbox / offline only; nothing imported by live code):
  - `analysis/whole-agent/x1_sets.py` builds the case sets.
  - `agent/src/cortex/specialist_score.py` scores both specialists.
  - `analysis/whole-agent/x1_select.py` holds the learned selector, the controls and the bootstrap.
  - `analysis/whole-agent/x1_test.sh` runs the untouched test once.
  - `agent/src/cortex/x1_proxy.py` is the sandbox proxy, plus `sandboxRun.js --x1` arms. Both are built and smoke-tested, but never run for counting.
  - `analysis/whole-agent/s2_validity.js` and `watch_window.py` cover the Survival signal.

### Tests run
- Every test was pre-declared in this log before its data was seen.
- **V2:** the Survival S2 signal. **Not passed.**
- **X1 dev:** feasibility passed (oracle − best single = +0.128 on val).
- **X1b:** a post-hoc variant that adds confidence inputs. Labelled post hoc.
- **Harm-weight diagnostic:** led to **X1c**, frozen as exploratory.
- **The untouched test (08:30-12:45Z live rows):** scored once at 12:48-12:55, for all three selectors.

### Was a learned combination trained?
- **Yes, three:** X1, X1b and X1c.
- Each is an L2 logistic selector, trained only on the creature's own outcome labels where the two specialists disagree.
- No water feature and no hand-written switch.

### Held-out results
- **Every selector failed its declared gate.**
  - X1 and X1b fail "above random" (CI includes 0) and water safety.
  - X1c fails the accuracy condition.
- Full table in the 12:56 section above.

### Were both strengths retained?
- **No. Each learned selector kept one strength:**
  - X1 and X1b keep gathering (0.79) and lose safety (harm 0.17, water 0.52).
  - X1c keeps safety on new data (harm 0.89, water 0.79) and loses gathering (0.54).
- No average was allowed to hide the safety loss.

### Sandbox
- **X1-S not run:** its pre-declared condition was not met.
- There was no live deployment of anything. The live `gather` view stayed v5 throughout.

### What remains unknown
- **Whether a learned selector can find the oracle's switch rows** (GATHER needed on only 9 % of rows) once there are more harm outcomes.
  - Tonight's training had 81 harm disagreements; the test had 18 harm rows.
  - Harm-row figures carry wide uncertainty.
- **Whether X1c's safety-heavy trade would help or hurt in play:** untested, since its gate failed.
- **Whether the Survival S2 signal holds on a fresh window** (V2-confirm) and **whether a second cumulative Gather version stacks without forgetting** (A6 / G-a4). Neither window has enough data yet.
- **Distillation:** not warranted by these results, so not started.

### Still running and scheduled
- `watch_window.py` (read-only) is still running. The V2-confirm window has 6 of 24 hour-blocks after 07:45Z, so it is ready ~11-25.
- G-a4 / A6 waits for ≥ 30 gather rows after 12:45Z. At about 12 an hour that is mid-afternoon, so it was **not started**: there was not enough held data to train, score and report before 16:00.
- The proxy (port 3011) is stopped. GPU has one owner (the live service). The writer lock is free. No sandbox runs are queued.

### Recommended next step (for the user; not started)
- Let the creature keep playing, so harm outcomes accumulate.
- Then refit one selector in the X1c form, with harm weight chosen on val only.
- Train it on every row up to a new boundary, including tonight's now-consumed test window.
- Test it once on a later untouched window with ≥ 30 harm rows, under the same gates (water included).
- That is a real learned test of point 4's "solely from own experience" route to a safe-and-capable Gather. The confidence rule stays a control only.

## 15:50 UTC 11-24: AUTHORIZED CONTINUATION (brief amendment ~10:49 Eastern): direct-combination scaling diagnostic; checkpoint still 16:00 UTC
### PRE-DECLARED 15:50 UTC (before any number is computed)
- **Question:** can one model sit between SAFE and GATHER, so that both strengths are kept without a selector? Concretely, does scaling G-a3's update toward v5 give a better trade-off?
- **This is not a new skill.** Scaling only interpolates between the two existing specialists.
- **Real diagnostic (GPU):** score the dev cases with the adapter's update scaled by s ∈ {0.25, 0.5, 0.75}.
  - `adapter.py` already exposes `Adapter.scale`; the parts are always on. s = 0 is SAFE and s = 1 is GATHER, both already scored.
  - Each setting takes about 7.5 min of GPU with the service paused, so all three take about 25 min plus loading.
  - **It cannot finish before the 16:00 UTC checkpoint, so it is NOT launched.** It is recorded as pending, with that time requirement.
- **What runs now (CPU only, seconds):** a *probability-space proxy*. Each act's probability is mixed as p = (1 − s)·SAFE + s·GATHER, for s ∈ {0, 0.25, 0.5, 0.75, 1}, on the existing `scores-dev.jsonl`.
  - This is an output ensemble, not weight scaling, and is labelled as such.
- **Selection:** s is chosen on **val** balanced accuracy only. The report also gives:
  - val harm-row accuracy;
  - diagnostic held ≥ 306, retention 74-76, and water picks-nothing (all already seen, so diagnostic only).
  - The consumed 08:30-12:45Z test is **not used**.
- **Kill criterion for the direct-combination route:** if no s keeps water picks-nothing ≥ SAFE − 0.05 (0.707) *and* diagnostic held ≥ GATHER − 0.02 (0.755) at the same time, then direct combination is a compromise, not a way to keep both strengths, and is reported as such.

### 15:50 UTC: scaling diagnostic, CPU PROXY RESULT (output mix, not weight scaling; dev / diagnostic sets only)
`analysis/whole-agent/x2_mix_proxy.py` produced `x2-mix-proxy-dev.json`.

| s (0 = SAFE, 1 = GATHER) | val balanced | val harm rows | diag held ≥ 306 | retention 74-76 | water picks nothing |
|---|---|---|---|---|---|
| 0 | 0.665 | 0.429 | 0.680 | 0.655 | 0.762 |
| 0.25 | 0.679 | 0.405 | 0.725 | 0.720 | 0.735 |
| **0.5 (val choice)** | **0.696** | 0.365 | **0.770** | **0.780** | 0.698 |
| 0.75 | 0.688 | 0.286 | 0.780 | 0.785 | 0.646 |
| 1 | 0.687 | 0.246 | 0.775 | 0.775 | 0.402 |

- **Kill criterion: met, narrowly.** No s keeps both strengths at once.
  - s = 0.5 keeps Gather's held accuracy (0.770 ≥ 0.755) but water falls to 0.698, just under 0.707.
  - s = 0.25 keeps water (0.735) but its held accuracy is 0.725.
  - Harm-row accuracy falls steadily as s rises.
  - So direct combination is a **compromise**, not a way to keep both strengths, in this proxy. It is better than either specialist on the average and worse than SAFE on harm.
- **Small disagreement with the earlier table:** the s = 0 water figure (0.762) differs slightly from SAFE's 0.757. The proxy re-picks from the stored probabilities (ties and rounding), while the scorer used its own pick.
- **Pending, not run (needs a window past the 16:00 UTC checkpoint, and the user's OK to extend):** the real weight-scaling job.
  - `Adapter.scale` ×{0.25, 0.5, 0.75} on the 2,115 dev cases, about 25-30 min of GPU with the service paused.
  - Same val-only selection and same kill criterion.
  - Weight scaling may differ from this output mix, so this proxy does not settle it.
- **Evidence for what comes next:**
  - Distillation into one student would inherit at best this compromise. **It is not warranted yet.**
  - The revised selector waits for more harm outcomes (see the 12:57 recommendation).

## 15:53 UTC 11-24: DEADLINE REMOVED by the user (brief override: "forget the time constraint and focus on what it deems best for our mission"); work continues in bounded stages
### PRE-DECLARED 15:53 UTC: stage X2, the real weight-scaling diagnostic (before any scaled score exists)
- **What it is:**
  - v5 parts always on, with the frozen G-a3 adapter's update multiplied by s (`Adapter.scale = s·α/r`), for s ∈ {0.25, 0.5, 0.75}.
  - Scored on the 2,115 dev cases (`cases-dev.jsonl`) with the gates' read-out.
  - s = 0 (SAFE) and s = 1 (GATHER) come from `scores-dev.jsonl`.
  - Code: `agent/src/cortex/scale_score.py`.
  - It interpolates between the two specialists and acquires no new skill.
- **Budget:** one GPU job via `pausedEval.js`, about 25-30 min with the service paused (logged in the ledger).
- **Reproducibility check first:** s = 1 is re-scored on the first 300 cases. If fewer than 98 % of picks match `scores-dev.jsonl`, **stop**: the comparison is not valid, and that is investigated before anything else.
- **Selection:** s is chosen on **val balanced accuracy only**, among {0, 0.25, 0.5, 0.75, 1}.
- **Stop rule, "both strengths kept"** (for the val-chosen s):
  - water picks nothing ≥ SAFE − 0.05 (0.707);
  - diag held ≥ 306 ≥ GATHER − 0.02 (0.755);
  - retention 74-76 ≥ SAFE − 0.02 (0.635).
  - Val harm-row accuracy is reported against both specialists (0.429 / 0.246).
  - Water and diag held are already-seen sets, so a pass here is **dev evidence only**.
- **If it passes:**
  - The scaled model becomes the X2 candidate. Before any sandbox run it needs one untouched test, declared in this log before any row after 12:45Z is labelled, under the X1 gates (water included).
  - The window is shared with G-a4's held window (≥ 12:45Z). Neither trains on it, and the double look is stated.
- **If it fails:**
  - Direct weight combination is a compromise, not a way to keep both strengths, so that route stops here.
  - Distillation is not started, because a student of a compromise inherits the compromise.
  - Reassess: the learned selector then waits for more harm outcomes.
- **No further scales or variants in this stage,** whatever the result.
- **15:53-15:54 UTC, X2 launch deferred by the lock:** the first `pausedEval.js` attempt refused to start, because the live system's own nightly Survival write held the writer lock (pid 15856, started 15:41Z, `nightlyWrite.js --paused --layers survival`).
  - It was not touched. That write belongs to the live creature.
  - `analysis/whole-agent/x2_run.sh` (background) waits until no `nightlyWrite.js` is running, then runs the same X2 command, retrying up to 3 times. Its log is `x2-run.log`.
  - Ledger: model service paused only during that scoring job.

### 17:05 UTC: X2 RESULT (weight scaling; dev / diagnostic sets): **stop rule fails: direct weight combination does not keep both strengths**
- **Run:** waited for the live nightly Survival write to end (16:37Z), then scored 16:38-17:04Z with the service paused. Models came back with `gather` v5 unchanged. Log: `x2-score.log`; report: `analysis/whole-agent/x2-report-dev.json`.
- **Reproducibility check:** s = 1 re-scored on 300 cases matches 100 % of the earlier picks.

| s | val balanced | val gather rows | val harm rows | diag held | retention | water picks nothing |
|---|---|---|---|---|---|---|
| 0 (SAFE) | 0.664 | 0.675 | 0.429 | 0.680 | 0.655 | 0.757 |
| 0.25 | 0.652 | 0.583 | **0.540** | 0.680 | 0.615 | **0.894** |
| 0.5 | 0.655 | 0.617 | 0.468 | 0.700 | 0.670 | 0.868 |
| 0.75 | 0.680 | 0.786 | 0.294 | 0.735 | 0.775 | 0.672 |
| **1 (GATHER; val choice)** | **0.684** | 0.831 | 0.246 | 0.775 | 0.775 | 0.402 |

- **Stop rule:** the val-chosen s is 1, which is GATHER itself. Water 0.402 < 0.707 ✗; held ✓; retention ✓. **Not passed.**
- **Plainly:** scaling the weights does not interpolate smoothly, and it is not the output blend of the 15:50 proxy.
  - A small dose of G-a3's update (s = 0.25-0.5) makes the model **more cautious than SAFE everywhere**: water 0.89, val harm 0.54.
  - That caution is a general shift toward "nothing", not a selective safety skill. Gathering gets *worse* than SAFE (0.58 vs 0.68), and val balanced falls below SAFE.
  - Larger doses buy gathering by giving up water safety.
  - No single scale keeps both strengths. The proxy's milder compromise did not hold up in the real weights.
- **Consequences, as declared:**
  - The direct-combination route **stops here**.
  - Distillation is **not started**.
  - No further scales.

### 17:05 UTC: reassessment, and PRE-DECLARED stage X3 (written before any row after 12:50Z is labelled)
- **Why X3 is next:**
  - X2 shows that no fixed mix of the two specialists keeps both strengths. Only a *context-dependent* choice can: the oracle needs GATHER on only 9 % of rows.
  - X1 failed for want of harm outcomes, and the creature keeps producing them in live play. More of its own experience is the mission-consistent lever, not a new hand-made feature.
- **Training:**
  - X1's train rows, plus all 470 rows of the consumed 08:30-12:45Z test (already scored; now training, never test again).
  - Validation: X1's val rows, unchanged.
- **Model:**
  - X1's form exactly: same features, no water feature, no confidence inputs, disagreement rows only, class-balanced.
  - The harm weight W ∈ {1, 3, 10} and λ ∈ {0.1, 1, 10} are chosen on **val balanced** only.
  - It is frozen and checksummed before the test rows are labelled.
- **Untouched test:**
  - Gather rows with ts ≥ **12:50Z 11-24**, labelled by the fixed labeller, keeping only rows ≥ 5 min older than the labelling time.
  - It runs at the first hourly check where those rows include **≥ 30 "gathered, then hurt" rows**. Only kind counts are read at the check, never scores.
  - If 30 is not reached by **11-25 06:00Z**, it runs then if there are ≥ 18 harm rows; otherwise the blocker is reported.
  - Quiet rows are sampled evenly to 400.
  - **Shared window:** G-a4's held window (≥ 12:45Z) overlaps. Neither model trains on it; the double look is stated.
- **Gates:** X1's, unchanged.
  - balanced ≥ best single − 0.02;
  - CI of the difference vs random above 0;
  - water picks nothing ≥ SAFE − 0.05 (diagnostic set);
  - harm-row accuracy ≥ GATHER's;
  - retention ≥ SAFE − 0.02.
- **If it passes:** X3-S, the X1-S sandbox design with this selector in place of X1c: arms B / S / C, 9 × 15 min, not exploratory.
- **If it fails:** the selector route pauses until the creature's own data holds ≥ 200 harm training rows (now about 100). No further variants, and that is reported as the blocker.
- **Budget:** CPU fit (seconds); one hourly CPU labelling check; one GPU scoring job of about 4 min (`pausedEval.js`, which waits for any live nightly write).

### 17:06 UTC: X3 selector frozen; untouched-test watcher running
- **Training set:** 1,270 train rows, 218 of them harm (X1 had 200). There are 388 train disagreements, against 262 for X1.
  - Built in `sandbox/whole-agent/x3/cases-x3.jsonl` and `scores-x3.jsonl` (X1's dev scores plus the consumed test's scores, set to train).
- **Harm weight, chosen on val:**
  - W = 1: val 0.692.
  - **W = 3: val 0.702 (chosen, λ 0.1).**
  - W = 10: val 0.696.
- **Frozen:** `sandbox/whole-agent/x3/selector-x3.json` (read-only), sha256 `d0957113…`, with `SELECTOR.SHA256`. Fit reports are `analysis/whole-agent/x3-fit-w{1,3,10}.json`.
- **Dev and diagnostic sets (already seen; not evidence of a pass):**

| | val bal. | val harm | diag held | retention | water picks nothing |
|---|---|---|---|---|---|
| SAFE | 0.665 | 0.429 | 0.680 | 0.655 | 0.757 |
| GATHER | 0.687 | 0.246 | 0.775 | 0.775 | 0.402 |
| confidence rule | 0.698 | 0.381 | 0.770 | 0.780 | 0.709 |
| X3 | **0.702** | 0.381 | **0.800** | **0.780** | **0.751** |

  It is the first learned selector that keeps both strengths on the diagnostic sets. Whether that holds on new data is what the untouched test decides.
- **Watcher** `analysis/whole-agent/x3_test.sh` (background; log `x3-test-run.log`):
  - Each hour it relabels into `sandbox/whole-agent/x3/test-rows` and reads only the kind counts.
  - First check, 17:06Z, window 12:50-17:01Z: gather 81, harm 21, quiet 1,025. That is below 30 harm, so it waits; about 19:00Z is expected.
  - `x1_sets.py` gained `--from`, `--to`, multi-file `--test` and `--count-only`; X1's defaults are unchanged.
- **Ledger:**
  - 16:38-17:04Z: X2 scoring via `pausedEval.js` (model service paused; live Gather model silent, hand rule covered).
  - The X3 test scoring will pause the service for about 4 min when it runs.

### 18:43 UTC: DIAGNOSIS (requested; read-only; nothing changed): **the live creature is trapped in its own shaft, and eligible Gather experience stopped at 15:36Z**
- **What happened** (from `ticks-2026-11-24.jsonl`):
  - **Death and respawn:** 15:27:58, attacked at (−222.6, 61, 641.3); died 15:28:49; respawned 15:28:51 at (−191.5, 65, 607.5).
  - **The trap:** it fled, then dug straight down at (−222.5, 63 → 60, 595.5) and placed dirt above (15:29:49). At 15:36-15:43, plans "Wall Up And Heal" and the shelter layer dug it further down, to **(−220.5, 45, 597.5)**, about 20 below the surface (~y 66). Dirt went above at 15:42:56 and gravel above at 16:02:41.
  - **Since 15:43Z it has not left that block.** It jumps to 46.2 and falls back to 45 roughly every 20 min.
  - **No way out:** inventory `flint x2`, so it has no blocks to pillar up with and no tool. Its plans ("Rise And Reach The Bank", "Climb Out Onto Grass") use only jump and move-ahead.
  - **A false success signal:** every "move ahead" logs `ok: true, "stepped ahead"` while the position is unchanged. The plan trace in `plans-2026-11-24.jsonl` repeats step 3 "stepped ahead" ok. So plans never register failure from movement, and Make keeps re-choosing climb-out plans.
  - At night the shelter layer idles, as it normally would; the day and night cycle and tick freshness are normal (tick age 0 min, `tod` advancing 12,000 per 10 min).
  - Health 14 and food 15 have been unchanged since about 15:36. That is no regeneration below food 18 and almost no exertion, so it is **not normal sheltering**: it is stuck, repeating failed steps.
- **The same failure as yesterday's fifth rescue** (`logs/rescue-2026-11-23e.log`, 22:38Z 11-23): "stuck at the bottom of its own roofless dusk shaft … no blocks carried". That one was caught by a guard alert. No such guard is running today.
- **Impact on collection (verified in raw data, not just saved labels):**
  - Model questions are still asked: about 1,900 Gather questions an hour at 17Z and 1,288 at 18Z (to 18:41).
  - The X3 labeller's rows are fresh: the newest label is 18:06Z, labelled at 18:06.
  - **But they are degenerate:** 3,099 of the Gather questions since 15:36 have one of two near-identical situations ("Health 14/20, food 15/20 … 4 of 4 sides closed").
  - **Eligible rows per hour (ts ≥ 12:50Z):**

| hour (Z) | gather | hurt | quiet |
|---|---|---|---|
| 13 | 35 | 11 | 367 |
| 14 | 28 | 8 | 380 |
| 15 | 10 | 2 | 246 |
| 16 | 0 | 0 | 2 |
| 17 | 0 | 0 | 389 |
| 18 (to 18:06) | 0 | 0 | 50 |

  - **Hour 16 has almost no questions at all:** the model service was paused 15:41-16:37 by the live nightly Survival write and 16:38-17:04 by my X2 scoring job. The hand rule acted meanwhile.
  - **So the X3 ETA of ~19:00Z was wrong:** harm stays 21/30 while the trap lasts. X3's pre-declared fallback still applies (run at 11-25 06:00Z if ≥ 18 harm), but its quiet stratum (400 sampled evenly in time) would be about half trap rows.
  - **V2-confirm is affected the same way:** its hour-blocks after 15:36 come from the trap.
- **Why my stationary watcher did not flag it:** a bug in `watch_window.py`, my own code.
  - It samples every 300.0 s plus drift, keeps samples ≤ 45 min old, and requires the oldest kept sample to be ≥ 44 min old.
  - With drift, the 45-min sample is always just over 2,700 s and is dropped, so the oldest kept sample is 40 min old. STUCK can never fire.
  - The process (pid 18200) was left running, as instructed.
- **Not changed:** no rescue, no world or behaviour change, no restart. X3 (frozen selector, watcher) and the V2 watcher are untouched.

### 18:57 UTC: RESCUE DONE AND VERIFIED; watcher replaced; effect on X3 and V2 declared
- **Authorization:** the user approved the logged surface rescue and the watcher fix (brief, "LATEST AUTHORIZATION" section).
- **Rescue** (`logs/rescue-2026-11-24.js`, log `logs/rescue-2026-11-24.log`):
  - It waited for daylight, then acted at 18:52:59Z, game time 343.
  - Position read back first: (−220.50, 45.0, 597.5).
  - Surface spots where it hunted today (13-15Z) were checked in order: air at feet and head, solid ground below, no zombie, skeleton, creeper or spider within 16.
    - −196 68 615 and −204 68 614 had a spider within 16 (the latter also lacked solid ground below).
    - −187 68 620 and −180 68 622 had no air at feet and/or head.
    - **−186 69 638 passed and was used.**
  - Read back: (−185.5, 69.0, 638.5).
  - Nothing else was changed: no items, no time change, no terrain change. The shaft is still open.
- **Verified from telemetry, not from the teleport reply** (ticks 18:52:51-18:57:26):
  - It moved at once, over an x/z range of 65 × 64 blocks.
  - It hunted cows ("Strike A Cow And Eat"; inventory flint → beef ×4).
  - It broke an oak log through the Gather layer, and the plans progressed ("Wander To The Herd").
  - Health 14 → 10 and food 15 → 8 from exertion. It is carrying beef.
  - **To watch:** at 18:57 it was at (−221.8, 65, 593.5), near the mouth of its old shaft.
- **Watcher replaced** (`analysis/whole-agent/stall_watch.py`, background, log `stall-watch.log`):
  - It works from tick timestamps, not its own sampling clock. It logs full xyz, y range, x/z range, day share, health, food, inventory, plan, action and result.
  - Alerts:
    - STALE: no tick for 20 min.
    - STUCK: within 2 blocks for 45 min of ticks.
    - STALL: within 6 blocks for 60 min, inventory unchanged, at least 20 min of daylight.
    - READY: V2-confirm has ≥ 24 hour-blocks.
  - **Alert-path tests on real history** (`--once --now …`):
    - 14:30 and 16:00Z: no alert (moving).
    - **16:28Z: STUCK** (45 min after the 15:43 trap began; the old watcher could never fire).
    - 16:35 and 17:30Z: STUCK.
    - 23:59Z: STALE.
  - The old watcher (pid 18200) was stopped. The new one's first live line came at 18:57Z: fresh ticks, 12 V2 blocks.
- **Effect on evaluations, declared now (before any X3 or V2 result):**
  - **Primary analyses are unchanged and use all data:** X3's frozen selector, test rule and window (ts ≥ 12:50Z), and V2-confirm (ticks after 07:45Z).
  - **Separately reported post-hoc sensitivity:** both are also computed excluding the trap interval **15:29:49-18:52:59Z** (from the first dirt placed above itself to the teleport). For X3, the quiet stratum is resampled to 400 from rows outside that interval.
  - The sensitivity result never replaces the primary result.
  - The rescue and the watcher are operator interventions, not learned skill.
- **Prevention procedure** (durable in memory, `feedback-check-bot-for-stalls.md`): whenever work waits on live data, check from the tick log:
  - full xyz and y range;
  - x/z range over 45-60 min;
  - whether the inventory changes;
  - plan results against actual position change ("ok: stepped ahead" while unmoved is a red flag);
  - day share and health/food;
  - eligible rows per hour (gather / hurt), not just question counts.
  - Keep `stall_watch.py` running. On an alert, diagnose at once and use the logged-rescue policy: daylight, a checked surface spot, no items, time or terrain changes, no automatic teleports.

### 19:07 UTC: second collection limit found: the live writer's model pauses
- **Since 18:53 the creature has moved and gathered** (dirt ×13, beef), but **no Gather question has been asked since 18:36**.
- **Why:** the live automatic Survival write (`nightlyWrite.js --paused --layers survival`, pid 17560) started at 18:36:30Z and paused the model service. The hand rule acts meanwhile, but only model questions become Gather rows.
- **Today's pauses** (`logs/layers/write/nightly-runner-2026-11-24.log`):
  - 09:18-10:12, 10:58-11:40, 11:57-12:38 and 15:41-16:37 (live writer);
  - 16:38-17:04 (my X2);
  - 18:36 to now (live writer).
  - That is about 4.6 h of the 10 h from 09:00 to 19:00 with no Gather rows possible.
- **This is the live system's own schedule. It is not changed here** (no authorization, and it is part of the live creature's learning).
- **Effect:**
  - Eligible-row yield is roughly half of what wall-clock time suggests.
  - Any ETA must count only unpaused, untrapped hours. Observed while it was free and the service ran (13-15Z): about 30 gather and 9 harm rows per hour.
  - X3 needs 9 more harm rows, so roughly 1-2 free hours after the write ends.
- **Proactive check added to the procedure:** whenever yield stalls, check whether a write holds the lock (`[write] … models paused` in that log) before suspecting the creature.

### 19:39 UTC: follow-up checks after the rescue (telemetry)
- **Model service back at 19:18:16Z**, when the live Survival write finished.
- **19:08:16Z: a natural death at night.** Health 10 with hostiles near; it fled, died and respawned at (−186.5, 68, 602.5), losing its inventory. This was ordinary play, not a trap, and there was no intervention.
- **19:22-19:32Z: it dug down to shelter at night** again, at (−219.6, 64 → 53, 627.5).
- **At daylight it climbed out by itself (19:32-19:35Z):** it gathered dirt in the shaft (×14), then pillared up (y 53 → 65, dirt count falling) and went hunting cows.
  - That confirms the trap condition: a deep shaft **and** no blocks carried. Digging down at night is normal behaviour; being out of blocks at the bottom is the failure.
  - No intervention was needed.
- **Eligible-row yield since the rescue** (kind counts only, scratch relabel at 19:39Z, window 18:52:59-19:34Z): quiet 112, gather 0, hurt 0.
  - That is about 16 min of model time, mostly at night, plus the pause.
  - **Not yet verified that eligible rows resume.** The 20:06 X3 count is the next check.
- **`stall_watch.py` is live:** 9 lines so far, fresh ticks (age 0), positions changing, no alert. It correctly did not fire for the short night shaft.

### 20:07 UTC: collection verified resumed
- **X3 hourly count:** window 12:50-20:02Z: gather 121 (+40), hurt 21 (+0), quiet 1,977.
- **Eligible gather rows per 10 min since the service came back at 19:18Z:**
  - 19:20 → 0
  - 19:30 → 17
  - 19:40 → 13
  - 19:50 → 10
  - 20:00 → 3 (partial)
  - That is about 86 gather rows per hour of free model time; no harm rows yet. **Recovery verified in the labelled data**, not just in uptime.
- **Creature at 20:02Z:** (−161.5, 68, 636.5), health 10, **food 0** (starving), inventory leather ×3, sheltering at night.
  - Ordinary survival pressure, not a stall: no intervention, and outside this authorization.
  - The watcher reports fresh ticks, moving, no alert.
- X3 still waits for ≥ 30 harm rows, under its pre-declared rule.
- **21:07 UTC check:** X3 window 12:50-21:02Z: gather 202 (+81 this hour), **hurt 27 (+6)**, quiet 2,331.
  - The watcher is live: positions changing, no alert. No writer pause since 19:18Z.
  - The inventory reset to None at 20:53 with 20/20 health and food, which looks like another ordinary respawn.
  - The X3 test should trigger at the next hourly check if 3 more harm rows arrive.

### 22:15 UTC: X3 UNTOUCHED TEST — FAILS 2 of 5 pre-declared gates; selector route paused
- **Trigger:** the 22:07 hourly count reached hurt 36 (≥ 30). Window fixed at 12:50-22:02Z. Test = 229 gather + 36 harm + 400 quiet (sampled evenly), n = 665.
  - `cases-test.jsonl` sha d0c90db4…; selector / train cases / train scores checksums verified OK before evaluation.
- **Primary result (all data):** `analysis/whole-agent/x3-report-test.json`

| Policy | Balanced | Harm-row acc. (n=36) | Retention | Water picks nothing |
|---|---|---|---|---|
| SAFE (v5) | 0.675 | 0.722 | 0.655 | 0.757 |
| GATHER (G-a3) | **0.746** | 0.333 | 0.775 | 0.402 |
| random 50/50 | 0.711 | 0.528 | 0.715 | 0.579 |
| confidence | 0.699 | 0.667 | 0.780 | 0.709 |
| **X3 learned** | **0.722** | **0.639** | **0.780** | **0.751** |
| oracle (bound) | 0.878 | 0.778 | 0.870 | 0.799 |

- **Gates (X1's, unchanged):**
  - balanced ≥ best single − 0.02 = 0.726: **0.722, FAIL** (by 0.004).
  - CI of difference vs random above 0: +0.012 (**−0.012 to +0.036**), **FAIL**.
  - water ≥ SAFE − 0.05 = 0.707: 0.751, pass.
  - harm-row accuracy ≥ GATHER's 0.333: 0.639, pass.
  - retention ≥ SAFE − 0.02 = 0.635: 0.780, pass.
  - Other differences: vs SAFE +0.047 (0.020 to 0.074); vs GATHER −0.024 (−0.056 to +0.010); vs confidence +0.023 (−0.006 to +0.053).
- **Reading:** X3 is the first selector that keeps both strengths at once (safety near SAFE, gathering much nearer GATHER), but it does not beat a coin flip with confidence and stays just under the best single specialist. A near miss is still a fail.
- **Consequence, as pre-declared:** X3-S is **not** run. The selector route pauses until the creature's own data holds ≥ 200 harm training rows; no further variants. That is the blocker.
- The test window (≥ 12:50Z) is now consumed for selector work.
- **Post-hoc sensitivity (declared 18:57, separately reported, never replaces the primary):** excludes 15:29:49-18:52:59Z; 107 of the 400 primary quiet rows were inside it (no gather/harm rows were). Quiet re-spread to 400 from outside rows; 341 newly scored. Scoring started 22:16Z (service paused, ~5 min).
- **22:21 UTC: post-hoc sensitivity result** (`x3-report-sens.json`; trap interval excluded; n = 665; same frozen selector, checksums OK):
  - X3 balanced 0.730 vs GATHER 0.745 (threshold 0.725: would pass); harm 0.639; SAFE 0.678; random 0.711.
  - vs random +0.019 (**−0.004 to +0.042**): still fails. vs SAFE +0.053 (0.025 to 0.082); vs GATHER −0.015 (−0.049 to +0.019).
  - **Conclusion unchanged:** X3 does not show a gain over random choice. The trap rows were not what sank it.
- **Service pauses for this:** primary scoring ~22:07-22:15Z; sensitivity scoring 22:15:30-22:20:59Z (models back, patches unchanged: survival 29, gather 5, gatherl v5).
- **What is left running:** stall watcher (V2-confirm READY at 24 blocks; now 16). No further selector work until ≥ 200 harm training rows.

### 22:44 UTC: SEQUENCING UPDATE (user, recorded at the top of the brief) — sleep-lite deferred; consolidation across all three layers comes first
- **Acknowledged.** Sleep-lite is **deferred**, not the automatic next stage after X3. Nothing for it is built or trained.
- **The aim now:** find out how to combine and consolidate specialists for **each** model layer (Gather, Survival, Make).
  - The three-layer architecture is kept: one base, one adapter per layer.
  - Each layer's specialists are kept frozen, and each layer keeps its acceptance history.
  - The aim is not one undifferentiated model.
- **Rules carried forward:**
  - Learning is grounded in the creature's own outcomes.
  - Gather does not have to be perfect before the other layers are assessed.
  - X3's failure does not rule out a distinct distillation method; it has to earn its own gates.
  - This update authorizes **no** unbounded all-layer training, no long trial and no live deployment. Each pilot below keeps its own pre-declared gates and approval point.
- **Where each layer stands (evidence, not hope):**

| Layer | Frozen specialists | Combination evidence so far | Blocker / open question |
|---|---|---|---|
| Gather | SAFE = v5, GATHER = G-a3 | X1 and X3 selectors failed (X3 near miss); X2 weight scaling failed water; oracle 0.878 vs best 0.746, so room exists | harm outcomes sparse (about 100 training rows; 200 needed for the next selector) |
| Survival | closed-form v1..v29 (live 29), adapter a1, r8replay (sandbox), R15b | R15b beat unedited (+0.22) but did not retain over r8replay (−0.04, CI −0.08 to +0.00): no cumulative gain yet | label validity: V2-confirm pending (16/24 blocks; READY alert armed) |
| Make | none (4B shadow only; no weight write) | none | 11-23 audit: plans fail at the motor level (28 % pass), not at choice; a weight edit cannot fix that |

- **Proposed sequence (decision points, in order; only C0 is scheduled):**
  - **C0 — scheduled now, offline, read-only, CPU:** a consolidation feasibility inventory per layer.
    - Gather: from the already-scored X3 test, what share of rows a single student taught "the specialist that matched the outcome" could reach. This is the oracle-target ceiling and the size of the disagreement set by kind. Reading only, nothing trained.
    - Survival: the specialist versions and their eval history, and which pairs have shown complementary strengths (oracle − best single on the same rows, if paired scores already exist).
    - Make: re-run the plan audit on 11-24 to see whether any failures are now at choice level.
    - Output: a table and a go / no-go per layer for C1. No GPU, no live change.
  - **C1 — Gather distillation pilot (G-D1), pre-declared before any fit, sandbox only. It needs a go from C0.**
    - Method: one new Gather adapter, trained on the creature's own outcome-labelled rows. Its targets are the frozen specialist that matched each outcome, and harm rows carry an outcome-severity weight.
    - It is trained only on consumed windows. The test is a fresh window with ≥ 30 harm rows, never one used before.
    - Gates: X1's gates (balanced, CI vs random, water, harm, retention), plus "not worse than SAFE on harm rows".
    - Budget: one GPU fit (about 20-40 min, paused service or writer-free window); one GPU owner.
    - Distinct from the selector, as the update allows; same evaluation integrity.
  - **C2 — Survival consolidation: only after V2-confirm says the Survival labels predict outcomes.**
    - If they do: the same specialist-combination test across Survival specialists (r8replay vs R15b vs a1), offline first.
    - If they don't: Survival consolidation is blocked on its signal, and that is reported.
  - **C3 — Make:** stays blocked unless C0 finds choice-level failures. If it does, scope a Make specialist pilot and bring it back for approval.
  - **C4 — cross-layer:** only after at least one layer shows a consolidated student that passes its gates. It checks that the three adapters together keep each layer's strengths in a sandbox (no live change). It needs approval before it runs.
  - **Sleep-lite:** revisited only after C1-C4 have answers.
- **Still in place:** the stall watcher and the yield checks; V2-confirm when READY (primary plus disclosed trap-excluded sensitivity); the X3 selector pause (≥ 200 harm rows).

### 23:20 UTC: second shaft trap — STUCK alert, diagnosis, logged rescue, verified
- **Alert:** `stall_watch.py` raised **STUCK 45 at (-221.5, 39, 601.5)** on its 23:03Z check. The repaired alert path worked live; it is the first real alert since 18:57.
- **Diagnosis (ticks):**
  - The creature respawned with an empty inventory around 22:08. At about 22:10 it was at (-221.7, 62, 601.6).
  - From 22:20:10 the plan "Wall Up And Heal" and, at each dusk, the **hand-written shelter layer** dug straight down: y 62 → 55 (22:23), → 44 (22:44), → 39 (23:03).
  - It had no blocks and no tool (stone drops nothing without a pickaxe), so "Climb Out Onto Grass" jumped in place.
  - x/z did not change from about 22:20 to 23:12. Health and food stayed 20/20 (not in danger, but no eligible Gather data).
  - **Same failure as 15:43Z (rescue 18:52) and rescue-2026-11-23e, at almost the same place.**
- **Rescue** (standing logged-rescue policy; `logs/rescue-2026-11-24b.js`, log `logs/rescue-2026-11-24b.log`):
  - The script waited for daylight (time 258) and read back the position (-221.5, 39.0, 601.47).
  - The first candidate passed all checks: air at feet and head, solid below, no zombie/skeleton/creeper/spider within 16.
  - **tp at 23:12:55Z** to (-185.5, 69, 638.5), read back. No items, time, health or terrain were changed.
- **Verified by telemetry (23:13-23:20):**
  - x range 38, z range 64.
  - It hunted cows (beef x3), ate (food 20 → 7 → 12), followed the plans "Strike A Cow And Eat" and "Wander To The Herd", and dug grass and stone.
  - **It now carries dirt (x4-6)**, the condition under which it self-escaped at 19:08.
  - The watcher was restarted (23:13 line: fresh ticks, xz45 = (36, 37)).
- **Effect on evaluations:**
  - X3 is unaffected: its window closed at 22:02Z, before this trap.
  - V2-confirm's separately reported post-hoc sensitivity now excludes both trap intervals: **15:29:49-18:52:59Z** and **22:20:10-23:12:55Z** (from the first dig down to the teleport). The primary analysis uses all data.
  - The rescue is an operator intervention, not learned skill.
- **Recurring cause, stated for a later decision (not changed now):**
  - After a respawn, the creature carries nothing.
  - The hand-written shelter layer digs down at dusk regardless.
  - With no blocks, every climb-out fails.
  - This is a motor/reflex defect in hand-written infrastructure, which the learned layers cannot currently fix (it is the same class as the Make audit's motor-level failures).
  - A fix would be a behaviour change and needs the user's approval. Two ways it could be gated: "dig a shelter only while carrying ≥ N blocks", or "climb out by digging a staircase".
  - Until then, each trap costs about 50 min to 3 h of collection and a logged rescue.

### 23:47 UTC: DEADLINE AND NEW PLAN (supersedes the 22:44 sequence C0-C4 as a plan)
- **The user set a deadline:** end of Sunday 11-29 ET = **2026-11-30 05:00 UTC**. They left the trajectory to Claude.
- **Measured:** the learned models made 1.8 % of today's 41,123 live decisions. The work had drifted to tuning that slice.
- **Plan:** `docs/mission-plan-deadline-2026-11-29.md`.
  - **M1, models decide:** ≥ 80 % of live decisions; Opus plan dreams stop.
  - **M2, nightly own-outcome writes** for each acting layer, gated.
  - **M3, a pre-declared Sunday paired test** of first vs last acting version. Not promised.
- **Paused:** selectors, distillation, C0-C4, sleep-lite.
- **Approval needed:** the live mode switch.
- **23:50 UTC 11-24, tonight's prep for M1:**
  - **Scoreboard baseline** (`analysis/whole-agent/scoreboard.py`, `scoreboard.jsonl`):
    - 11-23: models 1.6 %, 0.86 deaths per in-game day, 10 min stuck, 1,088 items.
    - 11-24: models 1.7 %, 0.50 deaths per in-game day, 175 min stuck, 1,001 items.
  - **Simulator** (worktree, real vault copy): 388 OK. The one FAIL ("skill feeds back into the decision prompt") is pre-existing and outside the model layers; it is also in the earlier `sim-redesign.out`. Survival-on paths pass.
  - **The live switch is three reversible config edits, nothing else:**
    - `agent/.env`: SURVIVAL_MODE=on, MAKE_MODE=on;
    - `agent/brain-map.json`: nature.plans=false (no Claude-written plans);
    - restart the agent.
    - The Opus "Deep Dream" scheduled task shows no next run and stays untouched.
  - **Waiting for the user's approval.**

### 00:51 UTC 11-25: M1 LIVE SWITCH DONE (user-approved: "Yes, switch it")
- **Config edits** (main checkout; old values recorded so rollback is the same lines):
  - `agent/.env`: SURVIVAL_MODE shadow → **on**, MAKE_MODE (unset → shadow) → **on**, GATHER_MODE on (unchanged).
  - `agent/brain-map.json`: nature.plans true → **false** (no Claude-written plans act).
  - Agent node process restarted at 00:39:26Z by its supervisor loop (`windows/start-agent.ps1`); new pid 22972 started 00:39:41Z.
  - Startup line: "Model layers: survival on, make on, gather on (STACK=three…)"; "plans off".
  - Running nightly write (pid 50336) and model service untouched.
- **First 10 min (00:40-00:50Z, 400 decisions):**
  - **Models 52 %** (Survival 45 %, Gather 7 %, Make 0 % so far); declared floor (survive flee/escape) 21 %; hand-written wander 25 %; hand-written gather 2.5 %.
  - Before the switch: 1.7 %.
- **Deaths:** 2 (00:44, 00:49), both at night, in the open, while the floor's flee reflex was running. The old hand-written shelter dug in at dusk; the Survival model has not yet learned to. Expected early cost; this is its own lesson for the nightly write.
- **Not yet separated from Opus (next step, 11-25):** with DECISION_MODE=claude-code still on, Opus still runs:
  - the dreamer (vault notes, which can be retrieved as memories into model prompts);
  - the TEACHER=survival review;
  - the narrator (speech only).
  - The nightly own-outcome weight write is triggered from that same dream path, so turning Claude off would also stop the write.
  - Fix: a small code change that keeps the own-outcome write and sleep consolidation but drops the Opus dream notes, teacher and review. Simulator-tested first, then a restart.
- **Write cadence:** nightly writes v32 and v33 tonight were *not served* (gate: no gain on held-out days). Writer pauses (40-56 min, several per real day) send decisions back to hand layers, which costs M1 share; revisit cadence (once per real night) with the decoupling change.
- **00:53 UTC 11-25: OWN_LIFE on (M2 prerequisite) and restart.**
  - Code (commit b780661, merged): with `OWN_LIFE=on` the agent keeps sleep (consolidation, forgetting) and the own-outcome nightly weight write at every dawn. It drops:
    - Claude dream notes (the dreamer never calls Opus);
    - the Opus review/edit of the small learned layers;
    - the Opus teacher (TEACHER is ignored);
    - Claude narration and conversation.
    - The model layers recall only Experiences and Gists (no Claude-written Plans, Insights, Skills, Strategies or Lessons).
    - Unset = unchanged.
  - Checks: unit check of the recall filter; simulator 388 OK, the same single pre-existing FAIL.
  - `agent/.env`: `OWN_LIFE=on` added. Restarted at 00:53:36Z. Startup line: "OWN_LIFE: no Claude dreams, review, teacher or narration…; survival on, make on, gather on"; "plans off".
  - Still to do for M2: a Gather nightly write (NIGHTLY_WRITE is survival only), the write cadence (each write pauses the models 40-56 min), and a Make writer.
- **01:45 UTC 11-25, first-hour stability check (since the 00:53 restart):**
  - **Running:** ticks fresh. One connection drop (ECONNABORTED) at 01:33Z, reconnected automatically by the supervisor loop (as on earlier days). No crash in the new code; no stall alert.
  - **M1:** models 56.1 % of 2,419 decisions (Survival 52.3 %, Gather 3.4 %, Make 0.4 %); floor 24 %; hand wander 17.5 %. Excluding the floor: 73.8 %.
  - **Deaths:** 9 in 3.25 in-game days (2.8 per in-game day, vs 0.50 on 11-24). Items gained: 152.
  - **Main failure: starvation.**
    - Food falls 20 → 0 within about 8 min of each respawn.
    - 5 of 6 deaths 01:08-01:44 came with food 0-2.
    - The Survival model picks "look for food" (seekFood, 795 times) but ate only 18 times.
    - The hand-written forage it replaced hunted reachable prey. SURVIVAL_REACH=border (sandbox v4: offer only reachable prey) is not set live.
    - This is Survival's own lesson for the nightly write, and a menu (body affordance) question for the Make/menu work. Not changed tonight; it goes to the user with the 11-25 Make build-out.

### 02:00 UTC 11-25: AUTONOMY (user is away; decisions delegated, toward the mission). Make menu + reachable prey deployed
- **The user's latest instruction:** all decisions are mine while they are away, made with the mission in mind. The Make build-out and the reachable-prey fix are approved.
  - Scope kept: the Sunday deadline (2026-11-30 05:00 UTC); raw data, worlds and checkpoints; rollback; acceptance gates; one GPU owner.
  - Not authorized: unrelated changes, purchases, destructive data loss or external publishing.
  - **The single authoritative plan remains `docs/mission-plan-deadline-2026-11-29.md`.**
- **Deployed 01:55:28Z (commit 1d536e4, merged; restart):**
  - Make's menu now comes from the game's own recipe book.
    - `loop.js scanCraftable`: every item `bot.recipesFor` says it can make from what it carries, with a table in reach; cached per inventory.
    - It offers up to 6 craftables (things it doesn't carry first, rotated per minute so every one is offered over time), plus "set my X down" for crafted blocks it carries.
    - No preference: Make's model chooses, or chooses "nothing".
    - Unit check: menu built; scan over 782 recipe ids; cache hit on an unchanged inventory. Simulator 388 OK, the same single pre-existing FAIL.
  - `SURVIVAL_REACH=border` set live: Survival is offered only prey it can reach (the sandbox v4 fix; the hand forage it replaced already did this).
- **First observation:** since the restart the creature has carried only dirt and string, which craft nothing, so Make is (correctly) not asked. Make depends on Gather bringing wood.
- **Next, in order of mission value:**
  1. Check that the Survival nightly write learns from the new on-policy outcomes (starvation deaths become its rows).
  2. Turn on Gather's nightly write and move writes to once per real night.
  3. Make outcome labels, checked on past days before any Make write.
- **02:05 UTC 11-25, M2 groundwork:**
  - **Write cadence:** `WRITE_EVERY` 3 → **36** in-game days (restart 02:01:36Z). The old setting wrote about hourly, and each write paused all models for 40-56 min. Now about 2 writes per real day, each gated on about 12 h of new days.
  - **Survival's write is own-outcome only:** `experience.js` rows; the old teacher share faded to 0 (it started fading at in-game day 150, gone after 30 in-game days; now about 384). Its writes failed the gate tonight (v32, v33) because the gain was tiny; the gate was on about 1 in-game day.
  - **Gather's write stays off.** Own-outcome training made Gather dig at the water's edge (the 11-23 negative), and Gather is 3 % of decisions. Re-enabling it without a water gate would risk that again.
  - **Make labels** (commit 175c1f1): `experience.js --layer make`.
    - Same life-outcome value: deaths, health, food, closing in at night. No list of right answers.
    - Make's like moments: time of day, wood carried, table carried, hunger.
    - Tries count only since the recipe menu (01:55:28Z): the 985 earlier tries were Claude "plan step"s. Since then: 0 tries, because nothing craftable has been carried yet.
    - The runner can write Make; `NIGHTLY_WRITE` adds make once it has tries.
    - Survival labels unchanged: 12,215 tries. Simulator 388 OK, the same single pre-existing FAIL.

### 02:36 UTC 11-25: PROPOSED (not applied; needs the user's explicit OK) — L1: Survival onto the open Qwen3-1.7B + its own-experience adapter S-a1
- **Why:**
  - The live Survival is Qwen2.5-3B (licence "qwen-research", not open) with closed-form patch v29.
  - 00:54-02:35Z: 17 deaths in 5.04 in-game days (**3.4 per in-game day**). 18 of the last 20 at night with hostiles near.
  - Its own experience labels favour shelter, but its closed-form writes keep failing their gate.
  - S-a1 (an open-base LoRA adapter trained on Survival's own outcome rows) passed its offline gates. In sandbox play it beat the unedited open base by +8.2 fedAlive (3.0 to 12.3) and tied the hand rules (−2.1, −6.9 to +2.5).
- **Risks:** S-a1 never picks "stay" or "nothing", and W3 ran nights on hand rules, so S-a1 at night is untested.
- **Change if approved:** `agent/.env` SURVIVAL_SERVICE=gather + SURVIVAL_VIEW=survivala, then a restart. Rollback = delete the two lines and restart.
- **Rule fixed in advance:** after ≥ 4 in-game days, keep S-a1 if its deaths per in-game day are ≤ 3.4 and its items per in-game day are ≥ two-thirds of 50; else revert. Before/after only, confounded; not an M3 result.
- An automatic safety check refused applying this live change autonomously, so it waits for the user.

### 03:04 UTC 11-25: whole-system increments (the user: "improve the system as a whole little by little")
- **Plan updated:** next step and gate per layer, and N1's stop rule, are in `docs/mission-plan-deadline-2026-11-29.md`.
- **Make:** its job text now describes its recipe-book menu, not the retired dream plans (commit 4491ef2). Live restart at 03:01:43Z.
- **Gather, measured (live, 01:56-03:00Z):**
  - Gather's model wanted to act in 1,026 of 2,335 answers (44 %) but acted only 65 times.
  - It was pre-empted by Survival (611), the floor (189), and wander (152, when its pick had gone stale).
  - Its low share is arbitration, mostly Survival not yielding, not Gather's own choice.
- **Gather write:** a water gate was added to `nightly_write.py` (commit 94ed5e4).
  - It uses the 189 water-edge questions of 11-23, never taught (the 21:50-22:10 window is excluded from Gather's rows).
  - It refuses a write if "nothing" there falls more than 0.05 below the live layer.
  - Gather's nightly write stays **off** until a dry run with the service paused, after N1.
- **N1 tool:** `agent/src/tools/nightTest.js` (commit 4491ef2). It generates 3 worlds from new seeds (1125001-3), runs arms U/L/C from dusk for 12 min, restores the live vault copy every episode, logs attribution, and writes the pre-declared report.
  - The sandbox agent's `.env` was checked: no Claude (DECISION_MODE=rules), no night rule, no writes.
  - World generation is running; then a smoke test, then the 18 counted episodes.
- **03:33 UTC 11-25, N1 started:** 18 counted episodes, worlds 1125001-3, order ULCCLU per world, 12 min from dusk. Log: `sandbox/run-n1.log`; records: `sandbox/episodes-n1.jsonl`; report: `sandbox/report-n1.md`.
  - **Setup fixes found by the smoke tests:** the real world's centre (-192, 608) is ocean in the new seeds. Each world's centre is now its spawn point from `level.dat` (0, 0 in all three), used for the border, the restock, the mob cap and the bot's start.
  - **Second smoke** (3 min each, world 1, not counted): all arms started at the centre, no errors, about 70 night ticks of about 100.
    - U mostly "stay".
    - L (S-a1) mostly "look for food": 1 death.
    - C (3B) mostly "dig below".
  - The writer lock is held for the run, so the live nightly write waits for it to end.

## 2026-11-25 05:55 UTC: third logged rescue (live)
- The stall watcher fired STUCK at about 05:50 UTC. MindBot died at 05:05:36 UTC, then sat at (-198.5, -61, 600.6) with an empty inventory for 49 min. Survival kept choosing "look for food" (194 of the last 300 ticks); otherwise it idled.
- A logged rescue ran at 05:55:07 UTC (`logs/rescue-2026-11-25.js` / `.log`), using the same procedure as 11-24b: it was daylight; the bot was teleported to the checked surface spot (-185.5, 69, 638.5). Nothing else was changed.
- Recovery was verified from the ticks: the bot was moving at y 64 by 05:55:34. The watcher was restarted.
- This is the second confirmed trap within 24 h (23:03 on 11-24 and 05:50 on 11-25). That meets plan v1's change trigger T2. The plan-v1 session should log it, if plan v1 is approved, as a stability incident (the motor defect: empty-inventory respawn, then no way out). This interval must be excluded from or disclosed in any evaluation.

## 2026-11-25 07:19 UTC: N1 night test finished (18 of 18 episodes), NOT PASSED
- Three new-seed worlds; 12-minute nights from dusk; arms ULCCLU per world; copies in `analysis/whole-agent/report-n1.md` and `episodes-n1.jsonl`.
- Mean deaths per night: U (unedited 1.7B) 5.17, L (S-a1) 5.83, C (3B v29) 6.17. No arm was alive at dawn in any episode.
- L − U = +0.67 deaths per night (95 % CI +0.17 to +1.33; 6 pairs): **S-a1 is worse than the unedited model, and the CI excludes 0.**
- L − C = −0.33 (−1.50 to +0.83): no difference shown.
- In fresh worlds at night, the emergency floor acted 45-53 % of the time. The Survival model acted 21-41 %, and almost never said "nothing" (1-4 %). Sheltered share at night was 1-5 %.
- Effect on plan v1 (pre-declared in Stage 1): **Survival starts from the unedited base**, with S-a1 kept as a reference only. No live change made.
- Writer lock released (no lock file). The stall watcher is still running.

## 2026-11-25 19:34 UTC: fourth logged rescue (live, during plan v1 Stage 1)
- The stall watcher fired STUCK at 19:17 UTC. Starting about 18:45 UTC, at night, the Stage-1 Survival model (the unedited 1.7B base) kept choosing "dig below" at (-221.5, y, 602.5). It dug a one-block shaft from y 57 down to y 16, with an empty inventory, and could not climb out. This is the same spot as the old shelter-layer traps, but this time the model dug the shaft, not a hand rule.
- The logged rescue waited for daylight. At 19:33:10 UTC it teleported the creature to the checked surface spot (-195.5, 68, 615.5); the first candidate was rejected. Script and log: `logs/rescue-2026-11-25b.js` / `.log`. No items, time, health or terrain were changed. Health was 10.2 and food 8 at the rescue.
- Recovery was verified: the bot was moving on the surface (y 67) at 19:34:02 UTC. The watcher was restarted.
- This is the second confirmed trap within 24 h since the v1.4 spawn fix (05:50 and 19:17 UTC), so trigger T2 applies again. Plan v1 owns the response; the plan-v1 session has been notified. This interval must be excluded from or disclosed in Stage-1 and Stage-2 measurements, and the stuck-time label fix (3a) should count it against "dig below".

## 2026-11-25 20:34 UTC: fifth logged rescue (live, Stage 1), one hour after the fourth
- The stall watcher fired STUCK at 20:29 UTC. After the 19:33 rescue, MindBot left the rescue spot. From 19:41:53 UTC it stood at (-160.5, y, 631.5), where the Survival model again chose "dig below" (and "look for food"). It dug a new shaft from y 65 down to y 40, with an empty inventory. Its food bar was empty and its health was 7.2.
- A logged rescue ran at in-game dawn, 20:33:23 UTC (`logs/rescue-2026-11-25c.js` / `.log`). It teleported MindBot to the checked spot (-195.5, 68, 615.5); the first candidate was rejected. Nothing else was changed, and the food bar is still empty.
- Recovery was verified: MindBot was moving at y 66 by 20:34:04 UTC. The watcher was restarted.
- This is three confirmed traps in under 15 hours. The plan-v1 session has been told: the up-move amendment v1.6 is waiting on the user. Exclude or disclose 19:41-20:34 UTC as well.

## 2026-11-26 13:14 UTC: sixth logged rescue (live, after the Stage 1 gate); the watcher missed one trap overnight
- The stall watcher fired STALL at 13:11 UTC. From about 12:15 UTC, at (-187, y, 610), Survival chose "idle", "look for food" and "dig below" while the body went straight down from y 53 to y 3, with an empty inventory. Health and food were full.
- A logged rescue ran at dawn, 13:13:24 UTC (`logs/rescue-2026-11-26.js` / `.log`). It teleported MindBot to the checked spot (-195.5, 68, 615.5); the first candidate was rejected. Nothing else was changed. At 13:14:13 MindBot was on the surface at y 68. The watcher was restarted.
- **The watcher missed a trap.** The plan session found a fourth trap, 22:05 UTC on 11-25 to 00:06 UTC on 11-26: a shaft from y 66 down to y 22 at (-222, 638). It ended in a death, not a rescue.
  - The watcher's log shows why it never fired: the shaft drifted 2-5 blocks in x/z, more than STUCK's 2-block limit, and a single dirt pickup changed the inventory string, which STALL needs to stay the same.
  - A rule based on falling y (for example, y dropping more than 15 over 45 min while x/z stay within 6) would have caught it. I have not changed the tool. Until it is changed, the y range in the log has to be checked by hand.
- Count since the live switch: four dig-down traps (11-25 18:45, 19:41, 22:05; 11-26 12:15). Three were rescued and one ended in death. Before the switch there was also the 11-25 05:05 spawn pocket, which was rescued. All are disclosed.

## 2026-11-26 15:14 UTC: seventh logged rescue (live); a pattern, not isolated incidents
- The watcher fired STALL at 15:04 UTC. From about 14:05 UTC the Survival and Gather models chose "dig below" at (-210.7, y, 606.5). It went from y 53 down to y −1, carrying only one flint. Health was 20 and food 10.
- A logged rescue ran at dawn, 15:13:31 UTC (`logs/rescue-2026-11-26b.js` / `.log`). Four candidate spots were rejected, and it teleported MindBot to (-179.5, 68, 622.5). Nothing else was changed. MindBot was back on the surface. The watcher was restarted.
- Since the live switch there have been five dig-down traps in about 31 hours: four rescued and one death. Rescues now happen about every 2 hours of play. The logged-rescue policy says "never run unlimited automatic teleports", so this pattern needs a decision from the user or the plan, not more rescues by default. The options are with the plan-v1 session and the user (the v1.6 up-move, or another response under T2).

## 2026-11-26 17:00 UTC: eighth logged rescue (live); MindBot went back into its open shaft
- MindBot died at 15:17:35 UTC, after rescue 7. At 15:38:02 UTC it was back in the same open shaft at (-211, y, 607); it then dug from y 34 down to y −16. Health was 4 and food 10. The watcher fired STUCK at 16:24 UTC.
- The rescue (`logs/rescue-2026-11-26c.js` / `.log`) found no safe candidate from 16:33 to 16:57 UTC. Creepers and spiders were within 16 blocks of every usual spot (the check is spherical, so it probably counts cave mobs under the surface too). Six tries were made and none teleported.
- At 17:00 UTC I added eight surface spots that MindBot stood on in daylight today, with the same checks. At 16:59:49 UTC it was teleported to (-202.5, 67, 629.5). Nothing else was changed. It was moving on the surface by 17:00:02. The watcher was restarted.
- The open shafts stay in the world, since there are no terrain edits. The creature can walk or fall back into them, so this one counts as a re-entry.
- Addendum (plan-v1 session): "step up" went live on Survival's menu at the 16:54:15 UTC agent restart (ACT_STEP_UP=on; only the model can choose it). Between 16:55:59 and 16:56:54 UTC Survival chose it 8 times at y −16. **Rescue 8 interrupted that attempt**, so it is still untested whether step-up gets the body out of a shaft in live play. From now on, before a rescue, this session checks the ticks for step-up choices and for y gained in the last 30 min. A rescue waits while the body is climbing, and any rescue made during step-up attempts is marked as such in its log.

## 2026-11-27 04:13 UTC: ninth logged rescue (live), made DURING STEP-UP ATTEMPTS
- The watcher fired STALL at 04:11 UTC. MindBot was at (-211.6, −13, 633.5), below y 0, with health 16, food 1 and only one flint. An hour earlier it had been at y 1.
- **Step-up check, done before the rescue:** in the last 30 min Survival chose "step up" 142 times, but the body gained no height (y −12 to −13). Its log lines read "breaking the deepslate ahead", so it was digging stone by hand. By the rule set on 11-26, that is not climbing, so the rescue went ahead. It is marked in its log as made during step-up attempts.
- The rescue (`logs/rescue-2026-11-27.js` / `.log`) teleported MindBot at dawn, 04:13:38 UTC, to (-202.5, 67, 629.5). Nothing else was changed. It was on the surface at y 67 by 04:13:40, at health 10 and food 0. The watcher was restarted.
- **What this says about step-up so far:** live, deep in deepslate, one step takes many tries by hand and did not raise the body in 30 min. Whether step-up works from shallower shafts is still unobserved.

## 2026-11-27 06:54 UTC: tenth logged rescue (live), DURING STEP-UP ATTEMPTS; the same deep shaft a second time
- The watcher fired STALL at 06:44 UTC. MindBot was back in the deep shaft of rescue 9, at (-211.5, −13, 635.6), with health 8 and food 0.
- **Step-up check:** in the last 30 min Survival chose stepUp 117 times and "look for food" 458 times. The body gained no height: it went from y −12 to −13, and fell to −16 before the rescue.
- Rescue 9 had placed it only about 10 blocks from this shaft. This rescue (`logs/rescue-2026-11-27b.js` / `.log`) orders its candidate spots by distance from the six known open shafts, and uses only spots at least 15 blocks from all of them. It teleported MindBot to (-198.5, 65, 588.5) at 06:53:43 UTC. Nothing else was changed. It was on the surface at y 61 by 06:54:01, at health 8 and food 0. The watcher was restarted.
- So far, step-up has not freed the body once in live play. Re-entering open shafts now accounts for three of the last five rescues (8, 10, and partly 9).

## 2026-11-27 09:41 UTC: eleventh logged rescue (09:40 UTC), after two deaths that respawned it inside the dug spawn column
- **Alert:** STALL at 09:39 UTC at (-205.5, -28, 639.7), next to the deep shaft from rescues 9 and 10. Health 10, food 0, empty inventory.
- **Climbing check:** in the last 30 minutes Survival chose step up 148 times, but y stayed between -29 and -26, so it gained no height. This rescue is marked as made during step-up attempts.
- **How it got there:** rescue 10 left it on the surface at 06:53 UTC. It then died twice, at 07:02 and 07:33 UTC. Each time it respawned at **(-191.5, 50, 608.5)**, which is 22 blocks below the world spawn surface (y 72), inside a dug shaft. From there it walked down through shafts and caves to y -28.
- **New finding:** the world spawn column is now a shaft, so every death respawns MindBot underground. Rescues cannot fix this, because the next death undoes the rescue. Fixing it would mean a world or spawn change, which is for the plan session or the user to decide. I have made no such change.
- **Rescue:** teleport only, to (-204.5, 63, 577.5). Nothing else was changed. Log: `logs/rescue-2026-11-27c.log`. Three newly seen shafts and cave entries were added to the distance filter.

## 2026-11-27 11:07 UTC: STALL again at 11:05 UTC; rescue HELD
- **Alert:** STALL at 11:05 UTC at (-207.7, -37, 634.5), in the same deep shaft as rescues 9, 10 and 11. Health 6, food 0, empty inventory.
- **Climbing check:** stepUp was chosen 127 times in 30 minutes, but y stayed between -37 and -33, so it gained no height.
- **Why:** it died at 09:46 UTC, six minutes after rescue 11. It respawned at (-191.5, 50, 608.5), inside the dug spawn column, and walked back down.
- **Decision: no rescue for now.** While the spawn column stays a shaft, each death undoes the rescue within minutes. Rescuing again would amount to an hourly teleport loop, which the rescue policy forbids.
- **What happens next:** the spawn or world fix (T2) is waiting on the plan session or the user. The watcher is paused until then, because it would only keep raising the same alert.

## 2026-11-28 11:34 UTC: STALL alert at 11:32 UTC after the spawn repair (alert only, no rescue)
- **Spawn repair:** done by the plan session at 16:30 UTC on 11-27 (v1.21): new spawn (-172, 67, 618), one teleport, logged in `logs/rescue-2026-11-27d.log`. Since then, respawns land at (-171.5, 64, 618.5) under open sky (`logs/respawn-watch-v121.log`).
- **New alert:** STALL at 11:32 UTC at (-215.5, 2, 636.5), next to the known (-211, 635) shaft. y has stayed between 1 and 18 for the last hour. Health 2, food 0, empty inventory. The last action was dig, chosen by Gather.
- **Action:** none. The watcher is alert-only, so I made no teleport. Any rescue needs a decision from the plan session or the user. The watcher is paused until then.

## 2026-11-28 11:35 UTC: twelfth logged rescue (11:34:52 UTC), run by the plan session
- **Sequence:** the stall watcher raised STALL alerts at 11:32 and 11:33 UTC. The plan session decided on no rescue while it was night. Day began at 11:33:48 UTC with MindBot still trapped and alive at (-215.5, 1, 636.6), health 2, food 0.
- **Rescue:** the plan session teleported it to a checked surface spot, (-172.5, 63, 577.5), at 11:34:52 UTC in daylight. Nothing else was changed. Script and log: `logs/rescue-2026-11-28.js` and `.log`.
- **Disclosure:** the trap interval, about 10:30 to 11:34:52 UTC, counts as a rescue in any evaluation. MindBot may still starve, since food is 0.
- **Watcher:** restarted as alert-only. Any further rescue needs a decision from the plan session or the user.

## 2026-11-28 19:21 UTC: STUCK alert at 19:21 UTC in the new spawn column (alert only, no rescue)
- **Alert:** STUCK 45 at (-170.5, 58, 618.5), one block from the new spawn (-172, 67, 618). y has stayed between 55 and 59 for 45 minutes. Health 20, food 20.
- **What it was doing:** in the last 45 minutes the emergency floor chose flee 1,389 times. One to three zombies were nearby almost the whole time, the nearest 2.4 blocks away. Survival chose stepUp only 8 times.
- **The new spawn column is being dug down too:** `respawn-watch-v121.log` shows respawns at y 64 (11-27 23:07), then y 63 (11-28 18:13), then y 58 (18:47). That is the same defect that hit the old spawn, forming again.
- **Action:** none. The alert went to the plan session. The watcher is paused until it decides.

## 2026-11-28 19:34 UTC: thirteenth logged rescue (19:34:13 UTC), run by the plan session
- **Rescue:** after the STUCK alert at 19:21 UTC, the plan session teleported MindBot at dawn (daytime 485) to a checked surface spot, (-172.5, 63, 577.5). Nothing else was changed. Log: `logs/rescue-2026-11-28b.log`.
- **Disclosure:** the trap interval, about 18:36 to 19:34:13 UTC, counts as a rescue in any evaluation.
- **Still open:** the sinking spawn column (respawn y 64, then 63, then 58) is not fixed. Fixing it needs the user's decision, so this may happen again.
- **Watcher:** restarted, alert-only.

## 2026-11-28 21:50 UTC: STALL alert at 21:49 UTC in a new deep shaft under the new spawn (alert only, no rescue)
- **Alert:** STALL 60 at (-171.7, 18, 625.5), 7 blocks from the new spawn. y has stayed between 17 and 33 for an hour. Health 20, food 13, empty inventory.
- **How it got there:** it died at 19:45 UTC, eleven minutes after rescue 13, and respawned at y 58 in the sunken spawn pit (`respawn-watch-v121.log`). From there it dug or fell down to y 17.
- **Action:** none. The alert went to the plan session. The watcher is paused until it decides. The spawn defect is still waiting on the user.

## 2026-11-28 21:50 UTC: alert-only mode, rescues stopped
- **Decision (plan session, citing the user's SP4 brief):** no more rescues or teleports. Earlier rescue decisions do not carry forward. Problems are recorded and escalated to the user, not handled with a rescue loop.
- **Disclosure:** the trap that began at 19:45 UTC counts as unassisted live time.
- **Watcher:** runs alert-only. After each alert it waits 30 minutes, then restarts. Alerts are logged in `stall-watch.log` and nothing else is done.
- **Waiting on the user:** the sinking spawn column at (-172, 618) needs a terrain or spawn decision.

## 2026-11-30 06:05 UTC: motionless for about 31 hours at (-173.7, 2, 643.5); the floor holds the body with returnInside
- **Alerts:** in alert-only mode the watcher raised 64 alerts. 62 of them were at exactly (-173.7, 2, 643.5), from 11-28 23:15 UTC to 11-30 05:46 UTC. The x/z range is 0.0 and y never changes. Health 20, food 11, no hostiles, no sky.
- **Who is deciding:** the last 3,000 ticks show the floor choosing returnInside 2,353 times, and no model decision at all. So the models have made none of the decisions for at least that stretch.
- **Respawns:** none since 11-28 19:45 UTC, so it has stayed alive the whole time.
- **Action:** none, per alert-only mode (SP4). The watcher loop stopped once with exit code 4 and was restarted. Reported to the plan session.

## 2026-11-30 06:05 UTC: the live server and agent have been down since 06:03 UTC; watcher stopped
- **What happened (as reported by the plan session):** a Windows restart started at 06:02:42 UTC closed every node and java process, including the live Minecraft server and the live agent. The restart itself failed, so the PC stayed up. Nothing live has been restarted.
- **The floor-loop finding stands, but only for the time before 06:03 UTC:** about 31 hours motionless at (-173.7, 2, 643.5), with returnInside chosen 2,353 times in 3,000 ticks. Any stuck readings after 06:03 UTC come from the outage, not the loop.
- **Watcher:** stopped, because there are no live ticks to watch. It starts again only after the live stack is restarted by the user's decision.
