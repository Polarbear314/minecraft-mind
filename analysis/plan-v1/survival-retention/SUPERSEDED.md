# SR stopped and superseded (2026-12-06 Eastern / 2026-12-07 UTC)

SR halted itself at 03:28:47Z on the user's STOP-SR file, after col5 (24/24 ok), states (24) and dream d5 (186/189 probes ok),
and before rows, the fit, evalS or arena. No SR outcome was scored; no fit was made.

The user's brief `Documents/mindbot-survival-only-approved-mission-20261206.md` supersedes SR. SR must never be resumed.
Its partial data are preserved as-is: `sandbox/sr-arr/{runs,dreams,fit,episodes.jsonl}`, `STATE.json`, `sr.log`, `plans/dream-d5.json`.
Resource release verified before the successor started: no java/node processes, no listening ports 25500-25900/3000-3100,
no write.lock under sandbox, GPU holds only desktop applications.
