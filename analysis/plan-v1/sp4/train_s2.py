"""SP4 Stage 2: S2 = Qwen adapter CONTINUED from S1 (frozen sha 3706c477...; parent weights loaded trainable) toward C2's
state-conditioned soft targets over all 5 acts (the SP3 recipe, unchanged loss/read-out/config), on
  NEW: S1's own Stage-2 collection states (training episodes; obstacle layouts TB/TC), and
  OLD replay: S1's own SP3 training states (SP2D collection q000-q089), 50/50 per batch.
Held-out SP3 / Stage-1 / Stage-2 evaluation states never enter. Takes write.lock (by sp4).
  python train_s2.py <new_collect.jsonl> <c2_dir>
"""
import hashlib, json, os, random, shutil, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sp3"))
import sp3lib as L

BETA, STEPS, BATCH, LR, SEED, MAX_SECS, SUPPORT_MIN, SUPPORT_R = 1.0, 300, 8, 2e-4, 0, 45 * 60, 20, 0.10
S4 = os.path.join(L.M, "sandbox", "sp4")
S1 = os.path.join(S4, "frozen", "S1-survival-sp3-a1.pt"); S1_SHA = "3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c"
OLD_SRC = os.path.join(S4, "frozen", "S1-train-states-qcollect.jsonl"); OLD_C1DATA = os.path.join(S4, "frozen", "C1-train-data-collect-1.jsonl")
PATCHES = os.path.join(S4, "code", "logs", "layers", "patches")
random.seed(SEED)


def eps_of(f):
    return sorted((json.loads(l) for l in open(f) if l.strip()), key=lambda e: e["id"])


def build(new_f, c2_dir):
    W = json.load(open(os.path.join(c2_dir, "C2.json"))); rep = json.load(open(os.path.join(c2_dir, "c2-report.json")))
    val_new = set(rep["valEpisodesNew"])
    ref = [s["obs"] for f in (new_f, OLD_C1DATA) for e in eps_of(f) for s in e["steps"]]  # C2's training-data support pool
    def support(o):
        return sum(1 for r in ref if r[4:8] == o[4:8] and (r[0] - o[0]) ** 2 + (r[1] - o[1]) ** 2 <= SUPPORT_R ** 2)
    out = {"newTrain": [], "newVal": [], "oldTrain": [], "oldVal": []}; skipped = 0
    for src, f in (("new", new_f), ("old", OLD_SRC)):
        for e in eps_of(f):
            split = ("Val" if e["id"] in val_new else "Train") if src == "new" else ("Train" if int(e["id"][1:]) < 90 else "Val")
            for s in e["steps"]:
                if not s["raw"].get("zombie"):
                    continue
                sup = support(s["obs"])
                if sup < SUPPORT_MIN:
                    skipped += 1; continue
                c = L.critic_costs(W, s["obs"])
                out[src + split].append({"id": f"{e['id']}-{s['t']}", "layout": e["layout"], "situation": L.situation_text(s["raw"]), "obs": s["obs"],
                                         "costs": [round(x, 3) for x in c], "target": L.soft_target(c, BETA), "support": sup})
    return out, skipped, W, rep


def ce(p, t):
    import math
    return -sum(ti * math.log(max(pi, 1e-9)) for pi, ti in zip(p, t))


def offline(st, rows):
    o = {"n": len(rows), "ce": 0.0, "agree": 0, "argmax": {}, "probs": []}
    for r in rows:
        p = L.rot_probs(st, r["situation"]); o["ce"] += ce(p, r["target"]) / max(1, len(rows))
        a = L.KEYS[max(range(5), key=lambda i: p[i])]; o["argmax"][a] = o["argmax"].get(a, 0) + 1
        o["agree"] += a == L.KEYS[max(range(5), key=lambda i: r["target"][i])]; o["probs"].append([round(x, 4) for x in p])
    o["ce"] = round(o["ce"], 4); o["agree"] = round(o["agree"] / max(1, len(rows)), 3)
    return o


if __name__ == "__main__":
    import torch
    new_f, c2_dir = sys.argv[1], sys.argv[2]
    assert hashlib.sha256(open(S1, "rb").read()).hexdigest() == S1_SHA, "S1 identity changed"
    data, skipped, W, c2rep = build(new_f, c2_dir)
    rep = {"parent": {"file": S1, "sha": S1_SHA}, "teacher": {"C2sha": c2rep["C2sha"], "parentCritic": c2rep["parent"]}, "beta": BETA,
           "config": {"steps": STEPS, "batch": BATCH, "lr": LR, "seed": SEED, "replayShareOld": 0.5}, "states": {k: len(v) for k, v in data.items()}, "skippedLowSupport": skipped}
    print("data", json.dumps(rep), flush=True)
    os.makedirs(os.path.join(S4, "s2"), exist_ok=True)
    L.take_lock("sp4")
    try:
        t0 = time.time(); st = L.load_model()
        import adapter as ad
        A = ad.load(st.model, S1, name="survival", trainable=True)  # EXACT S1 weights as the starting point
        rep["startNorm"] = round(A.norm(), 4)
        rep["S1"] = {"newVal": offline(st, data["newVal"]), "oldVal": offline(st, data["oldVal"])}
        print("S1", json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "probs"} for k, v in rep["S1"].items()}), flush=True)
        opt = torch.optim.AdamW(A.parameters(), lr=LR, weight_decay=0.0); st.model.train(); curve = []; stopped = None
        for step in range(1, STEPS + 1):
            if time.time() - t0 > MAX_SECS:
                stopped = f"45-minute cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            for i in range(BATCH):
                r = random.choice(data["oldTrain"] if i % 2 else data["newTrain"])
                order = list(range(5)); random.shuffle(order)
                lp = L.letter_logprobs(st, r["situation"], order, grad=True)
                l = -(torch.tensor(r["target"], device=lp.device) * lp).sum(); (l / BATCH).backward(); tot += l.item()
            gn = float(torch.nn.utils.clip_grad_norm_(A.parameters(), 1.0)); opt.step()
            if step % 25 == 0:
                curve.append({"step": step, "loss": round(tot / BATCH, 4), "gradNorm": round(gn, 3), "norm": round(A.norm(), 3), "secs": round(time.time() - t0)}); print(curve[-1], flush=True)
        st.model.eval(); rep["curve"] = curve; rep["stopped"] = stopped; rep["trainSecs"] = round(time.time() - t0)
        f = os.path.join(S4, "s2", "survival-sp4-S2.pt"); A.save(f, {"note": "SP4 S2, continued from S1 (sandbox only, never promoted)", "parentSha": S1_SHA})
        rep["adapter"] = {"file": f, "sha": hashlib.sha256(open(f, "rb").read()).hexdigest(), "norm": round(A.norm(), 4)}
        rep["S2"] = {"newVal": offline(st, data["newVal"]), "oldVal": offline(st, data["oldVal"])}
        print("S2", json.dumps({k: {kk: vv for kk, vv in v.items() if kk != "probs"} for k, v in rep["S2"].items()}), flush=True)
        tv = sum(0.5 * sum(abs(a - b) for a, b in zip(p, q)) for p, q in zip(rep["S1"]["newVal"]["probs"], rep["S2"]["newVal"]["probs"])) / max(1, len(data["newVal"]))
        rep["gates"] = {"G1_movedFromS1": rep["adapter"]["sha"] != S1_SHA and tv > 0.01, "G1_meanTV_vs_S1_newVal": round(tv, 4),
                        "G3_ceNewVal": rep["S2"]["newVal"]["ce"] <= 0.9 * rep["S1"]["newVal"]["ce"]}
        shutil.copyfile(f, os.path.join(PATCHES, "survival-sp4-S2.pt"))
        for k in ("S1", "S2"):
            for kk in rep[k]:
                rep[k][kk].pop("probs", None)
        json.dump(rep, open(os.path.join(S4, "s2", "s2-report.json"), "w"), indent=1)
        print("gates", json.dumps(rep["gates"]), flush=True)
    finally:
        L.drop_lock("sp4")
