"""NOT ADOPTED (SP5 diagnosis 05:22Z): written for a critic-side correction that the diagnosis withdrew (C2 was found
roughly calibrated and good in direct play). Kept only because its teacher_check was dry-run and cited in DIAGNOSIS.md.
SP5: C3 = critic CONTINUED from C2 (exact weights, sha 891502b6...) on NEW SP5 own experience (S2 acting, 50 % logged
uniform exploration, TB/TC) + declared replay of ALL older TRAINING experience (SP4 Stage-2 collection, SP2 collect-1).
Same architecture / HP / early stopping as sp2/train.py (no sweep). Evaluation sets are never read.
Then the predeclared, attainable TEACHER CHECK (PROTOCOL-SP5.md), on SP5 validation episodes only:
  explored near-hostile moves (zombie <= 5 blocks, not stay); observed causal contrast
  D = mean 4-step damage(blocked AWAY move) - mean(free AWAY move), episode-bootstrap 95 % CI (2,000 draws, seed 0);
  P3 / P2 = the same contrast of C3 / C2 predicted cost of the taken move.
  PASS = support (>= 10 moves in each cell) AND CI_lo <= P3 <= CI_hi AND |P3 - D| < |P2 - D|.   (A perfect critic passes.)
  python train_c3.py <sp5_collect.jsonl> --out <dir>
"""
import argparse, hashlib, json, math, os, random, sys
import torch, torch.nn as nn
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sp2"))
import train as T

M = "C:/Users/hrisch/Documents/minecraft-mind"
C2_PT, C2_JSON = f"{M}/sandbox/sp4/c2/C2.pt", f"{M}/sandbox/sp4/c2/C2.json"
C2_SHA = "891502b6c76e9750149caf8dc874057716611e07e4321838ef83670c2924729e"
OLD = [f"{M}/sandbox/sp4/collect2/collect-all.jsonl", f"{M}/sandbox/sp4/frozen/C1-train-data-collect-1.jsonl"]
V = {1: (1, 0), 2: (-1, 0), 3: (0, 1), 4: (0, -1)}
NEAR, MIN_CELL = 5.0, 10


def split(eps, data, seed, frac=0.25):
    ids = sorted({e["id"] for e in eps}); rnd = random.Random(seed); rnd.shuffle(ids)
    val = set(ids[: max(1, int(len(ids) * frac))])
    return [d for d in data if d[0] not in val], [d for d in data if d[0] in val], sorted(val)


def away(raw, a):
    dx = raw["zombie"][0] - raw["pos"][0]; dz = raw["zombie"][2] - raw["pos"][2]; n = math.hypot(dx, dz) or 1
    return (V[a][0] * dx + V[a][1] * dz) / n < -0.5


def pred(m, obs, a):
    x = torch.tensor([obs + [1.0 if k == a else 0.0 for k in range(5)]], dtype=torch.float32)
    with torch.no_grad():
        return float(m(x)) * T.HP["cost_scale"]


def teacher_check(eps_val, m3, m2):
    per = {}
    for e in eps_val:
        st = e["steps"]
        for t, s in enumerate(st):
            r = s["raw"]
            if not s.get("explored") or s["a"] == 0 or not r.get("zombie") or r["dist"] > NEAR or not away(r, s["a"]):
                continue
            per.setdefault(e["id"], []).append((bool(r["blocked"][s["a"] - 1]), sum(x["dmg"] for x in st[t:t + T.HP["H"]]), pred(m3, s["obs"], s["a"]), pred(m2, s["obs"], s["a"])))

    def con(rows, k):
        f = [x[k] for x in rows if x[0]]; u = [x[k] for x in rows if not x[0]]
        return (sum(f) / len(f) - sum(u) / len(u)) if f and u else None
    rows = [x for v in per.values() for x in v]; nf = sum(x[0] for x in rows); nu = len(rows) - nf
    D, P3, P2 = con(rows, 1), con(rows, 2), con(rows, 3)
    ids = sorted(per); rnd = random.Random(0); bs = []
    for _ in range(2000):
        v = con([x for _ in ids for x in per[ids[rnd.randrange(len(ids))]]], 1)
        if v is not None:
            bs.append(v)
    bs.sort(); lo, hi = (bs[int(.025 * len(bs))], bs[int(.975 * len(bs))]) if bs else (None, None)
    support = nf >= MIN_CELL and nu >= MIN_CELL
    ok = bool(support and lo is not None and lo <= P3 <= hi and abs(P3 - D) < abs(P2 - D))
    r = lambda x: None if x is None else round(x, 3)
    return {"blockedAwayMoves": nf, "freeAwayMoves": nu, "episodes": len(ids), "observedD": r(D), "ci95": [r(lo), r(hi)], "predC3": r(P3), "predC2": r(P2),
            "support": support, "PASS": ok}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("new"); ap.add_argument("--out", required=True); ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()
    assert hashlib.sha256(open(C2_JSON, "rb").read()).hexdigest() == C2_SHA, "C2 identity changed"
    eps_new, d_new = T.rows_from([a.new]); trn, van, vids_new = split(eps_new, d_new, a.seed)
    tr, va = list(trn), list(van); old_rep = {}
    for i, f in enumerate(OLD):
        eo, do = T.rows_from([f]); t_, v_, _ = split(eo, do, a.seed); tr += t_; va += v_; old_rep[f] = {"train": len(t_), "val": len(v_), "sha": hashlib.sha256(open(f, "rb").read()).hexdigest()}
    Xt, yt = T.tensors(tr); Xv, yv = T.tensors(va); Xvn, yvn = T.tensors(van)
    m = T.net(a.seed); m.load_state_dict(torch.load(C2_PT, map_location="cpu"))  # PARENT = C2 exact weights
    m2 = T.net(a.seed); m2.load_state_dict(torch.load(C2_PT, map_location="cpu")); m2.eval()
    lossf = nn.MSELoss()
    with torch.no_grad():
        v0 = {"all": lossf(m(Xv), yv).item(), "new": lossf(m(Xvn), yvn).item()}
    opt = torch.optim.Adam(m.parameters(), lr=T.HP["lr"], weight_decay=T.HP["wd"])
    best, best_state, bad, ep_n = float("inf"), None, 0, 0
    g = torch.Generator().manual_seed(a.seed)
    for ep in range(T.HP["epochs"]):
        m.train(); perm = torch.randperm(len(Xt), generator=g)
        for i in range(0, len(Xt), T.HP["batch"]):
            b = perm[i:i + T.HP["batch"]]; opt.zero_grad(); l = lossf(m(Xt[b]), yt[b]); l.backward(); opt.step()
        m.eval(); ep_n += 1
        with torch.no_grad():
            vl = lossf(m(Xv), yv).item()
        if vl < best - 1e-6:
            best, best_state, bad = vl, {k: v.clone() for k, v in m.state_dict().items()}, 0
        else:
            bad += 1
            if bad >= T.HP["patience"]:
                break
    m.load_state_dict(best_state); m.eval()
    sha = T.save(m, a.out, "C3")
    with torch.no_grad():
        v1 = {"all": lossf(m(Xv), yv).item(), "new": lossf(m(Xvn), yvn).item()}
    val_eps = [e for e in eps_new if e["id"] in set(vids_new)]
    tc = teacher_check(val_eps, m, m2)
    rep = {"parent": {"file": C2_JSON, "sha": C2_SHA}, "hp": T.HP, "seed": a.seed, "new": a.new, "newSha": hashlib.sha256(open(a.new, "rb").read()).hexdigest(),
           "old": old_rep, "rows": {"trainNew": len(trn), "valNew": len(van), "trainAll": len(tr), "valAll": len(va)}, "valEpisodesNew": vids_new,
           "mseStart": v0, "mseBest": v1, "epochs": ep_n, "C3sha": sha, "teacherCheck": tc}
    json.dump(rep, open(os.path.join(a.out, "c3-report.json"), "w"), indent=1)
    print(json.dumps({k: rep[k] for k in ["rows", "mseStart", "mseBest", "epochs", "C3sha", "teacherCheck"]}))


if __name__ == "__main__":
    main()
