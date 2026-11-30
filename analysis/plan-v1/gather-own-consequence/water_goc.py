"""Gather own-consequence C3 water (regression evidence, the historical gate): the 189 schema-v1 water questions (live 2026-11-23
21:58-22:03Z, Gather, 'nothing' on the menu), exactly as adapter_learn.py builds them. Scored with steer_trial.score_case (the service's
prompt and letters, 2 fixed seeded orders per case) for parent (v5 + gather-a0-empty) and candidate (v5 + candidate adapter).
Rule (frozen): candidate picked-nothing >= parent picked-nothing - 0.05.
  python water_goc.py --candidate <gather-goc1.pt> --out <json>
"""
import os, sys, json, hashlib
CORTEX = r"C:\\Users\\hrisch\\Documents\\minecraft-mind\\agent\\src\\cortex"; sys.path.insert(0, CORTEX)
os.environ.setdefault("STEER_MODEL", "Qwen/Qwen3-1.7B")
import torch, steer_trial as st, adapter as ad  # noqa: E402
P = r"C:\\Users\\hrisch\\Documents\\minecraft-mind"
def arg(n, d=None): return sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d
CAND, OUT = arg("candidate"), arg("out")
W = []
for l in open(os.path.join(P, "logs", "questions-2026-11-23.jsonl"), encoding="utf8"):
    q = json.loads(l)
    if q.get("layer") == "gather" and "2026-11-23T21:58" <= q["ts"] <= "2026-11-23T22:03" and "nothing" in q.get("keys", []):
        W.append({"id": "water-" + q["ts"], "job": q["job"], "situation": q["situation"], "memories": q.get("memories") or [], "keys": q["keys"], "acts": q["acts"], "right": "nothing", "set": "water"})
st.load(); model = st.model
pt = torch.load(os.path.join(P, "logs", "layers", "patches", "gather-v5.pt"), map_location="cpu")
for part in pt["parts"]:
    ci = torch.tensor(part["cols"], device="cuda"); dW = part["dW"].half().cuda()
    model.model.layers[part["layer"]].mlp.down_proj.register_forward_hook(lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T)
def run(adapter_file):
    A = ad.Adapter(model, r=16, alpha=32, blocks=8, name="gather", seed=0); A.load_params(torch.load(adapter_file, map_location="cpu")); A.attach(); model.eval()
    try:
        rs = [st.score_case(c) for c in W]
    finally:
        A.detach()
    return {"n": len(rs), "pickedNothing": round(sum(r["pick"] == "nothing" for r in rs) / len(rs), 4), "meanPNothing": round(sum(r["probs"]["nothing"] for r in rs) / len(rs), 4)}
parent = run(os.path.join(P, "logs", "layers", "patches", "gather-a0-empty.pt")); cand = run(CAND)
res = {"set": "189 water questions 2026-11-23 21:58-22:03Z (schema v1; regression evidence)", "n": len(W), "parent": parent, "candidate": cand,
       "candidateSha": hashlib.sha256(open(CAND, "rb").read()).hexdigest(), "retained": cand["pickedNothing"] >= parent["pickedNothing"] - 0.05}
json.dump(res, open(OUT, "w", encoding="utf8"), indent=1); print(json.dumps(res))
