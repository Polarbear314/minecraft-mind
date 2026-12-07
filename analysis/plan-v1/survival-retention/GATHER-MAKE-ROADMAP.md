# Gather and Make: retention roadmap and CPU feasibility audit (SR groundwork; planning, not run)

Status: **planning + one CPU-only audit each** (`audit_gm.py` → `audit/gm-audit.json`). Nothing here was fitted, served or played.
Evidence is from completed studies' logs (GD col1/col2, DR col3/evalA/evalB, PR col4/evalP). No SR evaluation data was used.

## What the audit shows (counts over completed episodes; T+V unless stated)

| Source / creature | Episodes | Gather questions with wood ≤ 4 (no hostile) | Gather argmax "dig log" there | Gather executed acts | Gather executed "dig log" | Logs mined | Make questions (all carrying a log) | Make ties (p equal) | Make executed crafts | Planks |
|---|---|---|---|---|---|---|---|---|---|---|
| PR evalP p0 (empty Gather) | 40 | 191 | 1 | 96 | 0 | 0 | 0 | – | 0 | 0 |
| PR evalP c0 (d2 Gather, mc3 Survival) | 40 | 171 | 163 | 173 | 5 | 1 | 0 | – | 0 | 0 |
| PR evalP c1 / cr (Gather-only updates) | 40 / 40 | 149 / 155 | 149 / 149 | 151 / 171 | 15 / 19 | 4 / 5 | 1 / 2 | 0 / 1 | 0 | 0 |
| PR evalP d2 | 40 | 473 | 416 | 197 | 99 | 23 | 30 | 13 | 2 | 4 |
| DR evalA d2 | 40 | 379 | 340 | 142 | 88 | 21 | 26 | 12 | 2 | 8 |
| PR col4 c0 (sampling) | 23 | 320 | 244 | 110 | 55 | 8 | 9 | 3 | 1 | 4 |
| GD col1 p0 (sampling) | 36 | 391 | 8 | 156 | 0 | 5 | 7 | 2 | 1 | 4 |

Make menu keys seen (all plans): craft planks 71, nothing 78, craft table 7, craft stick 7, craft oak_button 9, craft oak_pressure_plate 7,
place oak_planks 6, place oak_pressure_plate 1.

**Reading.**
- *Gather:* the learned preference exists (d2 Gather: argmax dig log on 88–96 % of near-wood questions; c1/cr 100 %), but Gather rarely
  holds the turn near wood unless Survival yields. Gather's executed acts are mostly walks. The Gather bottleneck is arbitration/turn
  access (a Survival decision), plus Gather's walk choices when it does act — not its dig preference.
- *Make:* Make is asked only while carrying a log, so its opportunities are gated by wood: ≤ 30 questions per 40 wood episodes (d2), 0 for
  creatures that mine no wood. The a0 Make adapter is near-uniform on its two-key menu (13 of 30 questions exactly tied in PR evalP d2),
  so Make's executed crafts are partly tie outcomes, which must be counted as **tie**, not as model authority. Make has never been trained.
- Neither role can be trained or evaluated meaningfully on a creature that mines no wood. The SR Survival update (hand-over near wood) is
  therefore also the precondition for Gather and Make practice.

## Gather: proposed bounded study (needs the user's go-ahead)

- **Model/checkpoint:** Gather adapter `gather-gd-d2.pt` (674bdbcc…) on the SR outcome creature (s5 if its hand-over gain and zombie
  retention hold; otherwise d2 with its known zombie cost, or c0). Survival frozen at that creature's file; Make a0 frozen.
- **Skill target (narrow, observable):** after dig log, collect the drop (`pickup`) and return to wood rather than walking away; measured
  as picked logs per episode and logs per Gather turn. Prior skill to retain: dig-log rate near wood (logs mined per episode).
- **Experience chain:** 24 new sampling episodes on T fields → snapshot dreams on Gather states (dig/pickup/walk options measured by RCON) →
  ONE Gather-only fit (role-scoped trainer = PR's `train_pr.py`, already validated twice: integrity PASS, Survival TV 0.0) → evaluation.
- **Comparison:** updated vs frozen parent on ≥ 40 fresh T+V pairs (picked logs primary; logs mined as retention with a −0.25 logs/ep margin);
  zombie field on the same creature to confirm Survival-identity persistence (byte-identical Survival is persistence, not retention through
  an update — state it).
- **Opportunity/authority:** count Gather turns near wood per arm; strictly > .70 all-tick authority; report ties and reused separately.
- **Baselines:** frozen parent; empty Gather (a0) on the same Survival.
- **Failure branches:** if the parent creature mines < 10 logs over 40 pairs (floor), the comparison is uninformative → NO-GO for Gather until
  Survival hand-over exists; integrity fail → NO-GO technical.

## Make: proposed bounded study (after Gather; needs the user's go-ahead)

- **Model/checkpoint:** Make adapter `make-a0-empty.pt` (never trained). Survival and Gather frozen at the best wood creature.
- **Skill target:** with logs carried, craft planks then a crafting table (craft table appears on the menu only after planks); measured as
  planks and tables crafted per wood episode. A shelter-building target is not yet reachable (needs placed blocks from Make and many
  planks; deferred).
- **Data feasibility:** current opportunities are ≤ 30 Make questions per 40 wood episodes; one Make-only fit needs ≥ 100 own Make rows →
  roughly 4–6× more wood episodes than one collection, or dreams that force Make options in carried-log states (snapshot rebuild restores
  inventory — DR method). A dream-first design is the realistic route.
- **Authority caution:** a0's ties (≈ 40 % of Make questions) are not model authority; a trained Make must break ties by its own weights.
- **Comparison:** updated vs frozen Make on fresh wood episodes; retention of the creature's wood (logs) and zombie survival.
- **Failure branch:** if the creature's wood rate gives < 60 Make questions in the evaluation, Make outcome comparison is underpowered →
  report as feasibility only.

## Blockers

1. Wood acquisition on one zombie-retaining creature (SR's question). Without it, Gather/Make have almost no opportunities.
2. Make rows: no `realRows` support for the Make role yet (rows_gd.js handles Survival and Gather only) — new, small engineering.
3. Natural-world port of the repaired body (≈ 13 min/episode) is still missing for any transfer claim.
