# SDC frozen protocol

DESIGN.md (commit 8d5dd12) is the protocol, with exactly the code frozen in `sandbox/sdc/PROTOCOL-SDC-FROZEN.json`. The runner re-verifies those shas before every stage.

## Parents and inputs (sha-256)
| Input | Path | sha-256 |
|---|---|---|
| Parent S1 | `sandbox/sp4/frozen/S1-survival-sp3-a1.pt` | 3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c |
| Served S1 copy | `sandbox/sdc/code/logs/layers/patches/survival-sp4-S1.pt` | identical |
| Old replay states | `sandbox/sp4/frozen/S1-train-states-qcollect.jsonl` | 5de531943f6d36db9f2486e4f07da73df3ec06898b8bcd18408feb73106c8269 |
| Service | `sandbox/sdc/code/agent/src/cortex/layer_service.py` | 4eca88fc59a0011b194cf9fe14725fda292aae7a928cea2622b5cdfca1a7383c |

- **Base model:** Qwen3-1.7B, as loaded by the sandbox service copy.
- **Survival view:** `survivala`. It is the only role trained.
- **Gather and Make:** files untouched.

## Body and interface (identical in all arms)
- Body, motors, menu, job sentence and rot read-out are those of S1.
- Exposure is 20 × 0.5 s.
- The situation is the superset text described in DESIGN §3.
- Assistance and resets are as in DESIGN §3.

## Stages, gates, decision
Stages, gates and the decision are as written in DESIGN §5–§7. In outline:
- G1–G5 thresholds are unchanged from SA A1.
- LEARNED requires at least 39 clusters, mean < 0, p < 0.05 and both guards.
- Retention uses δ 1.5 and requires at least 38 clusters.
- KEEP only if LEARNED and RETAINED.

## Rules
- **Scoring:** one score; the scorer fails on zero matches or duplicate ids.
- **Interrupted job:** it is rerun whole; the partial output is kept aside.
- **Amendments:** none are allowed after collection data exist. A gate failure is a STOP.
- **Full creature:** not run in this cycle (DESIGN §2).
