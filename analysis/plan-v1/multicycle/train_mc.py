"""MC cycle k: the ONE weight update of this cycle (PROTOCOL.md §5). Derived from fall-retention/train_fall.py (serving-parity Scorer:
the served prompt and letter read-out from the mc-arr code copy, option orders shuffled, KL to soft targets over the shown options,
the parent's LoRA r16 A/B continued as the trainable parameters). Declared differences from FALL's one fit:
  parent   = P_k from STATE.json (lineage tag, sha-checked); candidate tag mc<k>;
  F rows   = accumulated OWN Survival decisions (rows_mc.js); target = p_Pk(q) * exp(-Q(class)/BETA), BETA = 1.0;
             F rows are drawn with probability proportional to (TV(p_Pk, target) + 0.01), a deterministic function of own data;
  anchors  = F1's own Survival questions from FR natural play and S1 arena replay states, distilled to the ORIGINAL F1's
             probabilities (computed once in cycle 1 with F1 loaded, cached with hashes, reused) - limits cumulative drift;
  batch    = 6F + 1A + 1R, 400 steps, AdamW lr 2e-4, clip 1.0, seed 100+k; time stop 110 min; hard cap 120 GPU-min.
Integrity only (no offline efficacy gate): sha changed, all values finite, gradients on every step, no time stop.
Integrity pass -> mc<k> appended to lineage.json (file, sha, parent) and copied (sha-checked) into the mc-arr, mc-ret and mc-nat patches
dirs before any play. Integrity fail -> no registration (the orchestrator stops).
    python train_mc.py <k>      (refuses if fit-report.json for cycle k exists: one fit per cycle)
Takes logs/layers/write/write.lock (by "multicycle"). Requires no mc-* model service on the GPU.
"""
import hashlib, json, math, os, random, shutil, sys, time
M = "C:/Users/hrisch/Documents/minecraft-mind"
HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.join(M, "sandbox", "mc-arr")
CORTEX = os.path.join(HOME, "code", "agent", "src", "cortex")
SERVE = [os.path.join(M, "sandbox", d, "code", "logs", "layers", "patches") for d in ("mc-arr", "mc-nat", "mc-ret")]
WLOCK = os.path.join(M, "logs", "layers", "write", "write.lock")
FALLROWS = os.path.join(M, "sandbox", "fall-arr", "fit", "rows")  # FALL's anchor/replay question files (read only)
CACHE = os.path.join(HOME, "fit", "anchor-cache-f1.json")
STEPS, LR, BETA = 400, 2e-4, 1.0
STEP_STOP_SECS, CAP_A, CAP_R, N_DEV = 110 * 60, 800, 800, 200
F1_SHA = "16b4346089bd57dd24b5e6043a403115af97f28ca656cea59aefe14dedba02a1"


def sha(f):
    return hashlib.sha256(open(f, "rb").read()).hexdigest()


def rows(f):
    return [json.loads(l) for l in open(f, encoding="utf8") if l.strip()]


def norm(v):
    z = sum(v); return [x / z for x in v]


def tv1(p, q):
    return 0.5 * sum(abs(a - b) for a, b in zip(p, q))


def tv(P, Q):
    return sum(tv1(p, q) for p, q in zip(P, Q)) / max(1, len(P))


def lineage():
    f = os.path.join(HERE, "lineage.json")
    return json.load(open(f)) if os.path.exists(f) else {"tags": {}}


BASE = {"f1": ("survival-rg-f1.pt", F1_SHA)}


def ident(tag):
    if tag in BASE:
        return BASE[tag]
    t = lineage()["tags"][tag]; return t["file"], t["sha"]


def lock():
    if os.path.exists(WLOCK):
        raise SystemExit(f"write.lock held: {open(WLOCK).read()}")
    os.makedirs(os.path.dirname(WLOCK), exist_ok=True)
    json.dump({"by": "multicycle", "pid": os.getpid(), "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, open(WLOCK, "w"))


def unlock():
    try:
        if json.load(open(WLOCK)).get("by") == "multicycle":
            os.remove(WLOCK)
    except Exception:
        pass


class Scorer:
    """The served prompt (layer_service.prompt_for from the mc-arr code copy) and letter read-out, with grad (as train_fall.py)."""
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


def mass(keys, p, test):
    return sum(p[i] for i, k in enumerate(keys) if test(k))


if __name__ == "__main__":
    k = int(sys.argv[1]); assert k in (1, 2, 3)
    frozen = json.load(open(os.path.join(HERE, "FROZEN.json")))
    for f, h in frozen["files"].items():
        raw = open(os.path.join(HERE, f), "rb").read()
        assert hashlib.sha256(raw).hexdigest() == h or hashlib.sha256(raw.replace(b"\r\n", b"\n")).hexdigest() == h, f"{f} changed after FROZEN"
    state = json.load(open(os.path.join(HERE, "STATE.json")))
    ptag = state["cycles"][str(k)]["parent"]; pfile, psha = ident(ptag)
    PARENT = os.path.join(HOME, "code", "logs", "layers", "patches", pfile)
    assert sha(PARENT) == psha, f"parent {ptag} bytes do not match lineage"
    OUT = os.path.join(HOME, "fit", f"c{k}"); ROWS = os.path.join(OUT, "rows"); TAG = f"mc{k}"; NAME = f"survival-mc-{TAG}.pt"
    if os.path.exists(os.path.join(OUT, "fit-report.json")):
        raise SystemExit("fit-report.json exists: this cycle's ONE fit already ran")
    assert TAG not in lineage()["tags"], f"{TAG} already registered"
    rep_rows = json.load(open(os.path.join(ROWS, "rows-report.json")))
    SEED = 100 + k; random.seed(SEED)
    F, Fd = rows(os.path.join(ROWS, "train.jsonl")), rows(os.path.join(ROWS, "dev.jsonl"))
    A, Ad = rows(os.path.join(FALLROWS, "anchors-train.jsonl")), rows(os.path.join(FALLROWS, "anchors-dev.jsonl"))
    Rp, Rd = rows(os.path.join(FALLROWS, "replay-train.jsonl")), rows(os.path.join(FALLROWS, "replay-dev.jsonl"))
    for r in F + Fd:
        assert len(r["w"]) == len(r["q"]["keys"]) and all(math.isfinite(x) and x > 0 for x in r["w"]), f"bad weights {r['id']}"
    random.Random(2).shuffle(A); A = A[:CAP_A]
    random.Random(4).shuffle(Rp); Rp = Rp[:CAP_R]
    random.Random(SEED + 1).shuffle(Fd); Fd = Fd[:300]
    random.Random(0).shuffle(Ad); Ad = Ad[:N_DEV]
    random.Random(5).shuffle(Rd); Rd = Rd[:N_DEV]
    rep = {"cycle": k, "tag": TAG, "parent": {"tag": ptag, "file": PARENT, "sha": psha}, "rowsSha": rep_rows["sha"], "critic": rep_rows["critic"]["Q"],
           "config": {"steps": STEPS, "batch": "6F+1A+1R", "lr": LR, "seed": SEED, "beta": BETA, "fSampling": "prop. to TV(p,target)+0.01", "anchorTargets": "F1 (original)", "stopSecs": STEP_STOP_SECS},
           "rows": {"F": len(F), "Fdev": len(Fd), "anchors": len(A), "anchorsDev": len(Ad), "replay": len(Rp), "replayDev": len(Rd)}}
    print("data", json.dumps(rep["rows"]), flush=True)
    lock()
    try:
        import torch
        torch.manual_seed(SEED)
        import subprocess
        def GROUND(sit):
            return json.loads(subprocess.check_output(["node", "-e", "const {groundOf}=require('../fall-retention/rows_fall.js');process.stdout.write(JSON.stringify(groundOf(process.argv[1])))", sit], cwd=HERE))
        t0 = time.time(); S = Scorer()
        sys.path.insert(0, CORTEX); import adapter as ad
        # anchor/replay targets: the ORIGINAL F1's probabilities, computed once (cycle 1) and cached with question hashes
        qh = lambda r: hashlib.sha256(json.dumps(r["q"], sort_keys=True).encode()).hexdigest()[:16]
        cache = json.load(open(CACHE)) if os.path.exists(CACHE) else None
        need = [r for r in A + Rp + Ad + Rd if not cache or r["id"] not in cache["p"] or cache["h"][r["id"]] != qh(r)]
        if need:
            F1F = os.path.join(HOME, "code", "logs", "layers", "patches", "survival-rg-f1.pt"); assert sha(F1F) == F1_SHA
            Af1 = ad.load(S.model, F1F, name="survivala", trainable=False); S.model.eval()
            cache = cache or {"by": "F1", "f1Sha": F1_SHA, "p": {}, "h": {}}
            for r in need:
                cache["p"][r["id"]] = S.probs(r["q"]); cache["h"][r["id"]] = qh(r)
            json.dump(cache, open(CACHE, "w"))
            Af1.detach(); del Af1
        rep["anchorCache"] = {"file": CACHE, "sha": sha(CACHE), "computedNow": len(need), "secs": round(time.time() - t0)}
        print("anchors", json.dumps(rep["anchorCache"]), flush=True)
        Ada = ad.load(S.model, PARENT, name="survivala", trainable=True); S.model.eval()
        ntrain = sum(p.numel() for p in Ada.parameters())
        pre = {"F": [S.probs(r["q"]) for r in Fd], "A": [S.probs(r["q"]) for r in Ad], "R": [S.probs(r["q"]) for r in Rd]}
        Tdev = [norm([p * w for p, w in zip(pp, r["w"])]) for pp, r in zip(pre["F"], Fd)]
        gdev = [GROUND(r["q"]["situation"]) for r in Fd]
        isfall = lambda g: (lambda kk: kk.startswith("walk ") and g.get(kk[5:]) == "fall")
        islevel = lambda g: (lambda kk: kk.startswith("walk ") and g.get(kk[5:]) == "level")
        passive = lambda kk: kk in ("stay", "nothing")
        def desc(P):
            return {"fallMass": sum(mass(r["q"]["keys"], p, isfall(g)) for r, p, g in zip(Fd, P, gdev)) / max(1, len(Fd)),
                    "levelWalkMass": sum(mass(r["q"]["keys"], p, islevel(g)) for r, p, g in zip(Fd, P, gdev)) / max(1, len(Fd)),
                    "passiveMass": sum(mass(r["q"]["keys"], p, passive) for r, p in zip(Fd, P)) / max(1, len(Fd)),
                    "fallArgmax": sum(1 for r, p, g in zip(Fd, P, gdev) if isfall(g)(r["q"]["keys"][max(range(len(p)), key=lambda i: p[i])])) / max(1, len(Fd))}
        f1dev = {"A": [cache["p"][r["id"]] for r in Ad], "R": [cache["p"][r["id"]] for r in Rd]}
        tgt = {}; pr = {}
        for r in F:
            p = S.probs(r["q"]); t = norm([x * w for x, w in zip(p, r["w"])]); tgt[r["id"]] = t; pr[r["id"]] = tv1(p, t) + 0.01
        atg = {r["id"]: cache["p"][r["id"]] for r in A}
        rtg = {r["id"]: cache["p"][r["id"]] for r in Rp}
        rep["parentStats"] = {"devTVtoTarget": tv(pre["F"], Tdev), "dev": desc(pre["F"]), "devTarget": desc(Tdev), "anchorDevTVvsF1": tv(pre["A"], f1dev["A"]), "replayDevTVvsF1": tv(pre["R"], f1dev["R"]),
                              "trainTVtoTargetMean": sum(pr.values()) / max(1, len(pr)) - 0.01, "targetsSecs": round(time.time() - t0), "trainableParams": ntrain}
        print("parent", json.dumps(rep["parentStats"]), flush=True)
        for v in list(tgt.values()) + list(atg.values()) + list(rtg.values()):
            assert all(math.isfinite(x) for x in v) and abs(sum(v) - 1) < 1e-3, "invalid target"
        Fw = [pr[r["id"]] for r in F]
        opt = torch.optim.AdamW(Ada.parameters(), lr=LR, weight_decay=0.0); S.model.train()
        curve = []; stopped = None; gsteps = 0; badLoss = 0; skipped = 0; drawn = {}
        for step in range(1, STEPS + 1):
            if time.time() - t0 > STEP_STOP_SECS:
                stopped = f"time cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            for i in range(8):
                if i < 6:
                    r = random.choices(F, weights=Fw)[0]; t = tgt[r["id"]]; drawn[r["cls"]] = drawn.get(r["cls"], 0) + 1
                elif i == 6:
                    r = random.choice(A); t = atg[r["id"]]
                else:
                    r = random.choice(Rp); t = rtg[r["id"]]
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
        S.model.eval(); rep.update({"curve": curve, "stopped": stopped, "trainSecs": round(time.time() - t0), "gpuMinutes": round((time.time() - t0) / 60, 1), "stepsWithGradient": gsteps, "badLoss": badLoss, "skippedZeroMassRows": skipped, "drawnFByClass": drawn})
        os.makedirs(OUT, exist_ok=True); f = os.path.join(OUT, NAME)
        Ada.save(f, {"note": f"MC {TAG}: {ptag} + ONE own-experience update (cycle {k}; accumulated own Survival decisions, damage/death/progress critic; F1 natural-play and S1-arena-state anchors distilled to original F1) - sandbox only, never promoted", "parentSha": psha})
        rep["adapter"] = {"file": f, "sha": sha(f), "norm": round(Ada.norm(), 4)}
        post = {"F": [S.probs(r["q"]) for r in Fd], "A": [S.probs(r["q"]) for r in Ad], "R": [S.probs(r["q"]) for r in Rd]}
        finite = all(math.isfinite(x) for kk in post for p in post[kk] for x in p)
        rep["candidateStats"] = {"devTVtoTarget": tv(post["F"], Tdev), "devTowardTarget": 1 - tv(post["F"], Tdev) / max(1e-9, rep["parentStats"]["devTVtoTarget"]), "dev": desc(post["F"]),
                                 "anchorDevTVvsParent": tv(pre["A"], post["A"]), "replayDevTVvsParent": tv(pre["R"], post["R"]), "anchorDevTVvsF1": tv(post["A"], f1dev["A"]), "replayDevTVvsF1": tv(post["R"], f1dev["R"])}
        rep["integrity"] = {"shaChanged": rep["adapter"]["sha"] != psha, "finite": finite and badLoss == 0, "gradAllSteps": gsteps == STEPS and stopped is None, "withinCap": (time.time() - t0) <= 120 * 60}
        rep["integrity"]["PASS"] = all(rep["integrity"].values())
        if rep["integrity"]["PASS"]:
            rep["servedCopies"] = {}
            for d in SERVE:
                os.makedirs(d, exist_ok=True); dst = os.path.join(d, NAME)
                assert not os.path.exists(dst), f"{dst} exists (never overwrite)"
                shutil.copyfile(f, dst); rep["servedCopies"][d] = sha(dst)
                assert rep["servedCopies"][d] == rep["adapter"]["sha"], "served copy sha mismatch"
            lin = lineage(); lin.setdefault("tags", {})[TAG] = {"file": NAME, "sha": rep["adapter"]["sha"], "parent": ptag, "parentSha": psha, "cycle": k, "source": os.path.relpath(f, M).replace("\\", "/"), "registeredAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
            json.dump(lin, open(os.path.join(HERE, "lineage.json"), "w"), indent=1)
        json.dump(rep, open(os.path.join(OUT, "fit-report.json"), "w"), indent=1)
        print("integrity", json.dumps(rep["integrity"]), json.dumps(rep["candidateStats"]), flush=True)
    finally:
        unlock()
