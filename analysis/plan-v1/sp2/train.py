"""SP2 small state-action cost learner (diagnostic baseline, NOT a live role).

Fits, for EVERY experienced (observation, action) pair -- harmed and unharmed alike -- the real damage the body
took over the next H decisions (0.5 s each) in Minecraft. The policy is argmin over actions of the predicted cost.
No action labels, no hand-coded direction rule: preferences come only from the fitted weights.

  python train.py init  <out_dir> [--seed 0]                    write the initial weights (JSON + .pt)
  python train.py train <episodes.jsonl...> --out <dir> [--seed 0] [--val-frac 0.25]
Hyperparameters are frozen in HP below (set before any data; no sweep). Early stopping uses the validation
episodes only (split by episode, never by step). Evaluation episodes are never read here.
"""
import argparse, hashlib, json, os, random, sys
import torch, torch.nn as nn

HP = {"H": 4, "hidden": 64, "lr": 1e-3, "wd": 1e-4, "epochs": 400, "batch": 256, "patience": 40, "cost_scale": 10.0}
OBS, NA = 8, 5


def net(seed):
    torch.manual_seed(seed)
    return nn.Sequential(nn.Linear(OBS + NA, HP["hidden"]), nn.ReLU(), nn.Linear(HP["hidden"], HP["hidden"]), nn.ReLU(), nn.Linear(HP["hidden"], 1))


def to_json(m):
    lin = [l for l in m if isinstance(l, nn.Linear)]
    return {"layers": [{"W": l.weight.detach().tolist(), "b": l.bias.detach().tolist()} for l in lin], "hp": HP}


def save(m, out, name):
    os.makedirs(out, exist_ok=True)
    j = json.dumps(to_json(m))
    open(os.path.join(out, f"{name}.json"), "w").write(j)
    torch.save(m.state_dict(), os.path.join(out, f"{name}.pt"))
    return hashlib.sha256(j.encode()).hexdigest()


def rows_from(files):
    eps = []
    for f in files:
        for line in open(f):
            if line.strip():
                eps.append(json.loads(line))
    data = []
    for e in eps:
        st = e["steps"]
        for t, s in enumerate(st):
            cost = sum(x["dmg"] for x in st[t:t + HP["H"]])
            # a death inside the window is already in the damage; truncated windows at the episode end stay truncated
            data.append((e["id"], s["obs"], s["a"], cost, s.get("prob", None), bool(s.get("explored", False))))
    return eps, data


def tensors(data):
    X = torch.tensor([o + [1.0 if k == a else 0.0 for k in range(NA)] for _, o, a, _, _, _ in data], dtype=torch.float32)
    y = torch.tensor([[c / HP["cost_scale"]] for _, _, _, c, _, _ in data], dtype=torch.float32)
    return X, y


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd")
    ap.add_argument("files", nargs="*")
    ap.add_argument("--out", required=False)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--val-frac", type=float, default=0.25)
    a = ap.parse_args()
    if a.cmd == "init":
        out = a.files[0]
        print(json.dumps({"init_sha": save(net(a.seed), out, "init"), "seed": a.seed, "hp": HP}))
        return
    eps, data = rows_from(a.files)
    ids = sorted({e["id"] for e in eps})
    rnd = random.Random(a.seed)
    rnd.shuffle(ids)
    nval = max(1, int(len(ids) * a.val_frac))
    val_ids = set(ids[:nval])
    tr = [d for d in data if d[0] not in val_ids]
    va = [d for d in data if d[0] in val_ids]
    Xt, yt = tensors(tr)
    Xv, yv = tensors(va)
    m = net(a.seed)
    init_sha = save(m, a.out, "init")
    init_state = {k: v.clone() for k, v in m.state_dict().items()}
    opt = torch.optim.Adam(m.parameters(), lr=HP["lr"], weight_decay=HP["wd"])
    lossf = nn.MSELoss()
    best, best_state, bad, curve = float("inf"), None, 0, []
    g = torch.Generator().manual_seed(a.seed)
    with torch.no_grad():
        v0 = lossf(m(Xv), yv).item()
    for ep in range(HP["epochs"]):
        m.train()
        perm = torch.randperm(len(Xt), generator=g)
        for i in range(0, len(Xt), HP["batch"]):
            b = perm[i:i + HP["batch"]]
            opt.zero_grad()
            l = lossf(m(Xt[b]), yt[b])
            l.backward()
            opt.step()
        m.eval()
        with torch.no_grad():
            vl = lossf(m(Xv), yv).item()
            tl = lossf(m(Xt), yt).item()
        curve.append((ep, round(tl, 5), round(vl, 5)))
        if vl < best - 1e-6:
            best, best_state, bad = vl, {k: v.clone() for k, v in m.state_dict().items()}, 0
        else:
            bad += 1
            if bad >= HP["patience"]:
                break
    m.load_state_dict(best_state)
    sha = save(m, a.out, "trained")
    moved = sum((m.state_dict()[k] - init_state[k]).abs().sum().item() for k in init_state)
    # validation diagnostics: does the fitted model rank the actually-cheaper actions lower? (mean predicted vs
    # mean observed cost per action on validation steps; and the greedy action distribution on validation states)
    with torch.no_grad():
        per_act = {}
        for k in range(NA):
            idx = [i for i, d in enumerate(va) if d[2] == k]
            if idx:
                per_act[k] = {"n": len(idx), "obs_cost": round(sum(va[i][3] for i in idx) / len(idx), 3), "pred_cost": round(float(m(Xv[idx]).mean()) * HP["cost_scale"], 3)}
        states = torch.tensor([d[1] for d in va], dtype=torch.float32)
        greedy = []
        for s in states:
            cand = torch.stack([torch.cat([s, torch.eye(NA)[k]]) for k in range(NA)])
            greedy.append(int(m(cand).argmin()))
        gdist = {k: greedy.count(k) for k in range(NA)}
    data_sha = hashlib.sha256("".join(open(f).read() for f in a.files).encode()).hexdigest()
    rep = {"hp": HP, "seed": a.seed, "files": a.files, "data_sha": data_sha, "episodes": len(ids), "val_episodes": sorted(val_ids),
           "rows_train": len(tr), "rows_val": len(va), "val_mse_init": round(v0, 5), "val_mse_best": round(best, 5), "epochs_run": len(curve),
           "init_sha": init_sha, "trained_sha": sha, "abs_weight_change": round(moved, 3), "val_per_action": per_act, "val_greedy_dist": gdist,
           "explored_share_train": round(sum(1 for d in tr if d[5]) / max(1, len(tr)), 3), "curve_tail": curve[-5:]}
    json.dump(rep, open(os.path.join(a.out, "train-report.json"), "w"), indent=1)
    print(json.dumps({k: rep[k] for k in ["episodes", "rows_train", "rows_val", "val_mse_init", "val_mse_best", "epochs_run", "abs_weight_change", "val_per_action", "val_greedy_dist"]}))


if __name__ == "__main__":
    main()
