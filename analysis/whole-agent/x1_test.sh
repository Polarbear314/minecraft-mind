#!/usr/bin/env bash
# X1 untouched test (pre-declared 08:15 UTC 11-24): waits until 12:48Z, labels Gather rows once with the fixed labeller,
# keeps ticks 08:30-12:45Z, scores both frozen specialists (model service paused), evaluates X1, X1b (confirmatory) and
# X1c (exploratory) once each. Read-only on the live logs.
set -u
M=/c/Users/hrisch/Documents/minecraft-mind
W='C:\Users\hrisch\Documents\minecraft-mind'
WT=$M/.claude/worktrees/whole-agent-204f60
X="$W\\sandbox\\whole-agent\\x1"
PY=$M/agent/.venv-laya/Scripts/python.exe
until [ "$(date -u +%Y%m%d%H%M)" -ge 202611241248 ]; do sleep 30; done
echo "[x1test] $(date -u +%H:%M:%S) labelling"
mkdir -p $M/sandbox/whole-agent/x1/test-rows
NODE_PATH=$M/agent/node_modules node $WT/agent/src/learn/gatherLabels.js --days 2026-11-24 --logs $M/logs --out "$X\\test-rows" || exit 1
python $WT/analysis/whole-agent/x1_sets.py --test "$X\\test-rows\\gather-rows-2026-11-24.jsonl" --out "$X\\cases-test.jsonl" || exit 1
sha256sum $M/sandbox/whole-agent/x1/cases-test.jsonl
echo "[x1test] $(date -u +%H:%M:%S) scoring (service paused)"
cd $M/agent && node src/tools/pausedEval.js -- ../../../.claude/worktrees/whole-agent-204f60/agent/src/cortex/specialist_score.py --cases "$X\\cases-test.jsonl" --out "$X\\scores-test.jsonl" --v5 "$W\\sandbox\\whole-agent\\specialists\\gather-v5.pt" --a3 "$W\\sandbox\\whole-agent\\specialists\\gather-a3.pt" > $WT/analysis/whole-agent/x1-score-test.log 2>&1 || exit 1
cd $WT
(cd $M/sandbox/whole-agent/x1 && sha256sum -c SELECTORS.SHA256) || exit 1
for v in "" -b -c; do
  echo "[x1test] evaluating selector$v"
  $PY analysis/whole-agent/x1_select.py test "$X\\scores-test.jsonl" "$X\\cases-test.jsonl" "$X\\selector$v.json" analysis/whole-agent/x1$v-report-test.json "$X\\scores-dev.jsonl" "$X\\cases-dev.jsonl" > analysis/whole-agent/x1$v-test.out 2>&1 || exit 1
done
echo "[x1test] $(date -u +%H:%M:%S) done"
