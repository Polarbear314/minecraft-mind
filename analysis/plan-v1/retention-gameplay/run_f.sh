#!/bin/sh
# RG Stage C: arena retention of S1's skill by F1 (seed 8383) first, then gameplay plan f1 (D vs F, 20 episodes). Scoring separately, once.
cd "$(dirname "$0")"
echo "[run_f] $(date -u +%FT%TZ) retention start"
RG_CAND=f1 node rg_ret.js run || echo "[run_f] retention runner exited non-zero"
echo "[run_f] $(date -u +%FT%TZ) gameplay start"
node rg.js --run plans/f1.json || echo "[run_f] gameplay runner exited non-zero"
echo "[run_f] $(date -u +%FT%TZ) done"
