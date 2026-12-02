"""RG Stage C: the ONE follow-up update (PROTOCOL.md §12). Derived from experience-update/train_exu.py (serving-parity Scorer,
four fixed option orders, KL to soft targets over the shown options, LoRA continued from the parent, 300 steps, batch 4F+2A+2R).
Differences (declared in §12): parent = D (EXU candidate, sha 7a396582...); F rows = D's OWN Stage A threat-state Survival decisions
(rows_f.js; unweighted 1-tick health-drop critic, death windows excluded); atomic anchors distilled to D's own probabilities;
arena replay anchors distilled to S1's probabilities (S1 = the owner of the arena skill whose retention is tested);
integrity checks only (no offline efficacy gate); integrity pass -> the candidate is copied (sha-checked) into the rg and rg-ret
patches dirs as survival-rg-f1.pt and its sha is registered in F-FROZEN.json (candidateSha) before any play.
    python train_f.py      (refuses if fit-report.json exists: one fit)
Takes logs/layers/write/write.lock (by retention-gameplay). Requires that no rg/rg-ret service holds the GPU.
"""
import hashlib, json, math, os, random, shutil, sys, time
M = "C:/Users/hrisch/Documents/minecraft-mind"
HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.join(M, "sandbox", "rg"); ROWS = os.path.join(HOME, "f1", "rows"); OUT = os.path.join(HOME, "f1", "fit")
CORTEX = os.path.join(HOME, "code", "agent", "src", "cortex")
SERVE = [os.path.join(HOME, "code", "logs", "layers", "patches"), os.path.join(M, "sandbox", "rg-ret", "code", "logs", "layers", "patches")]
WLOCK = os.path.join(M, "logs", "layers", "write", "write.lock")
PARENT = os.path.join(M, "sandbox", "exu", "fit", "survival-exu-d1.pt"); PARENT_SHA = "7a3965827fbbd1dc5d48d665dc2577357c12f40ebe16de29871a07996475c965"
S1 = os.path.join(M, "sandbox", "sp4", "frozen", "S1-survival-sp3-a1.pt"); S1_SHA = "3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c"
NAME = "survival-rg-f1.pt"
STEPS, LR, SEED = 300, 2e-4, 0
MAX_SECS, STEP_STOP_SECS = 120 * 60, 110 * 60
CAP_F, CAP_A, CAP_R, N_DEV = 1200, 800, 800, 200


def sha(f):
    return hashlib.sha256(open(f, "rb").read()).hexdigest()


def rows(name):
    return [json.loads(l) for l in open(os.path.join(ROWS, name), encoding="utf8") if l.strip()]


def norm(v):
    z = sum(v); return [x / z for x in v]


def tv(P, Q):
    return sum(0.5 * sum(abs(a - b) for a, b in zip(p, q)) for p, q in zip(P, Q)) / max(1, len(P))


def lock():
    if os.path.exists(WLOCK):
        raise SystemExit(f"write.lock held: {open(WLOCK).read()}")
    json.dump({"by": "retention-gameplay", "pid": os.getpid(), "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, open(WLOCK, "w"))


def unlock():
    try:
        if json.load(open(WLOCK)).get("by") == "retention-gameplay":
            os.remove(WLOCK)
    except Exception:
        pass


class Scorer:
    """The served prompt (layer_service.prompt_for from the rg code copy) and letter read-out, with grad (as train_exu.py)."""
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
            lp = self.logprobs(q, order).exp().tolist()
            for pos, i in enumerate(order[:len(lp)]):
                tot[i] += lp[pos] / len(seeds)
        return tot


def passive(keys, t, p):
    return sum(t[i] - p[i] for i, a in enumerate(keys) if a in ("stay", "nothing"))


if __name__ == "__main__":
    frozen = json.load(open(os.path.join(HERE, "F-FROZEN.json")))
    for f, h in frozen["files"].items():
        assert sha(os.path.join(HERE, f)) == h, f"{f} changed after F-FROZEN"
    rep_rows = json.load(open(os.path.join(ROWS, "rows-report.json")))
    assert sha(PARENT) == PARENT_SHA, "parent D bytes changed"; assert sha(S1) == S1_SHA, "S1 bytes changed"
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
    rep = {"parent": {"file": PARENT, "sha": PARENT_SHA}, "replayTeacher": {"file": S1, "sha": S1_SHA}, "rowsSha": rep_rows["sha"], "critic": rep_rows["critic"],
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
        # S1's arena answers (replay targets): S1's parameters swapped in temporarily, then D's restored and verified.
        Ada.load_params(torch.load(S1, map_location="cpu"))
        rtg = {r["id"]: S.probs(r["q"]) for r in Rp}; preS1R = [S.probs(r["q"]) for r in Rd]
        Ada.load_params(torch.load(PARENT, map_location="cpu"))
        with torch.no_grad():
            dstate = torch.load(PARENT, map_location="cpu")["params"]
            assert all(torch.equal(Ada.params[k][0].detach().cpu(), A_.float()) and torch.equal(Ada.params[k][1].detach().cpu(), B_.float()) for k, (A_, B_) in dstate.items()), "D not restored"
        pre = {"F": [S.probs(r["q"]) for r in Fd], "A": [S.probs(r["q"]) for r in Ad], "R": [S.probs(r["q"]) for r in Rd]}
        Tdev = [norm([p * w for p, w in zip(pp, r["w"])]) for pp, r in zip(pre["F"], Fd)]
        tgt = {}
        for r in F:
            p = S.probs(r["q"]); tgt[r["id"]] = norm([x * w for x, w in zip(p, r["w"])])
        atg = {r["id"]: S.probs(r["q"]) for r in A}
        rep["D"] = {"devTVtoTarget": tv(pre["F"], Tdev), "devPassiveShift": sum(passive(r["q"]["keys"], t, p) for r, t, p in zip(Fd, Tdev, pre["F"])) / max(1, len(Fd)),
                    "replayDevTVvsS1": tv(pre["R"], preS1R), "targetsSecs": round(time.time() - t0)}
        print("D", json.dumps(rep["D"]), flush=True)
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
                shown = order[:lp.shape[0]]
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
        Ada.save(f, {"note": "RG F1: EXU D + ONE on-policy own-consequence update (D's own Stage A threat-state decisions, 1-tick health-drop class critic, deaths excluded; D non-threat and S1-arena distillation anchors) - sandbox only, never promoted", "parentSha": PARENT_SHA})
        rep["adapter"] = {"file": f, "sha": sha(f), "norm": round(Ada.norm(), 4)}
        post = {"F": [S.probs(r["q"]) for r in Fd], "A": [S.probs(r["q"]) for r in Ad], "R": [S.probs(r["q"]) for r in Rd]}
        finite = all(math.isfinite(x) for k in post for p in post[k] for x in p)
        rep["F1"] = {"devTVtoTarget": tv(post["F"], Tdev), "devTowardTarget": 1 - tv(post["F"], Tdev) / max(1e-9, rep["D"]["devTVtoTarget"]),
                     "devAnchorTVvsD": tv(pre["A"], post["A"]), "replayDevTVvsD": tv(pre["R"], post["R"]), "replayDevTVvsS1": tv(post["R"], preS1R),
                     "devPassiveShiftActual": sum(passive(r["q"]["keys"], q, p) for r, q, p in zip(Fd, post["F"], pre["F"])) / max(1, len(Fd))}
        rep["integrity"] = {"shaChanged": rep["adapter"]["sha"] != PARENT_SHA, "finite": finite and badLoss == 0, "gradAllSteps": gsteps == STEPS and stopped is None}
        rep["integrity"]["PASS"] = all(rep["integrity"].values())
        if rep["integrity"]["PASS"]:
            rep["servedCopies"] = {}
            for d in SERVE:
                shutil.copyfile(f, os.path.join(d, NAME)); rep["servedCopies"][d] = sha(os.path.join(d, NAME))
                assert rep["servedCopies"][d] == rep["adapter"]["sha"], "served copy sha mismatch"
        json.dump(rep, open(os.path.join(OUT, "fit-report.json"), "w"), indent=1)
        print("integrity", json.dumps(rep["integrity"]), json.dumps(rep["F1"]), flush=True)
    finally:
        unlock()
