"""Does train_goc's reproduction of the parent match what the sandbox service serves? (5 diag questions; diagnostic only)"""
import sys, json, glob, urllib.request, random, os
sys.path.insert(0, r"C:\Users\hrisch\Documents\minecraft-mind\agent\src\cortex"); os.environ.setdefault("STEER_MODEL", "Qwen/Qwen3-1.7B")
import torch, steer_trial as st, adapter as ad
P = r"C:\Users\hrisch\Documents\minecraft-mind"
qs = [json.loads(l) for f in glob.glob(P + r"\sandbox\goc\diag\diag-1\questions-*.jsonl") for l in open(f, encoding="utf8")]
qs = [q for q in qs if q["layer"] == "gather" and len(q["keys"]) >= 3][:5]
def svc(q, order):
    body = json.dumps({"layer": "gather", "view": "gathera", "job": q["job"], "situation": q["situation"], "memories": q.get("memories") or [], "acts": [q["acts"][i] for i in order]}).encode()
    r = json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:3016/choose", body, {"Content-Type": "application/json"})))
    out = [0.0] * len(order)
    for pos, i in enumerate(order): out[i] = r["probs"][pos]
    return out
st.load(); model = st.model
pt = torch.load(P + r"\logs\layers\patches\gather-v5.pt", map_location="cpu")
for part in pt["parts"]:
    ci = torch.tensor(part["cols"], device="cuda"); dW = part["dW"].half().cuda()
    model.model.layers[part["layer"]].mlp.down_proj.register_forward_hook(lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T)
A = ad.Adapter(model, r=16, alpha=32, blocks=8, name="gather", seed=0); A.load_params(torch.load(P + r"\logs\layers\patches\gather-a0-empty.pt", map_location="cpu")); A.attach(); model.eval()
for q in qs:
    n = len(q["acts"]); order = list(range(n)); random.Random(1).shuffle(order)
    with torch.no_grad():
        acts = [q["acts"][i] for i in order]; ids = st.tok(st.prompt({"job": q["job"], "situation": q["situation"], "memories": q.get("memories") or []}, acts), return_tensors="pt").to("cuda")
        lg = model(**ids).logits[0, -1].float(); p = torch.softmax(lg[torch.tensor(st.letter_ids[:n], device=lg.device)], -1).tolist()
    mine = [0.0] * n
    for pos, i in enumerate(order): mine[i] = round(p[pos], 3)
    print(json.dumps({"keys": q["keys"], "logged": [q["probs"][k] for k in q["keys"]], "serviceSameOrder": [round(x, 3) for x in svc(q, order)], "trainRepro": mine}))
