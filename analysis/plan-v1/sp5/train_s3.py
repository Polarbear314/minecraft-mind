"""SP5: S3 = Qwen Survival adapter CONTINUED from S2 (sha 424e332d...; exact weights loaded trainable).
THE ONE CORRECTION (DIAGNOSIS.md): target = ONE-HOT argmin of C2's predicted 4-step cost (the internal teacher's own greedy
decision), replacing the beta=1 soft target. Teacher C2 (sha 891502b6...) unchanged. Everything else = the SP3/SP4 recipe:
cross-entropy over all 5 acts with the menu shuffled per example, r16/a32/8 blocks, lr 2e-4, batch 8, 300 steps, seed 0,
final step kept, support >= 20 neighbours (within 0.10, same blocked pattern) in C2's training data.
  NEW (50 %): SP5 collection states (training episodes; 25 % of episodes held out by seed-0 shuffle for validation),
  OLD replay (25 % + 25 %): SP4 Stage-2 collection states from S2's training episodes; S1's SP3 training states (q000-q089).
Evaluation states never enter. Offline checks = IMPLEMENTATION VALIDITY (PROTOCOL-SP5.md; no CE gate): sha differs from S2;
mean TV vs S2 on new validation > 0.01; finite normalised probabilities; nonzero gradients; and the correction acts as
claimed: S3's argmax agrees with C2's argmin on new-validation states MORE often than S2's does (attainable range 0-1).
Takes write.lock (by sp5).    python train_s3.py <sp5_collect.jsonl>
"""
import hashlib, json, math, os, random, shutil, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sp3"))
import sp3lib as L

STEPS, BATCH, LR, SEED, MAX_SECS, SUPPORT_MIN, SUPPORT_R = 300, 8, 2e-4, 0, 45 * 60, 20, 0.10
S4 = os.path.join(L.M, "sandbox", "sp4"); S5 = os.path.join(L.M, "sandbox", "sp5")
S2 = os.path.join(S4, "s2", "survival-sp4-S2.pt"); S2_SHA = "424e332d04d62756042b509938230ebf7553182cba0518ce8099a705066f9bb6"
C2 = os.path.join(S4, "c2", "C2.json"); C2_SHA = "891502b6c76e9750149caf8dc874057716611e07e4321838ef83670c2924729e"
SP4_COL = os.path.join(S4, "collect2", "collect-all.jsonl"); SP4_VAL = set(json.load(open(os.path.join(S4, "c2", "c2-report.json")))["valEpisodesNew"])
SP3_STATES = os.path.join(S4, "frozen", "S1-train-states-qcollect.jsonl"); SP2_C1 = os.path.join(S4, "frozen", "C1-train-data-collect-1.jsonl")
PATCHES = os.path.join(S5, "code", "logs", "layers", "patches")
random.seed(SEED)


def eps_of(f):
    return sorted((json.loads(l) for l in open(f) if l.strip()), key=lambda e: e["id"])


def val_ids(new_f, seed=0, frac=0.25):
    ids = sorted(e["id"] for e in eps_of(new_f)); rnd = random.Random(seed); rnd.shuffle(ids)
    return set(ids[: max(1, int(len(ids) * frac))])


def onehot_argmin(c):
    k = min(range(5), key=lambda i: c[i]); return [1.0 if i == k else 0.0 for i in range(5)]


def build(new_f):
    assert hashlib.sha256(open(C2, "rb").read()).hexdigest() == C2_SHA, "C2 identity changed"
    W = json.load(open(C2)); vnew = val_ids(new_f)
    by_key = {}
    for f in (SP4_COL, SP2_C1):  # C2's training-data support pool
        for e in eps_of(f):
            for s in e["steps"]:
                by_key.setdefault(tuple(s["obs"][4:8]), []).append((s["obs"][0], s["obs"][1]))

    def support(o):
        return sum(1 for x, z in by_key.get(tuple(o[4:8]), []) if (x - o[0]) ** 2 + (z - o[1]) ** 2 <= SUPPORT_R ** 2)
    out = {"newTrain": [], "newVal": [], "oldSP4": [], "oldSP3": []}; skipped = {"newTrain": 0, "newVal": 0, "oldSP4": 0, "oldSP3": 0}
    srcs = ((new_f, lambda e: "newVal" if e["id"] in vnew else "newTrain"), (SP4_COL, lambda e: None if e["id"] in SP4_VAL else "oldSP4"),
            (SP3_STATES, lambda e: "oldSP3" if int(e["id"][1:]) < 90 else None))
    for f, dest in srcs:
        for e in eps_of(f):
            d = dest(e)
            if d is None:
                continue
            for s in e["steps"]:
                if not s["raw"].get("zombie"):
                    continue
                sup = support(s["obs"])
                if sup < SUPPORT_MIN:
                    skipped[d] += 1; continue
                c = L.critic_costs(W, s["obs"])
                out[d].append({"id": f"{e['id']}-{s['t']}", "situation": L.situation_text(s["raw"]), "obs": s["obs"], "blocked": s["raw"]["blocked"],
                               "costs": [round(x, 3) for x in c], "target": onehot_argmin(c), "soft": L.soft_target(c, 1.0), "support": sup})
    return out, skipped, sorted(vnew)


def offline(st, rows):
    o = {"n": len(rows), "probs": [], "finite": True}
    for r in rows:
        p = L.rot_probs(st, r["situation"]); o["finite"] &= all(math.isfinite(x) for x in p) and abs(sum(p) - 1) < 1e-3; o["probs"].append([round(x, 4) for x in p])
    n = max(1, len(rows))
    o["argmaxAgreeC2argmin"] = round(sum(p.index(max(p)) == r["target"].index(1.0) for r, p in zip(rows, o["probs"])) / n, 4)
    o["meanProbOnC2argmin"] = round(sum(p[r["target"].index(1.0)] for r, p in zip(rows, o["probs"])) / n, 4)
    o["klSoftTarget"] = round(sum(sum(t * math.log(t / max(q, 1e-9)) for t, q in zip(r["soft"], p) if t > 0) for r, p in zip(rows, o["probs"])) / n, 4)
    mixed = [(r, p) for r, p in zip(rows, o["probs"]) if any(r["blocked"]) and not all(r["blocked"])]
    o["massBlocked_mixed"] = round(sum(sum(p[i + 1] for i in range(4) if r["blocked"][i]) for r, p in mixed) / max(1, len(mixed)), 4)
    return o


if __name__ == "__main__":
    import torch
    new_f = sys.argv[1]
    assert hashlib.sha256(open(S2, "rb").read()).hexdigest() == S2_SHA, "S2 identity changed"
    data, skipped, vids = build(new_f)
    rep = {"parent": {"file": S2, "sha": S2_SHA}, "teacher": {"file": C2, "sha": C2_SHA, "target": "one-hot argmin of C2 predicted cost"},
           "config": {"steps": STEPS, "batch": BATCH, "lr": LR, "seed": SEED, "replay": "50% new SP5, 25% SP4 collection (S2-train eps), 25% SP3 states"},
           "states": {k: len(v) for k, v in data.items()}, "skippedLowSupport": skipped, "valEpisodesNew": vids,
           "targetArgminShare": {a: round(sum(r["target"][i] for r in data["newTrain"]) / max(1, len(data["newTrain"])), 3) for i, a in enumerate(L.KEYS)}}
    print("data", json.dumps({k: rep[k] for k in ("states", "skippedLowSupport", "targetArgminShare")}), flush=True)
    os.makedirs(os.path.join(S5, "s3"), exist_ok=True)
    L.take_lock("sp5")
    try:
        t0 = time.time(); st = L.load_model()
        import adapter as ad
        A = ad.load(st.model, S2, name="survival", trainable=True)  # EXACT S2 weights as the starting point
        rep["startNorm"] = round(A.norm(), 4)
        rep["S2"] = {"newVal": offline(st, data["newVal"])}
        print("S2", json.dumps({k: v for k, v in rep["S2"]["newVal"].items() if k != "probs"}), flush=True)
        opt = torch.optim.AdamW(A.parameters(), lr=LR, weight_decay=0.0); st.model.train(); curve = []; stopped = None; gnz = 0
        for step in range(1, STEPS + 1):
            if time.time() - t0 > MAX_SECS:
                stopped = f"45-minute cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            for i in range(BATCH):
                pool = data["newTrain"] if i % 2 == 0 else (data["oldSP4"] if i % 4 == 1 else data["oldSP3"])
                r = random.choice(pool); order = list(range(5)); random.shuffle(order)
                lp = L.letter_logprobs(st, r["situation"], order, grad=True)
                l = -(torch.tensor(r["target"], device=lp.device) * lp).sum(); (l / BATCH).backward(); tot += l.item()
            gn = float(torch.nn.utils.clip_grad_norm_(A.parameters(), 1.0)); gnz += gn > 0; opt.step()
            if step % 25 == 0:
                curve.append({"step": step, "loss": round(tot / BATCH, 4), "gradNorm": round(gn, 3), "norm": round(A.norm(), 3), "secs": round(time.time() - t0)}); print(curve[-1], flush=True)
        st.model.eval(); rep["curve"] = curve; rep["stopped"] = stopped; rep["trainSecs"] = round(time.time() - t0)
        f = os.path.join(S5, "s3", "survival-sp5-S3.pt"); A.save(f, {"note": "SP5 S3, continued from S2 (sandbox only, never promoted)", "parentSha": S2_SHA})
        rep["adapter"] = {"file": f, "sha": hashlib.sha256(open(f, "rb").read()).hexdigest(), "norm": round(A.norm(), 4)}
        rep["S3"] = {"newVal": offline(st, data["newVal"])}
        print("S3", json.dumps({k: v for k, v in rep["S3"]["newVal"].items() if k != "probs"}), flush=True)
        tv = sum(0.5 * sum(abs(a - b) for a, b in zip(p, q)) for p, q in zip(rep["S2"]["newVal"]["probs"], rep["S3"]["newVal"]["probs"])) / max(1, len(data["newVal"]))
        v = {"shaDiffersFromS2": rep["adapter"]["sha"] != S2_SHA, "meanTV_vs_S2_newVal": round(tv, 4), "moved": tv > 0.01,
             "finite": rep["S2"]["newVal"]["finite"] and rep["S3"]["newVal"]["finite"], "stepsWithNonzeroGrad": gnz,
             "agreeS2": rep["S2"]["newVal"]["argmaxAgreeC2argmin"], "agreeS3": rep["S3"]["newVal"]["argmaxAgreeC2argmin"]}
        v["correctionActs"] = v["agreeS3"] > v["agreeS2"]
        v["PASS"] = bool(v["shaDiffersFromS2"] and v["moved"] and v["finite"] and gnz > 0 and v["correctionActs"]); rep["validity"] = v
        shutil.copyfile(f, os.path.join(PATCHES, "survival-sp5-S3.pt"))
        for k in ("S2", "S3"):
            rep[k]["newVal"].pop("probs", None)
        json.dump(rep, open(os.path.join(S5, "s3", "s3-report.json"), "w"), indent=1)
        print("validity", json.dumps(v), flush=True)
    finally:
        L.drop_lock("sp5")
