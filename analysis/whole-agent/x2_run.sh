#!/usr/bin/env bash
# X2 (pre-declared 15:53 UTC 11-24): wait for the live nightly Survival write to release the lock, then score.
WT=/c/Users/hrisch/Documents/minecraft-mind/.claude/worktrees/whole-agent-204f60
X='C:\Users\hrisch\Documents\minecraft-mind\sandbox\whole-agent'
for i in $(seq 1 3); do
  while powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { \$_.CommandLine -like '*nightlyWrite.js*' } | ForEach-Object { 'busy' }" | grep -q busy; do sleep 60; done
  echo "[x2run] $(date -u +%H:%M:%S) no nightlyWrite running; attempt $i"
  cd /c/Users/hrisch/Documents/minecraft-mind/agent && node src/tools/pausedEval.js -- ../../../.claude/worktrees/whole-agent-204f60/agent/src/cortex/scale_score.py --cases "$X\x1\cases-dev.jsonl" --out "$X\x1\scores-scaled-dev.jsonl" --v5 "$X\specialists\gather-v5.pt" --a3 "$X\specialists\gather-a3.pt" --scales 0.25,0.5,0.75 --check 300 > $WT/analysis/whole-agent/x2-score.log 2>&1
  if grep -q "\[x2\] done" $WT/analysis/whole-agent/x2-score.log; then echo "[x2run] $(date -u +%H:%M:%S) scored"; exit 0; fi
  echo "[x2run] $(date -u +%H:%M:%S) not run:"; tail -2 $WT/analysis/whole-agent/x2-score.log
  sleep 120
done
exit 1
