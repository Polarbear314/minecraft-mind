# Learning-loop rethink: STATUS

**Current stage:** PIPELINE RUNNING since 2026-11-30T16:51:52Z: stage `collect` (15 jobs × 8 episodes × 120 s; about 4.75 h wall).
- **Handles:** pipeline pid 36396 (`sandbox/lr/pipeline.lock`); service pid in `sandbox/lr/service.pid`; java/agent pids in `sandbox/lr/children.json`.
- **Logs:** `sandbox/lr/pipeline.out`, `sandbox/lr/lr.log`.
- **Development:** sanity probes 1–3 FAILED and each fixed a plumbing defect; probe 4 PASSED (`results/sanity4-pass.json`). PROTOCOL frozen at 16:51:45Z (`PROTOCOL-FROZEN.json`, agent 6da9d14).
- The `error` field in `pipeline.json` dated 16:08 is the deliberate pre-freeze refusal test.

**Owner:** session "MindBot — learning-loop rethink 2026-11-30", worktree `recursing-colden-0f7e92`.

**Locks:** `logs/layers/write/write.lock` = loop-rethink (taken 16:06:33Z).

**Code:** `claude/loop-rethink` @ 6da9d14 (A1 + 3 probe fixes, sandbox flags).

**Live:** untouched and still down.

## How to continue (runnable)
```
cd analysis/plan-v1/loop-rethink
node lr.js --status          # pipeline stages, lock, child pids
node lr.js --pipeline        # resumes: collect -> rows -> signal (once) -> fit (once) -> freezeFresh -> fresh -> score (once) -> preserve (once)
```
The pipeline refuses to start while another pipeline pid is alive, and refuses if write.lock is held by anyone else. It never reruns a done stage, signal, fit or score. A dead pid's lock is set aside, and the pipeline resumes at the first unfinished job.
