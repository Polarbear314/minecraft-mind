#!/bin/sh
# FR counted run (PROTOCOL.md §4-7): generate fresh worlds, then arena retention (24 jobs), then gameplay plan fr1 (40 episodes). Scoring separately, once.
cd "$(dirname "$0")"
echo "[run_fr] $(date -u +%FT%TZ) world generation start"
node fr_genw.js || { echo "[run_fr] world generation FAILED"; exit 1; }
echo "[run_fr] $(date -u +%FT%TZ) retention start"
node fr_ret.js run || echo "[run_fr] retention runner exited non-zero"
echo "[run_fr] $(date -u +%FT%TZ) gameplay start"
node fr.js --run plans/fr1.json || echo "[run_fr] gameplay runner exited non-zero"
echo "[run_fr] $(date -u +%FT%TZ) done"
