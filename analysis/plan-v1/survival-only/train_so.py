"""SO trainer (Survival-only approved mission 12-06): DERIVED by survival-only/make_so.js from survival-retention/train_sr.py (asserted
substitutions): home sandbox/so-arr, lineage-so.json, write.lock by "survival-only", adapter survival-so-<tag>.pt, arm R only (6 own REAL
Survival rows per step + 1 Survival anchor + 1 threat anchor, anchors distilled to the parent), Gather natural anchors used only for the
isolation check (dev). Everything else unchanged. SR docstring follows.
SR trainer: DERIVED by survival-retention/make_sr_train.py from post-retention/train_pr.py. Changes: home sandbox/sr-arr,
lineage-sr.json, write.lock by "survival-retention", and ROLE-SCOPED to SURVIVAL: only the Survival adapter is trainable (Gather loaded
frozen; its file and sha carried into the new tag; isolation checked on Gather dev + Gather natural-anchor dev questions); rows restricted
to role survival; per step 1 Survival anchor + 1 threat anchor (hostile-in-view Survival questions), both distilled to the parent.
Integrity: Survival sha changed, Gather unchanged (file sha equal AND max TV < 1e-3), finite, gradients on every step, <= 120 GPU-min.
PR docstring follows.
PR trainer: DERIVED by post-retention/make_pr.js from dream-retention/train_dr.py. Changes: home sandbox/pr-arr, lineage-pr.json,
write.lock by "post-retention", and ROLE-SCOPED: only the Gather adapter is trainable (Survival loaded frozen; its file and sha carried
into the new tag; isolation checked on Survival dev questions); rows restricted to role gather; per step 1 Gather anchor (no Survival anchor,
as no Survival weight moves). Integrity: Gather sha changed, Survival unchanged (file sha equal AND max TV < 1e-3), finite, gradients on
every step, <= 120 GPU-min. DR docstring follows.
DR (dream-retention; DERIVED by make_dr_train.js from grounded-dream/train_gd.py: home sandbox/dr-arr, lineage-dr.json,
served files *-dr-<tag>.pt, write.lock by "dream-retention"; nothing else changed). GD docstring follows.
GD: ONE joint weight update of the creature's Survival and Gather adapters (PROTOCOL.md section 6). Derived from multicycle/train_mc.py
(serving-parity scorer: the served prompt and letter read-out from the gd-arr code copy, option orders shuffled, KL to soft targets over the
shown options, LoRA r16 A/B continued from the parent as the trainable parameters). Gather is scored through its served view: the gather-v5
MLP patch hooks + its adapter, gated on view 'gathera'; Survival through its adapter on view 'survivala'. Make is not touched.
Arms (equal compute: same steps, rows per step, anchors, lr, seed):
  R (replay): 6 own REAL rows per step (accumulated own decisions, both roles), targets p_parent * exp(-Q(class)/BETA);
  D (dream):  3 own REAL rows + 3 DREAM rows per step; dream targets p_parent * exp(-value/BETA), value = MEASURED probe outcome per option
              (critic Q only for shown options without a valid probe).
  Rows drawn with probability proportional to (TV(p_parent, target) + 0.01) within their pool (as MC). Anchors per step: 1 Survival question
  (FALL's F1 natural-play / S1-arena questions) + 1 Gather question (natural-world Gather questions from MC's natural stage, worlds 1204901-905;
  dev 906-910), each distilled to the PARENT's own probabilities (limits drift; computed once per parent and cached with question hashes).
Integrity only (no offline efficacy gate): both shas changed, all values finite, gradients on every step, no time stop, <= 120 GPU-min.
Pass -> the tag is registered in lineage-gd.json and its two files copied (sha-checked, never overwritten) into the gd-arr patches dir.
    python train_gd.py <cycle> <R|D> <parentTag> <newTag>     (refuses if this tag's fit-report exists)
Takes logs/layers/write/write.lock (by "grounded-dream"). Requires no model service on the GPU.
"""
import glob, hashlib, json, math, os, random, re, shutil, sys, time
M = "C:/Users/hrisch/Documents/minecraft-mind"
HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.join(M, "sandbox", "so-arr")
CORTEX = os.path.join(HOME, "code", "agent", "src", "cortex")
PATCHES = os.path.join(HOME, "code", "logs", "layers", "patches")
WLOCK = os.path.join(M, "logs", "layers", "write", "write.lock")
FALLROWS = os.path.join(M, "sandbox", "fall-arr", "fit", "rows")
NAT = os.path.join(M, "sandbox", "mc-nat", "runs", "nat")
EVALP = os.path.join(M, "sandbox", "pr-arr", "runs", "evalP")  # SR: threat anchors (questions only; no outcome is used)
V5_SHA = "e04be66a4f263b6fa478cd49c366680ad0c20e7ee69c011d6a9ffb33191e3fd4"
STEPS, LR, BETA, CAP_A, N_DEV = 300, 1e-4, 2.0, 300, 100  # lr 1e-4 (pre-freeze smoke: Gather natural-anchor TV .42 after 10 steps at 2e-4)
STOP_SECS = 110 * 60
VIEW = {"survival": "survivala", "gather": "gathera"}


def sha(f):
    return hashlib.sha256(open(f, "rb").read()).hexdigest()


def rows(f):
    return [json.loads(l) for l in open(f, encoding="utf8") if l.strip()] if os.path.exists(f) else []


def norm(v):
    z = sum(v); return [x / z for x in v]


def tv1(p, q):
    return 0.5 * sum(abs(a - b) for a, b in zip(p, q))


def lineage():
    return json.load(open(os.path.join(HERE, "lineage-so.json")))


def lock():
    if os.path.exists(WLOCK):
        raise SystemExit(f"write.lock held: {open(WLOCK).read()}")
    os.makedirs(os.path.dirname(WLOCK), exist_ok=True)
    json.dump({"by": "survival-only", "pid": os.getpid(), "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, open(WLOCK, "w"))


def unlock():
    try:
        if json.load(open(WLOCK)).get("by") == "survival-only":
            os.remove(WLOCK)
    except Exception:
        pass


def gather_anchors():
    """Natural-world Gather questions (MC natural stage), world-split: 1204901-905 train, 906-910 dev; deduplicated; seeded sample."""
    out = {"train": [], "dev": []}; seen = set()
    for f in sorted(glob.glob(os.path.join(NAT, "nat-*", "logs", "questions-*.jsonl"))):
        world = int(os.path.basename(os.path.dirname(os.path.dirname(f))).split("-")[1])
        split = "train" if world <= 1204905 else "dev"
        for q in rows(f):
            if q.get("layer") != "gather" or len(q.get("keys", [])) < 2:
                continue
            h = hashlib.sha256((q["situation"] + "|" + "|".join(q["keys"])).encode()).hexdigest()[:16]
            if h in seen:
                continue
            seen.add(h)
            out[split].append({"id": f"ga-{world}-{q['ts']}", "role": "gather", "q": {"job": q["job"], "situation": q["situation"], "memories": q.get("memories", []), "keys": q["keys"], "acts": q["acts"]}})
    random.Random(7).shuffle(out["train"]); random.Random(8).shuffle(out["dev"])
    return out["train"][:CAP_A], out["dev"][:N_DEV]


def threat_anchors():
    """SR: Survival questions with a hostile in view ('Hostile:' in the situation) from PR evalP Z episodes of arms C0 and P0 (both serve
    survival-mc-mc3.pt, the parent's Survival file). Seed split: pz01-08 train, pz09-12 dev. Deduplicated; seeded sample. Targets are the
    parent's own probabilities (preservation of the zombie-field behaviour), never an outcome."""
    out = {"train": [], "dev": []}; seen = set()
    for f in sorted(glob.glob(os.path.join(EVALP, "evalP-Z-pz*-*", "logs", "questions-*.jsonl"))):
        ep = os.path.basename(os.path.dirname(os.path.dirname(f)))
        if ep.split("-")[-1] not in ("C0", "P0"):
            continue
        split = "train" if int(ep.split("-")[2][2:]) <= 8 else "dev"
        for q in rows(f):
            if q.get("layer") != "survival" or "Hostile:" not in q.get("situation", "") or len(q.get("keys", [])) < 2:
                continue
            h = hashlib.sha256((q["situation"] + "|" + "|".join(q["keys"])).encode()).hexdigest()[:16]
            if h in seen:
                continue
            seen.add(h)
            out[split].append({"id": f"ta-{ep}-{q['ts']}", "role": "survival", "q": {"job": q["job"], "situation": q["situation"], "memories": q.get("memories", []), "keys": q["keys"], "acts": q["acts"]}})
    random.Random(17).shuffle(out["train"]); random.Random(18).shuffle(out["dev"])
    return out["train"][:CAP_A], out["dev"][:N_DEV]


def wood_dist(sit):
    m = re.search(r"Nearest wood: [^.]*?(\d+) blocks?", sit)
    return int(m.group(1)) if m else None


class Scorer:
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
        # Gather's served MLP patch (gather-v5.pt), gated on the gathera view exactly as layer_service.apply_patch does
        f = os.path.join(PATCHES, "gather-v5.pt"); assert sha(f) == V5_SHA, "gather-v5.pt changed"
        p = torch.load(f); self.v5 = []
        for part in p["parts"]:
            ci = torch.tensor(part["cols"], device="cuda"); dW = part["dW"].half().cuda()
            mlp = self.model.model.layers[part["layer"]].mlp
            self.v5.append(mlp.down_proj.register_forward_hook(lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T if self.L.get("active") == "gathera" else out))

    def logprobs(self, q, order, view, grad=False):
        self.L["active"] = view
        req = {"job": q["job"], "situation": q["situation"], "memories": q["memories"], "acts": [q["acts"][i] for i in order]}
        text, n = self.LS.prompt_for("gather", req)
        ids = self.tok(text, return_tensors="pt").to("cuda")
        ctx = self.torch.enable_grad() if grad else self.torch.no_grad()
        with ctx:
            logits = self.model(**ids).logits[0, -1].float()
            ll = logits[self.torch.tensor(self.L["letters"][:n], device=logits.device)]
            return self.torch.log_softmax(ll, -1)

    def probs(self, q, view, seeds=(1, 2, 3, 4)):
        n = len(q["keys"]); tot = [0.0] * n
        for s in seeds:
            order = list(range(n)); random.Random(s).shuffle(order)
            lp = self.logprobs(q, order, view).exp().tolist()
            for pos, i in enumerate(order[:len(lp)]):
                tot[i] += lp[pos] / len(seeds)
        return tot


def mass(keys, p, test):
    return sum(p[i] for i, k in enumerate(keys) if test(k))


if __name__ == "__main__":
    k, arm, ptag, tag = int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
    assert arm == "R", "SO: own real rows only (no dream arm)"
    SMOKE = os.environ.get("GD_SMOKE") == "1"  # pre-freeze pipeline check only: 10 steps, nothing registered or served
    if SMOKE:
        STEPS = 10
    frozen = json.load(open(os.path.join(HERE, "FROZEN.json"))) if not SMOKE else {"files": {}}
    for f, h in frozen["files"].items():
        raw = open(os.path.join(HERE, f), "rb").read()
        assert hashlib.sha256(raw).hexdigest() == h or hashlib.sha256(raw.replace(b"\r\n", b"\n")).hexdigest() == h, f"{f} changed after FROZEN"
    lin = lineage(); P = lin["tags"][ptag]
    for r in ("survival", "gather"):
        assert sha(os.path.join(PATCHES, P[r]["file"])) == P[r]["sha"], f"parent {ptag} {r} bytes do not match lineage"
    assert tag not in lin["tags"], f"{tag} already registered"
    OUT = os.path.join(HOME, "fit", f"c{k}", tag); ROWS = os.path.join(HOME, "fit", f"c{k}", "rows")
    if os.path.exists(os.path.join(OUT, "fit-report.json")):
        raise SystemExit("fit-report.json exists: this tag's ONE fit already ran")
    os.makedirs(OUT, exist_ok=True)
    rr = json.load(open(os.path.join(ROWS, "rows-report.json")))
    SEED = 300 + k; random.seed(SEED)
    F, Fd, Dr = rows(os.path.join(ROWS, "real-train.jsonl")), rows(os.path.join(ROWS, "real-dev.jsonl")), rows(os.path.join(ROWS, "dream.jsonl"))
    FdAll = list(Fd)  # SR: dev stats keep both roles (Gather must be unchanged)
    F = [r for r in F if r["role"] == "survival"]; Fd = [r for r in Fd if r["role"] == "survival"]; Dr = [r for r in Dr if r["role"] == "survival"]
    if arm == "D" and len(Dr) < 20:
        raise SystemExit(f"dream arm: only {len(Dr)} valid dream rows (< 20): no fit (PROTOCOL stop)")
    SA = rows(os.path.join(FALLROWS, "anchors-train.jsonl")); SAd = rows(os.path.join(FALLROWS, "anchors-dev.jsonl"))
    random.Random(2).shuffle(SA); SA = SA[:CAP_A]; random.Random(3).shuffle(SAd); SAd = SAd[:N_DEV]
    for r in SA + SAd:
        r["role"] = "survival"
    GA, GAd = gather_anchors(); TA, TAd = threat_anchors()
    random.Random(SEED + 1).shuffle(Fd); Fd = Fd[:300]; random.Random(SEED + 2).shuffle(FdAll); FdS = [r for r in FdAll if r["role"] == "gather"][:150] + GAd  # SR: Gather isolation set
    rep = {"cycle": k, "arm": arm, "tag": tag, "parent": {"tag": ptag, **{r: P[r] for r in ("survival", "gather")}}, "rowsSha": rr["sha"],
           "config": {"steps": STEPS, "batch": "6 real Survival + 1 S-anchor + 1 threat-anchor" if arm == "R" else "3 real Survival + 3 dream Survival + 1 S-anchor + 1 threat-anchor", "roleScope": "survival only (Gather frozen)", "lr": LR, "seed": SEED, "beta": BETA, "sampling": "prop. to TV(p,target)+0.01 within pool", "anchorTargets": f"parent {ptag}"},
           "rows": {"real": len(F), "realDev": len(Fd), "dream": len(Dr), "sAnchors": len(SA), "sAnchorsDev": len(SAd), "gAnchors": len(GA), "gAnchorsDev": len(GAd), "tAnchors": len(TA), "tAnchorsDev": len(TAd)}}
    print("data", json.dumps(rep["rows"]), flush=True)
    lock()
    try:
        import torch
        torch.manual_seed(SEED)
        t0 = time.time(); S = Scorer()
        sys.path.insert(0, CORTEX); import adapter as ad
        As = ad.load(S.model, os.path.join(PATCHES, P["survival"]["file"]), name="survivala", trainable=True); As.gate = lambda: S.L.get("active") == "survivala"
        Ag = ad.load(S.model, os.path.join(PATCHES, P["gather"]["file"]), name="gathera", trainable=False); Ag.gate = lambda: S.L.get("active") == "gathera"
        S.model.eval()
        params = As.parameters()
        # anchor targets: the PARENT's own probabilities (cached per parent, with question hashes)
        qh = lambda r: hashlib.sha256(json.dumps(r["q"], sort_keys=True).encode()).hexdigest()[:16]
        CACHE = os.path.join(HOME, "fit", f"anchor-cache-{ptag}.json")
        cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {"parent": ptag, "p": {}, "h": {}}
        need = [r for r in SA + SAd + GAd + TA + TAd if r["id"] not in cache["p"] or cache["h"][r["id"]] != qh(r)]
        for r in need:
            cache["p"][r["id"]] = S.probs(r["q"], VIEW[r["role"]]); cache["h"][r["id"]] = qh(r)
        if need:
            json.dump(cache, open(CACHE, "w"))
        rep["anchorCache"] = {"file": CACHE, "sha": sha(CACHE), "computedNow": len(need), "secs": round(time.time() - t0)}
        print("anchors", json.dumps(rep["anchorCache"]), flush=True)
        tgt = {}; pr = {}; pre = {}
        for r in F + Fd + (Dr if arm == "D" else []):
            p = S.probs(r["q"], VIEW[r["role"]]); pre[r["id"]] = p
            t = norm([x * math.exp(-v / BETA) for x, v in zip(p, r["value"])]); tgt[r["id"]] = t; pr[r["id"]] = tv1(p, t) + 0.01
        for v in tgt.values():
            assert all(math.isfinite(x) for x in v) and abs(sum(v) - 1) < 1e-3, "invalid target"
        isdig = lambda kk: kk == "dig log"; isnot = lambda kk: kk == "nothing"
        def desc(R, P):
            g = [(r, p) for r, p in zip(R, P) if r["role"] == "gather" and "dig log" in r["q"]["keys"]]
            sw = [(r, p) for r, p in zip(R, P) if r["role"] == "survival" and "Nearest wood" in r["q"]["situation"]]
            s = [(r, p) for r, p in zip(R, P) if r["role"] == "survival"]
            sw4 = [(r, p) for r, p in s if (wood_dist(r["q"]["situation"]) or 99) <= 4 and "Hostile:" not in r["q"]["situation"] and "nothing" in r["q"]["keys"]]
            return {"survivalArgmaxNothingWood4": sum(1 for r, p in sw4 if r["q"]["keys"][max(range(len(p)), key=lambda i: p[i])] == "nothing") / max(1, len(sw4)), "nSurvivalWood4": len(sw4),
                    "survivalNothingMassWood4": sum(mass(r["q"]["keys"], p, isnot) for r, p in sw4) / max(1, len(sw4)),
                    "gatherDigLogMass": sum(mass(r["q"]["keys"], p, isdig) for r, p in g) / max(1, len(g)), "nGatherWood": len(g),
                    "survivalNothingMassWood": sum(mass(r["q"]["keys"], p, isnot) for r, p in sw) / max(1, len(sw)), "nSurvivalWood": len(sw),
                    "survivalNothingMass": sum(mass(r["q"]["keys"], p, isnot) for r, p in s) / max(1, len(s))}
        preS = {r["id"]: S.probs(r["q"], VIEW["gather"]) for r in FdS}
        devT = [tgt[r["id"]] for r in Fd]
        rep["parentStats"] = {"devTVtoTarget": sum(tv1(pre[r["id"]], t) for r, t in zip(Fd, devT)) / max(1, len(Fd)), "dev": desc(Fd, [pre[r["id"]] for r in Fd]),
                              "devTarget": desc(Fd, devT), "targetsSecs": round(time.time() - t0), "trainableParams": sum(p.numel() for p in params)}
        if arm == "D":
            rep["parentStats"]["dreamTVtoTarget"] = sum(pr[r["id"]] - 0.01 for r in Dr) / max(1, len(Dr))
        print("parent", json.dumps(rep["parentStats"]), flush=True)
        atg = {r["id"]: cache["p"][r["id"]] for r in SA + TA}
        opt = torch.optim.AdamW(params, lr=LR, weight_decay=0.0); S.model.train()
        curve = []; stopped = None; gsteps = 0; badLoss = 0; skipped = 0; drawn = {}
        FW = [pr[r["id"]] for r in F]; DW = [pr[r["id"]] for r in Dr] if arm == "D" else []
        for step in range(1, STEPS + 1):
            if time.time() - t0 > STOP_SECS:
                stopped = f"time cap at step {step - 1}"; break
            opt.zero_grad(); tot = 0.0
            batch = []
            nReal = 6 if arm == "R" else 3
            batch += [(r, tgt[r["id"]]) for r in random.choices(F, weights=FW, k=nReal)]
            if arm == "D":
                batch += [(r, tgt[r["id"]]) for r in random.choices(Dr, weights=DW, k=3)]
            a1 = random.choice(SA); a3 = random.choice(TA); batch += [(a1, atg[a1["id"]]), (a3, atg[a3["id"]])]
            for r, t in batch:
                key = f"{r.get('kind', 'anchor')}:{r['role']}"; drawn[key] = drawn.get(key, 0) + 1
                order = list(range(len(r["q"]["keys"]))); random.shuffle(order)
                lp = S.logprobs(r["q"], order, VIEW[r["role"]], grad=True)
                shown = order[:lp.shape[0]]
                z = sum(t[j] for j in shown)
                if not z > 1e-9:
                    skipped += 1; continue
                tt = torch.tensor([t[j] / z for j in shown], device=lp.device)
                l = (tt * (torch.log(tt.clamp_min(1e-9)) - lp)).sum()
                if not math.isfinite(l.item()) or l.item() < -1e-4:
                    badLoss += 1
                (l / len(batch)).backward(); tot += l.item()
            gn = float(torch.nn.utils.clip_grad_norm_(params, 1.0)); opt.step(); gsteps += int(gn > 0 and math.isfinite(gn))
            if step % 25 == 0:
                curve.append({"step": step, "kl": round(tot / len(batch), 4), "gradNorm": round(gn, 3), "normS": round(As.norm(), 3), "normG": round(Ag.norm(), 3), "secs": round(time.time() - t0)}); print(curve[-1], flush=True)
        S.model.eval()
        rep.update({"curve": curve, "stopped": stopped, "trainSecs": round(time.time() - t0), "gpuMinutes": round((time.time() - t0) / 60, 1), "stepsWithGradient": gsteps, "badLoss": badLoss, "skippedZeroMass": skipped, "drawn": drawn})
        files = {"survival": f"survival-so-{tag}.pt"}
        note = f"SO {tag} ({arm}): {ptag} + ONE Survival-only own-experience fall update (cycle {k}); Gather/Make off in play - sandbox only, never promoted"
        As.save(os.path.join(OUT, files["survival"]), {"note": note, "parentSha": P["survival"]["sha"]})
        rep["adapters"] = {"survival": {"file": files["survival"], "sha": sha(os.path.join(OUT, files["survival"])), "norm": round(As.norm(), 4)}}
        postS = {r["id"]: S.probs(r["q"], VIEW["gather"]) for r in FdS}
        rep["gatherIsolation"] = {"n": len(FdS), "maxTV": max([tv1(preS[i], postS[i]) for i in preS] or [0]), "gatherFileSha": sha(os.path.join(PATCHES, P["gather"]["file"]))}
        post = {r["id"]: S.probs(r["q"], VIEW[r["role"]]) for r in Fd}
        postA = {r["id"]: S.probs(r["q"], VIEW[r["role"]]) for r in SAd + GAd + TAd}
        finite = all(math.isfinite(x) for v in list(post.values()) + list(postA.values()) for x in v)
        rep["candidateStats"] = {"devTVtoTarget": sum(tv1(post[r["id"]], t) for r, t in zip(Fd, devT)) / max(1, len(Fd)), "dev": desc(Fd, [post[r["id"]] for r in Fd]),
                                 "sAnchorDevTVvsParent": sum(tv1(postA[r["id"]], cache["p"][r["id"]]) for r in SAd) / max(1, len(SAd)),
                                 "gAnchorDevTVvsParent": sum(tv1(postA[r["id"]], cache["p"][r["id"]]) for r in GAd) / max(1, len(GAd)),
                                 "tAnchorDevTVvsParent": sum(tv1(postA[r["id"]], cache["p"][r["id"]]) for r in TAd) / max(1, len(TAd)),
                                 "tAnchorDevMaxTVvsParent": max([tv1(postA[r["id"]], cache["p"][r["id"]]) for r in TAd] or [0])}
        rep["integrity"] = {"survivalShaChanged": rep["adapters"]["survival"]["sha"] != P["survival"]["sha"], "gatherUnchanged": rep["gatherIsolation"]["gatherFileSha"] == P["gather"]["sha"] and rep["gatherIsolation"]["maxTV"] < 1e-3, "finite": finite and badLoss == 0, "gradAllSteps": gsteps == STEPS and stopped is None, "withinCap": (time.time() - t0) <= 120 * 60}
        rep["integrity"]["PASS"] = all(rep["integrity"].values())
        if rep["integrity"]["PASS"] and not SMOKE:
            rep["served"] = {}
            for r, fn in files.items():
                dst = os.path.join(PATCHES, fn); assert not os.path.exists(dst), f"{dst} exists (never overwrite)"
                shutil.copyfile(os.path.join(OUT, fn), dst); rep["served"][r] = sha(dst)
                assert rep["served"][r] == rep["adapters"][r]["sha"], "served copy sha mismatch"
            lin = lineage(); lin["tags"][tag] = {"survival": {"file": files["survival"], "sha": rep["adapters"]["survival"]["sha"]}, "gather": dict(P["gather"]), "roleScope": "survival",
                                                 "parent": ptag, "arm": arm, "cycle": k, "registeredAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
            json.dump(lin, open(os.path.join(HERE, "lineage-so.json"), "w"), indent=1)
        json.dump(rep, open(os.path.join(OUT, "fit-report.json"), "w"), indent=1)
        print("integrity", json.dumps(rep["integrity"]), json.dumps(rep["candidateStats"]), flush=True)
    finally:
        unlock()
