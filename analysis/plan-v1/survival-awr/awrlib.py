"""Survival AWR (SA) shared library: returns, state-value baseline, advantages and AWR weights on S1's OWN logged
experience. CPU only (pure python + numpy); no GPU, no model.

Faithful to Peng et al. 2019 (arXiv:1910.00177v3) Alg. 1 where the data allow:
  * V(s) = argmin E_D ||R(s,a) - V(s)||^2           (state-only value, fit on the TRAIN split only)
  * R    = TD(lambda) return bootstrapped from the previous V (lambda 0.95 as in the paper; iterated a fixed 3 rounds)
  * A    = R - V(s);  w = min(exp(A / beta), W_MAX)  (W_MAX = 20 as in the paper)
  * policy step = argmax E_D [ w * log pi(a_executed | s) ]  (done in train_sa.py on the GPU)
Declared deviations (AWR-INSPIRED, not full-paper AWR): ONE policy iteration (no new on-policy samples between fits),
reward = -(server-confirmed health loss), beta set by a declared scale rule, LoRA policy (Qwen 1.7B + S1 adapter).

Censoring: an episode ends by the arena time limit (20 decisions), which is TRUNCATION, not a terminal state.  The
last logged step's continuation is unknown: it is never a policy-regression row and its V only bootstraps t-1.
Death is terminal (no bootstrap after it).
"""
import json, math, os, random
import numpy as np

M = os.environ.get("MINDBOT_HOME", "C:/Users/hrisch/Documents/minecraft-mind")
GAMMA, LAM, W_MAX, V_ROUNDS = 0.8, 0.95, 20.0, 3
KEYS = ["stay", "+x", "-x", "+z", "-z"]


def eps_of(f):
    return sorted((json.loads(l) for l in open(f) if l.strip()), key=lambda e: e["id"])


def feat(step):
    """V input: the C3/SC observation superset (8 S1 inputs + 4 fire-path flags + burning) + time-to-truncation."""
    o = step.get("obs2")
    o = list(o) if o is not None else list(step["obs"]) + [0.0] * 5
    return o


def rewards(ep):
    return [-float(s["dmg"]) for s in ep["steps"]]


def lambda_returns(ep, V, gamma=GAMMA, lam=LAM):
    """TD(lambda) returns R_t for t = 0..T-2 (T = len(steps)); the last step is truncated (continuation unknown):
    R_{T-1} := V(s_{T-1}) is used ONLY as a bootstrap, never as a regression target.  A death step is terminal."""
    st = ep["steps"]; T = len(st); r = rewards(ep); v = [V(s) for s in st]
    R = [None] * T
    nxt = v[T - 1]  # bootstrap value at truncation
    for t in range(T - 2, -1, -1):
        if st[t].get("died"):
            R[t] = r[t]; nxt = R[t]; continue
        boot = (1 - lam) * v[t + 1] + lam * nxt
        R[t] = r[t] + gamma * boot
        nxt = R[t]
    return R  # R[T-1] is None (censored)


def mc_returns(ep, gamma=GAMMA):
    """Discounted Monte-Carlo damage return for round 0 (truncated: steps near the end see a shorter future)."""
    st = ep["steps"]; T = len(st); r = rewards(ep); R = [None] * T; acc = 0.0
    for t in range(T - 1, -1, -1):
        acc = r[t] + (0.0 if st[t].get("died") else gamma * acc)
        R[t] = acc
    R[T - 1] = None
    return R


class MLPV:
    """Tiny numpy MLP regressor (in 14 -> 64 -> 64 -> 1, tanh), Adam, fixed epochs, seeded.  Deterministic."""
    def __init__(self, nin, seed=0, h=64):
        g = np.random.default_rng(seed)
        self.p = [g.normal(0, 1 / math.sqrt(nin), (nin, h)), np.zeros(h), g.normal(0, 1 / math.sqrt(h), (h, h)), np.zeros(h),
                  g.normal(0, 1 / math.sqrt(h), (h, 1)), np.zeros(1)]
        self.mu = np.zeros(nin); self.sd = np.ones(nin); self.ym = 0.0; self.ys = 1.0

    def _fwd(self, X):
        W1, b1, W2, b2, W3, b3 = self.p
        h1 = np.tanh(X @ W1 + b1); h2 = np.tanh(h1 @ W2 + b2); return h1, h2, (h2 @ W3 + b3)[:, 0]

    def fit(self, X, y, epochs=300, lr=3e-3, batch=256, seed=0, wd=1e-4):
        X = np.asarray(X, float); y = np.asarray(y, float)
        self.mu = X.mean(0); self.sd = X.std(0) + 1e-6; self.ym = y.mean(); self.ys = y.std() + 1e-6
        Xn = (X - self.mu) / self.sd; yn = (y - self.ym) / self.ys
        m = [np.zeros_like(q) for q in self.p]; v = [np.zeros_like(q) for q in self.p]; t = 0
        g = np.random.default_rng(seed)
        for _ in range(epochs):
            idx = g.permutation(len(X))
            for i in range(0, len(X), batch):
                b = idx[i:i + batch]; xb = Xn[b]; yb = yn[b]
                W1, b1, W2, b2, W3, b3 = self.p
                h1, h2, out = self._fwd(xb); d = (out - yb)[:, None] * (2 / len(b))
                gW3 = h2.T @ d; gb3 = d.sum(0); dh2 = (d @ W3.T) * (1 - h2 ** 2)
                gW2 = h1.T @ dh2; gb2 = dh2.sum(0); dh1 = (dh2 @ W2.T) * (1 - h1 ** 2)
                gW1 = xb.T @ dh1; gb1 = dh1.sum(0)
                grads = [gW1, gb1, gW2, gb2, gW3, gb3]; t += 1
                for k in range(6):
                    gk = grads[k] + wd * self.p[k]
                    m[k] = 0.9 * m[k] + 0.1 * gk; v[k] = 0.999 * v[k] + 0.001 * gk ** 2
                    self.p[k] -= lr * (m[k] / (1 - 0.9 ** t)) / (np.sqrt(v[k] / (1 - 0.999 ** t)) + 1e-8)
        return self

    def predict(self, X):
        X = (np.asarray(X, float) - self.mu) / self.sd
        return self._fwd(X)[2] * self.ys + self.ym

    def to_json(self):
        return {"p": [q.tolist() for q in self.p], "mu": self.mu.tolist(), "sd": self.sd.tolist(), "ym": self.ym, "ys": self.ys}


def vfeat(ep, t):
    """Value input = observation superset + normalised steps-remaining (the truncation clock is part of the state)."""
    T = len(ep["steps"]); return feat(ep["steps"][t]) + [(T - 1 - t) / (T - 1)]


def fit_value(train_eps, seed=0):
    """Alg.1 line 5, iterated: round 0 fits MC returns, rounds 1..V_ROUNDS-1 refit TD(lambda) returns bootstrapped from
    the previous V.  Train episodes only.  Returns (model, per-round train MSE)."""
    hist = []; Vm = None
    for rnd in range(V_ROUNDS):
        X, y = [], []
        for ep in train_eps:
            if Vm is None:
                R = mc_returns(ep)
            else:
                cache = Vm.predict([vfeat(ep, t) for t in range(len(ep["steps"]))])
                idx = {id(s): t for t, s in enumerate(ep["steps"])}
                R = lambda_returns(ep, lambda s, c=cache, i=idx: float(c[i[id(s)]]))
            for t, Rt in enumerate(R):
                if Rt is not None:
                    X.append(vfeat(ep, t)); y.append(Rt)
        Vm = MLPV(len(X[0]), seed=seed).fit(X, y, seed=seed)
        hist.append({"round": rnd, "n": len(y), "mse": float(np.mean((Vm.predict(X) - np.asarray(y)) ** 2)), "yVar": float(np.var(y))})
    return Vm, hist


class AvgV:
    """Mean of several fitted V models (used for DEV / held-out states under cross-fitting)."""
    def __init__(self, ms):
        self.ms = ms

    def predict(self, X):
        return sum(m.predict(X) for m in self.ms) / len(self.ms)


# Amendment A1 (declared 2026-12-01 before re-running the gate; run-1 FAILED kept): smaller, regularised V, fewer
# epochs, and K-fold CROSS-FITTING over train episodes so that a train row's advantage never uses a V that saw it.
A1 = {"h": 32, "epochs": 60, "wd": 1e-3, "K": 5}


def fit_value_crossfit(train_eps, seed=0, cfg=A1):
    """Returns (per_episode_V: dict ep_id -> model that did NOT train on that episode, avg model for other states, hist).
    Each fold model is the same 3-round MC -> TD(lambda) procedure as fit_value, on the other K-1 folds."""
    ids = sorted(e["id"] for e in train_eps); folds = [ids[k::cfg["K"]] for k in range(cfg["K"])]
    per, models, hist = {}, [], []
    for k, fold in enumerate(folds):
        fit_on = [e for e in train_eps if e["id"] not in set(fold)]
        Vm = None
        for rnd in range(V_ROUNDS):
            X, y = [], []
            for ep in fit_on:
                if Vm is None:
                    R = mc_returns(ep)
                else:
                    c = Vm.predict([vfeat(ep, t) for t in range(len(ep["steps"]))]); ix = {id(s): t for t, s in enumerate(ep["steps"])}
                    R = lambda_returns(ep, lambda s, c=c, ix=ix: float(c[ix[id(s)]]))
                for t, Rt in enumerate(R):
                    if Rt is not None:
                        X.append(vfeat(ep, t)); y.append(Rt)
            Vm = MLPV(len(X[0]), seed=seed + k, h=cfg["h"]).fit(X, y, epochs=cfg["epochs"], seed=seed + k, wd=cfg["wd"])
        hist.append({"fold": k, "n": len(y), "trainMse": float(np.mean((Vm.predict(X) - np.asarray(y)) ** 2)), "yVar": float(np.var(y))})
        models.append(Vm)
        for i in fold:
            per[i] = Vm
    return per, AvgV(models), hist


def advantages_crossfit(eps, per, avg):
    out = []
    for ep in eps:
        out += advantages([ep], per.get(ep["id"], avg))
    return out


def advantages(eps, Vm):
    """Rows (one per executed, non-censored step) with return, V, advantage and provenance."""
    rows = []
    for ep in eps:
        vals = Vm.predict([vfeat(ep, t) for t in range(len(ep["steps"]))]); idx = {id(s): t for t, s in enumerate(ep["steps"])}
        R = lambda_returns(ep, lambda s: float(vals[idx[id(s)]]))
        for t, s in enumerate(ep["steps"]):
            if R[t] is None:
                continue
            rows.append({"ep": ep["id"], "t": t, "layout": ep.get("layout"), "a": s["a"], "act": s["act"], "explored": bool(s.get("explored")),
                         "prob": s.get("prob"), "qprobs": s.get("qprobs"), "patch": s.get("patch"), "R": R[t], "V": float(vals[t]),
                         "A": R[t] - float(vals[t]), "raw": s["raw"], "situation": s["situation"]})
    return rows


def weights(rows, beta):
    for r in rows:
        r["w"] = min(math.exp(r["A"] / beta), W_MAX); r["clipped"] = math.exp(min(50.0, r["A"] / beta)) > W_MAX
    return rows


def ess(ws):
    s = sum(ws); return (s * s) / max(1e-12, sum(w * w for w in ws))


def fire_decision(raw):
    """A state where at least one move is fire-flagged AND at least one move is not (a real choice)."""
    f = raw.get("fire") or [0, 0, 0, 0]
    return any(f) and not all(f)


def flagged_act(raw, a):
    f = raw.get("fire") or [0, 0, 0, 0]
    return a > 0 and bool(f[a - 1])


def split(eps, dev_ids):
    dev_ids = set(dev_ids)
    return [e for e in eps if e["id"] not in dev_ids], [e for e in eps if e["id"] in dev_ids]


def cluster_boot(pairs, draws=4000, seed=7):
    """pairs: list of (cluster, value) -> 95% bootstrap CI of the mean over clusters."""
    by = {}
    for c, v in pairs:
        by.setdefault(c, []).append(v)
    ids = sorted(by); g = random.Random(seed); out = []
    for _ in range(draws):
        smp = [g.choice(ids) for _ in ids]; vals = [v for c in smp for v in by[c]]
        out.append(sum(vals) / len(vals))
    out.sort(); return out[int(0.025 * draws)], out[int(0.975 * draws)]
