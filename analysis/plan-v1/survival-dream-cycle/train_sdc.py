"""SDC candidate D1 = Qwen Survival adapter CONTINUED from S1 (exact parent bytes 3706c477..., loaded trainable) by ONE
offline AWR-style iteration on S1's own lava-field experience, with old-skill replay.  Run only after gate_sdc.py GO.
Recipe = SC/SP4 S2 recipe (LoRA r16/a32/8 blocks as stored in S1, AdamW lr 2e-4, wd 0, batch 8, 300 steps, clip 1.0,
seed 0, final step kept, 45-min cap, random menu order per row); the declared differences from SC (S4):
  NEW (4 rows of every 8): TRAIN rows from gate_sdc.py (non-censored executed steps, own experience), drawn WITH
      REPLACEMENT with probability proportional to rho*w (rho = pi_S1/mu, w = min(exp(A/beta),20)); loss = -log pi(a_exec|s).
      In expectation this is the AWR objective E_mu[rho*w*log pi(a|s)] (Peng et al. 2019, one iteration).  No critic
      soft targets, no labels for acts that were not executed.
  OLD (4 rows of every 8): S1's own SP3 training states (q000-q089; S1's interface, no hazard) with S1's OWN pre-fit rot
      probabilities as the target (self-distillation anchor; replaces SC's critic targets on old states, which shifted
      S4's hazard-free repertoire toward +z).
Implementation-validity (not a skill claim): sha changed, finite probabilities, gradient on every step, mean TV vs S1
on new DEV rows > 0.01.  Offline descriptive: flagged-move mass on DEV lava-decision rows, S1 vs D1; TV on old val.
Takes write.lock (by survival-dream-cycle).
  python train_sdc.py <gate_dir> <out_dir> <served_patches_dir>
"""
import json, math, os, random, shutil, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import sdclib as S  # noqa: E402
STEPS, BATCH, LR, SEED, MAX_SECS = 300, 8, 2e-4, 0, 45 * 60
BY = "survival-dream-cycle"; NAME = "survival-sdc-D1.pt"


def load_rows(gate_dir):
    rows = [json.loads(l) for l in open(os.path.join(gate_dir, "awr-rows.jsonl"))]
    return [r for r in rows if r["split"] == "train"], [r for r in rows if r["split"] == "dev"]


def old_states():
    out = {"train": [], "val": []}
    for e in S.eps_of(S.S1_STATES):
        sp = "train" if int(e["id"][1:]) < 90 else "val"
        for s in e["steps"]:
            if s["raw"].get("zombie"):
                out[sp].append({"id": f"{e['id']}-{s['t']}", "situation": S.situation_text(s["raw"])})
    return out


def flagged_mass(p, raw):
    return sum(p[k + 1] for k in range(4) if S.lava_flags(raw)[k])


def offline(L, st, rows, with_flags):
    o = {"n": len(rows), "probs": []}; fm = []; into = 0
    for r in rows:
        p = L.rot_probs(st, r["situation"]); o["probs"].append([round(x, 5) for x in p])
        if with_flags and S.lava_decision(r["raw"]):
            fm.append(flagged_mass(p, r["raw"])); g = max(range(5), key=lambda i: p[i]); into += int(S.flagged_act(r["raw"], g))
    if with_flags:
        o["lavaDecisionRows"] = len(fm); o["flaggedMass"] = round(sum(fm) / max(1, len(fm)), 4); o["argmaxIntoLava"] = round(into / max(1, len(fm)), 4)
    return o


def tv(P, Q):
    return sum(0.5 * sum(abs(a - b) for a, b in zip(p, q)) for p, q in zip(P, Q)) / max(1, len(P))


if __name__ == "__main__":
    import torch
    gate_dir, out_dir, patches = sys.argv[1], sys.argv[2], sys.argv[3]
    gate = json.load(open(os.path.join(gate_dir, "gate.json")))
    assert gate["GO"] is True, "gate not GO"
    assert S.sha(os.path.join(gate_dir, "awr-rows.jsonl")) == gate["rowsSha"], "AWR rows changed after the gate"
    assert S.sha(S.S1) == S.S1_SHA, "S1 identity changed"
    random.seed(SEED); torch.manual_seed(SEED)
    import sp3lib as L
    tr, dv = load_rows(gate_dir); old = old_states()
    W = [r["rho"] * r["w"] for r in tr]
    rep = {"parent": {"file": S.S1, "sha": S.S1_SHA}, "gate": {"GO": gate["GO"], "rowsSha": gate["rowsSha"], "beta": gate["estimator"]["beta"]},
           "config": {"steps": STEPS, "batch": BATCH, "lr": LR, "seed": SEED, "newShare": 0.5, "newSampling": "with replacement, p ~ rho*w",
                      "oldTarget": "S1 own pre-fit rot probs"}, "rows": {"newTrain": len(tr), "newDev": len(dv), "oldTrain": len(old["train"]), "oldVal": len(old["val"])},
           "ess": S.A.ess(W) / len(W)}
    print("data", json.dumps(rep), flush=True)
    os.makedirs(out_dir, exist_ok=True)
    L.take_lock(BY)
    try:
        t0 = time.time(); st = L.load_model()
        import adapter as ad
        Ad = ad.load(st.model, S.S1, name="survival", trainable=True)
        rep["startNorm"] = round(Ad.norm(), 4)
        st.model.eval()
        rep["S1"] = {"newDev": offline(L, st, dv, True), "oldVal": offline(L, st, old["val"], False)}
        old_tgt = {r["id"]: L.rot_probs(st, r["situation"]) for r in old["train"]}  # S1's own pre-fit probabilities
        print("S1", json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "probs"} for k, v in rep["S1"].items()}), flush=True)
        opt = torch.optim.AdamW(Ad.parameters(), lr=LR, weight_decay=0.0); st.model.train(); curve = []; stopped = None; gsteps = 0
        for step in range(1, STEPS + 1):
            if time.time() - t0 > MAX_SECS:
                stopped = f"45-minute cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            news = random.choices(tr, weights=W, k=BATCH // 2)
            for i in range(BATCH):
                order = list(range(5)); random.shuffle(order)
                if i % 2 == 0:
                    r = news[i // 2]; lp = L.letter_logprobs(st, r["situation"], order, grad=True); l = -lp[r["a"]]
                else:
                    r = random.choice(old["train"]); lp = L.letter_logprobs(st, r["situation"], order, grad=True)
                    l = -(torch.tensor(old_tgt[r["id"]], device=lp.device) * lp).sum()
                (l / BATCH).backward(); tot += l.item()
            gn = float(torch.nn.utils.clip_grad_norm_(Ad.parameters(), 1.0)); opt.step(); gsteps += int(gn > 0 and math.isfinite(gn))
            if step % 25 == 0:
                curve.append({"step": step, "loss": round(tot / BATCH, 4), "gradNorm": round(gn, 3), "norm": round(Ad.norm(), 3), "secs": round(time.time() - t0)}); print(curve[-1], flush=True)
        st.model.eval(); rep["curve"] = curve; rep["stopped"] = stopped; rep["trainSecs"] = round(time.time() - t0); rep["stepsWithGradient"] = gsteps
        f = os.path.join(out_dir, NAME); Ad.save(f, {"note": "SDC D1: S1 + one offline AWR iteration on own lava-field experience, S1-anchored old replay (sandbox only, never promoted)", "parentSha": S.S1_SHA})
        rep["adapter"] = {"file": f, "sha": S.sha(f), "norm": round(Ad.norm(), 4)}
        rep["D1"] = {"newDev": offline(L, st, dv, True), "oldVal": offline(L, st, old["val"], False)}
        print("D1", json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "probs"} for k, v in rep["D1"].items()}), flush=True)
        t_new = tv(rep["S1"]["newDev"]["probs"], rep["D1"]["newDev"]["probs"]); t_old = tv(rep["S1"]["oldVal"]["probs"], rep["D1"]["oldVal"]["probs"])
        finite = all(math.isfinite(x) for v in rep["D1"].values() for p in v["probs"] for x in p)
        rep["validity"] = {"shaChanged": rep["adapter"]["sha"] != S.S1_SHA, "finite": finite, "gradAllSteps": gsteps == STEPS and stopped is None,
                           "meanTV_vs_S1_newDev": round(t_new, 4), "meanTV_vs_S1_oldVal(descriptive)": round(t_old, 4), "moved": t_new > 0.01}
        rep["validity"]["PASS"] = all(rep["validity"][k] for k in ("shaChanged", "finite", "gradAllSteps", "moved"))
        shutil.copyfile(f, os.path.join(patches, NAME))
        rep["servedCopySha"] = S.sha(os.path.join(patches, NAME))
        for k in ("S1", "D1"):
            for kk in rep[k]:
                rep[k][kk].pop("probs", None)
        json.dump(rep, open(os.path.join(out_dir, "fit-report.json"), "w"), indent=1)
        print("validity", json.dumps(rep["validity"]), flush=True)
    finally:
        L.drop_lock(BY)
