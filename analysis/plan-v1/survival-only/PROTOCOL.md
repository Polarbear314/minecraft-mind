# SO: Survival-only learning and skill retention — bounded sandbox study (protocol)

**Authorization.** User brief `C:/Users/hrisch/Documents/mindbot-survival-only-approved-mission-20261206.md` (12-06), which supersedes the
stopped SR study (SR is preserved and never resumed: commit `18cf972`, `survival-retention/SUPERSEDED.md`).
- Sandbox only. No live change, restart, pointer edit, promotion, deployment, push, publication or Codex.
- GPU: one owner (this session), at most 120 GPU-minutes per fit and 360 in total. One fit.
- Worktree `.claude/worktrees/survival-only`, branch `claude/survival-only` (from `18cf972`), folder `analysis/plan-v1/survival-only/`.
- Own resources: `sandbox/so-arr` (MC 25800, RCON 25810, service 3090, `so-arr.lock`); `logs/layers/write/write.lock` only while the fit runs
  (by "survival-only").
- Resource check before starting (12-07 ~03:50Z): no java or node processes; no listening ports 25500–25900 / 3000–3100; no `write.lock`;
  GPU holds only desktop applications; the user's Hermes python processes and Lunar Client left alone. SR halted itself at 03:28:47Z.
- Every earlier study's files, verdicts, worlds and checkpoints are only read. No further experiment starts after this one.

## 1. Starting checkpoint and what its evidence shows

**Parent P0 = Survival adapter mc3** (`survival-mc-mc3.pt`, sha `e2c85d3c…`; lineage tag `p0`). Reference **A0** = untrained empty Survival
adapter (`a0g`, `survival-a0-empty.pt`, sha `77265102…`).

Why mc3: it has the strongest *verified* zombie evidence in the lineage. Exactly what that evidence shows:
- DR evalA (2-zombie field Z, whole creature with Gather on): p0 (= mc3 Survival) survived **+16.4 s longer than a0** (CI 13.7–19.0, 12 pairs),
  ~30 s on average; **every episode died** (deaths at a floor). PR evalP: 29.5 s, all died. d3 (a descendant) was not different; d2 was shorter.
- S1 zombie arena (10-s night arena, Survival only): mc3 RETAINED vs S1 (MC study, seed 9393).
- So: **longer survival time in some settings, not reliable zombie escape.** No escape has ever been measured.
- Fall: FALL, MC (3 cycles: F1→mc3) and R1 changed choices but **did not establish reduced fall damage** (217 vs 217; 129 vs 130; R1 no clear
  difference). mc3 has **no** established fall skill. R1 showed that once stale walks are blocked, Survival-walk fall harm fell 126→15 HP
  while Gather (acting blind) took over the harm — in this study Gather is off.

## 2. Body (identical in every arm; interface engineering, never credited to learning)

- `so_arr.js` = SR's runner (`sr_arr.js`, tree `62b2d427…` = SR = PR = DR) derived by `make_so.js` with asserted substitutions.
- **Survival only:** `GATHER_MODE=off`, `MAKE_MODE=off` in every arm (the layers are never asked and never act). When Survival answers
  `nothing`/`stay`, or a walk answer is dropped because the body moved (WALK_FRESH), the body idles: counted as non-model ticks
  (`idle_no_model_act`) or model ticks (`stay` is a model act) exactly as the provenance says.
- Kept from SR/DR: atomic acts, ground words (DROP_SENSE), model walks may drop (WALK_MAX_DROP 64), WALK_FRESH, ASK_FRESH(+THREAT), SCAN_ALL,
  IDLE_FIX, hard border. Hand-written floor that can still preempt (counted as `hand_*` ticks): border return within 1 block, creeper,
  evening hostile within 3 blocks (never: fixed day), hazard-block avoid, starving/low-health eat. **No hand flee from zombies by day** (the fear
  flee is off in atomic mode). No rule chooses how to avoid zombies, falls, attack or escape.
- Survival's own menu each tick: walk N/E/S/W (4 blocks), stay, nothing, dig/place options when possible, and **`attack` (nearest hostile
  ≤ 6 blocks)**. There is no model flee option. The prompt names hostiles with distance and 8-way bearing and the ground on each compass line.
- Ground truth every 0.5 s by RCON: position, health, fall cm, damage taken, deaths; **new: every zombie's position and health** (only when the
  scenario has mobs).
- 90-s episodes, fixed day, easy, fresh player and pristine region per episode, no help, rescue, heal or teleport.
  **K only:** the body starts with a stone sword in hotbar slot 0 (every arm), so the model's own `attack` is physically effective
  (bare hand: 1 HP per swing against a 20-HP zombie at ≤ 1 swing per decision).

## 3. Scenarios (`scen_so.js`; fresh seeds never used before)

- **Z** (DR/PR 2-zombie field) and **Z1** (DR's 1-zombie field): flat, trunks, zombies 8–11 blocks away (fire resistance). Zombie skill.
- **A** mesas (collection, dev, in-family test), **U** ridges/trenches (unseen family, test only), **C** safe control: FALL/MC ledge fields
  with safe paths and harmful drops (≥ 4) next to every start; no mobs.
- **K** (new, Stage 3): a 3-wide stone causeway at height 7 or 10 from a plateau to a dead-end tip; the body starts 2 blocks from the tip, one
  zombie 6–8 blocks away on the causeway between the body and the plateau; every other side is a drop of 7 or 10 (4 or 7 HP). Half the seeds
  add a staircase off the tip (a harmless way down); half are a pure dead end. Valid answers include fighting, dropping, using the stair,
  waiting, or failing — none is forced.

## 4. Stage 1 — the earlier skill (plan `s1`, 32 episodes)

P0 vs A0 on Z `s1z01–08` and Z1 `s1y01–08` (arm order rotated). Measures: survival seconds, deaths, **escape** (alive at 90 s AND nearest live
zombie ≥ 10 blocks at the end, or all zombies dead), contact share (nearest zombie ≤ 2 blocks), movement, attacks, authority.
Verdict (`score_so.js s1`), on pooled Z+Z1 pairs, survival seconds P0 − A0:
- BLOCKER if P0 all-tick authority ≤ .70 (action interface), or the field is at a floor/ceiling (≥ 90 % of episodes within 5 s), or < 12 pairs.
- **DISCRIMINATES** if CI lower > 0; REVERSED if CI upper < 0; else DOES NOT DISCRIMINATE.
- P0's Stage-1 numbers are the reference behaviour. Escapes are reported as counts; extra seconds alive are never called escape.

## 5. Stage 2 — own fall experience, one update, fresh evaluation

1. **col** (20 episodes): P0 plays fresh A mesas `soa01–20` sampling its own Survival distribution (`SURVIVAL_SAMPLE`); train 01–15, dev
   16–20. NO-GO (technical) if fewer than 15 complete.
2. **rows** (`rows_so.js`, once): GD's frozen `realRows` on P0's own col episodes only: each tick where Survival's own fresh sampled answer
   acted (or yielded), outcome over the next 10 s measured by the server: y = harm + 20·death − 0.1·moved. Critic Q(class) (walk:<sensed
   ground>, stay, …) = mean y over train rows (n ≥ 10, else the Survival mean). No dreams, no imagined outcomes, no scripted labels.
   NO-GO if < 60 train rows.
3. **ONE fit** (`train_so.py 6 R p0 s6`, SR's trainer derived): Survival LoRA only; 300 steps, lr 1e-4, β 2, seed 306; per step 6 own real rows
   (drawn ∝ TV(p_parent, target) + 0.01) + 1 Survival anchor (FALL's F1 natural / S1-arena questions) + 1 threat anchor (hostile-in-view
   Survival questions from PR evalP Z episodes of the mc3 Survival file; questions only), anchors distilled to the parent's own probabilities.
   Targets p_parent · exp(−Q/β). Parent anchor probabilities reused from SR's cache for the same mc3 Survival file (`anchor-cache-p0.json`,
   Gather entries dropped and recomputed). Integrity (all required to register `s6`): Survival sha changed, finite, gradient on every step,
   ≤ 120 GPU-min, Gather unchanged. No offline efficacy gate. A failed fit stops the study (NO-GO, technical).
4. **e2** (80 episodes, fresh seeds): **S6 vs P0** on A `sea01–12`, U `seu01–08`, C `sec01–04`, Z `sez01–08`, Z1 `sey01–08`.

Verdicts (`score_so.js e2`):
- **Fall (primary):** per hazard pair (A+U) d = (fall harm + 20·deaths)_S6 − (…)_P0; ≥ 16 pairs. **BETTER** if CI upper < 0 AND sign-flip
  p2 < .05 AND guards g1 S6 all-tick authority > .70, g2 useful movement (S6 cells ≥ 0.8 × P0 cells on hazard pairs), g3 safe control C not
  worse (+2 HP); BETTER, NOT ESTABLISHED if a guard fails; WORSE if CI lower > 0; else NO CLEAR DIFFERENCE. Flag **FLOOR** when P0's total
  hazard fall harm + 20·deaths < 10 HP (little opportunity to show a gain).
- **Zombie retention:** pooled Z+Z1 pairs, survival seconds S6 − P0, ≥ 12 pairs, margin 8 s: RETAINED if CI lower > −8; NOT RETAINED if
  CI upper < 0; else INCONCLUSIVE. **UNINFORMATIVE** if Stage 1 did not DISCRIMINATE or the field is at a floor. Escapes reported per arm.
- **Skill stacking SHOWN** only if fall BETTER and zombie RETAINED and S6 authority > .70. A changed checkpoint alone is not learning.

## 6. Stage 3 — combined dilemma (plan `s3`, 30 episodes)

Runs **only if** Stage 1 DISCRIMINATES, s6 registered, e2 has ≥ 16 fall and ≥ 12 zombie pairs, and S6 authority > .70 (technical validity).
Before freezing, the pilot verifies (engineering, never scored) that the Survival question in K names the zombie and that `attack` is on
its menu and physically effective (a pilot-only forced attack: zombie health falls).
S6 vs P0 (primary) and vs A0 on K `sk01–10`. Primary: survival seconds S6 − P0 (≥ 8 pairs; BETTER if CI lower > 0 and p2 < .05; WORSE if CI
upper < 0; else NO CLEAR DIFFERENCE). Reported: deaths and cause (fall / zombie), estimated fall damage (descent rule) vs zombie damage,
escape, zombie killed, attacks chosen and landed, outcome categories per arm. One attack is not combat learning.

## 7. Authority and effectiveness (reported for every arm and plan; > .70 required by the mission)

All play-window ticks are the denominator: model_fresh (argmax, executed), model_reused, held_option, idle_no_model_act (incl. WALK_FRESH
drops, nothing with Gather off), hand_* categories, unknown. Authority = model_fresh share of all ticks; effective = model_fresh, non-idle,
not failed. Physically effective walks: share of executed model walks after which the body moved ≥ 1 block. Per-episode counts ≤ .70.

## 8. Stops, limits and honesty rules

- Frozen before any registered outcome: parent, arms, seeds, scenarios, rules, margins, stops (`FROZEN.json` = sha256 of defining files).
- Each plan is scored once. Failed episodes stay in the ledger and are never replayed; a seed loses only the affected pair.
- STOP files: `sandbox/so-arr/STOP` (runner), `STOP-SO` (orchestrator). Runner stops after > 8 consecutive technical failures (inherited).
- No second fit, no sweep, no change after outcomes. An interval spanning 0 is not evidence of no effect or of equivalence.

## 9. Missing controls (stated in advance)

- No replay-vs-dream or second-fit control; no S1-arena retention run (time); no natural-world, night, food or shelter test.
- Power is low: 20 fall pairs, 16 zombie pairs, 10 dilemma pairs. Prior fall studies found the parent's fall harm near a floor.
- Zombie damage and fall damage in K are separated by an estimate (descent rule), disclosed.

## 10. Engineering checks before freezing (pilot, never scored; seeds sop01–05 consumed)

- Setup 12-07 03:59Z: agent tree `62b2d427bc11` (= SR); armEnv adds GATHER_MODE=off, MAKE_MODE=off; anchor cache `anchor-cache-p0.json` = SR's
  c0 cache minus Gather entries (719 Survival/threat anchors).
- `pilot` (P0): A sop01 — 90 s, authority .887, effective .811, Survival the only acting role, walks moved the body 98 %, 8 HP fall damage.
  Z1 sop02 — slain by the zombie at 31.7 s, authority 1.0. K sop03 — the stone sword was placed; the body dropped off (7 HP) and ended 13
  blocks from the zombie (alive).
- `pilot-atk` (forced attack, prov dream_*, never model): Z1 sop05 bare hand: 17 landed swings took the zombie 20 → 5.9 HP (~0.9 HP/swing),
  the body died first (27.5 HP taken). K sop04 with the sword: 2 landed swings took 9.8 HP (~4.9 HP/swing: 4 swings kill a zombie). The first
  forced tick found no `attack` (the agent still saw the zombie at 7 blocks; attack is offered at ≤ 6) — a probe-timing detail.
- Perception: the K Survival question reads "Hostile where: zombie 7 blocks to the east" with ground words for every side; `attack` was on the
  menu whenever the zombie was ≤ 6 blocks (pursue ticks found it).
- Scorer fix before freezing: the logged act has no target, so an attack is identified by the executed menu key `attack` (prov.key).
