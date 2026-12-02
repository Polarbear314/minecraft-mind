#!/bin/sh
# RG Stage B (retention, first) then Stage A (gameplay, 30 episodes), sequential GPU. Scoring is a separate, single step after both.
cd "$(dirname "$0")"
echo "[run_rg] $(date -u +%FT%TZ) retention start"
RG_CAND=d1 node rg_ret.js run || echo "[run_rg] retention runner exited non-zero"
echo "[run_rg] $(date -u +%FT%TZ) gameplay start"
node rg.js --run plans/d1.json || echo "[run_rg] gameplay runner exited non-zero"
echo "[run_rg] $(date -u +%FT%TZ) done"
