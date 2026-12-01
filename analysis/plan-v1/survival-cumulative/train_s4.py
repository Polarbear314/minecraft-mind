"""SC candidate S4 = Qwen Survival adapter CONTINUED from S1 (frozen sha 3706c477...; exact parent weights loaded
trainable) toward C3's state-conditioned soft targets over all 5 acts.  This is the SP4 S2 recipe UNCHANGED (loss,
beta 1.0, rot read-out, LoRA r16/a32/8 blocks, lr 2e-4, batch 8, 300 steps, seed 0, final step kept, 50/50 replay);
the declared differences are the skill data (S1's own fire-field collection, FA/FB training episodes) and the teacher
(C3 = C1 continued on that data with fire inputs).
  NEW: S1's own collection states in C3's TRAINING episodes (dev = C3 validation episodes never enter).
  OLD replay: S1's own SP3 training states (q000-q089), situations byte-identical to S1's interface (no fire), C3 targets.
Implementation-validity checks only (no CE gate; see PROTOCOL.md): sha changed, finite probabilities, gradients on all
steps, mean TV vs S1 on new dev > 0.01.  Takes write.lock (by survival-cumulative).
  python train_s4.py <collect-all.jsonl> <c3_dir>
"""
import json, math, os, random, shutil, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import sclib as S  # noqa: E402
L = S.L
BETA, STEPS, BATCH, LR, SEED, MAX_SECS, SUPPORT_MIN, SUPPORT_R = 1.0, 300, 8, 2e-4, 0, 45 * 60, 20, 0.10
OUT = os.path.join(S.HOME, "s4"); PATCHES = os.path.join(S.HOME, "code", "logs", "layers", "patches"); BY = "survival-cumulative"
random.seed(SEED)


def build(new_f, c3_dir):
    W = json.load(open(os.path.join(c3_dir, "C3.json"))); rep = json.load(open(os.path.join(c3_dir, "c3-report.json")))
    dev = set(rep["valEpisodesNew"])
    ref = [S.obs2_of(s) for f in (new_f, S.C1_DATA) for e in S.eps_of(f) for s in e["steps"]]  # C3's data support pool

    def support(o):
        # S2's support rule unchanged (same blocked flags + zombie offset within 0.1); fire flags are generalised by C3's
        # learned inputs (preflight 01:50Z: matching all 9 flags left ~0 supported fire states - a sparsity artefact)
        return sum(1 for r in ref if r[4:8] == o[4:8] and (r[0] - o[0]) ** 2 + (r[1] - o[1]) ** 2 <= SUPPORT_R ** 2)
    out = {"newTrain": [], "newDev": [], "oldTrain": [], "oldVal": []}; skipped = 0
    for src, f in (("new", new_f), ("old", S.S1_STATES)):
        for e in S.eps_of(f):
            split = ("Dev" if e["id"] in dev else "Train") if src == "new" else ("Train" if int(e["id"][1:]) < 90 else "Val")
            for s in e["steps"]:
                if not s["raw"].get("zombie"):
                    continue
                o2 = S.obs2_of(s); sup = support(o2)
                if sup < SUPPORT_MIN:
                    skipped += 1; continue
                c = S.critic_costs(W, o2)
                out[src + split].append({"id": f"{e['id']}-{s['t']}", "layout": e["layout"], "situation": S.situation_text(s["raw"]), "obs2": o2,
                                         "costs": [round(x, 3) for x in c], "target": L.soft_target(c, BETA), "support": sup})
    return out, skipped, rep


def ce(p, t):
    return -sum(ti * math.log(max(pi, 1e-9)) for pi, ti in zip(p, t))


def offline(st, rows):
    o = {"n": len(rows), "ce": 0.0, "agree": 0, "argmax": {}, "probs": [], "pFireActs": 0.0, "nFireRows": 0, "argmaxIntoFire": 0}
    for r in rows:
        p = L.rot_probs(st, r["situation"]); o["ce"] += ce(p, r["target"]) / max(1, len(rows))
        g = max(range(5), key=lambda i: p[i]); a = L.KEYS[g]; o["argmax"][a] = o["argmax"].get(a, 0) + 1
        o["agree"] += g == max(range(5), key=lambda i: r["target"][i]); o["probs"].append([round(x, 4) for x in p])
        fl = r["obs2"][8:12]
        if any(fl):
            o["nFireRows"] += 1; o["pFireActs"] += sum(p[k + 1] for k in range(4) if fl[k]); o["argmaxIntoFire"] += int(g > 0 and fl[g - 1] == 1)
    o["ce"] = round(o["ce"], 4); o["agree"] = round(o["agree"] / max(1, len(rows)), 3)
    o["pFireActs"] = round(o["pFireActs"] / max(1, o["nFireRows"]), 4); o["argmaxIntoFire"] = round(o["argmaxIntoFire"] / max(1, o["nFireRows"]), 4)
    return o


if __name__ == "__main__":
    import torch
    new_f, c3_dir = sys.argv[1], sys.argv[2]
    assert S.sha(S.S1) == S.S1_SHA, "S1 identity changed"
    data, skipped, c3rep = build(new_f, c3_dir)
    rep = {"parent": {"file": S.S1, "sha": S.S1_SHA}, "teacher": {"C3sha": c3rep["C3sha"], "parentCritic": c3rep["parent"]}, "beta": BETA,
           "config": {"steps": STEPS, "batch": BATCH, "lr": LR, "seed": SEED, "replayShareOld": 0.5}, "states": {k: len(v) for k, v in data.items()}, "skippedLowSupport": skipped}
    print("data", json.dumps(rep), flush=True)
    if len(data["newTrain"]) < 200:
        json.dump({**rep, "validity": {"PASS": False, "reason": "fewer than 200 supported new training states"}}, open(os.path.join(S.HOME, "s4-report.json"), "w"), indent=1)
        raise SystemExit("STOP: fewer than 200 supported new training states")
    os.makedirs(OUT, exist_ok=True)
    json.dump({k: [{kk: vv for kk, vv in r.items()} for r in v] for k, v in data.items()}, open(os.path.join(OUT, "s4-targets.json"), "w"))
    L.take_lock(BY)
    try:
        t0 = time.time(); st = L.load_model()
        import adapter as ad
        A = ad.load(st.model, S.S1, name="survival", trainable=True)
        rep["startNorm"] = round(A.norm(), 4)
        rep["S1"] = {"newDev": offline(st, data["newDev"]), "oldVal": offline(st, data["oldVal"])}
        print("S1", json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "probs"} for k, v in rep["S1"].items()}), flush=True)
        opt = torch.optim.AdamW(A.parameters(), lr=LR, weight_decay=0.0); st.model.train(); curve = []; stopped = None; gsteps = 0
        for step in range(1, STEPS + 1):
            if time.time() - t0 > MAX_SECS:
                stopped = f"45-minute cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            for i in range(BATCH):
                r = random.choice(data["oldTrain"] if i % 2 else data["newTrain"])
                order = list(range(5)); random.shuffle(order)
                lp = L.letter_logprobs(st, r["situation"], order, grad=True)
                l = -(torch.tensor(r["target"], device=lp.device) * lp).sum(); (l / BATCH).backward(); tot += l.item()
            gn = float(torch.nn.utils.clip_grad_norm_(A.parameters(), 1.0)); opt.step(); gsteps += int(gn > 0 and math.isfinite(gn))
            if step % 25 == 0:
                curve.append({"step": step, "loss": round(tot / BATCH, 4), "gradNorm": round(gn, 3), "norm": round(A.norm(), 3), "secs": round(time.time() - t0)}); print(curve[-1], flush=True)
        st.model.eval(); rep["curve"] = curve; rep["stopped"] = stopped; rep["trainSecs"] = round(time.time() - t0); rep["stepsWithGradient"] = gsteps
        f = os.path.join(OUT, "survival-sc-S4.pt"); A.save(f, {"note": "SC S4, continued from S1 on fire-field own experience (sandbox only, never promoted)", "parentSha": S.S1_SHA})
        rep["adapter"] = {"file": f, "sha": S.sha(f), "norm": round(A.norm(), 4)}
        rep["S4"] = {"newDev": offline(st, data["newDev"]), "oldVal": offline(st, data["oldVal"])}
        print("S4", json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "probs"} for k, v in rep["S4"].items()}), flush=True)
        tv = sum(0.5 * sum(abs(a - b) for a, b in zip(p, q)) for p, q in zip(rep["S1"]["newDev"]["probs"], rep["S4"]["newDev"]["probs"])) / max(1, len(data["newDev"]))
        finite = all(math.isfinite(x) for v in rep["S4"].values() for p in v["probs"] for x in p)
        rep["validity"] = {"shaChanged": rep["adapter"]["sha"] != S.S1_SHA, "finite": finite, "gradAllSteps": gsteps == len(curve) * 25 and stopped is None,
                           "meanTV_vs_S1_newDev": round(tv, 4), "moved": tv > 0.01}
        rep["validity"]["PASS"] = all(rep["validity"][k] for k in ("shaChanged", "finite", "gradAllSteps", "moved"))
        shutil.copyfile(f, os.path.join(PATCHES, "survival-sc-S4.pt"))
        for k in ("S1", "S4"):
            for kk in rep[k]:
                rep[k][kk].pop("probs", None)
        json.dump(rep, open(os.path.join(S.HOME, "s4-report.json"), "w"), indent=1)
        print("validity", json.dumps(rep["validity"]), flush=True)
    finally:
        L.drop_lock(BY)
