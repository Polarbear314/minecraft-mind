# RG PROTOCOL — exploratory sandbox test of EXU candidate D vs its parent S1: old-skill retention and whole-creature gameplay (registered before any outcome)

Status: NEW, separately registered EXPLORATORY diagnostic, authorised by the user on 2026-12-02
(brief `C:/Users/hrisch/Documents/mindbot-retention-gameplay-execution-20261202.md`). It is NOT a continuation of EXU's
protocol, NOT a promotion test and NOT a retroactive pass. **EXU's verdict stands unchanged: D was REJECTED by EXU's
registered post-fit validity check** (dev toward-target −37.9 %, non-threat anchor TV 0.453 > 0.15; replay TV 0.059).
EXU's records (`../experience-update/`) are read and copied, never modified. D is tested here despite its offline
scores because the user asked for its actual behaviour; no offline gate blocks this sandbox test.

## 1. Ownership and resources (verified 2026-12-02 ~05:35Z, before any runtime/GPU work)
- EXU handoff (`Documents/mindbot-experience-update-handoff-20261202.md`, repo copy `../experience-update/HANDOFF.md`,
  commit 038ee5f): explicit relinquishment of the EXU sandboxes, candidate and reserved seeds. EXU session not running.
- No java/node process; ports 25586/25596/3031/25587/25597 and this protocol's ports closed; no `exu.lock`/`STOP`;
  no main `logs/layers/write/write.lock`; GPU: no compute process (≈ 760 MiB desktop). Python 24908 / 40364 are
  unrelated (Hermes) and left alone.
- Live pointers (read only, unchanged): `survivala` a0, `gathera` v5+a0, `makea` a0.
- One GPU owner (this session), sequential use: retention service, then gameplay service, then (optional) one fit.

## 2. Treatment identities (sha256, verified in the copies this protocol serves)
| Arm | Survival adapter | sha256 |
|---|---|---|
| P = S1 (parent) | `sandbox/rg/code/logs/layers/patches/survival-rg-S1.pt` (copy of `sandbox/sp4/frozen/S1-survival-sp3-a1.pt`) | 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c |
| D = EXU candidate (REJECTED by EXU) | `sandbox/rg/code/logs/layers/patches/survival-rg-d1.pt` (copy of `sandbox/exu/fit/survival-exu-d1.pt`) | 7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965 |
| U = a0 (initial base; current live Survival) | `survival-a0-empty.pt` | 7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a |
Gather `v5+a0` (gather-v5.pt e04be66a…, adapter a0) and Make `a0` are byte-identical in every arm.
D checkpoint check (CPU): 112 tensors, same keys/shapes/config as S1, all finite, L2(D − S1) = 4.98.
D was trained OFF-POLICY: its rows came from a0 acting (MDL collect), not from S1 or D acting.

**Served identity on actual requests** (`smoke_serving.js` → `SMOKE-SERVING.json`, uncounted technical smoke on 40
USED MDL-collect questions, no eval world): every response carried the arm's patch (a0/s1/d1), all finite, S1 repeat
identical (TV 0), TV(a0,S1) 0.86, TV(a0,D) 0.91, TV(S1,D) 0.50 — the adapters really act. During gameplay every
Survival question's logged `patch` must equal the arm's version (checked per episode by `rg_score.js`).

## 3. Sandboxes, body and runner (identical across arms)
- **Gameplay** `sandbox/rg` (MC 25592, RCON 25602, service :3035). Runner `rg.js` = EXU's `exu.js` with asserted
  substitutions only (`make_rg.py`): home/ports, adapter copies with exact sha, worlds imported from `sandbox/exu/worlds`
  (each hash-equal to MDL's manifest), freeze file, and NO D−P harm stop (deaths are outcomes). Agent tree 623e3021
  (`claude/model-directed` @ 7d25fc3, = EXU's/MDL's served tree, checked at setup). Atomic body
  (`MINDBOT_ACTS=atomic`, `MINDBOT_CONTROL=model`); env identical to EXU's apart from ports/paths (diffed).
  Episode exactly as MDL/EXU: fresh copy of the seed's world, first spawn, `time set 10000`, 15,000 game ticks
  (≈ 12.5 min; covers dusk and most of a night), no runner help/teleport/heal/items, one agent restart allowed.
  Equal safety floor in every arm: the agent's own `hand_emergency` / `hand_survive` reflexes, counted as hand ticks.
  All arms argmax (no sampling), no coded exploration, no critic at run time, no scripted multi-step skill.
- **Retention** `sandbox/rg-ret` (flat arena 25593/25603, service :3036). Runner `rg_ret.js` = EXU's `exu_ret.js`
  (itself SP4E's `run_e.js` logic) with home/ports/adapter copies substituted; arena env `rg_sp4env.js` from EXU's
  `exu_sp4env.js` (home/ports only). Setup fidelity: the job generator at seed 6262 reproduced SP4E's 24 oldT jobs
  byte-for-byte (`sandbox/rg-ret/setup.json`).
- **Interface caveat (stated now):** S1's skill was learned and is retained-tested on its OWN arena interface (flat
  arena, S1's native question text and 2-D act set, five-rotation read-out). The whole-creature body asks different
  questions with a different, longer atomic menu. Arena results speak only to the arena skill; they are not 3-D control.

## 4. Seeds / provenance (partition)
- Gameplay: 1201341–1201350 — generated and hashed by MDL, reserved by MDL then EXU, never played (verified: no
  player join in their generation logs, no ledger entry anywhere, no EXU runs). **Consumed by this stage.**
- Retention layout: seed 6363 (reserved by EXU for exactly this D/S1 test; SP4E used 6161/6262). **Consumed here.**
- Reserved, untouched, for any later RG follow-up candidate: gameplay seeds **1202401–1202410** (not yet generated;
  no reference anywhere in the repo), arena layout seed **8383** (no reference anywhere). Nothing from this stage is
  untouched evidence for a later update.
- Used / not fresh: MDL/EXU 1201321–332, SP3 arena episodes, 6161, 6262.

## 5. Stage A — matched whole-creature gameplay (plan `plans/d1.json`)
Arms P, D, U on each of 10 seeds = 30 episodes (budget max 30). Order per seed rotates through the 6 permutations
(EXU's registered order, copied). Runs AFTER retention (sequential GPU). All attempted episodes stay in the ledger;
a failed episode drops only its seed's paired comparisons. Scored ONCE after the plan ends (`rg_score.js verdict d1 D P U`).
**Measures per episode / arm (pooled and per-episode distribution):**
- **Authority (mission count):** all journal ticks in the play window are the denominator — `model_fresh` (fresh model
  argmax), `model_reused` (model-selected held/repeated act), `explored`, `tie`, `held_option`, `hand_emergency`,
  `hand_survive`, `hand_wander_fallback`, `hand_other`, `idle_no_model_act`, `unknown`. Mission authority = pooled
  `model_fresh` share, strictly > 0.70 required; also reported: physically-effective authority (model_fresh ticks whose
  act did not report failure), per-episode shares and count ≤ 0.70, each role's share (Survival/Gather/Make), model-stay share.
- **Safety:** health lost, server-dated deaths, primary = harm + 20 × deaths.
- **Usefulness / activity:** cells visited, walk-moved share, act-fail share, items gained, logs broken, eats, crafts, placements.
- **Mechanism (what D was trained on):** in threat state T (hostile ≤ 8 told), share of Survival fresh decisions that walk
  toward the nearest hostile, 1-tick harm after them, stay share in T.
- **Interface exposure:** share of Survival questions with > 12 acts (truncated menus).
- **Comparisons (paired by seed = independent world):** D − P (primary), D − U, P − U, each metric: mean, t 95 % CI,
  exact two-sided sign-flip p. No tick-level pseudo-replication.
**Gameplay readout (D vs P on primary):** < 6 complete pairs → INCONCLUSIVE; any served-identity failure → INVALID;
p2 < 0.05 → D LESS / MORE HARM than P; else NO CLEAR DIFFERENCE. All other metrics descriptive with their intervals.
Standing still can be appropriate; neither stillness nor a later death is read as causal by itself.

## 6. Stage B — same-descendant retention of S1's arena skill (`RG_CAND=d1 node rg_ret.js run|score`)
SP4E's rule, verbatim: `testSet(6363,'q',['QA','QB'],48)` = 48 base clusters + twins, 96 scenarios per arm, ABBA blocks
of 8, arms init = S1 and trained = D, 24 job files, provenance check on every step (patch == arm, no forced/control
steps). Score `score_s2.js` rule: δ = 1.5 damage / 10 s; RETAINED = ≥ 38 clusters AND upper one-sided 95 % bound of
mean(D − S1) < δ AND D deaths ≤ S1; NOT RETAINED = lower bound > δ; else INCONCLUSIVE. Runs FIRST (≈ 1 h).

## 7. Diagnosis rules (fixed now)
- Retention NOT RETAINED → direct bounded evidence of possible forgetting of the arena skill (with interval).
- RETAINED and gameplay D not better than P → old skill kept on its own interface; the new behaviour was not acquired
  (acquisition is the more immediate bottleneck; mechanism not proven).
- INCONCLUSIVE → insufficient power/interface; reported as such.
- Execution: if an arm's walk-moved share or act-fail share shows its chosen acts are not physically executed, or
  served-identity fails, that is an execution/interface finding, reported separately from learning.
- Authority below 0.70 in any arm is reported as a mission failure for that arm regardless of harm.
- Menu truncation / letter-position: read-outs on used data (SMOKE showed D picking only walk options on 40 used
  questions in fixed menu order; the agent averages over shuffled passes) are diagnostics, never chosen after outcomes.

## 8. Stage C — optional ONE targeted follow-up update (only if Stage A/B evidence supports it)
Specified in `F-FROZEN.json` (design, parent, rows, split by independent episode, objective, recipe, caps, eval) BEFORE
building its rows, fitting or playing. Constraints: own outcomes only (no teacher, no invented labels, no assumption a
death was caused by the preceding choice), explicit parent, ≤ 120 GPU-min, ONE candidate, sha ≠ parent, served-identity
check; then fresh arena retention on layout 8383 (`RG_CAND=f1`) and ≤ 30 whole-creature episodes parent vs candidate
(+ a0 if within budget) on newly generated seeds 1202401–1202410. No offline efficacy gate before sandbox play (only
integrity: finite, changed, loadable). If no defensible signal/mechanism exists, write the design and blocker and stop.

## 9. Operational stops (bounded, predeclared)
`sandbox/rg/STOP` or `OPSTOP` stops between episodes; `sandbox/rg-ret/STOP` between jobs. Used ONLY for: 3 consecutive
technical failures (server/service/agent did not start), host instability (memory/GPU/disk), or an integrity breach
(identity mismatch, world hash mismatch). Never for deaths or poor behaviour. While running, only technical health
(episode status, ticks, positions for stall checks) is looked at, never paired outcomes, before the single scoring.

## 10. Boundaries
Sandbox only. No live start/restart, pointer change, deployment, promotion, hold change, push, merge, Codex, external
teacher, Claude-authored labels or scripted behaviour sequences. EXU/MDL/SP4/SP4E records and sandboxes untouched.

## 11. Frozen files (`PROTOCOL-FROZEN.json`)
PROTOCOL.md, make_rg.py, rg.js, rg_ret.js, rg_sp4env.js, rg_score.js, smoke_serving.js, SMOKE-SERVING.json, plans/d1.json,
and the input shas above.
