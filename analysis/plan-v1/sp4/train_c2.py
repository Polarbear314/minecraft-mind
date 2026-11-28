"""SP4 Stage 2: C2 = critic CONTINUED from C1 (frozen sha 3150ffff...) on NEW obstacle experience + declared replay of
C1's OLD training experience (SP2 collect-1, all episodes). Same architecture/HP/early-stopping as sp2/train.py.
Held-out SP3, Stage-1 and Stage-2 evaluation states are never read here.
  python train_c2.py <new_collect.jsonl> --out <dir>
"""
import argparse, hashlib, json, os, random, sys
import torch, torch.nn as nn
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sp2"))
import train as T  # sp2/train.py: HP, net, to_json, save, rows_from, tensors

M = "C:/Users/hrisch/Documents/minecraft-mind"
C1_PT = f"{M}/sandbox/sp4/frozen/C1-critic-trained.pt"
C1_JSON = f"{M}/sandbox/sp4/frozen/C1-critic-trained.json"
OLD = f"{M}/sandbox/sp4/frozen/C1-train-data-collect-1.jsonl"
C1_SHA = "3150ffffcafd8cf7b8f70106f1357576381c5ba53d2da5c7fbd55179d8503a28"


def split(eps, data, seed, frac=0.25):
    ids = sorted({e["id"] for e in eps}); rnd = random.Random(seed); rnd.shuffle(ids)
    val = set(ids[: max(1, int(len(ids) * frac))])
    return [d for d in data if d[0] not in val], [d for d in data if d[0] in val], sorted(val)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("new"); ap.add_argument("--out", required=True); ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()
    assert hashlib.sha256(open(C1_JSON, "rb").read()).hexdigest() == C1_SHA, "C1 identity changed"
    eps_new, d_new = T.rows_from([a.new]); eps_old, d_old = T.rows_from([OLD])
    trn, van, vids_new = split(eps_new, d_new, a.seed); tro, vao, vids_old = split(eps_old, d_old, a.seed)
    tr, va = trn + tro, van + vao  # replay: ALL old training rows (declared ratio = natural counts)
    Xt, yt = T.tensors(tr); Xv, yv = T.tensors(va); Xvn, yvn = T.tensors(van); Xvo, yvo = T.tensors(vao)
    m = T.net(a.seed); m.load_state_dict(torch.load(C1_PT, map_location="cpu"))  # PARENT = C1 (exact weights)
    start = {k: v.clone() for k, v in m.state_dict().items()}
    lossf = nn.MSELoss()
    with torch.no_grad():
        v0 = {"all": lossf(m(Xv), yv).item(), "new": lossf(m(Xvn), yvn).item(), "old": lossf(m(Xvo), yvo).item()}
    opt = torch.optim.Adam(m.parameters(), lr=T.HP["lr"], weight_decay=T.HP["wd"])
    best, best_state, bad, curve = float("inf"), None, 0, []
    g = torch.Generator().manual_seed(a.seed)
    for ep in range(T.HP["epochs"]):
        m.train(); perm = torch.randperm(len(Xt), generator=g)
        for i in range(0, len(Xt), T.HP["batch"]):
            b = perm[i:i + T.HP["batch"]]; opt.zero_grad(); l = lossf(m(Xt[b]), yt[b]); l.backward(); opt.step()
        m.eval()
        with torch.no_grad():
            vl = lossf(m(Xv), yv).item()
        curve.append((ep, round(vl, 5)))
        if vl < best - 1e-6:
            best, best_state, bad = vl, {k: v.clone() for k, v in m.state_dict().items()}, 0
        else:
            bad += 1
            if bad >= T.HP["patience"]:
                break
    m.load_state_dict(best_state)
    sha = T.save(m, a.out, "C2")
    with torch.no_grad():
        v1 = {"all": lossf(m(Xv), yv).item(), "new": lossf(m(Xvn), yvn).item(), "old": lossf(m(Xvo), yvo).item()}
        # blocked-flag sensitivity on NEW validation states: predicted cost of moving into a flagged vs unflagged direction
        flag = {"flagged": [], "free": []}
        for d in van:
            o, act = d[1], d[2]
            if act == 0:
                continue
            x = torch.tensor([o + [1.0 if k == act else 0.0 for k in range(5)]], dtype=torch.float32)
            flag["flagged" if o[4 + act - 1] else "free"].append((float(m(x)) * T.HP["cost_scale"], d[3]))
    summ = {k: {"n": len(v), "pred": round(sum(p for p, _ in v) / max(1, len(v)), 3), "obs": round(sum(c for _, c in v) / max(1, len(v)), 3)} for k, v in flag.items()}
    moved = sum((m.state_dict()[k] - start[k]).abs().sum().item() for k in start)
    rep = {"parent": {"file": C1_JSON, "sha": C1_SHA}, "hp": T.HP, "seed": a.seed, "new": a.new, "newSha": hashlib.sha256(open(a.new, "rb").read()).hexdigest(),
           "old": OLD, "oldSha": hashlib.sha256(open(OLD, "rb").read()).hexdigest(), "rows": {"trainNew": len(trn), "trainOld": len(tro), "valNew": len(van), "valOld": len(vao)},
           "valEpisodesNew": vids_new, "mseStart": v0, "mseBest": v1, "epochs": len(curve), "C2sha": sha, "absWeightChangeFromC1": round(moved, 3), "blockedOnNewVal": summ}
    json.dump(rep, open(os.path.join(a.out, "c2-report.json"), "w"), indent=1)
    print(json.dumps({k: rep[k] for k in ["rows", "mseStart", "mseBest", "epochs", "C2sha", "absWeightChangeFromC1", "blockedOnNewVal"]}))


if __name__ == "__main__":
    main()
