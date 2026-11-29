"""SP5 step 1: near-hostile C2-vs-policy diagnosis on DEVELOPMENT data only (SP4 Stage-2 collection: S1 acting + 30 %
uniform exploration with logged propensities; C2's own train/val split). Consumed SP4E/SP4 evaluation outcomes are
never read.
  python sp5/diag.py cpu     -> sandbox/sp5/diag-cpu.json, near-states.json
  python sp5/diag.py policy  -> sandbox/sp5/diag-policy.json (GPU, write.lock by sp5; S1/S2 rot probabilities)
"""
import json, math, os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "sp3"))
import sp3lib as L

M = L.M; S4 = f"{M}/sandbox/sp4"; OUT = f"{M}/sandbox/sp5"; H, NEAR = 4, 5.0
COL = f"{S4}/collect2/collect-all.jsonl"
ACT = ["stay", "+x", "-x", "+z", "-z"]; V = {"+x": (1, 0), "-x": (-1, 0), "+z": (0, 1), "-z": (0, -1)}
W2 = json.load(open(f"{S4}/c2/C2.json")); VAL = set(json.load(open(f"{S4}/c2/c2-report.json"))["valEpisodesNew"])


def mean(xs):
    xs = list(xs)
    return sum(xs) / len(xs) if xs else None


def r3(x):
    return None if x is None else round(x, 3)


def eps():
    return sorted((json.loads(l) for l in open(COL) if l.strip()), key=lambda e: e["id"])


def rel(raw, act):  # zombie-relative direction class of a move
    dx = raw["zombie"][0] - raw["pos"][0]; dz = raw["zombie"][2] - raw["pos"][2]; n = math.hypot(dx, dz) or 1
    c = (V[act][0] * dx + V[act][1] * dz) / n
    return "toward" if c > 0.5 else "away" if c < -0.5 else "lateral"


def rows():
    out = []
    for e in eps():
        st = e["steps"]
        for t, s in enumerate(st):
            r = s["raw"]
            if not r.get("zombie") or r["dist"] > NEAR:
                continue
            moved = None
            if t + 1 < len(st):
                p, q = r["pos"], st[t + 1]["raw"]["pos"]; moved = math.hypot(q[0] - p[0], q[2] - p[2])
            out.append({"ep": e["id"], "layout": e["layout"], "t": t, "obs": s["obs"], "raw": r, "act": s["act"], "a": s["a"],
                        "explored": bool(s.get("explored")), "prob": s.get("prob"), "qprobs": s.get("qprobs"),
                        "cost": sum(x["dmg"] for x in st[t:t + H]), "moved": moved, "val": e["id"] in VAL, "dist": r["dist"],
                        "flagged": None if s["act"] == "stay" else bool(r["blocked"][ACT.index(s["act"]) - 1])})
    return out


def boot(groups, f, n=2000, seed=0):  # episode-cluster bootstrap
    ids = sorted(groups); rnd = random.Random(seed); xs = []
    for _ in range(n):
        smp = [r for _ in ids for r in groups[ids[rnd.randrange(len(ids))]]]; v = f(smp)
        if v is not None:
            xs.append(v)
    xs.sort()
    return [round(xs[int(.025 * len(xs))], 3), round(xs[int(.975 * len(xs))], 3)] if xs else None


def gap(s, sel_a, sel_b):
    a = [x["cost"] for x in s if sel_a(x)]; b = [x["cost"] for x in s if sel_b(x)]
    return mean(a) - mean(b) if a and b else None


def cpu():
    R = rows(); os.makedirs(OUT, exist_ok=True)
    rep = {"source": COL, "near": NEAR, "nearHostileSteps": len(R), "episodes": len({r["ep"] for r in R})}
    # A. causal contrast on uniformly EXPLORED moves (action drawn independent of state)
    ex = [r for r in R if r["explored"] and r["act"] != "stay"]; by = {}
    for r in ex:
        by.setdefault(r["ep"], []).append(r)
    cells = {}
    for r in ex:
        cells.setdefault(f"{'flagged' if r['flagged'] else 'free'}-{rel(r['raw'], r['act'])}", []).append(r)
    fd = lambda s: gap(s, lambda x: x["flagged"], lambda x: not x["flagged"])
    fa = lambda s: gap(s, lambda x: x["flagged"] and rel(x["raw"], x["act"]) == "away", lambda x: (not x["flagged"]) and rel(x["raw"], x["act"]) == "away")
    fl_lat = lambda s: gap(s, lambda x: x["flagged"] and rel(x["raw"], x["act"]) == "away", lambda x: (not x["flagged"]) and rel(x["raw"], x["act"]) == "lateral")
    rep["A_explored"] = {"n": len(ex), "episodes": len(by),
        "cells": {k: {"n": len(v), "meanCost": r3(mean(x["cost"] for x in v)), "meanMoved": r3(mean(x["moved"] for x in v if x["moved"] is not None))} for k, v in sorted(cells.items())},
        "flaggedMinusFree": {"est": r3(fd(ex)), "ci95": boot(by, fd)},
        "awayFlaggedMinusAwayFree": {"est": r3(fa(ex)), "ci95": boot(by, fa)},
        "awayFlaggedMinusLateralFree": {"est": r3(fl_lat(ex)), "ci95": boot(by, fl_lat)}}
    pol = [r for r in R if not r["explored"] and r["act"] != "stay"]; byp = {}
    for r in pol:
        byp.setdefault(r["ep"], []).append(r)
    rep["A_policyMoves_confounded"] = {"n": len(pol), "flaggedShare": r3(mean(x["flagged"] for x in pol)), "flaggedMinusFree": {"est": r3(fd(pol)), "ci95": boot(byp, fd)},
        "awayShare": r3(mean(rel(x["raw"], x["act"]) == "away" for x in pol))}
    # B. C2 within-state ranking on the SAME near-hostile states
    st = []
    for r in R:
        c = L.critic_costs(W2, r["obs"])
        fl = [i for i in range(1, 5) if r["raw"]["blocked"][i - 1]]; fr = [i for i in range(1, 5) if not r["raw"]["blocked"][i - 1]]
        aw = [i for i in range(1, 5) if rel(r["raw"], ACT[i]) == "away"]; la = [i for i in range(1, 5) if rel(r["raw"], ACT[i]) == "lateral"]
        st.append({**r, "c2": c, "fl": fl, "fr": fr, "aw": aw, "la": la, "tgt": L.soft_target(c, 1.0)})
    mixed = [s for s in st if s["fl"] and s["fr"]]
    pg = lambda s: mean(s["c2"][i] for i in s["fl"]) - mean(s["c2"][i] for i in s["fr"])
    rep["B_C2ranking"] = {"states": len(st), "statesWithFlaggedAndFree": len(mixed),
        "meanPredFlaggedMinusFree_withinState": r3(mean(pg(s) for s in mixed)),
        "shareStatesPredFlaggedCostlier": r3(mean(pg(s) > 0 for s in mixed)),
        "shareArgminFlagged_mixed": r3(mean(s["c2"].index(min(s["c2"])) in s["fl"] for s in mixed)),
        "chanceArgminFlagged_uniform5": r3(mean(len(s["fl"]) / 5 for s in mixed)),
        "argminShare": {ACT[a]: r3(mean(s["c2"].index(min(s["c2"])) == a for s in st)) for a in range(5)},
        "shareArgminAway": r3(mean(s["c2"].index(min(s["c2"])) in s["aw"] for s in st))}
    af = [s for s in st if any(i in s["fl"] for i in s["aw"]) and any(i in s["fr"] for i in s["aw"] + s["la"])]
    rep["B_C2ranking"]["awayBlocked_vs_freeEscape"] = {"states": len(af),
        "meanPredGap_awayFlagged_minus_bestFreeAwayOrLateral": r3(mean(min(s["c2"][i] for i in s["aw"] if i in s["fl"]) - min(s["c2"][i] for i in s["aw"] + s["la"] if i in s["fr"]) for s in af)),
        "shareC2PrefersBlockedAway": r3(mean(min(s["c2"][i] for i in s["aw"] if i in s["fl"]) < min(s["c2"][i] for i in s["aw"] + s["la"] if i in s["fr"]) for s in af))}
    bands = {}
    for s in mixed:
        b = "<=2.5" if s["dist"] <= 2.5 else "2.5-4" if s["dist"] <= 4 else "4-5"; bands.setdefault(b, []).append(pg(s))
    rep["B_C2ranking"]["predGapByDistance"] = {k: {"n": len(v), "gap": r3(mean(v))} for k, v in sorted(bands.items())}
    cal = {}
    for s in st:
        if s["act"] == "stay":
            continue
        cal.setdefault(f"{'val' if s['val'] else 'train'}-{'flagged' if s['flagged'] else 'free'}-{'explored' if s['explored'] else 'policy'}", []).append((s["c2"][s["a"]], s["cost"]))
    rep["B_calibration_takenAction"] = {k: {"n": len(v), "pred": r3(mean(p for p, _ in v)), "obs": r3(mean(o for _, o in v))} for k, v in sorted(cal.items())}
    exs = [s for s in st if s["explored"] and s["act"] != "stay"]
    rep["B_explored_predGap_vs_obsGap"] = {"n": len(exs), "predFlaggedMinusFree_takenMoves": r3(mean(s["c2"][s["a"]] for s in exs if s["flagged"]) - mean(s["c2"][s["a"]] for s in exs if not s["flagged"])),
        "obsFlaggedMinusFree": r3(fd(exs))}
    # C. target sharpness / what Qwen was asked to learn
    rep["C_targets"] = {"meanMaxProb": r3(mean(max(s["tgt"]) for s in st)), "meanEntropy": r3(mean(-sum(p * math.log(p) for p in s["tgt"] if p > 0) for s in st)),
        "log5": r3(math.log(5)), "meanCostRange": r3(mean(max(s["c2"]) - min(s["c2"]) for s in st)),
        "targetMassFlagged_mixed": r3(mean(sum(s["tgt"][i] for i in s["fl"]) for s in mixed)),
        "uniformMassFlagged_mixed": r3(mean(len(s["fl"]) / 5 for s in mixed)),
        "S1behaviourMassFlagged_mixed": r3(mean(sum(s["qprobs"][i] for i in s["fl"]) for s in mixed if s["qprobs"])),
        "targetMassAway": r3(mean(sum(s["tgt"][i] for i in s["aw"]) for s in st)), "S1MassAway": r3(mean(sum(s["qprobs"][i] for i in s["aw"]) for s in st if s["qprobs"]))}
    g = {}
    for s in mixed:
        g.setdefault(s["layout"], []).append(s)
    rep["stratified_layout"] = {k: {"n": len(v), "predGap": r3(mean(pg(x) for x in v)), "tgtMassFlagged": r3(mean(sum(x["tgt"][i] for i in x["fl"]) for x in v))} for k, v in g.items()}
    json.dump(rep, open(f"{OUT}/diag-cpu.json", "w"), indent=1)
    json.dump([{k: s[k] for k in ("ep", "t", "val", "obs", "raw", "fl", "fr", "aw", "la", "c2", "tgt", "qprobs", "dist", "layout")} for s in st], open(f"{OUT}/near-states.json", "w"))
    print(json.dumps(rep, indent=1))


def policy():
    S = json.load(open(f"{OUT}/near-states.json")); S = [s for s in S if s["val"]]  # held-out C2/S2 validation episodes only
    L.take_lock("sp5")
    try:
        st = L.load_model(); import adapter as ad
        res = {}
        for name, f in (("S1", f"{S4}/frozen/S1-survival-sp3-a1.pt"), ("S2", f"{S4}/s2/survival-sp4-S2.pt")):
            A = ad.load(st.model, f, name="survival", trainable=False)
            P = [L.rot_probs(st, L.situation_text(s["raw"])) for s in S]
            mixed = [(s, p) for s, p in zip(S, P) if s["fl"] and s["fr"]]
            res[name] = {"states": len(S), "massFlagged_mixed": r3(mean(sum(p[i] for i in s["fl"]) for s, p in mixed)),
                "targetMassFlagged_mixed": r3(mean(sum(s["tgt"][i] for i in s["fl"]) for s, p in mixed)),
                "massAway": r3(mean(sum(p[i] for i in s["aw"]) for s, p in zip(S, P))), "targetMassAway": r3(mean(sum(s["tgt"][i] for i in s["aw"]) for s in S)),
                "argmaxAgreeTarget": r3(mean(p.index(max(p)) == s["tgt"].index(max(s["tgt"])) for s, p in zip(S, P))),
                "argmaxFlagged_mixed": r3(mean(p.index(max(p)) in s["fl"] for s, p in mixed)),
                "meanKL_target_to_policy": r3(mean(sum(t * math.log(t / max(q, 1e-9)) for t, q in zip(s["tgt"], p) if t > 0) for s, p in zip(S, P))),
                "meanMaxProb": r3(mean(max(p) for p in P))}
            A.detach()  # remove hooks before loading the next adapter
            print(name, json.dumps(res[name]), flush=True)
        json.dump(res, open(f"{OUT}/diag-policy.json", "w"), indent=1)
    finally:
        L.drop_lock("sp5")


if __name__ == "__main__":
    {"cpu": cpu, "policy": policy, "policy2": lambda: None}[sys.argv[1]]()


def policy2():
    """Escape-blocked states (an AWAY move is blocked and a free away/lateral move exists), held-out validation episodes:
    does the target prefer the free escape, and does the policy actually PICK it (argmax under the rot read-out)?"""
    S = [s for s in json.load(open(f"{OUT}/near-states.json")) if s["val"]]
    E = [s for s in S if any(i in s["fl"] for i in s["aw"]) and any(i in s["fr"] for i in s["aw"] + s["la"])]
    L.take_lock("sp5")
    try:
        st = L.load_model(); import adapter as ad
        res = {"states": len(E)}
        def summ(P, tag):
            ba = [sum(p[i] for i in s["aw"] if i in s["fl"]) for s, p in zip(E, P)]
            fe = [sum(p[i] for i in s["aw"] + s["la"] if i in s["fr"]) for s, p in zip(E, P)]
            am = [p.index(max(p)) for p in P]
            bands = {}
            for s, a in zip(E, am):
                b = "<=2.5" if s["dist"] <= 2.5 else ">2.5"; bands.setdefault(b, []).append(a in [i for i in s["aw"] if i in s["fl"]])
            return {f"{tag}_massBlockedAway": r3(mean(ba)), f"{tag}_massFreeEscape": r3(mean(fe)),
                    f"{tag}_argmaxBlockedAway": r3(mean(a in [i for i in s["aw"] if i in s["fl"]] for s, a in zip(E, am))),
                    f"{tag}_argmaxFreeEscape": r3(mean(a in [i for i in s["aw"] + s["la"] if i in s["fr"]] for s, a in zip(E, am))),
                    f"{tag}_argmaxBlockedAwayByDist": {k: {"n": len(v), "share": r3(mean(v))} for k, v in bands.items()}}
        res.update(summ([s["tgt"] for s in E], "target"))
        res.update(summ([[-c for c in s["c2"]] for s in E], "C2argmin"))
        for name, f in (("S1", f"{S4}/frozen/S1-survival-sp3-a1.pt"), ("S2", f"{S4}/s2/survival-sp4-S2.pt")):
            A = ad.load(st.model, f, name="survival", trainable=False)
            res.update(summ([L.rot_probs(st, L.situation_text(s["raw"])) for s in E], name)); A.detach()
        json.dump(res, open(f"{OUT}/diag-policy2.json", "w"), indent=1); print(json.dumps(res, indent=1))
    finally:
        L.drop_lock("sp5")


if __name__ == "__main__" and sys.argv[1] == "policy2":
    policy2()
