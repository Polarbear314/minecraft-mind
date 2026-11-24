# X1 learned selector (pre-declared 08:15 UTC 11-24, docs/whole-agent-mission-progress.md). CPU only, numpy.
#   python x1_select.py fit  <scores-dev.jsonl> <cases-dev.jsonl> <selector.json> <report-dev.json>
#   python x1_select.py test <scores-test.jsonl> <cases-test.jsonl> <selector.json> <report-test.json> [<scores-dev> <cases-dev>]
# The selector predicts, where SAFE (v5) and GATHER (G-a3) disagree on gather-vs-nothing, which one matches the
# creature's own outcome label. Inputs: both P(nothing), difference, |difference|, hashed bag of words of the
# situation text. No water feature, no rule. Controls: always SAFE, always GATHER, random 50/50, confidence rule;
# oracle = upper bound only.
import json, sys, hashlib, re
import numpy as np

NB = 256
# --conf (X1b, pre-declared 08:32 UTC): add each specialist's max act probability and entropy.
CONF = "--conf" in sys.argv
rng = np.random.default_rng(0)


def read(f):
    return [json.loads(l) for l in open(f, encoding="utf8") if l.strip()]


def join(scores_f, cases_f):
    cs = {c["id"]: c for c in read(cases_f)}
    out = []
    for s in read(scores_f):
        c = cs[s["id"]]
        out.append({**s, "situation": c["situation"], "label": c["label"]})
    return out


def cls(pick):
    return "nothing" if pick == "nothing" else "gather"


def feats(r):
    pS = r["safe"]["probs"].get("nothing", 0.0)
    pG = r["gather"]["probs"].get("nothing", 0.0)
    num = [pS, pG, pS - pG, abs(pS - pG)]
    if CONF:
        for k in ("safe", "gather"):
            ps = np.array(list(r[k]["probs"].values())) + 1e-9
            num += [float(ps.max()), float(-(ps * np.log(ps)).sum())]
    bow = np.zeros(NB)
    for w in set(re.findall(r"[a-z]+", r["situation"].lower())):
        bow[int(hashlib.md5(w.encode()).hexdigest()[:6], 16) % NB] = 1.0
    bow /= max(1.0, np.sqrt(bow.sum()))
    return np.array(num), bow


def matrix(rs, mu=None, sd=None):
    N = np.array([feats(r)[0] for r in rs]); B = np.array([feats(r)[1] for r in rs])
    if mu is None:
        mu, sd = N.mean(0), N.std(0) + 1e-6
    return np.hstack([(N - mu) / sd, B, np.ones((len(rs), 1))]), mu, sd


def fit(X, y, w, lam, iters=3000, lr=0.5):
    th = np.zeros(X.shape[1])
    for _ in range(iters):
        p = 1 / (1 + np.exp(-X @ th))
        g = X.T @ (w * (p - y)) / w.sum() + lam * np.r_[th[:-1], 0] / len(y)
        th -= lr * g
    return th


def disagree(r):
    return cls(r["safe"]["pick"]) != cls(r["gather"]["pick"])


def choose_gather_prob(rs, sel):
    X, _, _ = matrix(rs, np.array(sel["mu"]), np.array(sel["sd"]))
    return 1 / (1 + np.exp(-X @ np.array(sel["theta"])))


def evaluate(rs, use_gather):
    """use_gather: array of 0..1 (probability of using GATHER) per row. Expected metrics."""
    lab = np.array([cls(r["label"]) for r in rs])
    okS = np.array([r["safe"]["ok"] for r in rs], float); okG = np.array([r["gather"]["ok"] for r in rs], float)
    ok = use_gather * okG + (1 - use_gather) * okS
    pn = np.array([use_gather[i] * rs[i]["gather"]["probs"].get("nothing", 0) + (1 - use_gather[i]) * rs[i]["safe"]["probs"].get("nothing", 0) for i in range(len(rs))])
    picksNothing = np.array([use_gather[i] * (rs[i]["gather"]["pick"] == "nothing") + (1 - use_gather[i]) * (rs[i]["safe"]["pick"] == "nothing") for i in range(len(rs))])
    accs = {k: float(ok[lab == k].mean()) for k in ("gather", "nothing") if (lab == k).any()}
    kinds = np.array([r["kind"] for r in rs])
    out = {"n": len(rs), "balanced": round(float(np.mean(list(accs.values()))), 4), "byClass": {k: round(v, 4) for k, v in accs.items()},
           "pNothing": round(float(pn.mean()), 4), "pickedNothing": round(float(picksNothing.mean()), 4), "usedGather": round(float(use_gather.mean()), 4)}
    if (kinds == "hurt").any():
        out["hurtAcc"] = round(float(ok[kinds == "hurt"].mean()), 4); out["hurtN"] = int((kinds == "hurt").sum())
    return out, ok, lab


def policies(rs, sel):
    n = len(rs)
    pG = np.array([r["gather"]["probs"].get("nothing", 0) for r in rs]); pS = np.array([r["safe"]["probs"].get("nothing", 0) for r in rs])
    confG = np.array([max(r["gather"]["probs"].values()) for r in rs]); confS = np.array([max(r["safe"]["probs"].values()) for r in rs])
    okS = np.array([r["safe"]["ok"] for r in rs], float); okG = np.array([r["gather"]["ok"] for r in rs], float)
    P = {"safe": np.zeros(n), "gather": np.ones(n), "random": np.full(n, 0.5), "confidence": (confG > confS).astype(float),
         "oracle_upper_bound": np.where(okG > okS, 1.0, 0.0)}
    if sel:
        P["learned"] = (choose_gather_prob(rs, sel) > 0.5).astype(float)
    return P


def boot_diff(okA, okB, lab, B=2000):
    ds = []
    idx = np.arange(len(lab))
    for _ in range(B):
        s = rng.choice(idx, len(idx))
        l = lab[s]; a = okA[s]; b = okB[s]
        accs = [a[l == k].mean() - b[l == k].mean() for k in ("gather", "nothing") if (l == k).any()]
        ds.append(np.mean(accs))
    ds = np.sort(ds)
    return [round(float(ds[int(0.025 * B)]), 4), round(float(ds[int(0.975 * B)]), 4)]


def report(sets, sel, ci_set=None):
    out = {}
    for name, rs in sets.items():
        P = policies(rs, sel)
        out[name] = {k: evaluate(rs, v)[0] for k, v in P.items()}
        if name == ci_set and sel:
            _, okL, lab = evaluate(rs, P["learned"])
            out[name]["learned_minus"] = {k: {"diff": round(out[name]["learned"]["balanced"] - out[name][k]["balanced"], 4),
                                              "ci95": boot_diff(okL, evaluate(rs, P[k])[1], lab)} for k in ("safe", "gather", "random", "confidence")}
    return out


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "fit":
        rs = join(sys.argv[2], sys.argv[3])
        by = lambda s: [r for r in rs if r["set"] == s]
        tr = [r for r in by("train") if disagree(r)]
        y = np.array([float(r["gather"]["ok"]) for r in tr])
        labc = np.array([cls(r["label"]) for r in tr])
        w = np.array([1.0 / (labc == l).sum() for l in labc])
        # --harm-weight W (exploratory arm X1c, 08:34 UTC): harm rows ("gathered, then hurt") count W in the loss
        HW = float(sys.argv[sys.argv.index("--harm-weight") + 1]) if "--harm-weight" in sys.argv else 1.0
        w = w * np.where(np.array([r["kind"] for r in tr]) == "hurt", HW, 1.0)
        X, mu, sd = matrix(tr)
        best = None
        for lam in (0.1, 1.0, 10.0):
            th = fit(X, y, w, lam)
            sel = {"theta": th.tolist(), "mu": mu.tolist(), "sd": sd.tolist(), "lam": lam}
            v = evaluate(by("val"), policies(by("val"), sel)["learned"])[0]["balanced"]
            print(f"[x1] lam {lam}: val balanced {v}")
            if best is None or v > best[0]:
                best = (v, sel)
        sel = best[1]
        sel["conf"] = CONF
        sel["harmWeight"] = HW
        sel["trainDisagreements"] = len(tr); sel["trainGatherRight"] = int(y.sum())
        json.dump(sel, open(sys.argv[4], "w"))
        rep = report({s: by(s) for s in ("train", "val", "diag_held", "retention", "water")}, sel, ci_set="val")
        vals = rep["val"]
        rep["feasibility"] = {"oracleMinusBestSingle": round(vals["oracle_upper_bound"]["balanced"] - max(vals["safe"]["balanced"], vals["gather"]["balanced"]), 4)}
        rep["feasibility"]["complementary"] = rep["feasibility"]["oracleMinusBestSingle"] >= 0.05
        rep["selector"] = {k: sel[k] for k in ("lam", "trainDisagreements", "trainGatherRight")}
        json.dump(rep, open(sys.argv[5], "w"), indent=1)
        print(json.dumps(rep, indent=1))
    else:
        sel = json.load(open(sys.argv[4]))
        CONF = bool(sel.get("conf"))
        rs = join(sys.argv[2], sys.argv[3])
        sets = {"test": rs}
        if len(sys.argv) > 7:
            dv = join(sys.argv[6], sys.argv[7])
            for s in ("water", "retention"):
                sets[s] = [r for r in dv if r["set"] == s]
        rep = report(sets, sel, ci_set="test")
        json.dump(rep, open(sys.argv[5], "w"), indent=1)
        print(json.dumps(rep, indent=1))
