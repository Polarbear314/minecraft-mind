"""Serving parity: the sandbox service's /choose probabilities vs train_wss.Scorer for the SAME question and option order.
   python parity.py <rows.jsonl> <n> [adapter.pt]    (the service must be up on :3021 serving survivala = the same adapter)"""
import json, sys, urllib.request, os
sys.argv_ = list(sys.argv)
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import train_wss as T
rows = [json.loads(l) for l in open(sys.argv_[1], encoding="utf8") if l.strip()][: int(sys.argv_[2])]
S = T.Scorer()
sys.path.insert(0, T.CORTEX); import adapter as ad
ad.load(S.model, sys.argv_[3] if len(sys.argv_) > 3 else T.PARENT, name="survivala", trainable=False); S.model.eval()
worst = 0
for r in rows:
    q = r["q"]; order = list(range(len(q["keys"])))
    body = json.dumps({"layer": "gather", "view": "survivala", "job": q["job"], "situation": q["situation"], "memories": q["memories"], "acts": q["acts"]}).encode()
    sv = json.loads(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:3021/choose", data=body, headers={"Content-Type": "application/json"}), timeout=30).read())
    mine = S.logprobs(q, order).exp().tolist()
    d = max(abs(a - b) for a, b in zip(sv["probs"], mine)); worst = max(worst, d)
    print(json.dumps({"id": r["id"], "service": sv["probs"], "trainer": [round(x, 4) for x in mine], "maxAbsDiff": round(d, 4), "patch": sv.get("patch")}))
print("WORST", round(worst, 4))
