# v1.14 (2): Survival outcome-validity audit — rule FROZEN before any scoring

Frozen 2026-11-26 ~18:15 UTC, before `outcome_audit.js` has computed any 60-min value, label or validation number.
Nothing below changes after the first run. CPU only. Reads raw logs; writes only into `analysis/plan-v1/v114/`.
Originals (tick/question logs, `logs/layers/write/*` rows) are not modified.

## Data
- Survival tries from `episodes()` (learn/experience.js, unchanged: executed key, same-act merging) over the
  experiment `village-75-night10` (from 2026-11-20T19:39:16Z) up to the audit run, all tick files concatenated in time
  order (the live labeller works per UTC day file; that day-boundary cut is itself a truncation and is reported).
- Rescues: the teleport lines of `logs/rescue-*.log` (operator interventions; times as logged).

## Two windows per try
- **Short (existing, unchanged):** `value()` — 400 ticks, half-life 120 ticks, ends at any > 30 s gap or a death.
- **Long (supplementary, V60):** 60 min of wall time from the try's tick.
  - Per tick, the same observed terms as `value()`: health lost -1/pt; food eaten +0.5/pt; food picked up +0.25 each
    (max 8 per tick); night tick enclosed +0.025, in the open -0.025; food <= 3 -0.025; immobile (`stuckFlags`) -0.025.
  - Weight 0.5^(elapsed seconds / 1200) (half-life 20 min of wall time).
  - Death (health <= 6 then 20): -10 x weight, the window ends (complete, "died").
  - Logged rescue inside the window: -10 x weight, the window ends (complete, "rescued"). Declared assumption: a rescue
    is recorded only after the watcher found the body unable to leave for a long time; it is scored like a death
    (the body would not have lived on unaided). No cause is invented: only the rescue's time is used.
  - Interrupted observation: a tick gap > 30 s and <= 180 s, with the body within 3 blocks of where it was and no
    respawn across it, is bridged (the gap adds nothing). Any longer gap, or a jump > 20 blocks that is not a logged
    rescue or death, censors the window there.
  - Complete = ended by death or rescue, or >= 50 of the 60 min observed. Otherwise censored: no V60 (not labelled).
- Reported separately: complete / died / rescued / censored-by-gap / censored-by-log-end; tries before vs after the
  Stage 1 switch (2026-11-25T08:17Z; before it hand-written layers and earlier models helped run the body =
  early-data assistance); tries whose 60 min contain a rescue; short windows cut by a gap.

## Candidate labeller ("dual")
- `label()` unchanged (positive rule, MARGIN, MIN_TRIES, PRIOR) run twice: once with the short value table, once with
  the V60 table (same episodes; V60-censored tries excluded from both for this candidate).
- A row is kept only if both labels exist and are equal (the same act, short- and long-run). Counted: agreements,
  disagreements, one-sided.

## Validation (chronological, reserved)
- Development = tries before 2026-11-24T00:00Z. Validation = tries from 2026-11-24T00:00Z on (never used to build
  the table the recommendations come from; never relabelled or tuned). Known trap episodes are inside development
  or validation by date only; they are not used as separate proof.
- Recommendations: every (group, chosen act A -> target act B) that the dual labeller makes as a "better" label on
  development tries, built from the development tables only (fine group, or coarse where label() used coarse).
- Eligible pair: >= 5 validation tries of A and >= 5 of B in that same group, each with a complete V60.
- Measured per pair, on validation tries: d = mean V60(B) - mean V60(A); H = rate of death-or-rescue within 60 min;
  S = mean immobile minutes within 60 min. Pooled with weight min(nA, nB).

## PASS (all of these) — otherwise STOP, Survival stays paused on a0
1. Support: >= 8 eligible pairs and >= 200 validation tries in them.
2. Pooled d > 0 and its 95 % bootstrap lower bound > 0 (resample validation tries within each pair and act,
   2000 draws, seed 0).
3. Hard outcomes not worse: pooled H(B) <= H(A) and pooled S(B) <= S(A).
4. Consistency: d > 0 in >= 60 % of eligible pairs.
5. Not contradictory: of the dual labeller's development rows, <= 30 % lie in fine groups whose most common label
   covers < 50 % of that group's rows.
6. Not rewarding inactivity: the share of dual rows labelled "nothing" or "stay" is <= the body's own share of
   those acts among the same tries + 0.10.
The existing short-window labeller is scored the same way for reference only (not part of the pass).

## If PASS (and only then)
ONE Survival training dry run on the dual rows (all dates, the dream's usual split), existing gates unchanged, no
promotion, scored with the v1.12 probes (`PROBE-RULE.md`: underground dig rate vs a0, sky probes, held per class).
Stop if any gate or the underground diagnostic fails. Even a pass is offline readiness only; a live promotion needs
the smallest matched sandbox confirmation first. No sampler/horizon sweep, no blend.
