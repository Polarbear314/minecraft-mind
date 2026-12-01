"""Synthetic fixtures for awrlib: horizon/censoring/discount, death terminal, V-target, advantage sign, exp clipping,
executed-action attribution, split disjointness.  python test_awrlib.py"""
import math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import awrlib as A  # noqa: E402


def ep(dmgs, died_at=None, fire=None):
    st = []
    for t, d in enumerate(dmgs):
        raw = {"pos": [0, 0, 0], "zombie": [3, 0, 0], "dist": 3, "health": 20, "blocked": [0, 0, 0, 0], "fire": fire or [0, 0, 0, 0], "burning": False}
        st.append({"t": t, "obs": [0.1 * t, 0, 0, 1, 0, 0, 0, 0], "raw": raw, "a": t % 5, "act": A.KEYS[t % 5], "dmg": d, "died": died_at == t,
                   "explored": t % 2 == 0, "prob": 0.2, "qprobs": [0.2] * 5, "patch": "S1", "situation": "x"})
    return {"id": "e", "steps": st}


def test_censor_and_discount():
    e = ep([1, 0, 2, 0])
    R = A.lambda_returns(e, lambda s: 0.0, gamma=0.5, lam=1.0)
    assert R[3] is None, "last step must be censored"
    assert abs(R[2] - (-2)) < 1e-9 and abs(R[1] - (0 + 0.5 * -2)) < 1e-9 and abs(R[0] - (-1 + 0.5 * R[1])) < 1e-9, R


def test_bootstrap_at_truncation():
    e = ep([0, 0, 0])
    R = A.lambda_returns(e, lambda s: -10.0 if s["t"] == 2 else 0.0, gamma=0.5, lam=1.0)
    assert abs(R[1] - (0.5 * -10)) < 1e-9, R  # truncated future is bootstrapped, not treated as a true zero


def test_death_terminal():
    e = ep([0, 5, 0, 0], died_at=1)
    R = A.lambda_returns(e, lambda s: -3.0, gamma=0.9, lam=0.95)
    assert R[1] == -5, R  # no bootstrap after death
    assert abs(R[0] - (0 + 0.9 * ((1 - 0.95) * -3 + 0.95 * -5))) < 1e-9


def test_mc_round0():
    e = ep([1, 1, 1]); R = A.mc_returns(e, gamma=0.5)
    assert R[2] is None and abs(R[1] - (-1 - 0.5)) < 1e-9 and abs(R[0] - (-1 - 0.5 - 0.25)) < 1e-9


def test_weights_and_sign():
    rows = [{"A": 1.0}, {"A": -1.0}, {"A": 10.0}]
    A.weights(rows, beta=1.0)
    assert abs(rows[0]["w"] - math.e) < 1e-9 and rows[1]["w"] < 1 and rows[2]["w"] == 20.0 and rows[2]["clipped"]


def test_attribution_and_flags():
    raw = {"fire": [1, 0, 0, 0]}
    assert A.flagged_act(raw, 1) and not A.flagged_act(raw, 2) and not A.flagged_act(raw, 0)
    assert A.fire_decision(raw) and not A.fire_decision({"fire": [1, 1, 1, 1]}) and not A.fire_decision({"fire": [0, 0, 0, 0]})


def test_value_fit_learns():
    eps = []
    for i in range(30):
        e = ep([1 if i % 2 else 0] * 6); e["id"] = f"e{i}"
        for s in e["steps"]:
            s["obs"][4] = i % 2  # state feature that predicts damage
        eps.append(e)
    Vm, hist = A.fit_value(eps)
    rows = A.advantages(eps, Vm)
    hi = [r["V"] for r in rows if r["ep"] in {f"e{i}" for i in range(1, 30, 2)}]; lo = [r["V"] for r in rows if r["ep"] in {f"e{i}" for i in range(0, 30, 2)}]
    assert sum(hi) / len(hi) < sum(lo) / len(lo) - 1, (sum(hi) / len(hi), sum(lo) / len(lo))
    assert all(r["a"] == r["t"] % 5 for r in rows), "rows must carry the EXECUTED act"
    assert all(r["t"] != 5 for r in rows), "censored last step must not be a regression row"


def test_crossfit_never_sees_own_episode():
    eps = []
    for i in range(10):
        e = ep([1 if i % 2 else 0] * 6); e["id"] = f"e{i}"; eps.append(e)
    per, avg, hist = A.fit_value_crossfit(eps, cfg={"h": 8, "epochs": 5, "wd": 1e-3, "K": 5})
    ids = sorted(e["id"] for e in eps); folds = [ids[k::5] for k in range(5)]
    for k, f in enumerate(folds):
        for i in f:
            assert per[i] is avg.ms[k], "episode must map to the fold model that held it out"
    assert all(h["n"] == 8 * 5 for h in hist)  # 8 training episodes x 5 non-censored rows


def test_split():
    eps = [{"id": f"f{i:03d}"} for i in range(10)]; tr, dv = A.split(eps, ["f001", "f005"])
    assert {e["id"] for e in dv} == {"f001", "f005"} and not ({e["id"] for e in tr} & {e["id"] for e in dv}) and len(tr) == 8


if __name__ == "__main__":
    n = 0
    for k, f in list(globals().items()):
        if k.startswith("test_"):
            f(); n += 1; print("ok", k)
    print(f"{n}/{n} PASS")
