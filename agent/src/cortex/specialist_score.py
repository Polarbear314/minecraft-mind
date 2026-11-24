"""Score frozen Gather specialists on a set of cases (X1, specialist isolation; docs/whole-agent-mission-progress.md).

    python specialist_score.py --cases <cases.jsonl> --out <scores.jsonl> --v5 <gather-v5.pt> --a3 <gather-a3.pt>

Per case: the per-act probabilities of SAFE (v5: closed-form parts on, adapter off) and GATHER (G-a3: parts and
adapter on), with the same read-out as every gate (steer_trial.score_case). Nothing is trained; files are read only.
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
st.load()
model = st.model
for p in model.parameters():
    p.requires_grad_(False)
pt = torch.load(arg("v5"), map_location="cpu")
on = {"parts": True}
for part in pt["parts"]:
    ci = torch.tensor(part["cols"], device="cuda")
    dW = part["dW"].half().cuda()
    model.model.layers[part["layer"]].mlp.down_proj.register_forward_hook(
        lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T if on["parts"] else out)
A = ad.load(model, arg("a3"), name="gather")
model.eval()
t0 = time.time()
with open(arg("out"), "w", encoding="utf8") as f, torch.no_grad():
    for i, c in enumerate(cases):
        rec = {"id": c["id"], "set": c["set"], "kind": c["kind"]}
        for name, adapter_on in (("safe", False), ("gather", True)):
            A.enabled = adapter_on
            r = st.score_case(c)
            rec[name] = {"probs": r["probs"], "pick": r["pick"], "ok": r["ok"]}
        f.write(json.dumps(rec) + "\n")
        if i % 100 == 0:
            print(f"[x1] {i}/{len(cases)} {time.time() - t0:.0f}s", flush=True)
print(f"[x1] done {len(cases)} cases in {time.time() - t0:.0f}s", flush=True)
