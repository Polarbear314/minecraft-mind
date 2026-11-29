#!/usr/bin/env bash
# Sequencing: start the border pilot only after SP5 releases gameplay (state finished/failed AND no live run5 lock).
# Resumable: border_pilot.js --run skips done episodes and scores once.
S5=/c/Users/hrisch/Documents/minecraft-mind/sandbox/sp5
HERE="$(cd "$(dirname "$0")" && pwd)"
while true; do
  st=$(python -c "import json;d=json.load(open('C:/Users/hrisch/Documents/minecraft-mind/sandbox/sp5/state.json'));print('done' if d.get('finished') or d.get('failed') else 'run')" 2>/dev/null)
  if [ "$st" = "done" ] && [ ! -f "$S5/run5.lock" ]; then break; fi
  sleep 60
done
echo "[wait] $(date -u +%FT%TZ) SP5 released gameplay; starting border pilot"
cd "$HERE" && node border_pilot.js --run
echo "[wait] $(date -u +%FT%TZ) border pilot runner exited $?"
