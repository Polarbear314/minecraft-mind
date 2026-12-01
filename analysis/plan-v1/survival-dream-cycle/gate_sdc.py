"""SDC pre-fit SUPPORT GATE (CPU, no model, no gameplay).  Rules = survival-awr/feasibility_a1.py gates G1-G5 with
EVERY threshold unchanged; the only changes are the declared SDC scenario (lava instead of soul fire), the SDC reward
(sdclib.sdc_rewards: -HP lost - 20 on death) and a predeclared dev split (no C3 here): episode index % 4 == 3 -> DEV.

Data: S1's own lava-field experience sandbox/sdc/collect/collect-all.jsonl (160 episodes LA/LB; behaviour mu = 0.7 * S1
rot sample + 0.3 uniform; executed act, behaviour prob and S1 qprobs logged on every step).
Estimator (awrlib, unchanged): gamma 0.8, TD(lambda 0.95), 3 V rounds, 5-fold episode cross-fitted V (A1 config),
truncation censored, death terminal; beta = SD of TRAIN advantages; w = min(exp(A/beta), 20); rho = pi_S1(a|s)/mu(a|s).
 G1 provenance: patch S1, prob > 0, qprobs present, prob == 0.7*qprobs[a] + 0.06 (+-1e-3) on every step
 G2 value usefulness on DEV: R^2 >= 0.10
 G3 DEV uniform-exploration moves in lava-decision states: mean A(flagged) - mean A(free) < 0 with episode-bootstrap
    95 % CI upper bound < 0, >= 20 moves each
 G4 target shift on TRAIN lava-decision states: AWR target flagged mass - S1 rot flagged mass <= -0.10
 G5 support: >= 600 TRAIN rows, >= 300 TRAIN lava-decision rows, Kish ESS(rho*w) >= 25 % of rows
Writes (once): sandbox/sdc/gate/gate.json, V models, and awr-rows.jsonl (TRAIN rows with rho*w; DEV rows) for the fit.
  python gate_sdc.py <collect-all.jsonl> <out_dir>
"""
import json, os, sys, random, time, statistics as stt
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import sdclib as S  # noqa: E402
A = S.A


def dev_ids(eps):
    return sorted(e["id"] for e in eps if int(e["id"][1:]) % 4 == 3)


def g1_bad(eps):
    bad = 0
    for e in eps:
        for s in e["steps"]:
            ok = s.get("patch") == "S1" and s.get("prob") and s.get("qprobs") and abs(s["prob"] - (0.7 * s["qprobs"][s["a"]] + 0.06)) < 1e-3
            bad += not ok
    return bad


def g3(rdv, draws=4000, seed=11):
    ex = [r for r in rdv if r["explored"] and r["a"] > 0 and S.lava_decision(r["raw"])]
    byf, byr = {}, {}
    for r in ex:
        (byf if S.flagged_act(r["raw"], r["a"]) else byr).setdefault(r["ep"], []).append(r["A"])
    nf = sum(len(v) for v in byf.values()); nr = sum(len(v) for v in byr.values())
    out = {"nFlagged": nf, "nFree": nr, "meanAflagged": None, "meanAfree": None, "diff": None, "ci95": None, "pass": False}
    if not nf or not nr:
        return out
    out["meanAflagged"] = stt.mean(v for vs in byf.values() for v in vs); out["meanAfree"] = stt.mean(v for vs in byr.values() for v in vs)
    out["diff"] = out["meanAflagged"] - out["meanAfree"]
    g = random.Random(seed); ids = sorted(set(byf) | set(byr)); diffs = []
    for _ in range(draws):
        smp = [g.choice(ids) for _ in ids]; a = [v for c in smp for v in byf.get(c, [])]; b = [v for c in smp for v in byr.get(c, [])]
        if a and b:
            diffs.append(stt.mean(a) - stt.mean(b))
    diffs.sort(); out["ci95"] = [diffs[int(.025 * len(diffs))], diffs[int(.975 * len(diffs))]]
    out["pass"] = nf >= 20 and nr >= 20 and out["ci95"][1] < 0
    return out


def shift(rows):
    d = [r for r in rows if S.lava_decision(r["raw"])]
    if not d:
        return {"n": 0, "shift": None}
    s1 = stt.mean(sum(r["qprobs"][k + 1] for k in range(4) if S.lava_flags(r["raw"])[k]) for r in d)
    tot = sum(r["rho"] * r["w"] for r in d); tgt = sum(r["rho"] * r["w"] for r in d if S.flagged_act(r["raw"], r["a"])) / tot
    rho_only = sum(r["rho"] for r in d if S.flagged_act(r["raw"], r["a"])) / sum(r["rho"] for r in d)
    return {"n": len(d), "S1rotMassFlagged": s1, "rhoOnlyFlaggedShare(S1 consistency)": rho_only, "awrTargetFlaggedMass": tgt, "shift": tgt - s1}


def run(collect, out_dir):
    os.makedirs(out_dir, exist_ok=True); of = os.path.join(out_dir, "gate.json")
    if os.path.exists(of):
        raise SystemExit("gate already run once: " + of)
    eps = A.eps_of(collect); dv_ids = dev_ids(eps); tr, dv = A.split(eps, dv_ids)
    bad = g1_bad(eps)
    per, Vm, hist = A.fit_value_crossfit(tr)
    rtr = A.advantages_crossfit(tr, per, Vm); rdv = A.advantages(dv, Vm)
    beta = stt.pstdev([r["A"] for r in rtr])
    A.weights(rtr, beta); A.weights(rdv, beta)
    for r in rtr + rdv:
        r["rho"] = r["qprobs"][r["a"]] / r["prob"]
    Rd = [r["R"] for r in rdv]; Vd = [r["V"] for r in rdv]; mR = stt.mean(Rd)
    r2 = 1 - sum((a - b) ** 2 for a, b in zip(Rd, Vd)) / sum((a - mR) ** 2 for a in Rd)
    G4tr = shift(rtr); G4dv = shift(rdv); ws = [r["rho"] * r["w"] for r in rtr]
    rep = {"ranAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "collectSha": S.sha(collect),
           "data": {"episodes": len(eps), "train": len(tr), "dev": len(dv), "devIds": dv_ids},
           "estimator": {"gamma": A.GAMMA, "lambda": A.LAM, "wMax": A.W_MAX, "vRounds": A.V_ROUNDS, "beta": beta, "deathPen": S.DEATH_PEN, "crossfit": A.A1},
           "valueFit": hist, "G1": {"badSteps": bad, "pass": bad == 0}, "G2": {"devR2": r2, "pass": r2 >= 0.10}, "G3": g3(rdv),
           "G4": {"train": G4tr, "dev(descriptive)": G4dv, "pass": G4tr["shift"] is not None and G4tr["shift"] <= -0.10},
           "G5": {"trainRows": len(rtr), "trainLavaDecisionRows": G4tr["n"], "essShare": A.ess(ws) / len(ws), "clippedShare": sum(r["clipped"] for r in rtr) / len(rtr)}}
    rep["G5"]["pass"] = rep["G5"]["trainRows"] >= 600 and rep["G5"]["trainLavaDecisionRows"] >= 300 and rep["G5"]["essShare"] >= 0.25
    rep["GO"] = all(rep[k]["pass"] for k in ("G1", "G2", "G3", "G4", "G5"))
    keep = ("ep", "t", "layout", "a", "act", "explored", "prob", "qprobs", "R", "V", "A", "w", "rho", "raw", "situation")
    with open(os.path.join(out_dir, "awr-rows.jsonl"), "w") as f:
        for split, rows in (("train", rtr), ("dev", rdv)):
            for r in rows:
                f.write(json.dumps({"split": split, **{k: r[k] for k in keep}}) + "\n")
    rep["rowsSha"] = S.sha(os.path.join(out_dir, "awr-rows.jsonl"))
    json.dump([m.to_json() for m in Vm.ms], open(os.path.join(out_dir, "V-crossfit.json"), "w"))
    json.dump(rep, open(of, "w"), indent=1)
    print("GATE " + json.dumps({"GO": rep["GO"], **{k: rep[k]["pass"] for k in ("G1", "G2", "G3", "G4", "G5")}, "r2": round(r2, 3),
                                "g3": [rep["G3"]["diff"], rep["G3"]["ci95"]], "shift": G4tr["shift"], "rows": len(rtr), "ldr": G4tr["n"]}))
    return rep


if __name__ == "__main__":
    run(sys.argv[1], sys.argv[2])
