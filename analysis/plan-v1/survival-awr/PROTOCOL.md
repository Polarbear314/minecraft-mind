# SA protocol: what was frozen and when

**Stage 0: pre-fit support gate (CPU only), the only stage reached.**
- Rules are in the docstring of `feasibility.py` (gates G1–G5). They were committed in fa96c92 before the gate ran.
- **Run 1**, 15:38:00Z, `sandbox/sa/feasibility-run1-FAILED.json`, sha ba2d7a3d…: **GO false**.
  - G2 failed: dev R² −0.37, because the value function overfit in-sample.
  - G4 failed: train shift −0.078.
- **One declared amendment, A1** (d47ccaf, committed before it ran):
  - only the V estimator changed, to a 5-fold cross-fitted V (h32, 60 epochs, wd 1e-3);
  - the gates and every threshold were unchanged;
  - it was declared in advance that a second failure means STOP, with no further amendment.
- **Run A1**, 15:38:54Z, `sandbox/sa/feasibility-A1.json`, sha 31e5179d…: **GO false → STOP.**

| Gate | Rule | A1 value | Pass |
|---|---|---|---|
| G1 provenance | Every step: patch S1; prob = 0.7·q[a] + 0.06 | 0 bad of 3,086 | yes |
| G2 V on dev | R² ≥ 0.10 | 0.269 | yes |
| G3 action–return, dev uniform moves | flagged − free advantage, CI upper < 0, ≥ 20 each | −0.53 [−1.08, +0.07]; n 46 / 70 | **no** |
| G4 target shift, train fire-decision states | ≤ −0.10 | −0.088 (0.291 → 0.203); dev −0.094 | **no** |
| G5 support | ≥ 600 rows, ≥ 300 decision rows, ESS ≥ 25 % | 2,188 / 1,502 / 43 % | yes |

**Stages never reached, so no protocol was frozen for them:**
- candidate fit;
- fresh fire-field gameplay;
- fresh old-avoidance retention;
- the full creature.

`awrlib.py` gained the A1 functions after run 1. Run 1 used the fa96c92 version.
