# Model-directed learning loop: STATUS (authoritative current scope)

**Owner:** session "MindBot — model-directed learning loop 2026-12-01".
- Records: this directory.
- Brief: `C:/Users/hrisch/Documents/mindbot-model-directed-loop-execution-20261201.md`.
- Code: branch `claude/model-directed` (worktree `.claude/worktrees/model-directed`), from whole-survival e745a5f.
- Sandbox: `sandbox/mdl` (MC 25567 / RCON 25577 / service :3023; lock `sandbox/mdl/mdl.lock`; STOP file `sandbox/mdl/STOP`).

**User correction, acknowledged.** The scripted dig-in sequence (a model picks "dig in", then handwritten `digInStep` digs 3 deep and roofs) is not the wanted behaviour. The mission is a full own-experience learning loop in which more than 70 % of the creature's decision ticks are genuinely chosen by the models' weights, together with useful and safe play.

**WSS: INTERRUPTED** by the new user direction. It is not completed and is neither a pass nor a fail.
- 4 of 18 P collection episodes are complete. STOP was honoured at 20:25:50Z.
- No gate, fit or eval was run from it, and none will be.
- All evidence is preserved in `sandbox/wss`.
- See `../whole-survival-ten-skills/STATUS.md`.

**Live:** untouched. The agent and server are down, and the pointers are Survival a0, Gather v5+a0 and Make a0. Nothing is deployed and no hold is lifted.

## Progress (UTC, 2026-12-01)
| Time | Event |
|---|---|
| 20:25–20:28 | **Handoff verified.** WSS runner PID 42176 exited after `plan collect finished`. Service 27796 gone. `wss.lock` absent. No node/java/layer_service process. No MindBot port listening. GPU: no compute process. Scheduled tasks untouched (all `Ready`). |
| 20:35 | **CPU audit** of the 4 interrupted hybrid P episodes (`audit_wss_p.out`, 2,003 ticks). Model categories 60.8 % (Survival "stay" alone ≈ 29 %, "look for food" random-walk macro ≈ 13 %); hand flee 26 % (411 of 519 flee ticks were the 10-block fear flee, 108 the ≤ 3 emergency); held dig-in 8.3 %; wander fallback 3.9 %. 16 deaths. Fresh answers: 1,215 of 1,217 model ticks were a first use. |
| 20:27 | **Atomic body** `MINDBOT_ACTS=atomic` committed (3abeade). Fixtures: `atomic.test.js` 14/14, plus 8 existing brain fixtures. |
| 20:34 | Runner `mdl.js`, derived from `wss.js` by `make_mdl.py` (asserted substitutions only). |
| 20:34 | `mdl.js --setup`: agent 3abeade tree cf457514; generating worlds smoke 1201301–302 and pilot 1201311–314 (new seeds, never played). |
| 20:39–20:52 | **Smoke s1 (A, seed 1201301; unscored, DEV only)**. All roles answered (Survival 99 questions, Gather 99). Two defects were found, both fixed before the pilot in 7d25fc3, which changes the atomic arms only. (1) **Passive prompt.** The live Survival job text prescribes a strategy ("digging in ... staying put until morning"), and a0 answered "stay" at p ≈ 1 after "Evening is here or coming". In atomic mode the job texts are now neutral. (2) **Walks did not move the body.** The next tick's choice stopped the pathfinder first. Walk and dig-at now complete (≤ 3 s, distance reported) before the next decision. One tick = one decision = one finished primitive. Gather's own model preferred walking (p ≈ 0.8), but Survival's "stay" outranked it. |
| 20:53 | Queued: re-setup with 7d25fc3, then smoke s2 (A, seed 1201302). |
| 20:52 | Smoke s1 scored (DEV, pre-fix, never evidence): model_fresh 76.2 % of all 505 ticks, BUT model "stay" 65.9 % of ticks (the passive-authority trap the brief warns about); hand_emergency (≤3 night flee) 22.4 %; unknown 1.4 % (7 ticks with no action layer); 7 deaths, harm 160.6, 159 cells; walks moved the body on 47 % (before the completion fix); Gather acted on 1 tick. |
| 21:07 | Smoke s2 (A, 7d25fc3; DEV): model_fresh 75.2 % of 464 ticks; model stay 40.7 %; idle_no_model_act 4.1 %; hand_emergency 20.3 %; tie 0.4 %; 13 deaths at night (zombie 8, spider 4, skeleton 1); walks 138, of which 64.5 % moved (failures mostly repeated blocked directions, set aside after 5 refusals); Gather acted 13 ticks. The body works and is model-directed; a0 is unsafe at night. **PILOT FROZEN** (PILOT-FROZEN.json); pilot started. |
| 22:26 | **Pilot finished** (6 of 6 episodes ok, 0 restarts). The harm stop fired at the final pair boundary (A deaths 16 vs H 8), so nothing was skipped. Scored once per the frozen PILOT.md (`pilot-score.json`). **PILOT FAIL** on all three parts. **AUTHORITY:** A pooled model_fresh .740 (> .70), but p-1201313-A was .678, so the every-episode rule fails; unknown 0. The A model "stay" share was .447 of all ticks, idle_no_model_act .10, hand_emergency .158. H pooled authority was .448. **SAFE:** A 16 deaths vs H 8; mean paired primary A − H was +101.7. **USEFUL:** A cells 137 vs H 239 (.57 ≥ .5 ok); walks that moved .579 (< .7 FAIL; p-1201311-A was stuck on a y 97 ridge at .16); failure share .121 ok. Gather made 34 of 986 fresh A decisions. Per PILOT.md §Use, this does not stop collection: collection is the route to learning from these consequences, and the eval gates carry safety. |
| 22:38 | Collect/eval worlds generated (22 new seeds, hashed). **PROTOCOL FROZEN** (PROTOCOL-FROZEN.json; PROTOCOL.md e43de71f…, agent 7d25fc3). Collection (12 × AP) started. |
| 01:16 (12-02) | **Collection finished:** 12 of 12 ok, 0 restarts, 5,421 ticks. model_fresh .777 of all ticks (1 episode ≤ .70), model stay .378, hand emergency .193, unknown 0. 112 deaths (after Amendment 1). |
| 01:17 | **Amendment 1** (death-line date rollover after UTC midnight; server deaths now equal journal deaths in 12 of 12; pilot unchanged), made before any gate output. Rows rebuilt (c6c29aa9…). **GATE (run once): NO-GO.** SUPPORT, HEADROOM and PASSIVITY pass. **SIGNAL FAIL:** dev +0.97 HP (90 % CI −0.11 to +1.90) vs rule ≤ −0.3 with hi90 < 0; train in-sample −0.99 (overfit). Per protocol: no fit, no eval. **TERMINAL.** Report: `C:/Users/hrisch/Documents/mindbot-model-directed-loop-result-20261201.md`. Live untouched; eval seeds unplayed. |
