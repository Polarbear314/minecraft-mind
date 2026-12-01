"""Fixture for cd.test.js: C3 predicted costs on 300 logged DEV steps (C3 validation episodes of the SC collection), computed
two independent ways in Python: sclib.critic_costs on C3.json and the torch C3.pt forward. Also the fire semantics check:
on these states, mean predicted cost of fire-flagged moves vs free moves.  python fixture_c3.py <out.json>
"""
import json, os, sys
import torch
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "survival-cumulative"))
import sclib as S  # noqa: E402
import train_c3sc as TC  # noqa: E402

C3J = os.path.join(S.HOME, "c3", "C3.json"); C3P = os.path.join(S.HOME, "c3", "C3.pt")
assert S.sha(C3J) == "2006f1a5dd90cc3943f243cfc7a0f242636d8302b72f060866e697f4fbb0bb7d"
W = json.load(open(C3J)); m = TC.net(); m.load_state_dict(torch.load(C3P, map_location="cpu")); m.eval()
rep = json.load(open(os.path.join(S.HOME, "c3", "c3-report.json"))); dev = set(rep["valEpisodesNew"])
eps = [e for e in S.eps_of(os.path.join(S.HOME, "collect", "collect-all.jsonl")) if e["id"] in dev]
rows = []
for e in eps:
    for s in e["steps"]:
        o2 = S.obs2_of(s)
        a = S.critic_costs(W, o2)
        with torch.no_grad():
            t = [float(m(torch.tensor([o2 + [1.0 if k == j else 0.0 for k in range(5)]], dtype=torch.float32))) * 10.0 for j in range(5)]
        rows.append({"obs2": o2, "py": a, "torch": t})
        if len(rows) >= 300: break
    if len(rows) >= 300: break
fl, fr = [], []
for r in rows:
    for j in range(1, 5):
        (fl if r["obs2"][8 + j - 1] else fr).append(r["py"][j])
out = {"n": len(rows), "rows": rows, "flaggedMean": sum(fl) / len(fl), "freeMean": sum(fr) / len(fr), "nFlagged": len(fl), "nFree": len(fr),
       "maxPyTorchGap": max(abs(x - y) for r in rows for x, y in zip(r["py"], r["torch"]))}
json.dump(out, open(sys.argv[1], "w"))
print(json.dumps({k: v for k, v in out.items() if k != "rows"}))
