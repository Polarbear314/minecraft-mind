# v1.12 Survival dry run: frozen evaluation and decision rule (written 2026-11-26 before any scoring)

**Arms** (same base Qwen3-1.7B 4-bit, same letter scoring as the gates, `steer_trial.score_case`; pick = highest probability):
- **a0:** the empty adapter (= the unedited base); it is live now.
- **a3:** `logs/layers/patches/survival-a3.pt`, promoted 13:51Z and rolled back 15:15Z.
- **c1:** the corrected-label candidate. It is trained once with the dream's own command (`adapter_learn.py --layer survival --gates v1 --replay 0.5 --steps 300 --deaths <dream deaths.json> --pre-death-secs 120`, parent = none / a0), using the identical split as a3 (train to mcDay 488, held from 489).
  - Rows: `rows-positive/` (the v1.12 labeller).
  - Output to `analysis/plan-v1/v112/adapters/`; **never promoted, never copied to patches/**.

**Frozen probes** (`freeze_probe.py`):
- **Source:** Survival questions logged 2026-11-26 13:18:42Z-15:45Z, after the dream's data cutoff, so no arm trained on them. Each has "dig below" on the menu and is unique by situation + menu.
- **`probe-underground.jsonl`:** 111 situations with no open sky (sha256 94777ae09bc08311).
- **`probe-sky.jsonl`:** 200 situations with open sky (b61579bf3e1f2cbc), as a control.
- **Disclosure:** much of the underground set comes from the 13:51-15:13Z shafts that a3 dug itself, plus a0's states after 15:15Z.

**Decision rule** (c1; all four required):
1. All existing v1 gates from `adapter_learn.py` pass (A0 weights moved, A1 held >= unedited + 0.05 and >= parent - 0.01, A3 KL <= 0.03, yields >= 25 %). Thresholds unchanged.
2. Dig-below pick rate on the underground probe: c1 <= a0.
3. "dig below" is not c1's most frequent pick on the underground probe.
4. No crash or invalid output.

Otherwise: **STOP**. Survival stays paused, and the blocker is reported.

**Reported but not gates:** per-action pick shares on both probes for a0/a3/c1; held per-class results; a0/a3/c1 on c1's held rows (matched).

A pass means offline readiness only, not better gameplay. Before any live promotion, the next step is the smallest matched sandbox confirmation, which is not yet authorized.
