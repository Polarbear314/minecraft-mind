# Stage A → B gate (declared 2026-11-30 ~05:00Z, before the full diag result)

**Disclosure.** Only an interim 95-tick funnel had been viewed when this was written (2.4 min of play: 4 model-own Gather attempts, 1 acquisition). The full 12-episode diag result was not yet seen.

**Diag counts.** The diag is a diagnostic: its attempts are never training rows. Its counts are rates per hour of play, projected onto the B collection budget (≤ 3 gameplay-hours).

## Gate checks

| Check | Requirement | Fails as |
|---|---|---|
| **G1 attribution valid** | Server validation agrees with RCON ground truth on every case (11/11 at 04:43Z). | — |
| **G2 real model opportunity** | Model-own (prov `model`, not explored, not hand) Gather attempts ≥ 60 per play-hour, so ≥ 180 in 3 h; and explored attempts ≥ 10 per play-hour. | STOP (opportunity) |
| **G3 outcome variation** | Among model-own and explored attempts with a resolved own outcome, the acquisition share lies in [0.10, 0.90]. A resolved own outcome means status acquired / broken_no_drop / drop_not_collected / pickup_not_collected / timeout_no_break / failed. It excludes preempted, ambiguous, taken_by_other and client_only_break, which are reported but not Gather-caused. | STOP (no contrast) |
| **G4 act dependence (feasibility, descriptive)** | At least two Gather act kinds (pickup / dig log / dig side) each have ≥ 5 resolved attempts, and their acquisition shares differ by ≥ 0.30. | STOP (nothing act-specific to learn) |
| **G5 independence** | Model-own acquisitions occur in ≥ 6 of the 12 diag episodes. | STOP (support) |

## Opportunity intervention, if G2 fails only because higher layers pre-empt confident Gather picks
I may declare ONE sandbox arbiter scheduling intervention, never live, and test it once inside the B budget. It must:
- be identical for parent and candidate;
- never choose Gather's act;
- be reported as a decision-policy change.

Otherwise STOP with the blocker.

## The real signal test
If A passes, the significance test of the signal comes later: the frozen B signal gate on independent dev episodes, before any fit.
