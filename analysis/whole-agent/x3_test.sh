#!/usr/bin/env bash
# X3 untouched test (pre-declared 17:05 UTC 11-24). Hourly: label Gather rows (fixed labeller, sandbox output only),
# count kinds for ts >= 12:50Z and >= 5 min old. Run once when hurt >= 30, or at 11-25 06:00Z if hurt >= 18.
set -u
M=/c/Users/hrisch/Documents/minecraft-mind
W='C:\Users\hrisch\Documents\minecraft-mind'
WT=$M/.claude/worktrees/whole-agent-204f60
Y="$W\sandbox\whole-agent\x3"
PY=$M/agent/.venv-laya/Scripts/python.exe
LO=2026-11-24T12:50
while true; do
  NOW=$(date -u +%Y-%m-%dT%H:%M); HI=$(date -u -d '5 min ago' +%Y-%m-%dT%H:%M)
  D="2026-11-24"; [ "$(date -u +%Y%m%d)" -ge 20261125 ] && D="2026-11-24,2026-11-25"
  rm -rf $M/sandbox/whole-agent/x3/test-rows; mkdir -p $M/sandbox/whole-agent/x3/test-rows
  NODE_PATH=$M/agent/node_modules node $WT/agent/src/learn/gatherLabels.js --days $D --logs $M/logs --out "$Y\test-rows" > /dev/null 2>&1 || { echo "[x3] $NOW labelling failed"; sleep 3600; continue; }
  FILES=$(ls $M/sandbox/whole-agent/x3/test-rows/gather-rows-*.jsonl | sed 's#^/c/#C:/#' | paste -sd,)
  C=$(python $WT/analysis/whole-agent/x1_sets.py --test "$FILES" --from $LO --to $HI --out /dev/null --count-only)
  H=$(echo "$C" | python -c "import json,sys; print(json.load(sys.stdin).get('hurt',0))")
  echo "[x3] $NOW window $LO..$HI counts $C"
  if [ "$H" -ge 30 ] || { [ "$(date -u +%Y%m%d%H)" -ge 2026112506 ] && [ "$H" -ge 18 ]; }; then break; fi
  if [ "$(date -u +%Y%m%d%H)" -ge 2026112506 ]; then echo "[x3] blocker: only $H harm rows by 11-25 06:00Z; not run"; exit 2; fi
  sleep 3600
done
echo "[x3] $(date -u +%H:%M:%S) test window fixed: $LO..$HI"
python $WT/analysis/whole-agent/x1_sets.py --test "$FILES" --from $LO --to $HI --out "$Y\cases-test.jsonl" || exit 1
sha256sum $M/sandbox/whole-agent/x3/cases-test.jsonl
for i in 1 2 3 4 5 6; do
  cd $M/agent && node src/tools/pausedEval.js -- ../../../.claude/worktrees/whole-agent-204f60/agent/src/cortex/specialist_score.py --cases "$Y\cases-test.jsonl" --out "$Y\scores-test.jsonl" --v5 "$W\sandbox\whole-agent\specialists\gather-v5.pt" --a3 "$W\sandbox\whole-agent\specialists\gather-a3.pt" > $WT/analysis/whole-agent/x3-score-test.log 2>&1
  grep -q "\[x1\] done" $WT/analysis/whole-agent/x3-score-test.log && break
  echo "[x3] $(date -u +%H:%M:%S) scoring not run (attempt $i):"; tail -1 $WT/analysis/whole-agent/x3-score-test.log; sleep 600
done
grep -q "\[x1\] done" $WT/analysis/whole-agent/x3-score-test.log || exit 1
cd $WT
(cd $M/sandbox/whole-agent/x3 && sha256sum -c SELECTOR.SHA256) || exit 1
$PY analysis/whole-agent/x1_select.py test "$Y\scores-test.jsonl" "$Y\cases-test.jsonl" "$Y\selector-x3.json" analysis/whole-agent/x3-report-test.json "$W\sandbox\whole-agent\x1\scores-dev.jsonl" "$W\sandbox\whole-agent\x1\cases-dev.jsonl" > analysis/whole-agent/x3-test.out 2>&1 || exit 1
echo "[x3] $(date -u +%H:%M:%S) done"
