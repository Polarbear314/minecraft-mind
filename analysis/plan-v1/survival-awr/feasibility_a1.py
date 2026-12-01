"""AMENDMENT A1 (single, declared before running; run-1 result kept as sandbox/sa/feasibility-run1-FAILED.json, GO false:
G2 dev R2 -0.37 = in-sample V overfit, G4 train shift -0.078).  ONLY the V estimator changes: awrlib.A1 = 5-fold
episode CROSS-FITTED V (h32, 60 epochs, wd 1e-3); dev uses the mean of the fold models.  Gates G1-G5 and every
threshold are UNCHANGED.  If this run fails any gate: STOP, no fit, no further amendment.

SA pre-fit FEASIBILITY / SUPPORT GATE (CPU, no model, no gameplay).  Rules declared here BEFORE this script ran.

Data: S1's own fire-field experience, sandbox/sc/collect/collect-all.jsonl (160 episodes FA/FB, behaviour
mu = 0.7 * S1 rot sample + 0.3 uniform, every executed act and its behaviour prob logged; served patch S1 on all steps).
Split: C3's 40 validation episodes = DEV (never used to fit V or set beta); the other 120 = TRAIN.

Declared estimator (see DESIGN.md): reward -dmg (server-confirmed HP lost in the step), gamma 0.8, TD(lambda 0.95)
bootstrapped from V, 3 V rounds, truncation at the 20th step censored; beta = SD of TRAIN advantages; w = min(exp(A/beta),20);
importance ratio rho = pi_S1(a|s) / mu(a|s) (bounded in [0, 1/0.7]) so the implied target is pi* ∝ pi_S1 exp(A/beta)
(trust region around the PARENT, not around the exploration-mixed behaviour).  rho is computable because both the
S1 rot probabilities (qprobs) and the mixture prob are logged on every step.

GATE (all must hold, else STOP with no fit):
 G1 provenance: every used step has patch S1, a logged behaviour prob > 0 and qprobs; prob == 0.7*qprobs[a] + 0.3/5 (+-1e-3)
 G2 value usefulness on DEV: V explains >= 10 % of the variance of the DEV lambda-returns (R^2 >= 0.10)
 G3 action-return distinction on DEV, uniform-exploration moves only: mean advantage of fire-flagged moves minus free
    moves < 0 with episode-cluster bootstrap 95 % CI upper bound < 0, >= 20 moves each
 G4 target shift (TRAIN fire-decision states, i.e. >=1 flagged and >=1 free move): the AWR target's flagged-move mass
    sum(rho*w*1[flagged]) / sum(rho*w) must be at least 0.10 BELOW S1's own mean rot mass on flagged moves
 G5 support: >= 600 TRAIN regression rows and >= 300 TRAIN fire-decision rows; Kish ESS of rho*w >= 25 % of rows
Output: sandbox/sa/feasibility.json  (run once)
"""
import json, os, sys, math, statistics as stt
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import awrlib as A  # noqa: E402

SC = os.path.join(A.M, "sandbox", "sc"); OUT = os.path.join(A.M, "sandbox", "sa")


def main():
    os.makedirs(OUT, exist_ok=True)
    of = os.path.join(OUT, "feasibility-A1.json")
    if os.path.exists(of):
        raise SystemExit("feasibility already run once: " + of)
    eps = A.eps_of(os.path.join(SC, "collect", "collect-all.jsonl"))
    dev_ids = json.load(open(os.path.join(SC, "c3", "c3-report.json")))["valEpisodesNew"]
    tr, dv = A.split(eps, dev_ids)
    # G1
    bad = 0; nsteps = 0
    for e in eps:
        for s in e["steps"]:
            nsteps += 1
            ok = s.get("patch") == "S1" and s.get("prob") and s.get("qprobs") and abs(s["prob"] - (0.7 * s["qprobs"][s["a"]] + 0.06)) < 1e-3
            bad += not ok
    per, Vm, hist = A.fit_value_crossfit(tr)
    rtr = A.advantages_crossfit(tr, per, Vm); rdv = A.advantages(dv, Vm)
    beta = stt.pstdev([r["A"] for r in rtr])
    A.weights(rtr, beta); A.weights(rdv, beta)
    for r in rtr + rdv:
        r["rho"] = r["qprobs"][r["a"]] / r["prob"]
    # G2
    Rd = [r["R"] for r in rdv]; Vd = [r["V"] for r in rdv]; mR = stt.mean(Rd)
    r2 = 1 - sum((a - b) ** 2 for a, b in zip(Rd, Vd)) / sum((a - mR) ** 2 for a in Rd)
    # G3
    ex = [r for r in rdv if r["explored"] and r["a"] > 0 and A.fire_decision(r["raw"])]
    fl = [(r["ep"], r["A"]) for r in ex if A.flagged_act(r["raw"], r["a"])]; fr = [(r["ep"], r["A"]) for r in ex if not A.flagged_act(r["raw"], r["a"])]
    # paired per-episode bootstrap of the difference in means
    import random
    g = random.Random(11); ids = sorted({c for c, _ in fl + fr}); diffs = []
    byf = {}; byr = {}
    for c, v in fl: byf.setdefault(c, []).append(v)
    for c, v in fr: byr.setdefault(c, []).append(v)
    for _ in range(4000):
        smp = [g.choice(ids) for _ in ids]; a = [v for c in smp for v in byf.get(c, [])]; b = [v for c in smp for v in byr.get(c, [])]
        if a and b: diffs.append(stt.mean(a) - stt.mean(b))
    diffs.sort(); g3 = {"nFlagged": len(fl), "nFree": len(fr), "meanAflagged": stt.mean(v for _, v in fl) if fl else None,
                        "meanAfree": stt.mean(v for _, v in fr) if fr else None, "ci95": [diffs[int(.025 * len(diffs))], diffs[int(.975 * len(diffs))]]}
    g3["diff"] = g3["meanAflagged"] - g3["meanAfree"]
    # G4
    def shift(rows):
        d = [r for r in rows if A.fire_decision(r["raw"])]
        s1 = stt.mean(sum(r["qprobs"][k + 1] for k in range(4) if r["raw"]["fire"][k]) for r in d)
        tot = sum(r["rho"] * r["w"] for r in d); tgt = sum(r["rho"] * r["w"] for r in d if A.flagged_act(r["raw"], r["a"])) / tot
        beh = sum(1 for r in d if A.flagged_act(r["raw"], r["a"])) / len(d)
        rhoOnly = sum(r["rho"] for r in d if A.flagged_act(r["raw"], r["a"])) / sum(r["rho"] for r in d)
        return {"n": len(d), "S1rotMassFlagged": s1, "behaviourFlaggedShare": beh, "rhoOnlyFlaggedShare(=S1 consistency check)": rhoOnly,
                "awrTargetFlaggedMass": tgt, "shift": tgt - s1}
    g4tr = shift(rtr); g4dv = shift(rdv)
    ws = [r["rho"] * r["w"] for r in rtr]
    rep = {"ranAt": __import__("time").strftime("%Y-%m-%dT%H:%M:%SZ", __import__("time").gmtime()),
           "data": {"episodes": len(eps), "train": len(tr), "dev": len(dv), "steps": nsteps}, "amendment": "A1 cross-fitted V " + json.dumps(A.A1), "estimator": {"gamma": A.GAMMA, "lambda": A.LAM, "wMax": A.W_MAX, "vRounds": A.V_ROUNDS, "beta": beta},
           "valueFit": hist, "G1": {"badSteps": bad, "pass": bad == 0},
           "G2": {"devR2": r2, "pass": r2 >= 0.10},
           "G3": {**g3, "pass": g3["nFlagged"] >= 20 and g3["nFree"] >= 20 and g3["ci95"][1] < 0},
           "G4": {"train": g4tr, "dev(descriptive)": g4dv, "pass": g4tr["shift"] <= -0.10},
           "G5": {"trainRows": len(rtr), "trainFireDecisionRows": g4tr["n"], "essShare": A.ess(ws) / len(ws), "clippedShare": sum(r["clipped"] for r in rtr) / len(rtr)}}
    rep["G5"]["pass"] = rep["G5"]["trainRows"] >= 600 and rep["G5"]["trainFireDecisionRows"] >= 300 and rep["G5"]["essShare"] >= 0.25
    rep["GO"] = all(rep[k]["pass"] for k in ("G1", "G2", "G3", "G4", "G5"))
    json.dump(rep, open(of, "w"), indent=1)
    json.dump([m.to_json() for m in Vm.ms], open(os.path.join(OUT, "V-feasibility-A1.json"), "w"))
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
