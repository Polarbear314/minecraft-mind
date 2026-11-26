# v1.15: one candidate outcome specification and its PROSPECTIVE validation — FROZEN before any fresh data is read

Written 2026-11-26 ~19:30 UTC. Authorization: `C:/Users/hrisch/Documents/mindbot-outcome-validation-lead-authorization.md`.
The v1.14 verdict (FAILED, `analysis/plan-v1/v114/`) is unchanged; its validation days are now development evidence.

## Step 1 findings (development, existing data, `measure_audit.js`, `dev_check.js`)
- v1.14's 60-min value stitched tick gaps of up to 180 s. Before the dawn fix (18:14:12Z), those gaps were real
  disconnections at every dawn (every ~20 min). **Without stitching, 20,576 of 55,710 legacy windows are cut by a
  gap**, and the windows that remain "complete" are almost only those ending in a death within ~20 min. A per-try
  60-min value is therefore survivorship-biased on legacy data. Only post-dawn-fix data has uninterrupted hours.
- Re-run without stitching on the v1.14 data: only 2 eligible pairs remain (both "nothing -> dig below" at dusk,
  17 lives). Digging: deaths 0.77 vs 0.85, but rescues 0.23 vs 0.15, sustained traps 0.23 vs 0.15, stuck share
  0.057 vs 0.031, longest stationary spell 5.7 vs 3.3 min. Life-cluster 95 % intervals all include 0. Ambiguous.
- Overlapping windows: thousands of tries share the same minutes. Units of uncertainty here are LIVES.

## The ONE candidate specification (`rate_spec.js`, `measure_audit.js` measure(); code frozen at this commit)
- Window per try: up to 60 min, observed until the first death, logged rescue, gap > 30 s, unexplained jump > 20
  blocks or log end. Never stitched. Death and rescue are events, not resets.
- Per (group, act): rates per alive observed hour: death-or-rescue, sustained trap (a stationary spell >= 15 min in a
  3-block horizontal box with >= 5 min of daylight in it, or a rescue), stuck share of alive time, food eaten.
  Shrunk toward the group with 60 alive minutes (the PRIOR idea).
- Label: "better" B for a try that did A only if B (>= 5 tries, >= 60 alive min, same group level) has a
  death-or-rescue rate <= 0.8 x A's AND trap rate <= A's AND stuck share <= A's (no exchange rate between death and
  trapping: never worse on any, materially better on death/rescue). Else A is "fine" only if its own window had no
  death, rescue or trap and >= 5 alive minutes. Any act on the menu may be recommended; no act list.
- Development check (inspected data, not proof): of 11 eligible later pairs, roughly half had a lower later
  death/rescue rate, and several failed the trap or stuck guard (mainly dig-below recommendations from a table built
  before 11-24). The candidate is not expected to pass easily. It is kept because the measurement is defensible,
  not because it looks good.

## Prospective validation (`prospective.js`)
- FREEZE = 2026-11-26T19:45:00Z. Recommendations come only from tries before FREEZE, measured with the log cut at
  FREEZE (`measure_audit.js --until FREEZE`); saved once as `frozen-recs.json`.
- Fresh = tries at or after FREEZE: all after the dawn fix, body = baseline + step-up + Make feasibility,
  weights a0 / v5+a0 / a0. Nobody reads their outcomes before the single score.
- Eligible pair: >= 5 fresh tries of A and of B in the pair's group, from >= 3 distinct lives each.
- Support gate: >= 6 eligible pairs AND >= 30 distinct lives across them. Only counts (`support`) are checked
  before the gate. ONE `score`, when support is reached or at CHECKPOINT = 2026-11-28T20:00Z, whichever comes first.
- Endpoints, pooled over eligible pairs (weight min(nA, nB)), per alive hour:
  - primary: death-or-rescue rate ratio B/A, with a life-cluster bootstrap (2000, seed 0) 95 % upper bound;
  - guards (absolute, point estimates): sustained-trap rate B <= A; stuck minutes per alive hour B <= A;
  - reported, not gated: food eaten, picked up, distance walked; a rescue-excluded sensitivity analysis.
- Verdict:
  - **PASS** = support + ratio upper bound < 1 + both guards.
  - **FAIL** = a guard fails, or the ratio point estimate >= 1.
  - **INCONCLUSIVE** = support not reached by the checkpoint, or a better point estimate whose interval includes 1.
  Only PASS allows the one dry run.
- Known limitation: the acts compared are the body's own choices in the same situation group, which is
  observational. Selection within a group is not removed.

## If PASS: ONE dry run (no promotion)
Rows = the candidate labeller over all tries up to the score, the dream's usual split. Same trainer, the original
gates (A0/A1/A3/yields), no promotion, one GPU owner (write.lock). Development diagnostics from `PROBE-RULE.md`
(underground dig rate vs a0, sky probes, held per class incl. stay) and food. Stop on any gate or diagnostic failure.
A pass is offline readiness only: the next step is the smallest matched fresh-world/sandbox confirmation design.
FAIL or INCONCLUSIVE: no training; report which assumption failed. No automatic retry with another objective.

## Freeze record (disclosed deviation)
- `frozen-recs.json` was written at 2026-11-26T19:30:33Z, not after 19:45Z: the wait loop compared against the wrong
  hour. Its table used every try up to 19:28:56Z (the agent restart), with windows cut at the log's end then (19:30).
  No try at or after FREEZE (19:45:00Z) existed or was read. Tries from 19:29 to 19:45 are in neither set (unused).
  FREEZE, fresh data, eligibility, support gate, endpoints and verdict rules are unchanged.
- Frozen: 111 recommendation pairs from 57,508 pre-freeze tries. Row classes: see the file. Many recommendations are
  "-> step up" (live only since 16:54Z, so little exposure) and "-> place ..."; the prospective test decides.
