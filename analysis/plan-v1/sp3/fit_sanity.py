"""SP3 diagnostic A3: ONE bounded sanity fit. Can the SP2D loss (letter read-out, menu shuffled per step, -log P(right
letter), LoRA r16 on 8 blocks, lr 2e-4, batch 8) make DISTINCT states favour DISTINCT acts?

Data: tiny set of existing SP2D own-experience DEVELOPMENT rows (training episodes q000-q089, kept rows, real outcome
advantage >= 1). Per zombie bearing, the target act is the act with the LOWEST MEASURED mean 4-step cost in that
bearing over all collection-training steps (data-driven, not chosen by hand); up to 6 kept rows per bearing whose own
taken act equals it. This replays its OWN training examples: a diagnostic of representability, NOT held-out learning
or gameplay. No hyperparameter sweep; one run; adapter discarded (saved only for the record, never served).
  python fit_sanity.py
"""
import json, os, random, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sp3lib as L

STEPS, BATCH, LR, PER = 150, 8, 2e-4, 6
ROTS = [[(i + r) % 5 for i in range(5)] for r in range(5)]
random.seed(0)
eps = L.episodes()
tr = [e for e in eps if int(e["id"][1:]) < 90]
cost = {}
for e in tr:
    for t, s in enumerate(e["steps"]):
        if s["raw"].get("zombie"):
            cost.setdefault((L.bearing(s["raw"]), L.KEYS[s["a"]]), []).append(sum(x["dmg"] for x in e["steps"][t:t + L.H]))
target = {b: min(L.KEYS, key=lambda k: sum(cost[(b, k)]) / len(cost[(b, k)])) for b in ["+x", "-x", "+z", "-z"]}
kept = {r["id"]: r for r in (json.loads(l) for l in open(os.path.join(L.D, "rows", "survival-rows-sp2d-all.jsonl")))}
data = []
for b in target:
    pool = [(e, s) for e in tr for s in e["steps"] if s["raw"].get("zombie") and L.bearing(s["raw"]) == b
            and L.KEYS[s["a"]] == target[b] and f"sp2d-{e['id']}-{s['t']}" in kept]
    pick = [pool[int(i * len(pool) / PER)] for i in range(min(PER, len(pool)))]
    data += [{"id": f"{e['id']}-{s['t']}", "bearing": b, "label": target[b], "situation": s["situation"]} for e, s in pick]


def evaluate(st):
    import torch
    out = {"served": 0, "content": 0, "n": len(data), "byBearing": {}}
    for d in data:
        served = L.letter_logprobs(st, d["situation"], list(range(5))).exp().tolist()
        content = [sum(L.letter_logprobs(st, d["situation"], o).exp()[i].item() for o in ROTS) / 5 for i in range(5)]
        s_ok = L.KEYS[max(range(5), key=lambda i: served[i])] == d["label"]
        c_ok = L.KEYS[max(range(5), key=lambda i: content[i])] == d["label"]
        out["served"] += s_ok; out["content"] += c_ok
        bb = out["byBearing"].setdefault(d["bearing"], {"label": d["label"], "served": 0, "content": 0, "n": 0, "pLabelContent": 0})
        bb["served"] += s_ok; bb["content"] += c_ok; bb["n"] += 1; bb["pLabelContent"] += content[L.KEYS.index(d["label"])] / PER
    return out


if __name__ == "__main__":
    import torch
    L.take_lock()
    try:
        t0 = time.time()
        st = L.load_model()
        import adapter as ad
        A = ad.Adapter(st.model, r=16, alpha=32, blocks=8, name="survival", seed=0).attach()
        rep = {"targetByBearing": target, "measuredCost": {f"{b}|{k}": round(sum(v) / len(v), 2) for (b, k), v in cost.items()},
               "rows": data, "config": {"steps": STEPS, "batch": BATCH, "lr": LR, "r": 16, "alpha": 32, "blocks": 8}}
        rep["before"] = evaluate(st); print("before", json.dumps(rep["before"]), flush=True)
        opt = torch.optim.AdamW(A.parameters(), lr=LR, weight_decay=0.0)
        st.model.train(); curve = []
        for step in range(1, STEPS + 1):
            opt.zero_grad(); tot = 0
            for d in random.sample(data, min(BATCH, len(data))):
                order = list(range(5)); random.shuffle(order)
                lp = L.letter_logprobs(st, d["situation"], order, grad=True)
                l = -lp[L.KEYS.index(d["label"])]
                (l / BATCH).backward(); tot += l.item()
            gn = float(torch.nn.utils.clip_grad_norm_(A.parameters(), 1.0)); opt.step()
            if step % 25 == 0:
                curve.append({"step": step, "loss": round(tot / BATCH, 4), "gradNorm": round(gn, 4), "norm": round(A.norm(), 3)}); print(curve[-1], flush=True)
        st.model.eval()
        rep["curve"] = curve
        rep["after"] = evaluate(st); print("after", json.dumps(rep["after"]), flush=True)
        A.save(os.path.join(L.OUT, "fit-sanity-adapter.pt"), {"note": "SP3 diagnostic sanity fit; never served"})
        rep["secs"] = round(time.time() - t0)
        json.dump(rep, open(os.path.join(L.OUT, "fit-sanity.json"), "w"), indent=1)
    finally:
        L.drop_lock()
