# MindBot overnight owner handoff (2026-11-30, written ~06:30Z by the old owner)

## Who owns what
**Old owner:** session "MindBot Plan v1 (clean slate)", worktree `C:/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/recursing-colden-0f7e92`, branch `claude/recursing-colden-0f7e92`. It remains CARETAKER of exactly one thing: the running collection worker (below), until the handoff trigger.

**Successor:** "MindBot — overnight continuation 2026-11-30", session id `local_a6ec8259-3b16-40e0-96e5-cfdb322b120a` (name mindbot-overnight), same worktree and branch. It takes ownership of everything else now, and of runtime decisions at the trigger.

**Authority:**
- Brief: `C:/Users/hrisch/Documents/mindbot-gather-own-consequence-execution-20261129.md`.
- Overnight brief: `C:/Users/hrisch/Documents/mindbot-overnight-fresh-session-execution-20261130.md`.

**Handoff trigger** (the safe stage boundary): the collect runner exits with `sandbox/goc/state-collect.json` showing `finished: true` and `sandbox/goc/run.lock` removed by the runner itself. Expected about 08:15–08:30Z.

After the trigger, the successor alone:
- builds rows;
- runs signal.js (ONCE);
- fits (ONCE, on PASS);
- runs stage C.

Neither session may start a second worker before then.

## Verified runtime state (06:29Z)
**Collect runner:**
- `node goc.js --plan collect`, PID **27800**, cwd `analysis/plan-v1/gather-own-consequence` in the OLD worktree.
- Writes `C:/Users/hrisch/Documents/minecraft-mind/sandbox/goc/collect.out` (episode lines) and `sandbox/goc/goc.log`.
- `sandbox/goc/run.lock` = `27800 collect 2026-11-30T06:06:58Z`.
- State `sandbox/goc/state-collect.json`: done t6101-j1, j2, j3; j4 running (episode 25 of 72 done at 06:28Z).
- Plan `plans/collect.json`: 9 jobs × 8 episodes × 120 s. Train = t6101-j1..j6 (west half, seed 6101); dev = v6201-j1..j3 (seed 6201, collected after train).

**Interrupted epoch.** The Windows restart/shutdown attempt at 06:02:42Z (System log User32 1074; failed 06:03:48Z) killed the first job-3 attempt. It is kept as `sandbox/goc/collect/t6101-j3-interrupted-at-shutdown`; job 3 reran in full.

**Other runtime:**
- Sandbox Minecraft server: java, ports 25569 / RCON 25579, started per job by the runner; world = a fresh copy of `sandbox/border/snapshot/terrarium` per job.
- Sandbox model service: `agent/.venv-laya/Scripts/python sandbox/goc/code/agent/src/cortex/layer_service.py --layers gather --port 3016` (PID 17784 at 06:29Z; log `sandbox/goc/service.log`). It serves gathera v5+a0, survivala a0, makea a0; patch files in `sandbox/goc/code/logs/layers/patches/`. The fresh stage needs `gatherl-current.json` there pointing to `{file: gather-v5.pt, adapter: gather-goc1.pt}` plus a `/reload` or a restart (not created yet).
- **GPU/gameplay lock:** `C:/Users/hrisch/Documents/minecraft-mind/logs/layers/write/write.lock` = `{"by":"gather-own-consequence", ts 06:06:18Z}`. The successor keeps it through fit and C, and releases it at the end by renaming it to `write.lock.gather-own-consequence-released-<ts>`.
- Sandbox agent copy: `sandbox/goc/agent/src` = branch `claude/gather-oc` @ 70bfe84 (tree sha 9cb9bd3f…; verified identical, file by file).

**Live** (verified 06:29Z; this session restarted nothing):
- live MC server :25565 DOWN;
- live model service :3010 DOWN (it was still up at 06:04Z);
- live agent not running.

They have been down since the 06:02Z shutdown attempt. Do not restart live under this brief.

## Frozen protocol (do not change)
**Files** (in `analysis/plan-v1/gather-own-consequence/`):
- `PROTOCOL.md` (B2 rows, B3 signal gate, B4 one fit, C1–C4);
- `PROTOCOL-C-ADDENDUM.md` (C3 operational rule, declared during collection before any outcome);
- `PROTOCOL-FROZEN.json` (frozenAt 2026-11-30T05:27:30.669Z).

**Frozen shas:**

| File | sha256 (prefix) |
|---|---|
| PROTOCOL.md | 7948731d… |
| PREFLIGHT.md | e830b3ec… |
| GATE-A.md | 00a1cfc5… |
| rows.js | d2c8f44b… |
| signal.js | 1feb6d5c… |
| train_goc.py | fd99a550… |
| goc.js | fd2f82d3… |
| funnel.js | 5fa05fd7… |
| plans/collect.json | eaa69d1c… |

Branch commit 70bfe84. Parent: gather-v5.pt e04be66a…, gather-a0-empty.pt 77265102… (identical to live).

**Stage C code** (written and smoke-tested, not yet frozen; freeze in `FRESH-FROZEN.json` with the candidate's sha BEFORE any C job): `score_c.js`, `water_goc.py`, `rebuild_confirm.py` → `preserve/confirm-manifest.json` (2,004 reserved ids rebuilt exactly; sources rewritten after 11-27, disclosed), `plans/fresh.json` (needFrozen = FRESH-FROZEN.json).

## Next steps for the successor (exact)
1. **Verify:** PID 27800 alive or finished; run.lock; write.lock; `state-collect.json`; frozen shas equal `PROTOCOL-FROZEN.json` (`sha256sum`).
2. **After the trigger:** `node rows.js C:/Users/hrisch/Documents/minecraft-mind/sandbox/goc/collect plans/collect.json results/rows` (gives rows-train/dev + rows-meta.json).
3. **Run `node signal.js results/rows` ONCE** (gives signal.json; refuses a second run). If not `valid`, STOP before the fit: report the blocker and one next decision. No second collection or relabelling.
4. **On VALID, one fit** (GPU ≤ 1 h, lock held):
   ```
   agent/.venv-laya/Scripts/python train_goc.py --rows results/rows --manifest analysis/plan-v1/v120/manifest-gather.json --parent logs/layers/patches/gather-a0-empty.pt --stack logs/layers/patches/gather-v5.pt --out results/fit
   ```
   Use absolute paths. It writes `gather-goc1.pt` + `train-report.json`. Fixed settings: 150 steps, 4 + 4, lr 2e-4, λ 1, seed 0; never rerun with other settings.
5. **Freeze C:**
   - copy the candidate to `sandbox/goc/code/logs/layers/patches/`;
   - write `gatherl-current.json` (`{"file":"gather-v5.pt","adapter":"gather-goc1.pt","version":"goc1"}`);
   - reload the service and check that /health shows `gatherl: goc1`;
   - write `FRESH-FROZEN.json` (shas of score_c.js, water_goc.py, rebuild_confirm.py, PROTOCOL-C-ADDENDUM.md, plans/fresh.json, the candidate, preserve/confirm-manifest.json).
6. **Stage C:**
   - `node goc.js --plan fresh` (8 ABBA jobs, about 1.9 h wall);
   - then `node score_c.js` ONCE;
   - then the preservation runs (after gameplay, GPU free): `python water_goc.py --candidate <cand> --out results/water.json`; `preserve_eval.py score` for incumbent and candidate on `preserve/confirm-manifest.json` with `--lock <scratch file>`; `preserve_eval.py compare` → scorecard; apply the ADDENDUM rule.
7. **Report:** `C:/Users/hrisch/Documents/mindbot-gather-own-consequence-result-20261129.md` ending `END_GATHER_OWN_CONSEQUENCE_RESULT`, and the overnight report `C:/Users/hrisch/Documents/mindbot-overnight-result-20261130.md` ending `END_OVERNIGHT_RESULT`. Then update the progress log and memory, release the lock, commit, and fast-forward mindbot-phase2 if possible. mindbot-phase2 is now 60fbd02 (another session merged), so merge rather than force; never push. Do NOT merge `claude/gather-oc`, `native3d`, `control-v2`, `la-bridge` or `border-audit`.

## Disclosures to carry into the results
- **Arranged starts top up saturation,** so food = 20. Survival a0 then picks "eat" (refused as "too full") and gets set aside for 2 min. Gather wins many of its opportunities in those windows. The same applies in both C arms.
- **Diagnostic genuine authority was 27.8 %** (the >70 % criterion fails in this stack). See `C:/Users/hrisch/Documents/mindbot-control-27-diagnosis-20261130.md`.
- **Water preservation set:** the 189-question set is regression evidence (schema v1); no confirmation-grade v2 water set exists.
- **The reserved confirmation cases were rebuilt** from rewritten row files: the ids match exactly; labels may differ from 11-27.

## Dirty / untracked files (never touch)
**Old worktree:** `agent/src/cortex/__pycache__/`, `analysis/plan-v1/v112/adapters-c2/`, `analysis/plan-v1/v115/measure-audit.json` (other sessions).

**Main checkout** (the user's and other sessions'):
- modified: `agent/brain-map.json`, `docs/results-days.md`;
- untracked: `docs/MindBot-lab-report-2026-11-22.docx`, `docs/images/lab-report-agent.svg`, `docs/lab-report-2026-11-22.md`, `windows/deepdream-once.bat`, `analysis/plan-v1/v115/prospective-score*.json`, `agent/src/cortex/__pycache__/`.

**Rules:** never print RCON passwords (`agent/.env`, `server.properties`). Run `date -u` before stating times.

## Model-control side task (independent CPU only; must not delay Gather)
The brief allows ONE sandbox-only, default-off eat-feasibility filter: omit "eat" from Survival's menu only at full food. Add truthful set-aside logging in the tick record, with fixtures, on a NEW branch, never `gather-oc`'s frozen tree. Matched gameplay waits until Gather releases the sandbox and GPU; the trial is specified in the diagnosis §7.
