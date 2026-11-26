"""v1.12: score a0 / a3 / c1 (and the a0->a3 scaled blends, if asked) on the frozen probes with the gates' scoring.

python probe_score.py --arms a0,a3,c1[,a3x0.5] --c1 <c1.pt> --out <json> [--held <rows dir> --held-from 489]
One GPU job; the caller holds logs/layers/write/write.lock. Reads only; writes the --out json.
Blend "a3xT" = a3's adapter with its update scaled by T (a0 is the empty adapter, so a0->a3 interpolation is
scaling a3's own low-rank update: B*A -> T*B*A, done by scaling B). Not a merge of two independent skills.
"""
import os, sys, json, glob, collections
M = "C:/Users/hrisch/Documents/minecraft-mind"
sys.path.insert(0, os.path.join(M, "agent", "src", "cortex"))
os.environ.setdefault("STEER_MODEL", "Qwen/Qwen3-1.7B")
import torch  # noqa: E402
import steer_trial as st  # noqa: E402
import adapter as ad  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
arg = lambda n, d=None: sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d
arms = arg("arms", "a0,a3,c1").split(",")
files = {"a0": os.path.join(M, "logs/layers/patches/survival-a0-empty.pt"), "a3": os.path.join(M, "logs/layers/patches/survival-a3.pt"),
         "c1": arg("c1"), "c2": arg("c2")}


def read(p):
    return [json.loads(l) for l in open(p, encoding="utf-8") if l.strip()]


probes = {"underground": read(os.path.join(HERE, "probe-underground.jsonl")), "sky": read(os.path.join(HERE, "probe-sky.jsonl"))}
held = []
if arg("held"):
    hf = int(arg("held-from", 489))
    for f in sorted(glob.glob(os.path.join(arg("held"), "survival-rows-experience-*.jsonl"))):
        for r in read(f):
            if int(r["mcDay"]) >= hf:
                held.append({"id": r["id"], "job": r["job"], "situation": r["situation"], "memories": r.get("memories") or [],
                             "keys": r["keys"], "acts": r["acts"], "label": r["label"], "right": r["label"], "rightAny": None,
                             "set": "held", "mcDay": int(r["mcDay"])})
    probes["held"] = held

st.load()
model = st.model
for p in model.parameters():
    p.requires_grad_(False)
A = ad.Adapter(model, r=16, alpha=32, blocks=8, name="survival", seed=0)
A.attach()
model.eval()


def load(arm):
    base, _, t = arm.partition("x")
    state = torch.load(files[base], map_location="cpu")
    if t:  # params: key -> (A, B); delta W = scale * B @ A, so scaling B by t scales the whole update by t
        state = dict(state)
        state["params"] = {k: (a, b * float(t)) for k, (a, b) in state["params"].items()}
    A.load_params(state)


out = {"arms": {}, "n": {k: len(v) for k, v in probes.items()}}
for arm in arms:
    load(arm)
    res = {}
    with torch.no_grad():
        for name, cs in probes.items():
            rs = [st.score_case(c) for c in cs]
            picks = collections.Counter(r["pick"] for r in rs)
            d = {"n": len(rs), "picks": dict(picks.most_common()),
                 "digRate": round(picks["dig below"] / max(1, len(rs)), 3),
                 "top": picks.most_common(1)[0][0] if rs else None,
                 "meanPDig": round(sum(r["probs"].get("dig below", 0) for r in rs) / max(1, len(rs)), 4)}
            if name == "held":
                by = collections.defaultdict(list)
                for r in rs:
                    by[r["right"]].append(r["ok"])
                d["byClass"] = {k: round(sum(v) / len(v), 3) for k, v in sorted(by.items())}
                d["balanced"] = round(sum(d["byClass"].values()) / max(1, len(d["byClass"])), 3)
            res[name] = d
    out["arms"][arm] = res
    print(arm, json.dumps(res), flush=True)
json.dump(out, open(arg("out"), "w"), indent=1)
