# PROBE-PHYS-v117: physically grounded sky/underground diagnostic (frozen 2026-11-26 23:53Z, before any candidate score is read)

Authorization: `C:/Users/hrisch/Documents/mindbot-sky-validation-and-bounded-execution-authorization-20261126.md`, part C.

## Why
The v1.12 probe bins (`analysis/plan-v1/v112/freeze_probe.py`) put a question in "sky" when its text said "Open sky above".
v1.16 showed that text is said whenever the block two above the head is empty: 83 % of covered moments were called open
sky. The v1.12 "sky" bin is therefore not a physical-sky bin, and "underground" is "roof right overhead".
**The v1.12 files and every result recorded on them stay as they are** (they are what was measured). They are no
longer described as physical-ground-truth bins.

## Frozen rule (implemented in `freeze_probe_phys.py`; run once; outputs and sha256 in `probe-phys-freeze.json`)
- **Inclusion:** identical to v1.12: Survival questions, 2026-11-26T13:18:42.309Z <= ts < 15:45:00Z, "dig below" on
  the menu, unique by (situation, menu). Development data (the v1.12 diagnostics were run on these questions).
- **Ground truth:** the logged 24-block sky scan `aff.sky` on the tick the question was built from: the latest tick
  at or before the question, at most 3 s earlier.
- **Alignment check:** that tick's `aff.roof` must agree with the words shown (v1 words say "Open sky above" exactly
  when roof is false). A disagreement means the join is not the question's own observation.
- **Unknown:** no tick within 3 s, no `aff.sky`, or a failed alignment. Unknown is kept out of both bins and
  counted. It is never guessed from the text.
- **Bins:** `covered-phys` (aff.sky false) and `open-phys` (aff.sky true). Caps and shuffle as v1.12: seed 112, 300
  and 200, each then sorted by time.
- **Disclosed with the sets:** how the shown words cross-tabulate with the physical bins.

## Use
- The acceptance requirements are the existing ones in `PROBE-RULE.md` items 2-3, read on `covered-phys` in place of
  the text-based "underground" set:
  - underground dig-below pick rate <= a0's on the same set;
  - "dig below" is not the candidate's most frequent pick there.
- `open-phys` is the control.
- a0's reference is measured on the new set when it is first used. Old a0 numbers are not reused.
- **If v1.15 passes,** its one conditional dry run uses these sets, not the v1.12 bins.
- **Limits:**
  - This is diagnostic validity only. It never turns a failed candidate into a pass.
  - Candidates already scored on v1.12 keep those results.
  - Re-scoring old candidates on the new sets is development information, not acceptance.
- **Stop condition:** if either bin has fewer than 30 cases after the unknown filter, the diagnostic is not
  reliable. That stage stops and says so; nothing is guessed.
- **Labels:** the experience labeller's grouping (`experience.js`, open = no roof) has the same conflation. It is NOT
  repaired here. Any learning that claims to condition on real sky needs its own versioned label correction first,
  and old and new labels are never pooled under the old validation.

## Built 2026-11-26 23:53Z (`probe-phys-freeze.json`)
- **Included:** 863 unique questions. Unknown: 0 (every question aligned with its tick; roof agreed with the words in all 863).
- **Physically covered:** 748.
  - 637 of them (85 %) were shown "Open sky above".
  - 111 were shown "Something is over my head".
- **Physically open:** 115, all shown "Open sky above".
- **So the v1.12 "sky" bin was mostly covered moments.** Its results describe "no block right overhead", not real sky.
- **Frozen sets:**
  - `probe-covered-phys.jsonl`: 300 cases, sha256 02f75306d8ce6969...
  - `probe-open-phys.jsonl`: 115 cases, sha256 eb867a60228095d1...
- Both bins are >= 30, so the diagnostic is usable.
