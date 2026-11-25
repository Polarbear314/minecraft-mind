# Clean-up manifest (plan v1.3, step C0)
Written 2026-11-25 ~06:05 UTC. A list only: nothing has been moved or deleted. Measurements: `C:/Users/hrisch/Documents/mindbot-cleanup-and-death-reflection-response.md`.

Rules (plan v1.3): keep every note, piece of evidence, checkpoint, raw log, test world and rollback path. Retired code moves to `attic/` in ONE revertible commit, only after the Stage 1 health gate passes, the simulator matches its baseline, and `grep` shows no live reference. Downloaded models, cosmetic vault moves and anything outside this project are not covered.

## Live under plan v1 (keep in place)
- Agent: `index.js`, `loop.js`, `config.js`, `brain/` (layers, modelLayers, arbiter, blackboard, brainMap, rcon, regions, restock, thinMobs, worldGrowth), `actions/`, `perception/`, `drives/`, `observation/observe.js`, `reflection/bodyJournal.js`, `vault/`.
- Learning: `learn/experience.js`, `learn/gatherLabels.js`, `learn/adapterDream.js` (new), `learn/nightlyWrite.js` (its process/lock helpers are used by the dream; the closed-form write stays for rollback), `tools/days.js`.
- Cortex: `layer_service.py`, `adapter.py`, `adapter_learn.py`, `steer_trial.py` and `decision_write.py` (shared helpers: 15 and 9 importers), `act_scoring.py`, `test_adapter.py`.
- Tools: `simulate.js`, `tools/nightTest.js`, `tools/sandboxRun.js`, `tools/pausedEval.js`, `analysis/whole-agent/scoreboard.py`, `analysis/whole-agent/stall_watch.py`.

## Retired by plan v1 (candidates for `attic/`, step C1)
- Claude in the loop: `decision/claudeCodeDecide.js`, `decision/llmDecide.js`, `brain/narrator.js`, `brain/conversation.js`, `brain/planRunner.js`, `brain/claudeStatus.js`, `learn/teacher.js`, `learn/lessons.js`, `reflection/dream.js` (Claude dreams), `tools/steerOpus*.js`, `tools/dreamBakeoff.js`, `tools/deepDream.js`.
- One-off experiments: `cortex/laya_editor.py`, `laya_teacher.py`, `laya_survival.py`, `neuron_map.py`, `linear_probe.py`, `capacity_probe.py`, `sequential_edit.py`, `continue_edit.py`, `grad_edit.py`, `x1_proxy.py`, `specialist_score.py`, `relabel_test.py`, `scale_score.py`, `fit_check.py`, `triage.py`, `confirm_eval.py`, `write_diagnostic.py`, `label_audit.py`, `ledger.py`; `tools/steer*.js`, `tools/v3Diagnose.js`, `tools/sayVsDo.js`, `tools/laya_eval.py`, `tools/plain_eval.py`.
- Each one is checked again before the move: anything `index.js`, `loop.js`, the simulator or a live module still requires stays (several of these are still required behind flags, e.g. planRunner and narrator in `index.js`; those need their requires guarded first, or stay).
- Not moved in v1: `cortex/nightly_write.py` and the closed-form patches (rollback path until Stage 2 shows the adapters learn).

## Data (keep; housekeeping only where stated)
- `logs/memory-embeddings.json` (512 MB, ~96 % stale): **C2** prune at the Stage 1 restart, with a compressed backup first.
- `logs/layers/patches/` incl. `runs/` (1.1 GB), `logs/layers/write/` and `eval/`, daily `ticks-*`/`questions-*`, `logs/steer-trial/` (zip only after Stage 2 starts, on approval), `sandbox/` (8.9 GB), the vault and its copies: keep.
- Old worktrees `blissful-herschel-b129a7`, `keen-ardinghelli-44950b`: merged, but hold 1 and 3 uncommitted files: ask the user.
