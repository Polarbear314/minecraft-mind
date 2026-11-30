"""Native 3-D learning: the ONE candidate update (PROTOCOL.md section B; frozen before any comparative outcome).
Descendant N1 = the Qwen3-1.7B LoRA adapter CONTINUED from frozen S1 (sha 3706c477...; parent weights loaded trainable; same rank/
targets as SP3: the adapter file defines them, nothing changed). Update rule (frozen):
  NEW rows (own native experience, train encounters only): advantage-weighted regression on the EXECUTED act.
    cost c = health lost from the act's first execution to +6 s (a death counts the remaining health); A = mean_c(same encounter) - c;
    w = exp(min(A / BETA, ln 20)), normalised to mean 1 over all new rows; loss = w * -log p(executed act | native prompt, one random
    cyclic rotation of the 6-act menu). All valid rows are used: harmed and unharmed, sampled and explored (no outcome filter).
  OLD replay (retention): S1's own SP3 training rows (sandbox/sp4/frozen/S1-targets.json 'train', episodes q000-q089) under S1's
    ORIGINAL arena interface, loss = cross-entropy to their original soft targets, menu order shuffled (the SP3 loss, unchanged).
  Batches 50/50 new/old. AdamW lr 2e-4, batch 8, 300 steps, seed 0, grad clip 1.0, final step kept, 45-minute cap. One fit only.
  python train_n1.py <rows_train.jsonl> <rows_dev.jsonl> <out_dir>"""
import hashlib, json, math, os, random, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "sp3"))
import sp3lib as L

BETA, WMAX, STEPS, BATCH, LR, SEED, MAX_SECS = 1.0, 20.0, 300, 8, 2e-4, 0, 45 * 60
FROZEN = os.path.join(L.M, "sandbox", "sp4", "frozen")
S1 = os.path.join(FROZEN, "S1-survival-sp3-a1.pt"); S1_SHA = "3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c"
WLOCK = os.path.join(L.M, "logs", "layers", "write", "write.lock")
random.seed(SEED)


def weights(rows):
    by = {}
    for r in rows: by.setdefault(r["enc"], []).append(r["cost"])
    base = {k: sum(v) / len(v) for k, v in by.items()}
    w = [math.exp(min((base[r["enc"]] - r["cost"]) / BETA, math.log(WMAX))) for r in rows]
    m = sum(w) / len(w)
    return [x / m for x in w], base


def logprobs(st, job, situation, acts, order, grad=False):
    """Log-probs over the menu letters for `acts` shown in `order`; returned in canonical order (the served prompt builder)."""
    import torch
    case = {"job": job, "situation": situation, "memories": []}
    ids = st.tok(st.prompt(case, [acts[i] for i in order]), return_tensors="pt").to("cuda")
    ctx = torch.enable_grad() if grad else torch.no_grad()
    with ctx:
        logits = st.model(**ids).logits[0, -1].float()
        lp = torch.log_softmax(logits[torch.tensor(st.letter_ids[: len(acts)], device=logits.device)], -1)
    out = [None] * len(order)
    for j, i in enumerate(order): out[i] = lp[j]
    return torch.stack(out)


def rot(st, job, situation, acts):
    n = len(acts); ps = []
    for r in range(n):
        order = [(i + r) % n for i in range(n)]
        ps.append(logprobs(st, job, situation, acts, order).exp().tolist())
    return [sum(p[i] for p in ps) / n for i in range(n)]


def offline(st, rows):
    if not rows: return {"n": 0}
    out = {"n": len(rows), "probs": [], "argmax": {}}
    for r in rows:
        p = rot(st, L.JOB, r["situation"], r["acts"]); out["probs"].append([round(x, 4) for x in p])
        k = r["keys"][max(range(len(p)), key=lambda i: p[i])]; out["argmax"][k] = out["argmax"].get(k, 0) + 1
    return out


if __name__ == "__main__":
    import torch
    train_f, dev_f, out_dir = sys.argv[1:4]
    assert hashlib.sha256(open(S1, "rb").read()).hexdigest() == S1_SHA, "S1 identity changed"
    lock = json.load(open(WLOCK)); assert lock.get("by") == "native-3d", f"write.lock not held by native-3d: {lock}"
    new = [json.loads(l) for l in open(train_f) if l.strip()]; dev = [json.loads(l) for l in open(dev_f) if l.strip()]
    assert all(r["job"].startswith("train") for r in new) and all(r["job"].startswith("dev") for r in dev), "split mixing"
    old = json.load(open(os.path.join(FROZEN, "S1-targets.json")))["train"]
    assert old and all(int(r["id"][1:4]) < 90 and len(r["target"]) == 5 for r in old), "old replay rows invalid"
    w, base = weights(new)
    rep = {"parent": {"file": S1, "sha": S1_SHA}, "rule": "AWR on executed acts, encounter baseline, horizon 6 s", "beta": BETA, "wmax": WMAX,
           "config": {"steps": STEPS, "batch": BATCH, "lr": LR, "seed": SEED, "replayShareOld": 0.5},
           "rows": {"new": len(new), "newEncounters": len(base), "dev": len(dev), "oldReplay": len(old)},
           "trainSha": hashlib.sha256(open(train_f, "rb").read()).hexdigest(), "scriptSha": hashlib.sha256(open(__file__, "rb").read()).hexdigest(),
           "weightStats": {"min": round(min(w), 4), "max": round(max(w), 4), "share_gt1": round(sum(x > 1 for x in w) / len(w), 3)}}
    print("data", json.dumps(rep), flush=True)
    os.makedirs(out_dir, exist_ok=True)
    t0 = time.time(); st = L.load_model()
    import adapter as ad
    A = ad.load(st.model, S1, name="survival", trainable=True)
    rep["startNorm"] = round(A.norm(), 4)
    rep["S1_dev"] = offline(st, dev)
    opt = torch.optim.AdamW(A.parameters(), lr=LR, weight_decay=0.0); st.model.train(); curve = []; stopped = None
    idx_new = list(range(len(new)))
    for step in range(1, STEPS + 1):
        if time.time() - t0 > MAX_SECS: stopped = f"45-minute cap at step {step - 1}"; break
        opt.zero_grad(); tn = to = 0.0
        for i in range(BATCH):
            if i % 2 == 0:
                k = random.choice(idx_new); r = new[k]; n = len(r["acts"]); s = random.randrange(n); order = [(j + s) % n for j in range(n)]
                lp = logprobs(st, L.JOB, r["situation"], r["acts"], order, grad=True)
                l = -w[k] * lp[r["keys"].index(r["picked"])]; tn += l.item()
            else:
                r = random.choice(old); order = list(range(5)); random.shuffle(order)
                lp = logprobs(st, L.JOB, r["situation"], L.ACTS, order, grad=True)
                l = -(torch.tensor(r["target"], device=lp.device) * lp).sum(); to += l.item()
            (l / BATCH).backward()
        gn = float(torch.nn.utils.clip_grad_norm_(A.parameters(), 1.0)); opt.step()
        if step % 25 == 0:
            curve.append({"step": step, "lossNew": round(tn / (BATCH / 2), 4), "lossOld": round(to / (BATCH / 2), 4), "gradNorm": round(gn, 3), "norm": round(A.norm(), 3), "secs": round(time.time() - t0)}); print(curve[-1], flush=True)
    st.model.eval(); rep["curve"] = curve; rep["stopped"] = stopped; rep["trainSecs"] = round(time.time() - t0)
    f = os.path.join(out_dir, "survival-n1.pt"); A.save(f, {"note": "native 3-D N1 descendant of S1 (sandbox only, never promoted)", "parentSha": S1_SHA})
    rep["adapter"] = {"file": f, "sha": hashlib.sha256(open(f, "rb").read()).hexdigest(), "norm": round(A.norm(), 4)}
    rep["N1_dev"] = offline(st, dev)
    tv = sum(0.5 * sum(abs(a - b) for a, b in zip(p, q)) for p, q in zip(rep["S1_dev"]["probs"], rep["N1_dev"]["probs"])) / max(1, len(dev))
    rep["gates"] = {"G1_moved": rep["adapter"]["sha"] != S1_SHA and tv > 0.01, "meanTV_dev": round(tv, 4), "finite": all(math.isfinite(c["lossNew"]) for c in curve)}
    json.dump(rep, open(os.path.join(out_dir, "train-report.json"), "w"), indent=1)
    print("gates", json.dumps(rep["gates"]), flush=True)
