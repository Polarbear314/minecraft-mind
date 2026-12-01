"""Whole-creature survival: the ONE conditional Survival dream (PROTOCOL.md §5.3). Runs only if GATE.json says GO.
Parent: survival-a0-empty.pt (the creature's served Survival, B = 0), loaded TRAINABLE on Qwen3-1.7B (4-bit, as served).
Objective (own outcomes, no labels, no teacher):
  F rows (exposed-evening decisions, 'dig in' on the menu, train seeds only): target t(a) ∝ p0(a)·exp(-Q(a)/BETA), where p0 is a0's own
      logged probability for that exact question and Q(a) the self-normalised inverse-propensity mean 120-s harm of choosing a in the
      creature's own train episodes (acts chosen < MIN_ACT times: Q = the F mean, i.e. no reweighting).
  Anchor rows (every other Survival question, train seeds): target = a0's own logged probabilities (retention anchor).
  Loss = KL(t || p_theta) over the answer letters, menu shuffled per row (as the service shuffles), batch 4 F + 4 anchor.
Recipe (SP3/SDC): LoRA r16/a32/8 blocks (a0's config), AdamW lr 2e-4, wd 0, 300 steps, clip 1.0, seed 0, final step kept, 45-min cap.
Validity (not a skill claim): sha differs from a0; finite; gradient on every step; on DEV F rows mean P(dig in) rises >= +0.10;
on DEV anchor rows mean TV vs a0 <= 0.10. Fail -> the candidate is REJECTED (not evaluated).
Takes logs/layers/write/write.lock (by whole-survival).    python train_wss.py
"""
import hashlib, json, math, os, random, shutil, sys, time
M = "C:/Users/hrisch/Documents/minecraft-mind"
HOME = os.path.join(M, "sandbox", "wss"); ROWS = os.path.join(HOME, "rows"); OUT = os.path.join(HOME, "dream")
CORTEX = os.path.join(HOME, "code", "agent", "src", "cortex"); PATCHES = os.path.join(HOME, "code", "logs", "layers", "patches")
HERE = os.path.dirname(os.path.abspath(__file__)); GATE = os.path.join(HERE, "GATE.json")
WLOCK = os.path.join(M, "logs", "layers", "write", "write.lock")
PARENT = os.path.join(PATCHES, "survival-a0-empty.pt"); PARENT_SHA = "7726510224d659ce565ab022baf63459db426fc64faecc9a615a53e361582d7a"
NAME = "survival-wss-d1.pt"
STEPS, BATCH, LR, SEED, MAX_SECS, BETA, MIN_ACT = 300, 8, 2e-4, 0, 45 * 60, 2.0, 10
VALID_DIGIN_RISE, VALID_ANCHOR_TV = 0.10, 0.10
P_CLIP = 0.05


def sha(f):
    return hashlib.sha256(open(f, "rb").read()).hexdigest()


def rows(name):
    p = os.path.join(ROWS, name)
    return [json.loads(l) for l in open(p, encoding="utf8") if l.strip()] if os.path.exists(p) else []


def q_values(F):
    """Self-normalised IPW mean harm per chosen act (own-distribution propensities, clipped)."""
    num, den, cnt = {}, {}, {}
    for r in F:
        k = r["key"]; p = min(1 - P_CLIP, max(P_CLIP, r["p0"].get(k, 0.0)))
        num[k] = num.get(k, 0.0) + r["harm"] / p; den[k] = den.get(k, 0.0) + 1 / p; cnt[k] = cnt.get(k, 0) + 1
    base = sum(r["harm"] for r in F) / max(1, len(F))
    return {k: (num[k] / den[k] if cnt[k] >= MIN_ACT else base) for k in num}, base, cnt


def target(r, Q, base):
    keys = r["q"]["keys"]; p0 = [max(1e-6, r["q"]["probs"].get(k, 0.0)) for k in keys]
    w = [p * math.exp(-Q.get(k, base) / BETA) for p, k in zip(p0, keys)]; z = sum(w)
    return [x / z for x in w]


def lock():
    if os.path.exists(WLOCK):
        raise SystemExit(f"write.lock held: {open(WLOCK).read()}")
    os.makedirs(os.path.dirname(WLOCK), exist_ok=True)
    json.dump({"by": "whole-survival", "pid": os.getpid(), "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, open(WLOCK, "w"))


def unlock():
    try:
        if json.load(open(WLOCK)).get("by") == "whole-survival":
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

    def probs(self, q, seeds=(1, 2)):
        """Mean over two seeded shuffles (the service averages two shuffled passes), in the question's own key order."""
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
        p = S.probs(r["q"]); out["F"].append(p[r["q"]["keys"].index("dig in")])
    for r in A:
        out["A"].append(S.probs(r["q"]))
    return out


if __name__ == "__main__":
    gate = json.load(open(GATE))
    assert gate["verdict"] == "GO", f"gate verdict {gate['verdict']}: no fit"
    rep_rows = json.load(open(os.path.join(ROWS, "rows-report.json")))
    assert rep_rows["sha"] == gate["rowsSha"], "rows changed after the gate"
    assert sha(PARENT) == PARENT_SHA, "parent a0 bytes changed"
    os.makedirs(OUT, exist_ok=True)
    if os.path.exists(os.path.join(OUT, "fit-report.json")):
        raise SystemExit("fit-report.json exists: the ONE fit already ran")
    random.seed(SEED)
    F, Fd, A, Ad_ = rows("train.jsonl"), rows("dev.jsonl"), rows("anchors-train.jsonl"), rows("anchors-dev.jsonl")
    Q, base, cnt = q_values(F)
    rep = {"parent": {"file": PARENT, "sha": PARENT_SHA}, "gate": {"verdict": gate["verdict"], "rowsSha": gate["rowsSha"]},
           "config": {"steps": STEPS, "batch": BATCH, "lr": LR, "seed": SEED, "beta": BETA, "minAct": MIN_ACT, "pClip": P_CLIP},
           "Q": Q, "Qbase": base, "chosenCounts": cnt, "rows": {"F": len(F), "Fdev": len(Fd), "anchors": len(A), "anchorsDev": len(Ad_)}}
    random.Random(SEED).shuffle(Ad_); Ad_ = Ad_[:200]  # dev anchors scored: a fixed seeded 200 (declared)
    print("data", json.dumps({k: v for k, v in rep.items()}), flush=True)
    lock()
    try:
        import torch
        torch.manual_seed(SEED)
        t0 = time.time(); S = Scorer()
        sys.path.insert(0, CORTEX); import adapter as ad
        Ada = ad.load(S.model, PARENT, name="survivala", trainable=True)
        S.model.eval(); pre = evaluate(S, Fd, Ad_)
        rep["a0"] = {"devDigInMean": sum(pre["F"]) / max(1, len(pre["F"]))}
        print("a0", json.dumps(rep["a0"]), "secs", round(time.time() - t0), flush=True)
        tgt = {r["id"]: target(r, Q, base) for r in F}
        opt = torch.optim.AdamW(Ada.parameters(), lr=LR, weight_decay=0.0); S.model.train(); curve = []; stopped = None; gsteps = 0
        for step in range(1, STEPS + 1):
            if time.time() - t0 > MAX_SECS:
                stopped = f"45-minute cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            for i in range(BATCH):
                r = random.choice(F) if i % 2 == 0 else random.choice(A)
                t = tgt[r["id"]] if i % 2 == 0 else [max(1e-6, r["q"]["probs"].get(k, 0.0)) for k in r["q"]["keys"]]
                z = sum(t); t = [x / z for x in t]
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
        Ada.save(f, {"note": "whole-survival D1: a0 + ONE own-outcome dream (IPW harm-reweighted soft targets on exposed-evening decisions, a0 anchor) — sandbox only, never promoted", "parentSha": PARENT_SHA})
        rep["adapter"] = {"file": f, "sha": sha(f), "norm": round(Ada.norm(), 4)}
        post = evaluate(S, Fd, Ad_)
        rise = sum(post["F"]) / max(1, len(post["F"])) - rep["a0"]["devDigInMean"]
        tv = sum(0.5 * sum(abs(a - b) for a, b in zip(p, q)) for p, q in zip(pre["A"], post["A"])) / max(1, len(pre["A"]))
        finite = all(math.isfinite(x) for x in post["F"]) and all(math.isfinite(x) for p in post["A"] for x in p)
        rep["d1"] = {"devDigInMean": sum(post["F"]) / max(1, len(post["F"]))}
        rep["validity"] = {"shaChanged": rep["adapter"]["sha"] != PARENT_SHA, "finite": finite, "gradAllSteps": gsteps == STEPS and stopped is None,
                           "devDigInRise": round(rise, 4), "devAnchorTV": round(tv, 4), "rise>=0.10": rise >= VALID_DIGIN_RISE, "anchorTV<=0.10": tv <= VALID_ANCHOR_TV}
        rep["validity"]["PASS"] = all(rep["validity"][k] for k in ("shaChanged", "finite", "gradAllSteps", "rise>=0.10", "anchorTV<=0.10"))
        if rep["validity"]["PASS"]:
            shutil.copyfile(f, os.path.join(PATCHES, NAME)); rep["servedCopySha"] = sha(os.path.join(PATCHES, NAME))
        json.dump(rep, open(os.path.join(OUT, "fit-report.json"), "w"), indent=1)
        print("validity", json.dumps(rep["validity"]), flush=True)
    finally:
        unlock()
