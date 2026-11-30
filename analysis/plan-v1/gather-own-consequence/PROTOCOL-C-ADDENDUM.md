# PROTOCOL addendum: C3 scoring details (declared 2026-11-30 ~05:40Z)

**Timing.** Written during the B collection, before any collection outcome, row, signal or candidate was looked at. It is frozen with FRESH-FROZEN.json before any C job. It only makes C3's "≥ incumbent − 0.05" operational. Nothing else in PROTOCOL.md changes.

## 1. The reserved confirmation cases
The v1.20 manifest stores the reserved confirmation half as ids only. `rebuild_confirm.py` rebuilds the cases with preserve_data's own functions:
- the manifest's recorded boundaries;
- deaths/rescue breaks from v120;
- near-duplicate rule.

It refuses unless the rebuilt ids equal the 2,004 reserved ids exactly.

**Result.** Equal: restraint 1,621, gathering 383, the recorded support exactly (`preserve/confirm-manifest.json`).

**Disclosed:** all 9 source row files were rewritten by later dreams after the v1.20 freeze. Their sha256 no longer matches, and no copy with the frozen bytes exists. The case ids and buckets reproduce exactly, but a case's stored label/right act may differ from 11-27.

**Use.** The set is scored ONCE, in C, for parent and candidate.

## 2. Scoring
```
python preserve_eval.py score --manifest preserve/confirm-manifest.json --spec <spec> --out <...> --lock <scratch lock>
```
- The incumbent spec = gather-v5.pt + gather-a0-empty.pt; the candidate spec = gather-v5.pt + gather-goc1.pt. Same read-out (2 seeded orders per case id).
- `--lock` points to a scratch file because this attempt already holds `logs/layers/write/write.lock` as the one GPU owner.
- Then `preserve_eval.py compare` writes the scorecard.

## 3. Rule, per bucket (restraint, gathering)
- **RETAINED** iff the scorecard's own regression rule does not flag the bucket (paired, encounter-clustered bootstrap delta CI upper bound not < 0) AND the point delta (candidate acc − incumbent acc) ≥ −0.05.
- A bucket the scorecard cannot score = NOT ESTABLISHED.
- **C3 retained** = both buckets RETAINED, and water retained (water_goc.py: candidate picked-nothing ≥ parent − 0.05 on the 189 historical questions).

## 4. Throttle
Preservation scoring runs when no sandbox gameplay is running, and is disclosed: GPU scoring beside the live service slowed live answers in v1.20.
