"""SP2 Stage D: outcome-RELATIVE rows for ONE Qwen Survival adapter (replaces SP1's positive-only filter).

From Qwen a0's OWN collection episodes (its sampled choices plus logged uniform exploration), every step has a real
H-step cost c (damage over the next 4 decisions). A state-value baseline V(s) -- a small MLP fitted on the training
episodes' real costs under that same behaviour -- gives the advantage A = V(s) - c. A step becomes a row labelled with
the act actually taken only if A >= ADV_MIN (it did clearly better than what usually followed in that state);
a step that did worse, or as usual, gives no row. This is an advantage-filtered variant of AWR (Peng et al. 2019,
"Advantage-Weighted Regression"): AWR weights the log-likelihood by exp(A/beta); here the weight is binary (A >= 1
damage point) because adapter_learn.py trains on labels, and the advantage uses H-step Monte Carlo costs rather than
TD(lambda). No teacher, no hand-chosen direction, no class balancing.

  python label_qwen.py <qwen-collect.jsonl> <rows_dir> [--train-frac 0.75]
"""
import argparse, hashlib, json, os, random
import torch, torch.nn as nn

H, ADV_MIN, SEED = 4, 1.0, 0
KEYS = ["stay", "+x", "-x", "+z", "-z"]
ACTS = ["stay where I am", "walk east (+x) for half a second", "walk west (-x) for half a second", "walk south (+z) for half a second", "walk north (-z) for half a second"]
JOB = "I am the part of MindBot that keeps its body safe from harm."

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("out"); ap.add_argument("--train-frac", type=float, default=0.75)
a = ap.parse_args()
eps = [json.loads(l) for l in open(a.src) if l.strip()]
eps.sort(key=lambda e: e["id"])
ntr = int(len(eps) * a.train_frac)
steps = []
for i, e in enumerate(eps):
    st = e["steps"]
    for t, s in enumerate(st):
        steps.append({"ep": i, "split": "train" if i < ntr else "held", "obs": s["obs"], "a": s["a"], "c": sum(x["dmg"] for x in st[t:t + H]), "s": s, "e": e})
tr = [x for x in steps if x["split"] == "train"]
torch.manual_seed(SEED)
V = nn.Sequential(nn.Linear(8, 64), nn.ReLU(), nn.Linear(64, 64), nn.ReLU(), nn.Linear(64, 1))
X = torch.tensor([x["obs"] for x in tr], dtype=torch.float32); y = torch.tensor([[x["c"] / 10] for x in tr], dtype=torch.float32)
opt = torch.optim.Adam(V.parameters(), lr=1e-3, weight_decay=1e-4)
for ep in range(300):
    perm = torch.randperm(len(X))
    for i in range(0, len(X), 256):
        b = perm[i:i + 256]; opt.zero_grad(); l = nn.functional.mse_loss(V(X[b]), y[b]); l.backward(); opt.step()
with torch.no_grad():
    allX = torch.tensor([x["obs"] for x in steps], dtype=torch.float32)
    v = (V(allX) * 10).squeeze(1).tolist()
os.makedirs(a.out, exist_ok=True)
rows, stats = [], {"steps": len(steps), "trainSteps": len(tr), "kept": 0, "keptByAct": {k: 0 for k in KEYS}, "takenByAct": {k: 0 for k in KEYS}, "meanCostByAct": {}}
by = {k: [] for k in KEYS}
for x, vv in zip(steps, v):
    k = KEYS[x["a"]]; stats["takenByAct"][k] += 1; by[k].append(x["c"])
    adv = vv - x["c"]
    if adv >= ADV_MIN:
        s, e = x["s"], x["e"]
        ts = e["start_ts"]
        rows.append({"id": f"sp2d-{e['id']}-{s['t']}", "ts": ts, "day": ts[:10], "mcDay": x["ep"] + 1, "job": JOB, "situation": s.get("situation", ""), "memories": [],
                     "keys": KEYS, "acts": ACTS, "label": k, "why": f"own act did better than this state's usual outcome: cost {x['c']:.1f} vs baseline {vv:.1f} (A={adv:.1f})",
                     "source": "qwen-a0 explored" if s.get("explored") else "qwen-a0 sampled", "explored": bool(s.get("explored")), "behaviourProb": s.get("prob"), "split": x["split"]})
        stats["kept"] += 1; stats["keptByAct"][k] += 1
stats["meanCostByAct"] = {k: (round(sum(c) / len(c), 2) if c else None) for k, c in by.items()}
f = os.path.join(a.out, "survival-rows-sp2d-all.jsonl")
with open(f, "w") as fh:
    for r in rows: fh.write(json.dumps(r) + "\n")
stats.update({"episodes": len(eps), "trainEpisodes": ntr, "heldFromMcDay": ntr + 1, "advMin": ADV_MIN, "H": H, "rowsFile": f,
              "rowsSha": hashlib.sha256(open(f, "rb").read()).hexdigest(), "srcSha": hashlib.sha256(open(a.src, "rb").read()).hexdigest()})
json.dump(stats, open(os.path.join(a.out, "label-report.json"), "w"), indent=1)
print(json.dumps(stats))
