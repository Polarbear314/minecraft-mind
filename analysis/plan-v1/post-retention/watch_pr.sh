#!/bin/sh
# PR watcher: exits on terminal state, orchestrator gone, 3 consecutive failed episodes, or 45 min with no new file in the PR home/log.
D=/c/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/dream-retention/analysis/plan-v1/post-retention; H=/c/Users/hrisch/Documents/minecraft-mind/sandbox/pr-arr
while true; do
  if grep -q "PR COMPLETE\|STUDY STOPPED\|FATAL" $D/pr.log; then echo TERMINAL; tail -4 $D/pr.log | cut -c1-400; exit 0; fi
  if ! tasklist //FI "PID eq $1" | grep -q node.exe; then echo ORCH_GONE; tail -4 $D/pr.log | cut -c1-400; exit 0; fi
  c=$(grep ': ok (\|: failed (' $H/pr-arr.log 2>/dev/null | tail -3 | grep -c ': failed ('); if [ "$c" -ge 3 ]; then echo CONSEC_FAIL; tail -4 $H/pr-arr.log | cut -c1-300; exit 0; fi
  n=$(find $H $D/pr.log $D/logs -newermt "-45 minutes" -type f 2>/dev/null | head -1); if [ -z "$n" ]; then echo STALL45; tail -3 $D/pr.log | cut -c1-300; exit 0; fi
  if grep -q "STEP " $D/pr.log && [ "$(grep -c 'STEP ' $D/pr.log)" -gt "${2:-0}" ]; then echo STEP_DONE; grep 'STEP ' $D/pr.log | tail -1 | cut -c1-600; exit 0; fi
  sleep 120
done
