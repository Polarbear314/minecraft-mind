# Survival dream cycle (SDC): retrospective and takeover (2026-12-01, ~16:00Z)

**Owner:** session "MindBot — Survival dream cycle 2026-12-01".
- Worktree `.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`.
- Data: `sandbox/sdc/`.
- Brief: `C:/Users/hrisch/Documents/mindbot-dream-cycle-execution-20261201.md`.

## 1. Takeover verification (independent, ~15:58Z)
- **Previous owner.** The AWR handoff (`survival-awr/OWNER-HANDOFF-20261201.md`, commit 23f7d45) relinquishes ownership and holds nothing.
- **Worktree.** HEAD is 23f7d45. The only untracked files predate this session and belong to other work: `agent/src/cortex/__pycache__/`, `analysis/plan-v1/v112/adapters-c2/`, `analysis/plan-v1/v115/measure-audit.json`. They were left as they are.
- **Processes.** No node, java, layer-service or trainer process was running. The only Python processes were Hermes (unrelated).
- **Ports.** 25565, 25572, 25582, 3010 and 3018 were not listening.
- **GPU.** RTX 3060, 754 MiB in use, no trainer.
- **Locks.** The main-repo `logs/layers/write/write.lock` was absent.
- **Scheduled tasks.** MindBot Deep Dream, SP1, SP2, SP2D and v117 Coordinator were all Ready with no next run. None was touched.
- **Lineage (sha-256):**
  - S1 `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` is 3706c477…, and so is its served copy;
  - the service `layer_service.py` is 4eca88fc…;
  - the S1 replay states `S1-train-states-qcollect.jsonl` are 5de53194….
- **Live is untouched:** Survival a0, Gather v5+a0, Make a0; agent and server are down.

## 2. The existing dream path, read end to end (not assumed missing)
There are two things called "dream":
- **Deep Dream** (`agent/src/tools/deepDream.js`) only writes vault notes and changes no weights.
- **Adapter dream** (`agent/src/learn/adapterDream.js`) is a real weight-update cycle:
  - experience comes from tick/question logs (`learn/experience.js`);
  - the fit is `cortex/adapter_learn.py` (LoRA r16/a32, AdamW 2e-4, 300 steps, replay 0.5);
  - offline v1 gates follow;
  - then it **promotes directly into the live `logs/layers/patches/*-current.json`**;
  - it is triggered at dawn from `agent/src/index.js` when `NIGHTLY_DREAM=on`, with hold.json and write.lock checks.

Its known failures, recorded in `docs/plan-v1-progress.md`:
- The dawn stall: fixed in v1.10.
- Survival a3 passed its offline gates, was promoted, then dug down on 76 % of no-sky ticks and was rolled back. **Offline label gates did not predict behaviour.**
- The Gather route promoted under old gates and is now held.

**What I keep:**
- the recipe family (LoRA continued from the parent, 300 steps, 50 % replay);
- the write.lock discipline;
- the hold/rollback idea.

**What I do not reuse:**
- its promotion step, which writes live pointers;
- its label construction (outcome-labelled "better/fine" rows);
- its offline-only acceptance.

The SDC cycle therefore runs in its own sandbox with gameplay acceptance. It never touches live pointers.

**Latent risk, reported and not acted on:** if the live agent were started with `NIGHTLY_DREAM=on`, the dawn route could train and auto-promote Make (Make is not held). Nothing here starts the agent.

## 3. Evidence that chooses the target
| Prior line | What was learned |
|---|---|
| SP3/SP4 (S1) | Own-experience critic → policy transmission works when consequences dominate (zombie). Transfer replicated. |
| SP4E / SP5 obstacles | Blocked moves act as pauses: H8 −1.16 HP when walking into blocks with the zombie far. A damage return rewards wall-walking. **Rejected.** |
| SC fire (S4) | Soul fire 1.28 HP per flagged step against zombie noise. Critic target shift only −0.03; NOT LEARNED (−0.39, p .32). |
| SCO C3 direct | The critic's own policy was not better than S1 (−1.10, p .17) and stood still more. |
| SA AWR gate | On the same fire data: AWR target shift −0.088 (−0.10 needed); dev flagged−free advantage −0.53 [−1.08, +0.07]. STOP. |

**Common blocker:** the second hazard's per-move consequence was small next to zombie-driven return noise. The SA owner diagnosed that, and recommended screening a scenario with a **dominant act-consequence** using the same CPU gate before any GPU spend.

**Chosen target: lava-field evasion.** It uses the same arena, body, zombie and menu as S1, with 1×1 lava pits flush with the ground.
- Stepping in costs several HP per 0.5 s, plus 15 s of burning, with a real chance of death. That is roughly an order of magnitude larger than soul fire.
- Climbing out is physically possible (vanilla lets a body in a liquid step up a 1-block edge while walking into it). So both entering and leaving are real, attributable consequences of the chosen act.
- Standing still does not avoid the zombie, so "do nothing" is not a cheap win. The still-guard and the retention test check exactly that.

This is a new scenario and protocol, not a rerun of the fire gate. The gate rules are reused **unchanged**, so the scenario faces the same bar that stopped fire.

## 4. Method choice
- One offline AWR-style iteration (Peng et al. 2019, arXiv:1910.00177).
- It uses the SA `awrlib`: cross-fitted state-value baseline, TD(λ) returns, w = min(exp(A/β), 20), importance ratio to S1.
- What changes from SC:
  - there are no critic soft targets over unexecuted acts; only executed own actions are regressed, weighted by observed returns;
  - old replay is anchored to **S1's own** pre-fit distribution instead of critic targets. SC's critic targets on old states narrowed S4 toward +z and left retention INCONCLUSIVE.
- What changes from SA:
  - the scenario: lava, not soul fire;
  - a declared death penalty of −20 in the reward. Without it, an early death in a 10-s window can look cheaper than surviving zombie hits;
  - a predeclared dev split, since there is no C3 here.
- The rest is the SA estimator and gate thresholds, unchanged.
