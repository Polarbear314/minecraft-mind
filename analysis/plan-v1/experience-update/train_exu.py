"""EXU: the ONE experience-to-weight update (PROTOCOL.md §3). Derived from model-directed-loop/train_mdl.py (serving-parity
Scorer, four fixed option orders, KL to soft targets, LoRA continued from the parent). Differences: parent = S1; F rows = threat-state
Survival decisions with the 1-tick own-consequence critic weights (rows_exu.js); anchors = non-threat Survival questions AND S1's own
arena questions (replay), both distilled to S1's own probabilities; no gate prerequisite; 120-min GPU cap.
    python train_exu.py            (refuses if fit-report.json exists: one fit)
Takes logs/layers/write/write.lock (by experience-update). Requires that no EXU/MDL service holds the GPU.
"""
import hashlib, json, math, os, random, shutil, sys, time
M = "C:/Users/hrisch/Documents/minecraft-mind"
HOME = os.path.join(M, "sandbox", "exu"); ROWS = os.path.join(HOME, "rows"); OUT = os.path.join(HOME, "fit")
CORTEX = os.path.join(HOME, "code", "agent", "src", "cortex"); PATCHES = os.path.join(HOME, "code", "logs", "layers", "patches")
WLOCK = os.path.join(M, "logs", "layers", "write", "write.lock")
PARENT = os.path.join(M, "sandbox", "sp4", "frozen", "S1-survival-sp3-a1.pt"); PARENT_SHA = "3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c"
NAME = "survival-exu-d1.pt"
STEPS, LR, SEED = 300, 2e-4, 0
MAX_SECS, STEP_STOP_SECS = 120 * 60, 110 * 60
CAP_F, CAP_A, CAP_R, N_DEV = 1200, 800, 800, 200
VALID_TOWARD, VALID_TV = 0.25, 0.15


def sha(f):
    return hashlib.sha256(open(f, "rb").read()).hexdigest()


def rows(name):
    p = os.path.join(ROWS, name)
    return [json.loads(l) for l in open(p, encoding="utf8") if l.strip()]


def norm(v):
    z = sum(v); return [x / z for x in v]


def tv1(p, q):
    return 0.5 * sum(abs(a - b) for a, b in zip(p, q))


def tv(P, Q):
    return sum(tv1(p, q) for p, q in zip(P, Q)) / max(1, len(P))


def lock():
    if os.path.exists(WLOCK):
        raise SystemExit(f"write.lock held: {open(WLOCK).read()}")
    os.makedirs(os.path.dirname(WLOCK), exist_ok=True)
    json.dump({"by": "experience-update", "pid": os.getpid(), "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, open(WLOCK, "w"))


def unlock():
    try:
        if json.load(open(WLOCK)).get("by") == "experience-update":
            os.remove(WLOCK)
    except Exception:
        pass


class Scorer:
    """The served prompt (layer_service.prompt_for from the EXU code copy) and letter read-out, with grad."""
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
            return self.torch.log_softmax(ll, -1)

    def probs(self, q, seeds=(1, 2, 3, 4)):
        n = len(q["keys"]); tot = [0.0] * n
        for s in seeds:
            order = list(range(n)); random.Random(s).shuffle(order)
            lp = self.logprobs(q, order).exp().tolist()  # the service shows at most len(LETTERS) options (Amendment 1)
            for pos, i in enumerate(order[:len(lp)]):
                tot[i] += lp[pos] / len(seeds)
        return tot


def passive(keys, t, p):
    return sum(t[i] - p[i] for i, a in enumerate(keys) if a in ("stay", "nothing"))


if __name__ == "__main__":
    rep_rows = json.load(open(os.path.join(ROWS, "rows-report.json")))
    assert sha(PARENT) == PARENT_SHA, "parent S1 bytes changed"
    os.makedirs(OUT, exist_ok=True)
    if os.path.exists(os.path.join(OUT, "fit-report.json")):
        raise SystemExit("fit-report.json exists: the ONE fit already ran")
    random.seed(SEED)
    F, Fd = rows("train.jsonl"), rows("dev.jsonl")
    A, Ad = rows("anchors-train.jsonl"), rows("anchors-dev.jsonl")
    Rp, Rd = rows("replay-train.jsonl"), rows("replay-dev.jsonl")
    for r in F + Fd:
        assert len(r["w"]) == len(r["q"]["keys"]) and all(math.isfinite(x) and x > 0 for x in r["w"]), f"bad weights {r['id']}"
    random.Random(SEED + 3).shuffle(F); F = F[:CAP_F]
    random.Random(SEED + 2).shuffle(A); A = A[:CAP_A]
    random.Random(SEED + 4).shuffle(Rp); Rp = Rp[:CAP_R]
    random.Random(SEED + 1).shuffle(Fd); Fd = Fd[:300]
    random.Random(SEED).shuffle(Ad); Ad = Ad[:N_DEV]
    random.Random(SEED + 5).shuffle(Rd); Rd = Rd[:N_DEV]
    rep = {"parent": {"file": PARENT, "sha": PARENT_SHA}, "rowsSha": rep_rows["sha"], "critic": rep_rows["critic"],
           "config": {"steps": STEPS, "batch": "4F+2A+2R", "lr": LR, "seed": SEED, "beta": rep_rows["rule"]["BETA"], "capSecs": MAX_SECS},
           "rows": {"F": len(F), "Fdev": len(Fd), "anchors": len(A), "anchorsDev": len(Ad), "replay": len(Rp), "replayDev": len(Rd)}}
    print("data", json.dumps(rep["rows"]), flush=True)
    lock()
    try:
        import torch
        torch.manual_seed(SEED)
        t0 = time.time(); S = Scorer()
        sys.path.insert(0, CORTEX); import adapter as ad
        Ada = ad.load(S.model, PARENT, name="survivala", trainable=True)
        S.model.eval()
        pre = {"F": [S.probs(r["q"]) for r in Fd], "A": [S.probs(r["q"]) for r in Ad], "R": [S.probs(r["q"]) for r in Rd]}
        Tdev = [norm([p * w for p, w in zip(pp, r["w"])]) for pp, r in zip(pre["F"], Fd)]
        tgt = {}
        for r in F:
            p = S.probs(r["q"]); tgt[r["id"]] = norm([x * w for x, w in zip(p, r["w"])])
        atg = {r["id"]: S.probs(r["q"]) for r in A}
        rtg = {r["id"]: S.probs(r["q"]) for r in Rp}
        rep["S1"] = {"devTVtoTarget": tv(pre["F"], Tdev), "devHeadroomTV": tv(pre["F"], Tdev),
                     "devPassiveShift": sum(passive(r["q"]["keys"], t, p) for r, t, p in zip(Fd, Tdev, pre["F"])) / max(1, len(Fd)),
                     "targetsSecs": round(time.time() - t0)}
        print("S1", json.dumps(rep["S1"]), flush=True)
        for v in list(tgt.values()) + list(atg.values()) + list(rtg.values()):
            assert all(math.isfinite(x) for x in v) and abs(sum(v) - 1) < 1e-3, "invalid target"
        opt = torch.optim.AdamW(Ada.parameters(), lr=LR, weight_decay=0.0); S.model.train()
        curve = []; stopped = None; gsteps = 0; badLoss = 0; skipped = 0
        for step in range(1, STEPS + 1):
            if time.time() - t0 > STEP_STOP_SECS:
                stopped = f"time cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            for i in range(8):
                src, tg = ((F, tgt) if i < 4 else (A, atg) if i < 6 else (Rp, rtg))
                r = random.choice(src); t = tg[r["id"]]
                order = list(range(len(r["q"]["keys"]))); random.shuffle(order)
                lp = S.logprobs(r["q"], order, grad=True)
                shown = order[:lp.shape[0]]  # Amendment 1: KL over the options the served prompt shows, target renormalised on them
                z = sum(t[j] for j in shown)
                if not z > 1e-9:
                    skipped += 1; continue
                tt = torch.tensor([t[j] / z for j in shown], device=lp.device)
                l = (tt * (torch.log(tt.clamp_min(1e-9)) - lp)).sum()
                if not math.isfinite(l.item()) or l.item() < -1e-4:
                    badLoss += 1
                (l / 8).backward(); tot += l.item()
            gn = float(torch.nn.utils.clip_grad_norm_(Ada.parameters(), 1.0)); opt.step(); gsteps += int(gn > 0 and math.isfinite(gn))
            if step % 25 == 0:
                curve.append({"step": step, "kl": round(tot / 8, 4), "gradNorm": round(gn, 3), "norm": round(Ada.norm(), 3), "secs": round(time.time() - t0)}); print(curve[-1], flush=True)
        S.model.eval(); rep.update({"curve": curve, "stopped": stopped, "trainSecs": round(time.time() - t0), "stepsWithGradient": gsteps, "badLoss": badLoss, "skippedZeroMassRows": skipped})
        f = os.path.join(OUT, NAME)
        Ada.save(f, {"note": "EXU D1: S1 + ONE own-consequence update (1-tick IPW harm critic soft targets on atomic threat-state Survival decisions; non-threat and S1-arena self-distillation anchors) - sandbox only, never promoted", "parentSha": PARENT_SHA})
        rep["adapter"] = {"file": f, "sha": sha(f), "norm": round(Ada.norm(), 4)}
        post = {"F": [S.probs(r["q"]) for r in Fd], "A": [S.probs(r["q"]) for r in Ad], "R": [S.probs(r["q"]) for r in Rd]}
        toward = 1 - tv(post["F"], Tdev) / max(1e-9, rep["S1"]["devTVtoTarget"])
        finite = all(math.isfinite(x) for k in post for p in post[k] for x in p)
        rep["D1"] = {"devTVtoTarget": tv(post["F"], Tdev), "devAnchorTV": tv(pre["A"], post["A"]), "replayDevTV": tv(pre["R"], post["R"]),
                     "devPassiveShiftActual": sum(passive(r["q"]["keys"], q, p) for r, q, p in zip(Fd, post["F"], pre["F"])) / max(1, len(Fd))}
        rep["validity"] = {"shaChanged": rep["adapter"]["sha"] != PARENT_SHA, "finite": finite and badLoss == 0, "gradAllSteps": gsteps == STEPS and stopped is None,
                           "devTowardTarget": round(toward, 4), "toward>=0.25": toward >= VALID_TOWARD,
                           "anchorTV<=0.15": rep["D1"]["devAnchorTV"] <= VALID_TV, "replayTV<=0.15": rep["D1"]["replayDevTV"] <= VALID_TV}
        rep["validity"]["PASS"] = all(rep["validity"][k] for k in ("shaChanged", "finite", "gradAllSteps", "toward>=0.25", "anchorTV<=0.15", "replayTV<=0.15"))
        if rep["validity"]["PASS"]:
            shutil.copyfile(f, os.path.join(PATCHES, NAME)); rep["servedCopySha"] = sha(os.path.join(PATCHES, NAME))
        json.dump(rep, open(os.path.join(OUT, "fit-report.json"), "w"), indent=1)
        print("validity", json.dumps(rep["validity"]), flush=True)
    finally:
        unlock()
