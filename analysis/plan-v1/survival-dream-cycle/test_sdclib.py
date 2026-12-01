"""SDC CPU fixtures (synthetic data only; no held-out outcome read).  python test_sdclib.py
Covers: reward incl. death penalty; death terminal / truncation censored through awrlib with the SDC reward; lava-decision
and flagged-act masks; Python situation text == JS text (logged SP5 S1 steps + synthetic lava cases via node);
gate on synthetic data: strong lava cost -> GO, no cost -> no GO (G3/G4 fail), provenance violation -> G1 fail,
one-run-only refusal; dev split is by episode and disjoint from train.
"""
import json, os, random, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import sdclib as S  # noqa: E402
import gate_sdc as G  # noqa: E402
A = S.A
n = ok = 0


def t(name, fn):
    global n, ok
    n += 1
    try:
        fn(); ok += 1; print("ok  ", name)
    except Exception as e:  # noqa: BLE001
        print("FAIL", name, repr(e))


def step(**kw):
    raw = {"pos": [0, -60, 0], "zombie": [4, -60, 0], "dist": 4, "health": 20, "blocked": [0, 0, 0, 0], "fire": [0, 0, 0, 0], "lava": [0, 0, 0, 0], "burning": False, "inLava": False}
    raw.update(kw.pop("raw", {}))
    s = {"t": 0, "a": 1, "act": "+x", "dmg": 0.0, "died": False, "explored": False, "patch": "S1", "qprobs": [0.2] * 5, "obs": [0.5, 0, 0.5, 1, 0, 0, 0, 0], "raw": raw}
    s.update(kw); s["obs2"] = s["obs"] + list(raw["lava"]) + [1 if raw["burning"] else 0]; s["situation"] = S.situation_text(raw)
    s["prob"] = 0.7 * s["qprobs"][s["a"]] + 0.06
    return s


def t_reward():
    ep = {"steps": [step(dmg=2), step(dmg=3, died=True)]}
    assert S.sdc_rewards(ep) == [-2.0, -23.0]
    assert A.rewards is S.sdc_rewards
    R = A.mc_returns({"steps": [step(dmg=1), step(dmg=4, died=True), step(dmg=0)]})
    assert R[1] == -24.0 and abs(R[0] - (-1 + 0.8 * -24.0)) < 1e-9 and R[2] is None  # death terminal, last step censored


def t_masks():
    raw = {"lava": [1, 0, 0, 0]}
    assert S.lava_decision(raw) and not S.lava_decision({"lava": [1, 1, 1, 1]}) and not S.lava_decision({"lava": [0, 0, 0, 0]})
    assert S.flagged_act(raw, 1) and not S.flagged_act(raw, 0) and not S.flagged_act(raw, 2)
    w = {"web": [0, 0, 1, 0]}; assert S.lava_decision(w) and S.flagged_act(w, 3) and not S.flagged_act(w, 1)


def t_text():
    sp5 = os.path.join(S.M, "sandbox", "sp5", "eval"); fs = sorted(f for f in os.listdir(sp5) if f.endswith(".jsonl"))[:2]
    steps = [s for f in fs for l in open(os.path.join(sp5, f)) for s in json.loads(l)["steps"] if s.get("situation")]
    for s in steps:
        assert S.situation_text(s["raw"]) == s["situation"]
    cases = [{**steps[0]["raw"], "lava": [0, 1, 0, 1], "inLava": True, "burning": True}, {**steps[1]["raw"], "lava": [1, 0, 0, 0]}, {**steps[2]["raw"], "fire": [0, 0, 1, 0], "burning": True}, {**steps[3]["raw"], "web": [0, 1, 1, 0], "inWeb": True}]
    js = subprocess.run(["node", "-e", "const e=require('./sdcenv');const c=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(JSON.stringify(c.map(e.situationText)))"],
                        cwd=HERE, input=json.dumps(cases), capture_output=True, text=True, check=True).stdout
    assert json.loads(js.strip().splitlines()[-1]) == [S.situation_text(c) for c in cases]


def synth(lava_cost, seed, bad_prov=False):
    g = random.Random(seed); eps = []
    for i in range(160):
        steps = []
        for k in range(20):
            fl = [1 if g.random() < 0.3 else 0 for _ in range(4)]
            q = [g.random() + 0.1 for _ in range(5)]; z = sum(q); q = [x / z for x in q]
            ex = g.random() < 0.3; a = g.randrange(5) if ex else max(range(5), key=lambda j: q[j])
            s = step(a=a, act=A.KEYS[a], explored=ex, qprobs=q, raw={"lava": fl}); s["t"] = k
            s["dmg"] = (6.0 if (a > 0 and fl[a - 1] and g.random() < lava_cost) else 0.0) + (1.0 if g.random() < 0.2 else 0.0)
            if bad_prov and i == 5 and k == 3:
                s["patch"] = "S4"
            steps.append(s)
        eps.append({"id": f"l{i:03d}", "layout": "LA" if i % 2 == 0 else "LB", "steps": steps})
    return eps


def gate_on(eps):
    d = tempfile.mkdtemp(); f = os.path.join(d, "c.jsonl")
    open(f, "w").write("".join(json.dumps(e) + "\n" for e in eps))
    import io, contextlib
    with contextlib.redirect_stdout(io.StringIO()):
        return G.run(f, os.path.join(d, "gate")), f, os.path.join(d, "gate")


def t_gate_go():
    rep, _, _ = gate_on(synth(0.9, 1))
    assert rep["G3"]["pass"] and rep["G4"]["pass"] and rep["G1"]["pass"], json.dumps({k: rep[k] for k in ("G2", "G3", "G4")})[:400]


def t_gate_null():
    rep, _, _ = gate_on(synth(0.0, 2))
    assert not rep["GO"] and not rep["G3"]["pass"]


def t_gate_prov_and_once():
    rep, f, gd = gate_on(synth(0.9, 3, bad_prov=True))
    assert rep["G1"]["badSteps"] == 1 and not rep["G1"]["pass"] and not rep["GO"]
    try:
        G.run(f, gd); raise AssertionError("gate ran twice")
    except SystemExit as e:
        assert "already run once" in str(e)


def t_split():
    eps = synth(0.5, 4); dv = set(G.dev_ids(eps)); tr, dvv = A.split(eps, dv)
    assert len(dv) == 40 and len(tr) == 120 and not ({e["id"] for e in tr} & dv)


for name, fn in [("reward: -HP - 20 on death; death terminal; truncation censored", t_reward), ("lava masks", t_masks),
                 ("python situation text == JS (logged + synthetic lava)", t_text), ("gate: strong lava cost -> G3/G4 pass", t_gate_go),
                 ("gate: no lava cost -> not GO", t_gate_null), ("gate: provenance violation fails G1; runs once only", t_gate_prov_and_once),
                 ("dev split by episode, 40/120 disjoint", t_split)]:
    t(name, fn)
print(f"{ok}/{n} passed")
sys.exit(0 if ok == n else 1)
