"""Model-directed loop: the ONE conditional Survival dream (PROTOCOL.md §5). Derived from whole-survival train_wss.py by make_train.py.
Runs only if GATE.json (gate_mdl.js) says GO. F rows = threat/night decisions (states T, N) on the atomic AP body; anchors = day (D).
Parent: survival-a0-empty.pt (the creature's served Survival, B = 0), loaded TRAINABLE on Qwen3-1.7B (4-bit, as served).
Objective (own outcomes, no labels, no teacher):
  F rows (dusk/night decisions, train seeds only): target t(a) ∝ p0(a)·exp(-Q(a, enclosed)/2), computed ONCE by the gate (here gate_mdl.js; text below inherited from train_wss.py)
      (rows/train-targets.jsonl): p0 = a0's own logged probability for that exact question, Q = the self-normalised inverse-propensity
      mean 120-s harm of choosing a in that enclosure state in the creature's own train episodes.
  Anchor rows (day Survival questions, train seeds, seeded 800): target = a0's own ORDER-AVERAGED probabilities (retention anchor).
  (F targets also use a0's order-averaged probabilities x the gate's weights: the 1.7B is strongly letter-position biased, so the
  logged two-order average is too noisy a target; it remains the propensity in the gate's IPW, being what was actually sampled.)
  Loss = KL(t || p_theta) over the answer letters, menu shuffled per row (as the service shuffles), batch 4 F + 4 anchor.
Recipe (SP3/SDC): LoRA r16/a32/8 blocks (a0's config), AdamW lr 2e-4, wd 0, 300 steps, clip 1.0, seed 0, final step kept, 45-min cap.
Validity (not a skill claim): sha differs from a0; finite; gradient on every step; on DEV F rows the mean TV to the (train-critic) targets falls by >= 25 % relative to a0;
on 200 seeded DEV anchor rows mean TV vs a0 <= 0.15 (four fixed option orders). Fail -> the candidate is REJECTED (not evaluated).
Takes logs/layers/write/write.lock (by model-directed).    python train_mdl.py
"""
import hashlib, json, math, os, random, shutil, sys, time
M = "C:/Users/hrisch/Documents/minecraft-mind"
HOME = os.path.join(M, "sandbox", "mdl"); ROWS = os.path.join(HOME, "rows"); OUT = os.path.join(HOME, "dream")
CORTEX = os.path.join(HOME, "code", "agent", "src", "cortex"); PATCHES = os.path.join(HOME, "code", "logs", "layers", "patches")
HERE = os.path.dirname(os.path.abspath(__file__)); GATE = os.path.join(HERE, "GATE.json")
WLOCK = os.path.join(M, "logs", "layers", "write", "write.lock")
PARENT = os.path.join(PATCHES, "survival-a0-empty.pt"); PARENT_SHA = "7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a"
NAME = "survival-mdl-d1.pt"
SELFTEST = "--selftest" in sys.argv  # plumbing only: DEV-smoke rows, 3 steps, written to sandbox/mdl/selftest, never served, no gate
if SELFTEST:
    ROWS = os.path.join(HOME, "selftest-rows"); OUT = os.path.join(HOME, "selftest")
STEPS, BATCH, LR, SEED, MAX_SECS = 300, 8, 2e-4, 0, 45 * 60
VALID_TOWARD, VALID_ANCHOR_TV = 0.25, 0.15
P_CLIP = 0.05


def sha(f):
    return hashlib.sha256(open(f, "rb").read()).hexdigest()


def rows(name):
    p = os.path.join(ROWS, name)
    return [json.loads(l) for l in open(p, encoding="utf8") if l.strip()] if os.path.exists(p) else []


def weights(name):
    return {r["id"]: r["w"] for r in rows(name)}


def norm(v):
    z = sum(v); return [x / z for x in v]


def tv(P, Q):
    return sum(0.5 * sum(abs(a - b) for a, b in zip(p, q)) for p, q in zip(P, Q)) / max(1, len(P))


def lock():
    if os.path.exists(WLOCK):
        raise SystemExit(f"write.lock held: {open(WLOCK).read()}")
    os.makedirs(os.path.dirname(WLOCK), exist_ok=True)
    json.dump({"by": "model-directed", "pid": os.getpid(), "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, open(WLOCK, "w"))


def unlock():
    try:
        if json.load(open(WLOCK)).get("by") == "model-directed":
            os.remove(WLOCK)
    except Exception:
        pass


class Scorer:
    """The service's exact prompt (layer_service.prompt_for, imported from the served copy) and letter read-out, with grad."""
    def __init__(self):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
        sys.path.insert(0, CORTEX); os.chdir(CORTEX)
        import layer_service as LS
        self.LS, self.torch = LS, torch
        name = LS.MODELS["gather"]
        tok = AutoTokenizer.from_pretrained(name)
        quant = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.float16)
        self.model = AutoModelForCausalLM.from_pretrained(name, quantization_config=quant, device_map="cuda", dtype=torch.float16)
        self.model.eval()
        LS.loaded["gather"] = {"name": name, "tok": tok, "model": self.model, "letters": [tok.encode(L, add_special_tokens=False)[0] for L in LS.LETTERS], "active": "survivala"}
        self.L = LS.loaded["gather"]; self.tok = tok

    def logprobs(self, q, order, grad=False):
        req = {"job": q["job"], "situation": q["situation"], "memories": q["memories"], "acts": [q["acts"][i] for i in order]}
        text, n = self.LS.prompt_for("gather", req)
        ids = self.tok(text, return_tensors="pt").to("cuda")
        ctx = self.torch.enable_grad() if grad else self.torch.no_grad()
        with ctx:
            logits = self.model(**ids).logits[0, -1].float()
            ll = logits[self.torch.tensor(self.L["letters"][:n], device=logits.device)]
            return self.torch.log_softmax(ll, -1)  # in shown order

    def probs(self, q, seeds=(1, 2, 3, 4)):
        """Mean over four seeded shuffles, in the question's own key order. (The service averages two random shuffles; the 1.7B is
        strongly letter-position biased, so targets and validity use four FIXED orders, identical before and after the fit.)"""
        n = len(q["keys"]); tot = [0.0] * n
        for s in seeds:
            order = list(range(n)); random.Random(s).shuffle(order)
            lp = self.logprobs(q, order).exp().tolist()
            for pos, i in enumerate(order):
                tot[i] += lp[pos] / len(seeds)
        return tot


def evaluate(S, F, A):
    out = {"F": [], "A": []}
    for r in F:
        out["F"].append(S.probs(r["q"]))
    for r in A:
        out["A"].append(S.probs(r["q"]))
    return out


if __name__ == "__main__":
    if SELFTEST:
        gate = {"verdict": "SELFTEST", "rowsSha": None}; STEPS = 3
    else:
        gate = json.load(open(GATE))
        assert gate["verdict"] == "GO", f"gate verdict {gate['verdict']}: no fit"
        rep_rows = json.load(open(os.path.join(ROWS, "rows-report.json")))
        assert rep_rows["sha"] == gate["rowsSha"], "rows changed after the gate"
    assert sha(PARENT) == PARENT_SHA, "parent a0 bytes changed"
    os.makedirs(OUT, exist_ok=True)
    if os.path.exists(os.path.join(OUT, "fit-report.json")) and not SELFTEST:
        raise SystemExit("fit-report.json exists: the ONE fit already ran")
    random.seed(SEED)
    F, Fd, A, Ad_ = rows("train.jsonl"), rows("dev.jsonl"), rows("anchors-train.jsonl"), rows("anchors-dev.jsonl")
    Wt, Wd = weights("train-targets.jsonl"), weights("dev-targets.jsonl")
    assert all(r["id"] in Wt for r in F) and all(r["id"] in Wd for r in Fd), "weights missing for some rows"
    random.Random(SEED + 2).shuffle(A); A = A[:800]  # train anchors: a fixed seeded 800 (declared; GPU budget)
    random.Random(SEED + 3).shuffle(F); F = F[:1200]  # train F rows: a fixed seeded 1200 (declared; GPU budget)
    rep = {"parent": {"file": PARENT, "sha": PARENT_SHA}, "gate": {"verdict": gate["verdict"], "rowsSha": gate["rowsSha"]},
           "config": {"steps": STEPS, "batch": BATCH, "lr": LR, "seed": SEED, "targets": "gate_mdl.js critic (frozen in GATE.json)"}, "rows": {"F": len(F), "Fdev": len(Fd), "anchors": len(A), "anchorsDev": len(Ad_)}}
    random.Random(SEED).shuffle(Ad_); Ad_ = Ad_[:200]  # dev anchors scored: a fixed seeded 200 (declared)
    random.Random(SEED + 1).shuffle(Fd); Fd = Fd[:300]  # dev F rows scored: a fixed seeded 300 (declared)
    print("data", json.dumps({k: v for k, v in rep.items()}), flush=True)
    lock()
    try:
        import torch
        torch.manual_seed(SEED)
        t0 = time.time(); S = Scorer()
        sys.path.insert(0, CORTEX); import adapter as ad
        Ada = ad.load(S.model, PARENT, name="survivala", trainable=True)
        S.model.eval(); pre = evaluate(S, Fd, Ad_)
        # Targets: a0's ORDER-AVERAGED probabilities (four fixed orders) x the gate's own-outcome weights exp(-Q/2); anchors: a0's
        # order-averaged probabilities (self-distillation). Computed once, before any step.
        Tdev = [norm([p * w for p, w in zip(pp, Wd[r["id"]])]) for pp, r in zip(pre["F"], Fd)]
        tgt = {r["id"]: norm([p * w for p, w in zip(S.probs(r["q"]), Wt[r["id"]])]) for r in F}
        atg = {r["id"]: S.probs(r["q"]) for r in A}
        rep["a0"] = {"devTVtoTarget": tv(pre["F"], Tdev), "targetsSecs": round(time.time() - t0)}
        print("a0", json.dumps(rep["a0"]), "secs", round(time.time() - t0), flush=True)
        opt = torch.optim.AdamW(Ada.parameters(), lr=LR, weight_decay=0.0); S.model.train(); curve = []; stopped = None; gsteps = 0
        for step in range(1, STEPS + 1):
            if time.time() - t0 > MAX_SECS:
                stopped = f"45-minute cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            for i in range(BATCH):
                r = random.choice(F) if i % 2 == 0 else random.choice(A)
                t = tgt[r["id"]] if i % 2 == 0 else atg[r["id"]]
                order = list(range(len(r["q"]["keys"]))); random.shuffle(order)
                lp = S.logprobs(r["q"], order, grad=True)
                tt = torch.tensor([t[j] for j in order], device=lp.device)
                l = (tt * (torch.log(tt.clamp_min(1e-9)) - lp)).sum()
                (l / BATCH).backward(); tot += l.item()
            gn = float(torch.nn.utils.clip_grad_norm_(Ada.parameters(), 1.0)); opt.step(); gsteps += int(gn > 0 and math.isfinite(gn))
            if step % 25 == 0:
                curve.append({"step": step, "kl": round(tot / BATCH, 4), "gradNorm": round(gn, 3), "norm": round(Ada.norm(), 3), "secs": round(time.time() - t0)}); print(curve[-1], flush=True)
        S.model.eval(); rep.update({"curve": curve, "stopped": stopped, "trainSecs": round(time.time() - t0), "stepsWithGradient": gsteps})
        f = os.path.join(OUT, NAME)
        Ada.save(f, {"note": "model-directed D1: a0 + ONE own-outcome dream (IPW 60-s harm-reweighted soft targets on the atomic body's threat/night Survival decisions, day a0 anchor) - sandbox only, never promoted", "parentSha": PARENT_SHA})
        rep["adapter"] = {"file": f, "sha": sha(f), "norm": round(Ada.norm(), 4)}
        post = evaluate(S, Fd, Ad_)
        toward = 1 - tv(post["F"], Tdev) / max(1e-9, rep["a0"]["devTVtoTarget"])
        atv = tv(pre["A"], post["A"])
        finite = all(math.isfinite(x) for p in post["F"] for x in p) and all(math.isfinite(x) for p in post["A"] for x in p)
        rep["d1"] = {"devTVtoTarget": tv(post["F"], Tdev)}
        rep["validity"] = {"shaChanged": rep["adapter"]["sha"] != PARENT_SHA, "finite": finite, "gradAllSteps": gsteps == STEPS and stopped is None,
                           "devTowardTarget": round(toward, 4), "devAnchorTV": round(atv, 4), "toward>=0.25": toward >= VALID_TOWARD, "anchorTV<=0.15": atv <= VALID_ANCHOR_TV}
        rep["validity"]["PASS"] = all(rep["validity"][k] for k in ("shaChanged", "finite", "gradAllSteps", "toward>=0.25", "anchorTV<=0.15"))
        if rep["validity"]["PASS"] and not SELFTEST:
            shutil.copyfile(f, os.path.join(PATCHES, NAME)); rep["servedCopySha"] = sha(os.path.join(PATCHES, NAME))
        json.dump(rep, open(os.path.join(OUT, "fit-report.json"), "w"), indent=1)
        print("validity", json.dumps(rep["validity"]), flush=True)
    finally:
        unlock()
