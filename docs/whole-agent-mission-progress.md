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
