#!/usr/bin/env bash
# X3 post-hoc trap-excluded sensitivity (declared 18:57 UTC 11-24): merge primary + newly scored rows, same frozen selector.
set -eu
W='C:\Users\hrisch\Documents\minecraft-mind'; Y="$W\sandbox\whole-agent\x3"
cat "$Y\scores-test.jsonl" "$Y\scores-sens-new.jsonl" > "$Y\scores-sens-pool.jsonl"
python - "$Y" <<'PY'
import json,sys,os
Y=sys.argv[1]; ids={json.loads(l)["id"] for l in open(os.path.join(Y,"cases-sens.jsonl"))}
seen=set(); out=open(os.path.join(Y,"scores-sens.jsonl"),"w")
for l in open(os.path.join(Y,"scores-sens-pool.jsonl")):
    r=json.loads(l)
    if r["id"] in ids and r["id"] not in seen: seen.add(r["id"]); out.write(l if l.endswith("\n") else l+"\n")
print("scored", len(seen), "of", len(ids)); assert seen==ids
PY
(cd /c/Users/hrisch/Documents/minecraft-mind/sandbox/whole-agent/x3 && sha256sum -c SELECTOR.SHA256)
/c/Users/hrisch/Documents/minecraft-mind/agent/.venv-laya/Scripts/python.exe analysis/whole-agent/x1_select.py test "$Y\scores-sens.jsonl" "$Y\cases-sens.jsonl" "$Y\selector-x3.json" analysis/whole-agent/x3-report-sens.json > analysis/whole-agent/x3-sens.out
