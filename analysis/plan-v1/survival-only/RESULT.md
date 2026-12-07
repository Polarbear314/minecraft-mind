# MindBot Survival-only study (SO): result, 2026-12-07

Status: TERMINAL. All three stages ran to completion under the frozen protocol. Nothing was deployed, the live creature was not touched, no Codex was used, and no further experiment was started.
Brief: `Documents/mindbot-survival-only-approved-mission-20261206.md`
Worktree: `minecraft-mind/.claude/worktrees/survival-only`, branch `claude/survival-only`, study folder `analysis/plan-v1/survival-only/`
The stopped Survival-retention (SR) study is preserved, untouched since it was stopped, in commit 18cf972 (`SUPERSEDED.md`) and must never be resumed.

## Verdicts

| Question | Verdict | Evidence (paired; CI = 95 % t-interval, p2 = exact sign-flip) |
|---|---|---|
| Stage 1: does the environment distinguish models on zombies? | **DISCRIMINATES** | p0 − a0 = +16.0 s survival (CI 13.3 to 18.7, p2 .0001, n = 15 pairs). 34.0 s vs 18.0 s. |
| Stage 1: actual escape from the zombie | **NOT ACHIEVED** | Escapes: 0/16 (p0), 0/15 (a0). Every episode ended in death. Attacks chosen: 0. |
| Stage 2: new fall skill (s6 vs parent p0, fresh hazard fields) | **NOT LEARNED (no clear difference; point estimate worse)** | s6 − p0 = +1.47 HP fall harm per hazard episode (CI −0.17 to +3.12, p2 .086, n = 19). Totals: 124 vs 96 HP; 0 deaths in either arm. Guards passed; not at floor. |
| Stage 2: zombie retention (s6 vs p0) | **RETAINED** (8-s margin) | +0.69 s (CI −2.55 to +3.92, p2 .66, n = 14). Escapes 0/0, attacks 0/0. |
| Stage 2: stacking (new skill + retention) | **NOT SHOWN** | The fall skill was not learned. |
| Stage 3: K dilemma (pursuing zombie + drop/dead end), s6 vs p0 | **NO CLEAR DIFFERENCE** | +1.15 s (CI −2.99 to +5.29, p2 .54, n = 10). |
| Stage 3: lineage vs empty adapter | s6 > a0 and p0 > a0 | s6 − a0 +13.3 s (p2 .016); p0 − a0 +12.2 s (p2 .012). |
| Stage 3: escape / self-chosen attack | **NONE** | 1 escape per arm, all on the same seed (sk10), so it reflects the scenario, not the model. 0 attacks in all 30 episodes. |

In plain words, what the evidence shows:
- The inherited zombie competence (p0 = mc3 Survival) is real but limited to *surviving longer*: 16 s more in Stage 1 and 12 s more in Stage 3 than the empty adapter, achieved with roughly half as much contact time.
- It is *not escape*: across 122 zombie episodes, the creature never shook off a zombie except on one scenario seed, where every arm did.
- The creature never chose `attack`, even holding a stone sword with `attack` on its menu, so no fight was ever tested. I did not force one: the forced-attack probe was pilot-only engineering.
- The genuine own-experience fall update (s6) did not make the creature avoid falls, and it did not damage the zombie skill.

## Authority and physical effectiveness

Every tick is counted in the denominator. "Effective" means the model's own fresh decision, not idle and not a failed action.

| Plan | Arm | Episodes | Ticks | Authority | Effective | Walks that moved ≥1 block | Episodes with authority ≤ .70 |
|---|---|---|---|---|---|---|---|
| s1 | p0 | 16 | — | .959 | .792 | — | 0 |
| s1 | a0 | 15 | — | .904 | .526 | — | 0 |
| e2 | s6 | 39 | 1519 | .881 | .803 | .965 | 4 |
| e2 | p0 | 37 | 1509 | .918 | .842 | .972 | 3 |
| s3 | s6 | 10 | — | .960 | .815 | .955 | — |
| s3 | p0 | 10 | — | .930 | .791 | .969 | — |
| s3 | a0 | 10 | — | .861 | .418 | .971 | — |

- Every arm's pooled authority is above 0.70. A few individual e2 episodes (4 of s6's, 3 of p0's) were at or below .70; these are mostly fall-field episodes where the body stood still after a drop.
- In e2, the non-model share of s6's ticks was 8.4 % idle-with-no-model-act, 3.2 % reused answers and 0.3 % ties.
- There were no hand-scripted actions and no dream control in any scored plan.

## Learned behaviour vs interface engineering

**Engineering** (none of it counts as learning):
- the arranged-episode runner (`so_arr.js`, generated from `sr_arr.js` by asserted substitutions in `make_so.js`), with Gather and Make switched off;
- RCON ground truth extended with zombie position and HP;
- the K scenario family (`scen_so.js`);
- giving the body a stone sword;
- the pilot-only forced-attack probe, which established that swings land: about 0.9 HP per swing bare-handed, about 4.9 HP with the sword.

The **learned** component is one bounded update, s6:
- It used only the creature's own col play: 20 fresh A-field episodes, 507 train and 165 dev rows, of which 19 were fall walks and 65 had harm.
- Each outcome was the 10-s harm the creature actually suffered, fed to the critic: walk:fall Q 6.40 (n = 17, mean harm 7.1 HP) vs walk:level Q 0.31.
- No imagined outcomes and no scripted actions went into it.
- Fit cost 20.3 GPU-min. Integrity PASS. Dev TV to target fell from .061 to .050. Survival-anchor drift was .029; Gather was unchanged.

Even so, the offline target shift was small, and fresh play showed no fall benefit (the trend was the other way).

**Likely reason:** in the col data the dangerous drop was rare (19 of 507 rows). The menu's walk targets are 4-block steps whose sensed ground class only weakly predicts the edge. So pushing down `walk:fall` mass barely changes which way the body actually walks on unseen ledge layouts.

This is an interpretation, not a tested claim.

## Data counts and lost episodes

- **Pilot**: sop01–05, engineering only, never scored.
- **s1**: 32 planned, 31 ok. Failed: s1-Z1-s1y06-A0 (its pair dropped, n = 15).
- **col**: 20/20 ok.
- **e2**: 80 planned, 76 ok. Failed: e2-U-seu08-P0, e2-C-sec02-P0, e2-Z1-sey01-P0, e2-Z1-sey02-S6. Pairs: fall 19 (≥ 16 required), zombie 14 (≥ 12 required).
- **s3**: 30/30 ok.
- All failed episodes are preserved under `sandbox/so-arr/runs/` and listed as `lost` in each SCORE file.
- **Zombie HP in K**: K episodes show a 1–4 HP zombie HP loss in *every* arm despite 0 attacks. The loss is identical across arms, which fits the zombie taking fall damage when it follows the body down; it is not combat.

## Deviations, honestly recorded

1. **Scorer amendment.** `score_so.js` had a syntax error introduced by a comment edit just before the freeze (a `//` comment ran into the rest of a line). It was fixed (`/* */`), and the fix is recorded in `FROZEN.json` `amendments[]` with old and new sha. There was no rule change. Only runner log lines had been seen when it was fixed.
2. **Manual Stage 1 scoring.** Because of item 1, score-s1 failed inside the orchestrator. I then ran the frozen scorer once by hand, patched `STATE.json` with the result and a note, and restarted the orchestrator. Stage 1 was scored exactly once.
3. **Missing controls the brief did not require.** There was no arena-retention test and no natural-world test. Retention here means only the fresh arranged Z and Z1 fields.

## Commands and checkpoints

- **Orchestrator**: `node run_so.js` (pid 1212, from 05:20Z). Its log is `so.log`; its state is `STATE.json`.
- **Steps**: s1 → score-s1 → col → `node rows_so.js` → `python train_so.py 6 R p0 s6` → e2 → `node score_so.js e2` → Stage 3 gate (open) → s3 → `node score_so.js s3`. It finished with "SO COMPLETE" at 08:27Z.
- **Checkpoints**: p0 = mc3 Survival (sha e2c85d3c…), a0g = empty adapter (77265102…), s6 = `survival-so-s6.pt`, registered in `lineage-so.json`.
- **Scores**: `scores/SCORE-s1.json`, `scores/SCORE-e2.json`, `scores/SCORE-s3.json`. Protocol: `PROTOCOL.md`; freeze: `FROZEN.json`.
- **GPU**: 20.3 of 360 min, one owner.
- **Resources**: no java or node from this study and no write.lock remain. The two python processes still running are unrelated (hermes).

## Outcome classification

- Stage 1: **partial success.** It discriminates on survival time, but there was no escape.
- Stage 2:
  - fall skill **not learned** (a valid, informative negative);
  - zombie **retained** (success).
- Stage 3: **valid test, no difference** between s6 and its parent. Perception was verified, but the model never chose to attack, so the fight branch was never exercised.

Taken together, the study gives no evidence that the creature accumulated a second skill.

There were no technical failures beyond the 5 lost episodes listed above.
