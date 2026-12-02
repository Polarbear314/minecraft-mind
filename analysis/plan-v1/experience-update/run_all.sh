#!/bin/sh
# EXU unattended sequence after a valid fit: retention (arena) -> gameplay (30 episodes) -> score each ONCE.
# A retention failure is recorded and does not block the independent gameplay comparison.
cd "$(dirname "$0")"
echo "[run_all] $(date -u +%FT%TZ) retention start"
if node exu_ret.js run && node -e "const s=require('C:/Users/hrisch/Documents/minecraft-mind/sandbox/exu-ret/state.json'); if(s.failed||Object.keys(s.done||{}).length!==s.jobs.n){console.error('retention incomplete/failed: '+(s.failed||'')); process.exit(3)}"; then
  node exu_ret.js score
else echo "[run_all] retention NOT scored (failed or incomplete)"; fi
echo "[run_all] $(date -u +%FT%TZ) gameplay start"
node exu.js --run plans/eval.json || echo "[run_all] gameplay runner exited non-zero"
node exu_score.js verdict
echo "[run_all] $(date -u +%FT%TZ) done"
