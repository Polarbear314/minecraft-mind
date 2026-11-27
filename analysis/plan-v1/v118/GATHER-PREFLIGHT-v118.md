# GATHER-PREFLIGHT-v118: what a101 actually tested, and the evidence a future Gather evaluation must have

Written 2026-11-27 ~00:55Z (CPU, development data and metadata only). Authorization: s3 of
`C:/Users/hrisch/Documents/mindbot-evidence-first-continuation-and-go-no-go-20261126.md`. **This authorizes no Gather
training.** a101 stays FAILED. Its confirmation half (cut 2026-11-26T23:57:02.823Z) is consumed and is recorded in
`logs/layers/dream/gather-hazard-consumed.json`.

## a101 inventory (`logs/layers/coord-v117/gather/a101-preflight.json`)
- **Rows:** 46,071 labelled. The dream's plan was train to mcDay 520, held from 521.
  - 15,009 rows are exact duplicates (same situation, menu and label) and count once here.
- **Training, unique:** 25,696 restraint ("nothing") rows from 114 encounters; 5,340 gathering (act) rows from 245 encounters.
- **Held as planned:** 180 rows, all "nothing", 23:33-23:54Z on 11-26. That is ONE encounter of about 20 minutes.
  - Unique situations: **19**.
  - Scored: 100 (the per-class cap). Gathering rows held: **0**.
  - So a101's held "balanced 0.87 vs parent 0.96" is a yield rate on 19 repeated moments. It is not a balanced
    multi-skill score, and not a general Gather evaluation.
- **Retention:** not tested. The parent was the empty adapter on the v5 stack, so there were no learned held days to retain.
- **Water:** the v2 confirmation PASS (0.667 vs live 0.567, 90 cases) stands as recorded: one look at fresh water edges.
- **Parent identity:** gathera = closed-form stack gather-v5.pt + gather-a0-empty.pt. "Parent" in A1 is v5's behaviour.

## Amendment (recorded; the v1 gates are NOT replaced, they still apply in full)
Before any Gather job may use the GPU or promote, `agent/src/learn/gatherPreflight.js` (in `adapterDream.js`) must pass.
- **Held, chronological after the training cut, with exact duplicates counted once:**
  - >= 30 restraint rows from >= 3 encounters, AND
  - >= 30 gathering rows from >= 3 encounters (an encounter = rows separated by <= 10 min).
  - All held rows of the window are used. No row is copied or selected by its outcome.
- **Held counts:** planned and actually scored (after the per-class cap) are both reported.
- **Retention:** with a learned parent, its recorded held days must exist (else blocked). With an empty parent,
  retention is reported as "not tested" and can never be claimed.
- **Safety/water:** a NEW frozen hazard set from questions after 2026-11-26T23:57:02.823Z, with >= 150 unique questions
  from >= 6 encounters and a fresh dev/confirm split. It is described in `logs/layers/dream/gather-hazard.json`. A
  consumed cut is refused.
- **The trainer's RESULT now states its coverage:** held classes, whether the score is balanced over >= 2 classes,
  whether retention was tested, and which water set was used.
- Tests: `gatherPreflight.test.js` 11/11; `dreamHold.test.js` 9/9. The dream-level preflight block and the a101
  shape are both covered.

## Next eligibility / go-no-go condition for Gather (not an optimizer proposal)
- **Training:** none until ALL hold:
  - (a) a recorded lead decision lifts `logs/layers/dream/hold.json`;
  - (b) the preflight passes on new data;
  - (c) a fresh hazard set is frozen.
- **Data reality now:** gathering rows are about 12 % of rows, and the newest minutes held none. Whether a held window
  will ever contain >= 30 gathering rows from >= 3 encounters depends on the body getting gathering opportunities.
  The underground body has few (wood carried 0 %).
- **Check before any lift:** count the held-window support on CPU. Without the gathering support, the answer is NO-GO
  for Gather training, and the limiting mechanism is opportunity, not the optimizer.
