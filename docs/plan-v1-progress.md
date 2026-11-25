# Plan v1 progress log
Owner: the Plan v1 session (branch `claude/recursing-colden-0f7e92`, merged into `mindbot-phase2` at checkpoints; never pushed).
Plan: `docs/plan-v1.md` (current version v1.3). Every heading time comes from `date -u`.
Engineering repairs, weight learning and gameplay results are reported separately.

## 2026-11-25 05:49 UTC: start
- The user approved plan v1 and amendments v1.1-v1.3 and is away for 13-15 h. First checkpoint report: about 18:48 UTC (1:48 pm EST).
- N1 (session whole-agent-204f60) is at episode 11 of 18 (05:39Z). It holds the sandbox. Its report `sandbox/report-n1.md` does not exist yet. No GPU or sandbox job from this session until it does.
- Order of work: CPU-only first (0.5 label fixes + v1.1 death record, 0.4 nightly adapter runner + v1.2, v1.3 manifest), then GPU work after N1 (0.3 one-base service, 0.6 Gather start, 0.7 dry run), then Stage 1.

## 2026-11-25 06:10 UTC: Stage 0.4 / 0.5 and v1.1-v1.3 code (CPU only; commit fbe5055) — engineering, not learning
- **v1.1 death record** (`reflection/bodyJournal.js`, `index.js`): each death note now carries the last 2 min of its own trace (health, food, dark/open-sky/enclosed shares, hostiles seen with closest distance, acts and which layer chose them, the last 5 acts, blocks moved) and the server's death line if heard; a `deaths-*.jsonl` log line too. No model writes it. Smoke-tested on a temp vault.
- **0.5 label fixes** (`learn/experience.js`): 3a daytime stuck (x and z each within 2 blocks for 5 min, alive) costs -0.025 a tick like hunger; 3b quiet "nothing" tries kept in full. Unit checks pass (stuck after 5 min by day; not when moving; not at night).
  - Dry relabel of all days, Survival (before -> after): fine 1,723 -> 2,511; "nothing" labels 1,252 -> 2,116; "stay" 2,038 -> 1,994; better 7,014 -> 7,010; no row 7,374 -> 6,596. Make: 14 tries since its recipe menu, 0 rows (deciding, not yet learning). Files `analysis/plan-v1/labels-*.out`.
- **0.4 dream runner** (`learn/adapterDream.js`; `cortex/adapter_learn.py --gates v1 --rows-prefix --deaths`; `index.js NIGHTLY_DREAM=on`): label into `logs/layers/dream/rows` (never the live writer's rows), death list (v1.2), plan per layer (held = newest Minecraft day(s) with >= 150 rows; new rows since parent >= 100, Make >= 30), train with replay 0.5, plan-v1 gates (A1 held >= unedited + 0.05 and >= parent - 0.01; A2 retention >= parent - 0.02; A3 plain KL <= 0.03; Gather water picked-nothing >= live - 0.05; Survival yields on >= 25 % of held "nothing" rows), promote only on pass (never with --dry). GPU paused (default) or beside.
  - Plan-only run on real logs: Survival 9,521 rows over 179 days, held day 394 (276 rows); Gather 30,739 rows, held day 394 (270); Make 0 rows (not training). Parent for Survival = S-a1 (its report must sit beside it in `patches/` for the retention range: to do at Stage 1).
- **v1.3 C0** `docs/cleanup-manifest.md` (a list; nothing moved).
- N1 at episode 12 of 18 (05:52Z). GPU steps 0.3, 0.6, 0.7 wait for its report.
