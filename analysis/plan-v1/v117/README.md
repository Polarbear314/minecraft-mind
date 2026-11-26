# Plan v1.17: bounded execution and the sky-word validation

Authorization: `C:/Users/hrisch/Documents/mindbot-sky-validation-and-bounded-execution-authorization-20261126.md`.

| file | what |
|---|---|
| `coordinator.js` | The one bounded coordinator: `tick` (run by the scheduled task) and `status`. |
| `coordinator.test.js` | CPU tests with fake executors: restart, duplicate invocation, support not met, checkpoint, deadline, failures, Gather serialisation, Make, sky ordering. |
| `register-task.ps1` | Registers/removes the Windows Scheduled Task "MindBot v117 Coordinator" (every 30 min, until 2026-11-28 22:30Z). |
| `makeDay.py` | The one-day Make feasibility data report (run by the coordinator at/after 2026-11-27 18:14:12Z). |
| `SKY-CHECK-v117.md`, `skyCheck.js`, `skyCheck.test.js` | The frozen 8-run sandbox no-harm check of the sky words (runs only after v1.15 closes). |
| `PROBE-PHYS-v117.md`, `freeze_probe_phys.py`, `probe-*-phys.jsonl`, `probe-phys-freeze.json` | The physically grounded replacement for the v1.12 sky/underground probe bins. |
| `../../../agent/src/cortex/water_v2.py`, `test_water_v2.py` | The v1.13 C water check wired into `adapter_learn.py --water-cases` (absent = unchanged). |

## Where it writes
- **Coordinator:** `logs/layers/coord-v117/`.
  - Files: `state.json`, `coord.log`, `coord.lock`, `v115/support.jsonl`, `gather/counts.jsonl`, `gather/build-*/`, `gather/attempt/`, `make/make-day.json`.
  - **`v115/tries.jsonl` and `v115/measure-audit-do-not-read.json` contain outcome windows. Nobody reads them before the v1.15 score.**
- **Sky check:** `sandbox/sky-v117/`.
  - Files: `manifest.json`, `runs.jsonl`, `verdict.json`, `sky.log`, `runs/`, `worlds/`, `code/`, `vault-snapshot/`.

## What it can and cannot do
- **Can:**
  - run the unchanged v1.15 support check and its one score;
  - run the hazard-set counts, then Gather's one bounded attempt (never promoted);
  - write the Make report;
  - run the sky check after v1.15 closes.
- **Cannot:**
  - choose an act for the creature;
  - change a threshold or gate;
  - promote weights or deploy;
  - restart the live agent;
  - rescue.
- **Expiry:** 2026-11-28 22:00Z. Unfinished stages are checkpointed as `expired`.
- **Rollback:** `register-task.ps1 -Remove`. The state and logs stay.
