#!/bin/sh
# Plan v1 Stage 1 health snapshot (read-only): service, agent, scoreboard since the switch (08:17Z 11-25).
M=/c/Users/hrisch/Documents/minecraft-mind
date -u
echo "service: $(curl -s -m 5 http://127.0.0.1:3010/health)"
nvidia-smi --query-gpu=memory.used --format=csv,noheader
cd $M/analysis/whole-agent && /c/Users/hrisch/Documents/minecraft-mind/agent/.venv-laya/Scripts/python.exe scoreboard.py --days $(cd $M/logs; ls ticks-2026-11-2[56].jsonl | sed "s/ticks-//;s/.jsonl//" | paste -sd,) --from 2026-11-25T08:17:00Z 2>&1 | tail -15
tail -1 $M/logs/ticks-$(TZ=America/New_York date +%Y-%m-%d).jsonl | cut -c1-260
