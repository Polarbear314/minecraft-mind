# PRESERVE-SCORECARD-v120: preservation scorecard and the opt-in split v2 (implementation checkpoint)

Written 2026-11-27 ~07:10Z.
- **Authorization:** `C:/Users/hrisch/Documents/mindbot-preservation-scorecard-execution-authorization-20261127.md`.
- **Scope:** evaluation plumbing only. Nothing was trained, deployed, promoted, held or unheld.
- **Protected work:** v1.15, the Make report and the sky stage are unchanged.
- **Not opened:** any reserved outcome.

## Status, kept separate
| | State |
|---|---|
| **Implementation** | DONE. `cortex/preserve_data.py`, `cortex/preserve_eval.py`, and the opt-in `adapter_learn.py --split v2` (default `legacy` unchanged). |
| **CPU tests** | 22/22 PASS (`test-preserve-output.txt`). Synthetic fixtures only. |
| **Manifests** | Frozen. Gather: both buckets SUPPORTED. Make: NOT SUPPORTED (8 unique rows of 30). Survival: excluded until v1.15 closes. |
| **GPU self-check** | **PASS, exactly zero difference.** 800 cases, 2 runs, 400 s, under `write.lock`. Live-latency cost disclosed below. |
| **Learning / retention / gameplay** | **None shown.** This is measurement machinery. |

## Files and rollback
- **Code (phase2):** commit bd4ac9b plus this checkpoint commit.
- **Rollback:** delete the two new modules and drop `--split`. The default trainer path never imports them, and no scheduled dream passes `--split`.
- **Artifacts in this folder:**
  - `manifest-gather.json`, sha256 hash field `e789091a…4e60`;
  - `manifest-make.json`, `0168c397…2a4b`;
  - `deaths.json` (502), `rescues.json` (11 teleport times);
  - `split-legacy-cpu.json`, `split-v2-cpu.json`;
  - `selfcheck/` (two result files, meta, scorecard, log).
- **Originals:** `logs/layers/eval/preserve-v120/`.

## Definitions (fixed before any scoring)
- **Encounter:** rows less than 10 minutes apart, the preflight's rule. A death or a logged rescue teleport also starts a new one.
  - This is a heuristic. Timestamps do not prove independence.
- **Duplicate family:** label + sorted keys + situation, lowercased with numbers replaced by `#`.
  - The earliest row represents the family, and the others are dropped.
  - So repeated abstentions cannot create support. A fixture of 200 copies counts as 1 unique row.
- **Buckets:**
  - **`gather.gathering`:** "gathered, the pack grew, unharmed".
  - **`gather.restraint`:** "nothing". Broken down by reason: 9,493 quiet-convention rows, 494 "gathered, then hurt".
  - **`make.craft`:** a craft with a recorded outcome.
- **Support rule, applied before scoring:** ≥ 30 unique rows from ≥ 3 encounters per bucket. Below that the bucket reads NOT SUPPORTED with its counts, and no score is computed.
- **Exclusions:**
  - Survival entirely.
  - Days ≤ 76: gather-v5 was trained up to day 73 and held out on 74–76.
  - Rows at or after the consumed a101 hazard cut (2026-11-26T23:57:02.823Z).
- **Confirmation half:** rows from 2026-11-26T00:00Z onwards are kept untouched and were never scored. They include every observation-v2 row.
  - Gather gathering: 383 unique rows from 49 encounters.
  - Gather restraint: 1,621 rows from 74 encounters.
- **Source authority:** selected development cases are "asked" (383 + 355) or "rebuilt" (17 + 45). A rebuilt prompt may differ from what the live layer saw.
- **Gather manifest counts:**
  - 46,452 rows in;
  - 2,603 dropped as days ≤ 76; 393 dropped after the cut;
  - 28,455 near-duplicates dropped, of which 3,624 exact;
  - 15,001 families remain;
  - development support: gathering 3,010 unique rows from 226 encounters, restraint 9,987 from 345;
  - 400 cases per bucket, picked round-robin across encounters.

## Scorer
- **Incumbent:** the actual serving Gather, resolved from `gathera-current.json`.
  - gather-v5 parts, sha256 `e04be66a…`, applied exactly as `layer_service`.
  - Plus `gather-a0-empty.pt`, sha256 `77265102…`.
- **Read-out:** `steer_trial.score_case`. It is the live prompt, read out by letter, averaged over 2 menu orders seeded per case id; the orders are recorded per case.
  - Probabilities are keyed by canonical act key.
  - The live service reads only the one offered order. This 2-order read-out is declared and identical for both arms.
- **Comparisons are refused** when case ids, prompt hashes, observation versions or menus differ.
- **Drift:** total variation, KL(incumbent‖candidate) and pick flips.
  - Computed only where the action supports are equal. A support mismatch is reported, never renormalized.
  - Labelled secondary: agreement is not competence.
- **Regression:** the 95 % paired encounter-cluster interval lies entirely below 0. Per-skill numbers are always shown.
- **Candidate training overlap:** cases on days a candidate trained on are dropped and counted.

## GPU self-check (incumbent vs itself)
- **Tolerance, declared in code before the run:** identical picks, accuracy delta exactly 0, max |Δp| ≤ 1e-4 (one rounding unit).
- **Result:** 0 flips, max |Δp| = 0.0, total variation 0, KL 0. **PASS.**
- **Baseline stored for later comparisons:** R[gathera:v5+a0] = gathering 0.545, restraint 0.6375.
  - **Restraint** is above the random-pick chance of 0.441 (encounter-cluster 95 % interval 0.59–0.69). This is an ability the incumbent shows.
  - **Gathering** is not above chance (0.583; interval 0.49–0.60). So no gathering ability is demonstrated to preserve. A gathering drop would be measured, but it could not count as losing a skill.
- **Cost:**
  - 2.35 GB peak alongside the service.
  - **Live Gather latency rose from about 350 ms to about 2,080 ms median (90th percentile 2.8 s, max 3.6 s) during 06:53–06:59:33Z.**
  - No request reached the 10 s timeout, and the tick rate held (about 195 per 5 min).
  - Questions answered per 5 min fell from about 390 to 200–300, then recovered at 07:00.
  - It overlapped the minutes right after the tenth rescue. **Disclose 06:53–07:00Z as degraded decision latency.**
  - **Next time:** throttle between cases, or score only when the service is paused for a sanctioned reason.

## Trainer split v2 on real rows (CPU, data section only, a101's boundaries 520/521; descriptive)
- **Legacy:**
  - 41,278 training rows; validation is a 10 % hash of rows (120 after the cap).
  - Held: 568 rows (555 "nothing", 13 gathering), with no deduplication.
- **v2:**
  - before: 46,452 rows / 15,872 families / 457 encounters;
  - after: 15,595 rows;
  - train 13,835 rows (389 encounters), validation 1,734 (43 whole encounters), **held 26 unique rows from 2 encounters (19 "nothing", 7 gathering)**;
  - 1 buffer and 1 boundary encounter dropped; 471 families that crossed splits removed;
  - leakage in ids, families and encounters: 0.
- **Meaning:** the held days after day 520 cannot support a held-out claim. This does not reinterpret a101's FAILED verdict.

## Next decision
There is now a trustworthy evaluation path for Gather restraint. The next eligible own-experience candidate can be scored against the incumbent offline, with no promotion:
- `preserve_eval.py score --candidate-meta`, then `compare`.
- The confirmation half stays untouched for a final check.

Still blocked, by data rather than tooling:
- Make (8 / 30);
- Survival (v1.15);
- a gathering skill the incumbent actually has;
- across-update retention, which needs an UPDATED descendant.
