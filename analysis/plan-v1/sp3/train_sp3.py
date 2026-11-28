"""SP3 candidate (PROTOCOL-SP3.md): ONE Qwen Survival adapter trained toward the frozen SP2 critic's state-conditioned
soft target over all 5 acts, on Qwen a0's own SP2D collection states (q000-q089); offline gates on q090-q119.
  python train_sp3.py            (takes write.lock by:'sp3'; writes sandbox/sp3/adapters/ + train-report.json)
"""
import hashlib, json, os, random, shutil, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sp3lib as L

BETA, STEPS, BATCH, LR, SEED, MAX_SECS = 1.0, 300, 8, 2e-4, 0, 45 * 60
SUPPORT_MIN, SUPPORT_R = 20, 0.10
ADIR = os.path.join(L.OUT, "adapters")
PATCHES = os.path.join(L.M, "sandbox", "sp3", "code", "logs", "layers", "patches")
random.seed(SEED)

W = L.load_critic()
ref = [s["obs"] for l in open(os.path.join(L.M, "sandbox", "sp2", "data", "collect-1.jsonl")) for s in json.loads(l)["steps"]]


def support(obs):
    return sum(1 for o in ref if o[4:8] == obs[4:8] and (o[0] - obs[0]) ** 2 + (o[1] - obs[1]) ** 2 <= SUPPORT_R ** 2)


def build():
    tr, va, skipped = [], [], 0
    for e in L.episodes():
        k = int(e["id"][1:])
        for s in e["steps"]:
            if not s["raw"].get("zombie"):
                continue
            sup = support(s["obs"])
            if sup < SUPPORT_MIN:
                skipped += 1; continue
            c = L.critic_costs(W, s["obs"])
            row = {"id": f"{e['id']}-{s['t']}", "layout": e["layout"], "bearing": L.bearing(s["raw"]), "situation": s["situation"],
                   "costs": [round(x, 3) for x in c], "target": L.soft_target(c, BETA), "support": sup, "spread": round(max(c) - min(c), 3)}
            (tr if k < 90 else va).append(row)
    return tr, va, skipped


def ce(p, t):
    import math
    return -sum(ti * math.log(max(pi, 1e-9)) for pi, ti in zip(p, t))


def offline(st, rows):
    out = {"n": len(rows), "ce": 0.0, "argmaxAgree": 0, "servedArgmax": {}, "byBearing": {}, "probs": []}
    for r in rows:
        p = L.rot_probs(st, r["situation"])
        out["ce"] += ce(p, r["target"]) / len(rows)
        a = L.KEYS[max(range(5), key=lambda i: p[i])]
        out["argmaxAgree"] += a == L.KEYS[max(range(5), key=lambda i: r["target"][i])]
        out["servedArgmax"][a] = out["servedArgmax"].get(a, 0) + 1
        bb = out["byBearing"].setdefault(f"{r['layout']}:{r['bearing']}", {}); bb[a] = bb.get(a, 0) + 1
        out["probs"].append([round(x, 4) for x in p])
    out["ce"] = round(out["ce"], 4); out["argmaxAgree"] = round(out["argmaxAgree"] / max(1, len(rows)), 3)
    return out


def mirror_test(st):
    import replay as R
    res = {"mirrored": 0, "same": 0, "other": 0}
    for e, s in R.states:
        ps = L.rot_probs(st, L.situation_text(s["raw"])); pm = L.rot_probs(st, L.situation_text(L.mirror_raw(s["raw"])))
        a, b = L.KEYS[max(range(5), key=lambda i: ps[i])], L.KEYS[max(range(5), key=lambda i: pm[i])]
        res["same" if a == b else "mirrored" if b == L.MIRROR[a] else "other"] += 1
    return res


if __name__ == "__main__":
    import torch
    tr, va, skipped = build()
    rep = {"protocol": "PROTOCOL-SP3.md", "beta": BETA, "config": {"steps": STEPS, "batch": BATCH, "lr": LR, "seed": SEED, "r": 16, "alpha": 32, "blocks": 8},
           "critic": {"file": L.CRITIC, "sha": hashlib.sha256(open(L.CRITIC, "rb").read()).hexdigest()},
           "srcSha": hashlib.sha256(open(os.path.join(L.D, "qcollect.jsonl"), "rb").read()).hexdigest(),
           "states": {"train": len(tr), "val": len(va), "skippedLowSupport": skipped},
           "targetArgmaxTrain": {k: sum(1 for r in tr if L.KEYS[max(range(5), key=lambda i: r["target"][i])] == k) for k in L.KEYS},
           "meanTargetMaxProb": round(sum(max(r["target"]) for r in tr) / len(tr), 3),
           "meanSupport": round(sum(r["support"] for r in tr) / len(tr), 1), "meanCriticSpread": round(sum(r["spread"] for r in tr) / len(tr), 3)}
    print("data", json.dumps(rep), flush=True)
    os.makedirs(ADIR, exist_ok=True)
    json.dump({"train": tr, "val": va}, open(os.path.join(L.OUT, "sp3-targets.json"), "w"))
    L.take_lock()
    try:
        t0 = time.time()
        st = L.load_model()
        import adapter as ad
        A = ad.Adapter(st.model, r=16, alpha=32, blocks=8, name="survival", seed=SEED).attach()
        A.enabled = False
        rep["a0"] = {"val": offline(st, va), "mirror": mirror_test(st)}
        print("a0", json.dumps({**rep["a0"], "val": {k: v for k, v in rep["a0"]["val"].items() if k != "probs"}}), flush=True)
        A.enabled = True
        opt = torch.optim.AdamW(A.parameters(), lr=LR, weight_decay=0.0)
        st.model.train(); curve = []; stopped = None
        for step in range(1, STEPS + 1):
            if time.time() - t0 > MAX_SECS:
                stopped = f"45-minute cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            for r in random.sample(tr, BATCH):
                order = list(range(5)); random.shuffle(order)
                lp = L.letter_logprobs(st, r["situation"], order, grad=True)
                l = -(torch.tensor(r["target"], device=lp.device) * lp).sum()
                (l / BATCH).backward(); tot += l.item()
            gn = float(torch.nn.utils.clip_grad_norm_(A.parameters(), 1.0)); opt.step()
            if step % 25 == 0:
                curve.append({"step": step, "loss": round(tot / BATCH, 4), "gradNorm": round(gn, 3), "norm": round(A.norm(), 3), "secs": round(time.time() - t0)}); print(curve[-1], flush=True)
        st.model.eval()
        rep["curve"] = curve; rep["stopped"] = stopped; rep["trainSecs"] = round(time.time() - t0)
        f = os.path.join(ADIR, "survival-sp3-a1.pt")
        A.save(f, {"note": "SP3 candidate (sandbox only, never promoted)", "protocol": "PROTOCOL-SP3.md"})
        rep["adapter"] = {"file": f, "sha": hashlib.sha256(open(f, "rb").read()).hexdigest(), "norm": round(A.norm(), 4)}
        rep["cand"] = {"val": offline(st, va), "mirror": mirror_test(st)}
        print("cand", json.dumps({**rep["cand"], "val": {k: v for k, v in rep["cand"]["val"].items() if k != "probs"}}), flush=True)
        tv = sum(0.5 * sum(abs(a - b) for a, b in zip(p, q)) for p, q in zip(rep["a0"]["val"]["probs"], rep["cand"]["val"]["probs"])) / max(1, len(va))
        rep["gates"] = {"G1_weightsMoved": rep["adapter"]["norm"] > 0 and tv > 0.01, "G1_meanTV_vs_a0": round(tv, 4),
                        "G3_ce": rep["cand"]["val"]["ce"] <= 0.9 * rep["a0"]["val"]["ce"]}
        tot = sum(rep["cand"]["val"]["servedArgmax"].values())
        rep["controlFreq"] = [round(rep["cand"]["val"]["servedArgmax"].get(k, 0) / tot, 4) for k in L.KEYS]
        shutil.copyfile(f, os.path.join(PATCHES, "survival-sp3-a1.pt"))
        json.dump(rep, open(os.path.join(L.OUT, "train-report.json"), "w"), indent=1)
        print("gates", json.dumps(rep["gates"]), "controlFreq", rep["controlFreq"], flush=True)
    finally:
        L.drop_lock()
