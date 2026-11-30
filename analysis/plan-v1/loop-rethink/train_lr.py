"""Loop rethink (byte copy of gather-own-consequence/train_goc.py; ONLY the output name changed to gather-lr1.pt). ONE descendant update of Gather v5+a0 from own-experience rows (PROTOCOL.md B4). Frozen before collection.

Mechanism = the current LoRA mechanism (cortex/adapter.py via adapter_learn.py's conventions): open base Qwen3-1.7B, the live closed-form
v5 patch stacked as gated hooks (Parts), adapter r16/alpha32/8 blocks started FROM THE PARENT adapter gather-a0-empty.pt, the service's
exact prompt and letter read-out (steer_trial.prompt / letter_ids), menu shuffled per use.

Objective (ONE, human-designed outcome reward; no critic, no teacher, no correct-action labels):
  r in {0,1} per executed Gather act (rows.js: own server-confirmed acquisition = 1, every other resolved own outcome = 0)
  A = r - b, b = mean r over TRAIN rows (a constant; reported)
  pi = the order-averaged menu distribution the creature acts on (2 shuffled orders, as modelLayers.js PASSES)
  per row: A > 0 -> -A * log pi(a|s)        A < 0 -> -|A| * log(1 - pi(a|s))     (the executed act only: no counterfactual act is labelled)
  + LAMBDA * KL(parent || pi) over the row's full menu, parent = the parent's own 6-order-averaged distribution on the row's prompt
  + replay: half of each batch = old Gather states (v1.20 manifest NON-confirmation cases, ids recorded) with ONLY the KL-to-parent term
    (parent probs computed once at start with the adapter at the parent's state), so old states keep the parent's behaviour.
Fixed: steps 150, batch 8 (4 new + 4 replay), lr 2e-4, AdamW, grad clip 1.0, seed 0; final step kept (no checkpoint selection).
  python train_goc.py --rows <rowsDir> --manifest <v120 manifest> --parent <gather-a0-empty.pt> --stack <gather-v5.pt> --out <dir>
"""
import os, sys, json, random, time, hashlib
CORTEX = r"C:\Users\hrisch\Documents\minecraft-mind\agent\src\cortex"
sys.path.insert(0, CORTEX)
def arg(n, d=None):
    return sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d
os.environ.setdefault("STEER_MODEL", "Qwen/Qwen3-1.7B")
import torch  # noqa: E402
import steer_trial as st  # noqa: E402
import adapter as ad  # noqa: E402
ROWS, MANI, PARENT, STACK, OUT = arg("rows"), arg("manifest"), arg("parent"), arg("stack"), arg("out")
STEPS, NEW_PER, OLD_PER, LR, LAMBDA, SEED, REPLAY_N = 150, 4, 4, 2e-4, 1.0, 0, 200
DRY = "--dry" in sys.argv  # CPU check of the data path only: no model, no step
if "--smoke" in sys.argv:  # GPU plumbing check on throwaway rows only (2 steps, 4 replay cases); never the candidate
    STEPS, REPLAY_N = 2, 4
random.seed(SEED); torch.manual_seed(SEED)
os.makedirs(OUT, exist_ok=True)
def say(*a):
    m = " ".join(str(x) for x in a); print(m, flush=True); open(os.path.join(OUT, "train.log"), "a", encoding="utf8").write(m + "\n")
def sha(p): return hashlib.sha256(open(p, "rb").read()).hexdigest()
rows = [json.loads(l) for l in open(os.path.join(ROWS, "rows-train.jsonl"), encoding="utf8") if l.strip()]
b = sum(r["r"] for r in rows) / len(rows)
mani = json.load(open(MANI, encoding="utf8")); conf = set(mani["confirmation"]["ids"])
old = [c for bk in mani["buckets"].values() for c in bk["cases"] if c["id"] not in conf]
rnd = random.Random(SEED); rnd.shuffle(old); old = old[:REPLAY_N]
rep = {"rowsSha": sha(os.path.join(ROWS, "rows-train.jsonl")), "n": len(rows), "r1": sum(r["r"] for r in rows), "baseline_b": round(b, 4),
       "replay": {"source": os.path.basename(MANI), "manifestHash": mani.get("hash"), "n": len(old), "ids": [c["id"] for c in old], "confirmationExcluded": len(conf)},
       "parent": os.path.basename(PARENT), "parentSha": sha(PARENT), "stack": os.path.basename(STACK), "stackSha": sha(STACK),
       "fixed": {"steps": STEPS, "newPerBatch": NEW_PER, "oldPerBatch": OLD_PER, "lr": LR, "lambdaKL": LAMBDA, "seed": SEED, "r": 16, "alpha": 32, "blocks": 8}}
say("data", json.dumps({k: rep[k] for k in ("n", "r1", "baseline_b")}), "replay", len(old))
if DRY:
    print(json.dumps(rep)[:600]); sys.exit(0)
st.load(); model = st.model
for p in model.parameters():
    p.requires_grad_(False)
class Parts:
    def __init__(self, path):
        pt = torch.load(path, map_location="cpu"); self.on = True; self.hs = []
        for part in pt["parts"]:
            ci = torch.tensor(part["cols"], device="cuda"); dW = part["dW"].half().cuda()
            self.hs.append(model.model.layers[part["layer"]].mlp.down_proj.register_forward_hook(lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T if self.on else out))
stack = Parts(STACK)
A = ad.Adapter(model, r=16, alpha=32, blocks=8, name="gather", seed=SEED)
A.load_params(torch.load(PARENT, map_location="cpu")); A.attach()
def case_of(r):  # a rows.js row in steer_trial's case shape
    return {"id": r["id"], "job": r["jobText"], "situation": r["situation"], "memories": r.get("memories") or [], "keys": r["keys"], "acts": r["acts"]}
def logp(c, order):
    acts = [c["acts"][i] for i in order]
    ids = st.tok(st.prompt(c, acts), return_tensors="pt").to("cuda")
    logits = model(**ids).logits[0, -1].float()
    return torch.log_softmax(logits[torch.tensor(st.letter_ids[: len(acts)], device=logits.device)], -1)
PASSES = 4  # orders averaged per use (the agent acts on a 2-order average, modelLayers.js PASSES; 4 here lowers order noise in the loss)
def probs_avg(c):  # the distribution the creature acts on: mean over PASSES freshly shuffled orders, in CANONICAL key order
    n = len(c["acts"]); tot = None
    for _ in range(PASSES):
        order = list(range(n)); rnd.shuffle(order); p = logp(c, order).exp()
        canon = torch.zeros(n, device=p.device); canon[torch.tensor(order, device=p.device)] = p
        tot = canon if tot is None else tot + canon
    return tot / PASSES
def kl_parent(p, keys, pp):  # KL(parent || pi) over the menu, both in canonical key order
    q = torch.tensor([max(1e-6, pp.get(k, 0.0)) for k in keys], device=p.device); q = q / q.sum()
    return (q * (q.log() - p.clamp(min=1e-8).log())).sum()
# PARENT REFERENCE (repro check 11-30, tests/repro_check.py): this code reproduces the service's served letter probabilities exactly for
# a given menu order, but the served answer averages only 2 RANDOM orders (not logged) and the 1.7B's letter-position bias is large, so
# a question's logged probs are one noisy draw. The parent reference is therefore the parent's own distribution averaged over
# REF_ORDERS seeded orders on each row's exact prompt, computed once here with the adapter at the parent's state (v5 stack on).
REF_ORDERS = 6
def parent_ref(c):
    n = len(c["acts"]); g = random.Random(int(hashlib.md5(c["id"].encode()).hexdigest()[:8], 16)); tot = [0.0] * n
    for _ in range(REF_ORDERS):
        order = list(range(n)); g.shuffle(order); p = logp(c, order).exp().tolist()
        for pos, i in enumerate(order): tot[i] += p[pos] / REF_ORDERS
    return {c["keys"][i]: tot[i] for i in range(n)}
model.eval(); t0 = time.time()
with torch.no_grad():
    for c in old:
        c["parentProbs"] = parent_ref(c)
    for r in rows:
        r["loggedProbs"] = r["parentProbs"]; r["parentProbs"] = parent_ref(case_of(r))
say(f"parent reference ({REF_ORDERS} orders) for {len(old)} replay + {len(rows)} new states in {round(time.time() - t0)} s")
before = {k: (a.detach().clone(), bb.detach().clone()) for k, (a, bb) in A.params.items()}
opt = torch.optim.AdamW(A.parameters(), lr=LR, weight_decay=0.0); model.train(); curve = []
for step in range(1, STEPS + 1):
    opt.zero_grad(); tot = {"pg": 0.0, "kl": 0.0, "klOld": 0.0}
    for r in rnd.sample(rows, min(NEW_PER, len(rows))):
        c = case_of(r); p = probs_avg(c); j = c["keys"].index(r["executed"]); adv = r["r"] - b
        pg = -adv * p[j].clamp(min=1e-8).log() if adv > 0 else -abs(adv) * torch.log1p(-p[j].clamp(max=1 - 1e-6))
        kl = kl_parent(p, c["keys"], r["parentProbs"])
        ((pg + LAMBDA * kl) / (NEW_PER + OLD_PER)).backward(); tot["pg"] += pg.item(); tot["kl"] += kl.item()
    for c in rnd.sample(old, OLD_PER):
        kl = kl_parent(probs_avg(c), c["keys"], c["parentProbs"]); (LAMBDA * kl / (NEW_PER + OLD_PER)).backward(); tot["klOld"] += kl.item()
    torch.nn.utils.clip_grad_norm_(A.parameters(), 1.0); opt.step()
    if step % 10 == 0 or step == STEPS:
        curve.append({"step": step, **{k: round(v, 4) for k, v in tot.items()}, "norm": round(A.norm(), 4), "secs": round(time.time() - t0)}); say(json.dumps(curve[-1]))
moved = sum(float((a.detach() - before[k][0]).abs().sum() + (bb.detach() - before[k][1]).abs().sum()) for k, (a, bb) in A.params.items())
rep.update({"curve": curve, "paramsL1Moved": moved, "norm": A.norm(), "optimizerSteps": STEPS, "minutes": round((time.time() - t0) / 60, 1)})
fn = os.path.join(OUT, "gather-lr1.pt"); A.save(fn, {"version": "lr1", "parent": rep["parent"], "objective": "own-outcome r - b, unlikelihood for r=0, KL-to-parent, KL replay"})
rep["candidate"] = os.path.basename(fn); rep["candidateSha"] = sha(fn)
json.dump(rep, open(os.path.join(OUT, "train-report.json"), "w", encoding="utf8"), indent=1)
say("RESULT", json.dumps({k: rep[k] for k in ("n", "r1", "baseline_b", "paramsL1Moved", "candidateSha", "minutes")}))
