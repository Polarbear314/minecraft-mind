"""Apply the SP3 letter-invariant read-out ("scoring": "rot") to the SP3 sandbox code copy's layer_service.py (idempotent).
Never touches agent/src (live) or the SP2 copy.  python apply_rot.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sp3lib as L

f = os.path.join(L.M, "sandbox", "sp3", "code", "agent", "src", "cortex", "layer_service.py")
s = open(f, encoding="utf8").read()
if "choose_by_rot" in s:
    print("already applied"); sys.exit(0)
A = '''    if req.get("scoring") == "act" or layer in ACT_LAYERS:
        return choose_by_act(req, layer, L, view)
'''
B = A + '''    if req.get("scoring") == "rot":
        return choose_by_rot(req, layer, L, view)
'''
C = "# Act scoring (agent/src/cortex/act_scoring.py): each act scored by its own words, no letters.\n"
ROT = '''# SP3 (sandbox copy only, PROTOCOL-SP3.md): letter-invariant read-out. The menu is asked in all n cyclic rotations in
# ONE batched forward pass; each rotation's letter probabilities are mapped back to the acts and averaged. The same
# quantity the SP3 training loss optimises in expectation (menu shuffled per example).
@torch.no_grad()
def choose_by_rot(req, layer, L, view):
    acts = req["acts"][: len(LETTERS)]
    n = len(acts)
    orders = [[(i + r) % n for i in range(n)] for r in range(n)]
    texts = [prompt_for(layer, {**req, "acts": [acts[i] for i in o]})[0] for o in orders]
    t0 = time.time()
    with lock:
        L["active"] = view
        enc = [L["tok"](t, return_tensors="pt")["input_ids"][0] for t in texts]
        if len({len(e) for e in enc}) == 1:
            logits = L["model"](input_ids=torch.stack(enc).to("cuda")).logits[:, -1].float()
        else:  # unequal lengths: one pass each (no padding effects)
            logits = torch.stack([L["model"](input_ids=e.unsqueeze(0).to("cuda")).logits[0, -1].float() for e in enc])
    lid = torch.tensor(L["letters"][:n], device=logits.device)
    p = torch.softmax(logits[:, lid], -1).tolist()
    probs = [sum(p[r][orders[r].index(i)] for r in range(n)) / n for i in range(n)]
    pick = max(range(n), key=lambda i: probs[i])
    return {"probs": [round(x, 4) for x in probs], "pick": pick, "p": round(probs[pick], 4), "ms": int((time.time() - t0) * 1000),
            "model": L["name"], "patch": L.get("views", {}).get(view, {}).get("patch"), "view": view, "scoring": "rot"}


'''
assert s.count(A) == 1 and s.count(C) == 1, "layer_service.py shape changed; not patching"
s = s.replace(A, B).replace(C, ROT + C)
open(f, "w", encoding="utf8").write(s)
print("applied to", f)
