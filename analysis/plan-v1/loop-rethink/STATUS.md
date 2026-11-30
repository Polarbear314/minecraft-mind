# Learning-loop rethink: STATUS

**Current stage:** development sanity probe (sandbox `sandbox/lr/sanity`, seed 7001), started 2026-11-30T16:07Z.

**Owner:** session "MindBot — learning-loop rethink 2026-11-30", worktree `recursing-colden-0f7e92`.

**Locks:** `logs/layers/write/write.lock` = loop-rethink (taken 16:06:33Z).

**Code:** `claude/loop-rethink` @ 5be9456 (A1, sandbox flags).

**Live:** untouched and still down.

## How to continue (runnable)
```
cd analysis/plan-v1/loop-rethink
node lr.js --status          # pipeline stages, lock, child pids
node lr.js --pipeline        # resumes: collect -> rows -> signal (once) -> fit (once) -> freezeFresh -> fresh -> score (once) -> preserve (once)
```
The pipeline refuses to start while another pipeline pid is alive, and refuses if write.lock is held by anyone else. It never reruns a done stage, signal, fit or score. A dead pid's lock is set aside, and the pipeline resumes at the first unfinished job.
