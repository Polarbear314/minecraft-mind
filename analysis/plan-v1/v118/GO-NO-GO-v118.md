# GO-NO-GO-v118: the mission checkpoint decision rule, and the lead's prognosis

Written 2026-11-27 ~01:00Z. This is BEFORE the sky result, the v1.15 score and the Make report.
Authorization: s4-s5 of `C:/Users/hrisch/Documents/mindbot-evidence-first-continuation-and-go-no-go-20261126.md`.

## The ONE decision rule
Apply it at the checkpoint where all three of these exist:
- the v1.15 verdict;
- the sky pilot verdict (or its recorded BLOCKED / not run);
- the Make one-day report.

**Question:** does this recipe offer a valid, adequately supported candidate for a matched gameplay learning test?

**GO** only if ALL of these hold:
1. v1.15 = PASS (support reached, death/rescue ratio upper bound < 1, trap and stuck guards hold).
2. Its ONE conditional Survival dry run passes:
   - every unchanged v1 gate;
   - the physically valid diagnostic (`PROBE-PHYS-v117.md` items 2-3 on `covered-phys`): dig-below rate <= a0's
     measured on the same set, and "dig below" is not its most frequent pick.
3. The candidate can be served under the observation version that is live at test time. If the sky words were
   deployed after a sky PASS, the candidate is checked on that version, never on a mix.

That GO would cover Survival only. It is reported as a narrow Survival result, never as the three-role mission.
Make and Gather are GO only under their own preflights:
- Make needs >= 30 new + 30 held rows (the Make report says whether it ever got near).
- Gather needs `GATHER-PREFLIGHT-v118.md` on new data and a lead decision lifting the hold.

**NO-GO** otherwise. v1.15 FAIL or INCONCLUSIVE, or a failed dry run or diagnostic, means NO-GO. Then:
- **Recommendation:** stop the current Survival learning recipe; do not run more dreams or attempts on it.
- **The single evidenced mechanism that must change: the outcome-credit signal.** That is what makes a row
  "better" from the creature's own short-window outcomes.
  - The v1.12 stay/shelter contradiction came from it.
  - So did v1.14 FAILED (it recommended dusk dig-below, which led to more immobility).
  - 44 % of windows were truncated, and trap and starvation costs lie beyond the window.
  - v1.15 is the one attempt to measure that signal validly. If it cannot be shown to predict fewer deaths and rescues
    prospectively, training on it is not learning toward the mission.
- **For Make, if its report shows opportunity starvation again:** NO-GO under the current body. The limiting
  mechanism is opportunity (no materials while Survival's priority keeps the body underground), not the optimizer.
  That would need its own amendment.
- **No new architecture, sweep or experiment** follows automatically from either outcome.

## If GO: the smallest matched learned-vs-parent test (designed, NOT launched by this document)
- **Arms:** the dry-run Survival candidate vs its parent a0. Everything else is identical:
  - code commit, observation version, menus, arbitration;
  - Gather v5+a0 and Make a0;
  - vault snapshot (frozen, copied fresh per run);
  - no rescue or assistance in either arm.
- **Worlds:** new seeds, paired, ABBA order, 2 MC days per run. The size is predeclared from the v1.15 effect, with
  at least 8 seeds per arm. Every run stays in the ledger.
- **Endpoints, raw whole-agent:**
  - deaths per alive hour, sustained traps, stall alerts, food eaten;
  - real-sky share, resources (wood carried), Make opportunities and executions;
  - the model-chosen share of ticks per role (actual authority).
- **Retention, which separates weights from notes and repairs:**
  - (a) After the next scheduled update of any layer, reload the candidate's weights in a new process. On a NEW seed
    set with a FRESH copy of the same vault snapshot and the same code commit, repeat the comparison.
  - (b) Re-score it on the held rows and the physical diagnostic.
  - A gain that survives (a) and (b) with notes and code held fixed is a weight effect.
- **Launch:** only by a separate recorded lead decision. A design is not a launch.

## Prognosis (candid; no probabilities, no dates)
- **Is a narrow retained gameplay gain plausible in this project?**
  - Plausible in principle. Own-experience weight updates measurably move this model's behaviour: a3 removed "stay"
    and changed digging, and a101 became more cautious at fresh water edges.
  - The base model, adapters, logs and now valid continuity exist.
- **Does the current recipe have evidence it can deliver it? No.**
  - In about two weeks, no promoted update has survived and improved gameplay. a3 was rolled back for traps, and
    Gather a5 and a101 failed.
  - No retention test has ever been possible.
  - The body did not get better: 275 deaths and 5 rescues over Stage 1.
  - Make never had trainable data.
  - Every offline pass so far measured something narrower than claimed. a101's held score was a yield rate on 19
    repeated moments.
- **Is the full three-role cumulative own-life-learning ambition supported?** Not by the evidence here.
  - Make is starved structurally: no materials, Survival's priority, and tie readout.
  - Gather's labels are dominated by "nothing" and duplicates.
  - Survival's labels have twice been shown to reward the wrong thing.
  - About a third of acts are still hand-written (flee, wander).
- **Strongest evidence for:** weights move behaviour from own outcomes, and the measurement machinery is now honest
  (gap-free windows, frozen prospective test, physical diagnostic, preflight).
- **Strongest evidence against:**
  - The outcome-credit signal has not been shown valid even once.
  - The body spends almost all its time underground, where Gather and Make get no opportunity.
  - Repeated cycles have produced plumbing passes, not learning passes.
- **The present recipe may be inadequate.** In particular, short-window own-outcome labels for Survival, under a fixed
  priority that starves the other roles.
- **What would change my mind:** a v1.15 PASS followed by a dry run that passes the gates AND the physical diagnostic.
  That would be the first valid candidate. Separately, a sky pilot that shows real-sky exposure, resources or Make
  executions rising without harm would show that the opportunity problem is partly an observation problem.
- **What would confirm the pessimistic view:** v1.15 INCONCLUSIVE or FAIL. Its support is at 4 of 30 lives now.
