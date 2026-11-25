# Plan v1 progress log
Owner: the Plan v1 session (branch `claude/recursing-colden-0f7e92`, merged into `mindbot-phase2` at checkpoints; never pushed).
Plan: `docs/plan-v1.md` (current version v1.3). Every heading time comes from `date -u`.
Engineering repairs, weight learning and gameplay results are reported separately.

## 2026-11-25 05:49 UTC: start
- The user approved plan v1 and amendments v1.1-v1.3 and is away for 13-15 h. First checkpoint report: about 18:48 UTC (1:48 pm EST).
- N1 (session whole-agent-204f60) is at episode 11 of 18 (05:39Z). It holds the sandbox. Its report `sandbox/report-n1.md` does not exist yet. No GPU or sandbox job from this session until it does.
- Order of work: CPU-only first (0.5 label fixes + v1.1 death record, 0.4 nightly adapter runner + v1.2, v1.3 manifest), then GPU work after N1 (0.3 one-base service, 0.6 Gather start, 0.7 dry run), then Stage 1.

## 2026-11-25 05:56 UTC: Stage 0.4 / 0.5 and v1.1-v1.3 code (CPU only; commit fbe5055) — engineering, not learning
- **v1.1 death record** (`reflection/bodyJournal.js`, `index.js`): each death note now carries the last 2 min of its own trace (health, food, dark/open-sky/enclosed shares, hostiles seen with closest distance, acts and which layer chose them, the last 5 acts, blocks moved) and the server's death line if heard; a `deaths-*.jsonl` log line too. No model writes it. Smoke-tested on a temp vault.
- **0.5 label fixes** (`learn/experience.js`): 3a daytime stuck (x and z each within 2 blocks for 5 min, alive) costs -0.025 a tick like hunger; 3b quiet "nothing" tries kept in full. Unit checks pass (stuck after 5 min by day; not when moving; not at night).
  - Dry relabel of all days, Survival (before -> after): fine 1,723 -> 2,511; "nothing" labels 1,252 -> 2,116; "stay" 2,038 -> 1,994; better 7,014 -> 7,010; no row 7,374 -> 6,596. Make: 14 tries since its recipe menu, 0 rows (deciding, not yet learning). Files `analysis/plan-v1/labels-*.out`.
- **0.4 dream runner** (`learn/adapterDream.js`; `cortex/adapter_learn.py --gates v1 --rows-prefix --deaths`; `index.js NIGHTLY_DREAM=on`): label into `logs/layers/dream/rows` (never the live writer's rows), death list (v1.2), plan per layer (held = newest Minecraft day(s) with >= 150 rows; new rows since parent >= 100, Make >= 30), train with replay 0.5, plan-v1 gates (A1 held >= unedited + 0.05 and >= parent - 0.01; A2 retention >= parent - 0.02; A3 plain KL <= 0.03; Gather water picked-nothing >= live - 0.05; Survival yields on >= 25 % of held "nothing" rows), promote only on pass (never with --dry). GPU paused (default) or beside.
  - Plan-only run on real logs: Survival 9,521 rows over 179 days, held day 394 (276 rows); Gather 30,739 rows, held day 394 (270); Make 0 rows (not training). Parent for Survival = S-a1 (its report must sit beside it in `patches/` for the retention range: to do at Stage 1).
- **v1.3 C0** `docs/cleanup-manifest.md` (a list; nothing moved).
- N1 at episode 12 of 18 (05:52Z). GPU steps 0.3, 0.6, 0.7 wait for its report.

## 2026-11-25 06:01 UTC: v1.4 (T2) respawn trap fixed at the world level — engineering repair
- The previous session's third logged rescue (05:55Z) made this the second confirmed trap within 24 h (trigger T2).
- Measured cause: the 05:05:37Z respawn landed at (-198.5, -61, 600.5), a sealed cave pocket (air at y -60; solid at y 0, 40, 60 in that column; no bed spawn). Vanilla spawnRadius 10 around (-192, 100, 608) can place a respawn underground.
- Applied: `setworldspawn -192 72 608` (top block y 71 checked solid, not leaves/water/lava, open sky above) and `gamerule spawnRadius 0`. Rollback in plan section 10. No terrain, items, time, health or position changed.
- Stage 1 baseline (scoreboard, models on since 00:54Z): 00:54-05:00Z 39 deaths in 12.3 in-game days (3.17 per day), models 55 % of decisions (Survival 51 %, Gather 3.4 %, Make 0.25 %), floor 25 %; 05:00-06:00Z 1 death in 3 days, models 85 %. File `analysis/plan-v1/baseline-pre-stage1.jsonl`. The Stage 1 gate stays as declared (<= 5.1 deaths per in-game day).
- Simulator on this branch: identical to `mindbot-phase2` (the same 2 FAIL lines, both the known "skill feeds back").

## 2026-11-25 07:19 UTC: N1 verdict (Stage 0.2) — gameplay result, negative
- `sandbox/report-n1.md`, 18 of 18 episodes. Deaths per night: U (unedited 1.7B) 5.17, L (S-a1) 5.83, C (3B v29) 6.17. L - U = +0.667 (95 % 0.167 to 1.333, 6 pairs): **S-a1 is worse than the unedited base** with the CI excluding 0. L - C = -0.333 (95 % -1.5 to 0.83). Pre-declared verdict: NOT PASSED.
- Plan rule (section "Stage 0", line 86) applies: **Survival starts from the unedited base** (empty adapter); S-a1 kept as a reference only. Not a plan change; the branch was pre-declared.
- Side note: S-a1 said "nothing" in 1.5 % of its turns vs 4.2 % unedited (the known defect the yields gate targets).

## 2026-11-25 07:27 UTC: Stage 0.3 and 0.6 PASS (GPU check 07:20-07:26Z) — engineering
- `analysis/plan-v1/stage03.js` (output `stage03.json`, `stage03.log`, `stage03-train.log`). The live service was paused 6 min (the creature played on hand layers) and restored with the same live patches (survival v29, gather v5; only the sandbox-only `gathera` view differs, as intended).
- **0.3 one base:** Qwen3-1.7B alone uses 3.65 GB GPU (live three-model service: 8.5 GB). Idle latency p95: survivala 142 ms, gathera 133 ms, makea 104 ms. **Training beside it** (40-step Survival adapter): peak 6.3 GB, 101 questions answered during training with 0 errors, p95 147 ms (max 194), no OOM. Gate p95 <= 1000 ms: PASS. So the nightly dream can run beside the service at Stage 1 (DREAM_GPU=beside) on the one-base launcher.
- **0.6 Gather start:** v5 stacked under an empty adapter answers exactly as v5 alone: same pick on 30 of 30 questions, max probability difference 0. PASS: Gather starts as v5 + adapter (plan line 80).
- Survival's sandbox-only view `survivala` now points at an empty adapter (`survival-a0-empty.pt`, B = 0) per the N1 verdict; the S-a1 pointer is kept in `survivala-current.before-planv1-n1.json`.
- Engineering fix found while preparing 0.7: `adapterDream.js` / `nightlyWrite.js` take an optional `MINDBOT_ROOT` (venv, launchers, data of the main checkout when run from a worktree; unset = unchanged), and the dream refreshes `write.lock` every 10 min (the old closed-form writer treats a lock older than 60 min as dead).
- 0.7 dry run started 07:28Z, paused mode, nothing promoted.
