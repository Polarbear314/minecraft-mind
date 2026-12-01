"""SC critic C3 = C1 CONTINUED (frozen sha 3150ffff...) with 5 NEW zero-initialised inputs (4 fire-path flags, burning),
on NEW fire-field experience (S1's own collection, FA/FB) + declared replay of ALL of C1's old training rows (SP2
collect-1; new inputs = 0).  Architecture/HP/early stopping = sp2/train.py and sp4/train_c2.py (no change, no sweep).
At initialisation C3(s,a) == C1(s,a) exactly (checked).  Episode-level 25 % validation split (seed 0); the NEW
validation episodes are the DEV set of PROTOCOL.md (signal gate, offline checks) and never enter S4 training.
Held-out evaluation states are never read here.
  python train_c3sc.py <collect-all.jsonl> --out <dir>
"""
import argparse, json, os, random, sys
import torch, torch.nn as nn
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, "..", "sp2"))
import sclib as S  # noqa: E402
import train as T  # noqa: E402  (sp2/train.py: HP, to_json)

HP = T.HP; NA = 5; IN = S.OBS2 + NA


def net():
    torch.manual_seed(0)
    return nn.Sequential(nn.Linear(IN, HP["hidden"]), nn.ReLU(), nn.Linear(HP["hidden"], HP["hidden"]), nn.ReLU(), nn.Linear(HP["hidden"], 1))


def from_c1():
    c1 = torch.load(S.C1_PT, map_location="cpu"); m = net(); sd = m.state_dict()
    w0 = torch.zeros(HP["hidden"], IN); w0[:, :8] = c1["0.weight"][:, :8]; w0[:, S.OBS2:] = c1["0.weight"][:, 8:]  # new cols 8..12 = 0
    sd["0.weight"] = w0
    for k in ("0.bias", "2.weight", "2.bias", "4.weight", "4.bias"):
        sd[k] = c1[k].clone()
    m.load_state_dict(sd); return m


def rows(f):
    eps = S.eps_of(f); out = []
    for e in eps:
        st = e["steps"]
        for t, s in enumerate(st):
            out.append((e["id"], S.obs2_of(s), s["a"], sum(x["dmg"] for x in st[t:t + HP["H"]])))
    return eps, out


def X(data):
    return torch.tensor([o + [1.0 if k == a else 0.0 for k in range(NA)] for _, o, a, _ in data], dtype=torch.float32)


def y(data):
    return torch.tensor([[c / HP["cost_scale"]] for *_, c in data], dtype=torch.float32)


def split(eps, data, frac=0.25, seed=0):
    ids = sorted({e["id"] for e in eps}); rnd = random.Random(seed); rnd.shuffle(ids); val = set(ids[: max(1, int(len(ids) * frac))])
    return [d for d in data if d[0] not in val], [d for d in data if d[0] in val], sorted(val)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("new"); ap.add_argument("--out", required=True); a = ap.parse_args()
    assert S.sha(S.C1_JSON) == S.C1_SHA, "C1 identity changed"
    eps_new, dn = rows(a.new); eps_old, do = rows(S.C1_DATA)
    trn, van, vids = split(eps_new, dn); tro, vao, _ = split(eps_old, do)
    tr, va = trn + tro, van + vao
    m = from_c1()
    # identity check: at init C3 == C1 on old rows (fire inputs 0)
    c1 = T.net(0); c1.load_state_dict(torch.load(S.C1_PT, map_location="cpu"))
    with torch.no_grad():
        xo = X(vao[:500]); x1 = torch.cat([xo[:, :8], xo[:, S.OBS2:]], 1)
        init_gap = float((m(xo) - c1(x1)).abs().max())
    assert init_gap < 1e-5, f"C3 init != C1 ({init_gap})"
    lossf = nn.MSELoss(); Xt, yt, Xv, yv = X(tr), y(tr), X(va), y(va)
    with torch.no_grad():
        v0 = {"all": lossf(m(Xv), yv).item(), "new": lossf(m(X(van)), y(van)).item(), "old": lossf(m(X(vao)), y(vao)).item()}
    opt = torch.optim.Adam(m.parameters(), lr=HP["lr"], weight_decay=HP["wd"]); g = torch.Generator().manual_seed(0)
    best, best_state, bad, ep = float("inf"), None, 0, 0
    for ep in range(HP["epochs"]):
        m.train(); perm = torch.randperm(len(Xt), generator=g)
        for i in range(0, len(Xt), HP["batch"]):
            b = perm[i:i + HP["batch"]]; opt.zero_grad(); l = lossf(m(Xt[b]), yt[b]); l.backward(); opt.step()
        m.eval()
        with torch.no_grad():
            vl = lossf(m(Xv), yv).item()
        if vl < best - 1e-6:
            best, best_state, bad = vl, {k: v.clone() for k, v in m.state_dict().items()}, 0
        else:
            bad += 1
            if bad >= HP["patience"]:
                break
    m.load_state_dict(best_state)
    os.makedirs(a.out, exist_ok=True); j = json.dumps(T.to_json(m)); open(os.path.join(a.out, "C3.json"), "w").write(j); torch.save(m.state_dict(), os.path.join(a.out, "C3.pt"))
    import hashlib
    c3sha = hashlib.sha256(j.encode()).hexdigest()
    with torch.no_grad():
        v1 = {"all": lossf(m(Xv), yv).item(), "new": lossf(m(X(van)), y(van)).item(), "old": lossf(m(X(vao)), y(vao)).item()}
        # fire sensitivity on NEW validation moves: predicted vs observed cost, act into a fire-flagged vs a free direction
        fs_ = {"flagged": [], "free": []}
        for d in van:
            o, act = d[1], d[2]
            if act == 0:
                continue
            p = float(m(X([d]))) * HP["cost_scale"]
            fs_["flagged" if o[8 + act - 1] else "free"].append((p, d[3]))
    summ = {k: {"n": len(v), "pred": round(sum(p for p, _ in v) / max(1, len(v)), 3), "obs": round(sum(c for _, c in v) / max(1, len(v)), 3)} for k, v in fs_.items()}
    rep = {"parent": {"file": S.C1_JSON, "sha": S.C1_SHA}, "hp": HP, "initGapVsC1": init_gap, "new": a.new, "newSha": S.sha(a.new), "old": S.C1_DATA, "oldSha": S.sha(S.C1_DATA),
           "rows": {"trainNew": len(trn), "trainOld": len(tro), "valNew": len(van), "valOld": len(vao)}, "valEpisodesNew": vids,
           "mseStart": v0, "mseBest": v1, "epochs": ep + 1, "C3sha": c3sha, "fireOnNewVal": summ}
    json.dump(rep, open(os.path.join(a.out, "c3-report.json"), "w"), indent=1)
    print(json.dumps({k: rep[k] for k in ["rows", "mseStart", "mseBest", "epochs", "C3sha", "fireOnNewVal", "initGapVsC1"]}))


if __name__ == "__main__":
    main()
