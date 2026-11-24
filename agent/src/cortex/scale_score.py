"""Weight-scaling diagnostic X2 (docs/whole-agent-mission-progress.md, pre-declared 15:54 UTC 11-24).

    python scale_score.py --cases <cases.jsonl> --out <scores.jsonl> --v5 <gather-v5.pt> --a3 <gather-a3.pt>
                          --scales 0.25,0.5,0.75 [--check 300]

v5 closed-form parts always on; the frozen G-a3 adapter's update multiplied by s (Adapter.scale = s * alpha / r).
s = 0 is SAFE and s = 1 is GATHER (already scored in scores-dev.jsonl). --check N also re-scores s = 1 on the
first N cases to verify the read-out reproduces the earlier scores. Same read-out as every gate (steer_trial.score_case,
orders seeded per case). Nothing is trained; files are read only.
"""
import os, sys, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


def arg(n, d=None):
    return sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d


os.environ.setdefault("STEER_MODEL", "Qwen/Qwen3-1.7B")
import torch  # noqa: E402
import steer_trial as st  # noqa: E402
import adapter as ad  # noqa: E402

cases = [json.loads(l) for l in open(arg("cases"), encoding="utf8") if l.strip()]
scales = [float(x) for x in arg("scales", "0.25,0.5,0.75").split(",")]
check = int(arg("check", 0))
st.load()
model = st.model
for p in model.parameters():
    p.requires_grad_(False)
pt = torch.load(arg("v5"), map_location="cpu")
for part in pt["parts"]:
    ci = torch.tensor(part["cols"], device="cuda")
    dW = part["dW"].half().cuda()
    model.model.layers[part["layer"]].mlp.down_proj.register_forward_hook(lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T)
A = ad.load(model, arg("a3"), name="gather")
A.enabled = True
base = A.scale
model.eval()
t0 = time.time()
jobs = [(1.0, cases[:check])] if check else []
jobs += [(s, cases) for s in scales]
with open(arg("out"), "w", encoding="utf8") as f, torch.no_grad():
    for s, cs in jobs:
        A.scale = s * base
        for i, c in enumerate(cs):
            r = st.score_case(c)
            f.write(json.dumps({"id": c["id"], "set": c["set"], "kind": c["kind"], "s": s, "probs": r["probs"], "pick": r["pick"], "ok": r["ok"]}) + "\n")
            if i % 200 == 0:
                print(f"[x2] s={s} {i}/{len(cs)} {time.time() - t0:.0f}s", flush=True)
            f.flush()
print(f"[x2] done in {time.time() - t0:.0f}s", flush=True)
