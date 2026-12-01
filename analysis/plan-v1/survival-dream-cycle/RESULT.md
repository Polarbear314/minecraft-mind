# SDC: RESULT (2026-12-01 15:58Z → 17:00Z)

**TERMINAL: STOPPED before collection at predeclared DEV support gates. No candidate was trained.**

| Item | Result |
|---|---|
| New learned skill | **NOT TESTED.** No eligible target, so no experience collection, no fit, no candidate. |
| Old-skill behavioural retention | **NOT TESTED.** No candidate exists. S1 is unchanged (3706c477…). |
| Matched gameplay | None. There was no candidate to match. |
| Full creature / > 70 % model control | **NOT TESTED.** Its prerequisite (a validated native 3-D interface) is still unmet, and this cycle never reached a candidate. |
| Compute | About 20 sandbox gameplay-min (DEV only): 88 episodes in 4 jobs. 0 GPU-min. CPU fixtures only. |
| Live | Untouched. Nothing promoted, held or lifted. |

## What ran (all DEV, never trained on or scored)
### 1. Lava fields (LC)
**Physical probe:** valid (`sandbox/sdc/probe-report-lava.json`).
- Uniform-random moves into flagged directions cost 4.72 vs 2.69 HP over 4 steps.
- Lava contact 24 % vs 0 %; deaths 2 vs 0.
- Bodies climb out of pits: 34 of 45 moves that started in lava ended out of it.

**Need check (S1 greedy, 16 episodes, provenance clean): NOT NEEDED** (`need-lava-NOT-NEEDED.json`).
- 8.3 % of decision moves went into lava; the rule needed ≥ 10 %.
- Contact 2.2 % (needed ≥ 5 %); deaths 0 (needed ≥ 2).
- S1 reads "Lava is in my path" zero-shot and avoids it. There is no headroom.

### 2. Amendment 1, the single target change: cobweb fields (WC), committed before any web data
**Physical-support criterion FAILED** (`probe-report-web.json`):
- Flagged moves do end in a web: 81 % (criterion ≥ 20 %, met).
- But they cost only **+0.35 HP** over 4 steps: 1.09 vs 0.73. The criterion was ≥ +1.0.
- Webs trap the body (only 25 of 272 moves starting in a web left it), but they also hinder the zombie. "Stay" episodes lost 15.0 HP and random-move episodes 12.2. Being trapped is therefore barely worse than walking free.
- This is the obstacle "pause/shelter" pathology again. Per AMENDMENT-1: STOP, with no need check and no further target change.

## Conclusion (evidence, then hypothesis)
**Evidence.** Across five arena second-Survival hazards (obstacles, fire, soul fire, lava, cobweb), each one failed a different pre-fit condition:
- either S1's language prior already handles the hazard (lava);
- or the hazard's per-move consequence is too small next to zombie noise, or is confounded with pausing (fire, obstacles, webs).

None reached a valid learnable signal with headroom.

**Hypothesis, not tested:** in this flat zombie arena, with a named-hazard text interface, a meaningful second skill with real headroom may not exist. The arena's remaining Survival headroom is mostly zombie damage in constrained terrain (S1: 6.75 HP on lava fields against about 2.4 on open fields), not avoiding the named hazard.

## What exists and works (infrastructure, reported separately from learning)
`run_sdc.js` is a sandbox dream-cycle orchestrator. It runs these stages:
1. experience;
2. merge (sha, duplicate-id check);
3. AWR returns and a pre-fit gate;
4. one LoRA fit (write.lock, validity, served-copy sha);
5. hashed, read-only paired evaluation (ABBA, per-step provenance);
6. one score (zero-match and duplicate guards);
7. an idempotent sandbox KEEP/REJECT that keeps the parent as rollback and never writes a live pointer.

Its supporting parts and checks:
- Additional code: `train_sdc.py` (AWR on executed own actions, with old replay anchored to S1's own distribution), `gate_sdc.py` (SA gates unchanged), and `sdcenv.js` (lava and cobweb superset interface).
- Fixtures: env 8/8; CPU 7/7 (reward and death, censoring, masks, Python/JS text parity, gate GO/NO-GO/provenance/run-once); pipeline 15/15 (scorer verdicts and guards, CLI zero-match/duplicate/run-once, provenance, arms, frozen shas, resume, keep/reject idempotence and rejection, duplicate-launch lock and stale-lock takeover).
- **Not exercised:** the gate, the fit and the evaluation stages never ran on real data. The cycle is engineered and fixture-tested, not demonstrated end to end.

## State
- No process, port or lock is held.
- The sandbox world copy `sandbox/sdc/server-flat` now contains LA–LU (lava), QG/QH and WA–WU (web) layouts. `sandbox/sc` is unchanged.
- The `sandbox/sdc` service pointer is `survivala-current` → S1. It was written by `point()` during the need check.
- Commits: 8d5dd12, 6dd3c02, 2e27ea6, plus this result. Not merged or pushed.

## ONE next decision (user)
Choose one:
- **(a)** End the arena second-hazard line, with S1 as the Survival skill, and point the dream cycle at the creature-level blocker: native 3-D motor and interface fidelity, then > 70 % authority. The orchestrator is reusable once a target passes its physical and need screens.
- **(b)** Authorise one arena target defined by headroom on the old skill itself: zombie evasion in constrained terrain, whose primary measure is total damage on fresh lava or pillar fields. Screen it with the same CPU gate on a small S1 collection before any GPU spend. A risk: this improves skill 1 rather than adding a second skill.
