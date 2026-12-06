# Post-retention follow-on (PR): QUEUED, NOT STARTED

- Authorization: user brief `C:/Users/hrisch/Documents/mindbot-post-retention-continuation-20261205.md` (received 12-06 ~00:05Z).
- Ordering: starts only after the frozen DR study (`../dream-retention`, orchestrator `run_dr.js`, Windows pid 32596) reaches a TERMINAL state AND its resources are released.
  - Terminal state means `dr.log` shows `DR COMPLETE`, `STUDY STOPPED`, or `FATAL`, or pid 32596 has gone.
  - Resources released means: no dr-arr/dr-ret java or service processes, `sandbox/dr-ret/dr-ret.lock` and any `write.lock` released, and ports 25720/25730/3076 and 25742/25752/3078 free.
- **Stopped or failed run:** the DR study is NOT treated as complete and NOT restarted. The failure is preserved, and the run's own stop branch (STATE.json `stopped`/`error`) is followed. The follow-on then begins with a CPU diagnosis only, plus a report of the blocker.
- **Owner:** the same Claude Code session that owns DR (transcript 995eddf9-a244-4c4e-a102-abb9fe741636). No second owner is started.
- **Continuation mechanism (honest):** an in-session background watcher (bash until-loop) wakes this session when DR reaches its terminal state.
  - It launches nothing by itself.
  - It does not survive an app or session restart.
  - If the session is gone, nothing starts. A later owner must read this file and the brief.
- Until then, only read-only and CPU-light work on development data. No GPU, no model service, no gameplay, no training.

## Log
- 12-06 00:10Z: queued. DR at step A-arena-d2-s1.
- 12-06 00:40Z: read-only preliminary diagnosis written (`DIAG-prelim.md`, `diag/`). Arena d2 vs s1 (8484) finished INCONCLUSIVE (DR's result, not re-scored).
- 12-06 09:49:27Z: DR logged `DR COMPLETE` (no stop, no error). Release verified at 09:50Z: no java or node processes, no DR locks or write.lock, ports only TIME_WAIT, GPU only desktop apps.
- 12-06 ~10:00Z: **PR ADOPTED AND STARTED** by the same session. Status moves from QUEUED to RUNNING (see PROTOCOL.md once frozen).
- 12-06 10:13Z: protocol frozen (commit 5c8ce5a). Orchestrator `node run_pr.js` RUNNING, Windows pid 32252, log `post-retention/pr.log`, state `post-retention/STATE.json`.
  - Halting: create `sandbox/pr-arr/STOP-PR` to stop before the next step, or `sandbox/pr-arr/STOP` to stop before the next episode.

## 12-06 20:25Z: PR COMPLETE (terminal)
- Orchestrator pid 32252 ran every step with no stop: col4 23/24, d4 385 probes (fidelity 83 %), cr and c1 fits PASS (14.2 / 14.3 GPU-min; 38.1 of 360 in total), evalP 259/260, scored once.
- Summary: COEXISTENCE NOT SHOWN; INCREMENT NO GAIN SHOWN; dream vs replay NO CLEAR DIFFERENCE. W5 and Z5 replicate DR.
- Post-hoc: mc3 Survival never hands over by argmax, while d2's Survival hands over near wood (80 times), so the wood gain needs both adapters.
- 20:27Z release verified: no node or java processes, no locks, ports free or TIME_WAIT; python 24908 and 49720 are the user's Hermes tools.
- Nothing is queued after PR. The next step is the user's decision (RESULT.md §8).
