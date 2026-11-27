"""v1.20 preservation scorecard, scoring half: matched candidate-vs-incumbent per-skill scores, paired encounter-cluster
uncertainty, and SECONDARY canonical-action drift. No training, no promotion, no serving pointer is written.

    # CPU: freeze a manifest from the dream's rows (read only)
    python preserve_eval.py freeze --role gather --rows <dir> --out <manifest.json> [--mcday-min 77]
        [--exclude-from ISO] [--confirm-from ISO] [--logs <logs dir for death/rescue breaks>] [--cap 400]
    # GPU (under logs/layers/write/write.lock, beside the live service; refuses if the lock is held)
    python preserve_eval.py score --manifest <m.json> --spec <spec.json | pointer *-current.json> --out <results.jsonl>
        [--candidate-meta]   (drops cases on days the candidate was trained on, counted)
    # CPU
    python preserve_eval.py compare --incumbent <a.jsonl> --candidate <b.jsonl> --out <scorecard.json> [--self-check]

Scoring = steer_trial.score_case: the live service's exact prompt, letter read-out, averaged over 2 shuffled menu
orders fixed per case id (recorded per case), probabilities keyed by CANONICAL act keys, so letters never align
by position. Note: the live service reads ONE order (the menu as offered); the 2-order average is this harness's
declared read-out, identical for incumbent and candidate.

What this measures and what it does not:
  - baseline preservation: candidate vs the serving incumbent on abilities the incumbent shows now;
  - NOT retention across a later update (needs an UPDATED descendant scored on earlier abilities, with the
    acquisition-time scores stored here as R[checkpoint][skill]); NOT GEM's BWT from reloading identical weights;
  - drift/agreement is a secondary alarm, never competence and never a pass criterion.
"""
import hashlib
import json
import math
import os
import random
import sys
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import preserve_data as pdat  # noqa: E402

# Declared BEFORE the GPU self-check ran (authorization item 2). Picks must be identical and per-skill accuracy deltas
# exactly 0. Probabilities may differ by at most one rounding unit of score_case (it rounds to 4 decimals): two runs of
# the same 4-bit kernels on identical inputs can differ in the last float bits and land on either side of a rounding
# boundary. Anything larger is a functional difference, never excused.
SELF_TOL = {"picks": "identical", "accDelta": 0.0, "maxAbsProb": 1e-4}
REGRESSION = "95% paired encounter-cluster interval entirely below 0"


# ------------------------------------------------------------------ pure metrics
def tie(r):
    v = sorted(r["probs"].values(), reverse=True)
    return len(v) > 1 and v[0] == v[1]


def skill_scores(results):
    out = {}
    for r in results:
        s = out.setdefault(r["bucket"], {"n": 0, "correct": 0, "enc": set()})
        s["n"] += 1
        s["correct"] += bool(r["ok"])
        s["enc"].add(r["encounter"])
    return {b: {"n": s["n"], "correct": s["correct"], "acc": round(s["correct"] / s["n"], 4) if s["n"] else None,
                "encounters": len(s["enc"])} for b, s in sorted(out.items())}


def paired_bootstrap(a_ok, b_ok, clusters, n=2000, seed=0):
    """Candidate minus incumbent (b - a) on paired cases; resample clusters (encounters) with replacement."""
    if not a_ok:
        return {"delta": None, "lo": None, "hi": None, "clusters": 0, "n": 0, "boot": n, "seed": seed}
    assert len(a_ok) == len(b_ok) == len(clusters)
    groups = {}
    for i, c in enumerate(clusters):
        groups.setdefault(c, []).append(i)
    keys = sorted(groups)
    d = [int(b) - int(a) for a, b in zip(a_ok, b_ok)]
    point = round(sum(d) / len(d), 4)
    rng = random.Random(seed)
    boots = []
    for _ in range(n):
        idx = [i for _ in keys for i in groups[keys[rng.randrange(len(keys))]]]
        boots.append(sum(d[i] for i in idx) / len(idx))
    boots.sort()
    lo, hi = boots[int(0.025 * (n - 1))], boots[int(math.ceil(0.975 * (n - 1)))]
    return {"delta": point, "lo": round(lo, 4) + 0.0, "hi": round(hi, 4) + 0.0, "clusters": len(keys), "n": len(d), "boot": n, "seed": seed}


def drift(A, B):
    """Secondary: per matched case, total variation and KL(A || B) over the case's canonical act keys, and pick flips.
    A case whose action support differs (keys missing on one side) is counted as a mismatch and NOT renormalized."""
    bi = {r["id"]: r for r in B}
    tv, kl, flips, mism, missing, ties_a, ties_b = [], [], 0, 0, 0, 0, 0
    for a in A:
        b = bi.get(a["id"])
        if b is None:
            missing += 1
            continue
        if set(a["probs"]) != set(b["probs"]) or set(a["keys"]) != set(b["keys"]):
            mism += 1
            continue
        tv.append(0.5 * sum(abs(a["probs"][k] - b["probs"][k]) for k in a["probs"]))
        kl.append(sum(p * math.log(max(p, 1e-12) / max(b["probs"][k], 1e-12)) for k, p in a["probs"].items() if p > 0))
        flips += a["pick"] != b["pick"]
        ties_a += tie(a)
        ties_b += tie(b)
    m = len(tv)
    return {"role": "secondary: agreement is not competence", "n": len(A), "matched": m, "supportMismatch": mism, "missing": missing,
            "tvMean": round(sum(tv) / m, 6) if m else None, "tvMax": round(max(tv), 6) if m else None,
            "klMean": round(sum(kl) / m, 6) if m else None, "flips": flips, "flipRate": round(flips / m, 4) if m else None,
            "ties": {"incumbent": ties_a, "candidate": ties_b}}


def check_matched(A, B):
    errs = []
    ia, ib = {r["id"]: r for r in A}, {r["id"]: r for r in B}
    if set(ia) != set(ib):
        errs.append(f"case ids differ: {len(set(ia) - set(ib))} only in incumbent, {len(set(ib) - set(ia))} only in candidate")
    common = set(ia) & set(ib)
    for field, label in (("promptHash", "prompt text"), ("obs", "obs version"), ("keys", "menu (canonical keys)")):
        n = sum(1 for i in common if ia[i].get(field) != ib[i].get(field))
        if n:
            errs.append(f"{label} differs for {n} cases")
    return errs


def scorecard(inc, cand, inc_id, cand_id, n_boot=2000, seed=0):
    errs = check_matched(inc, cand)
    if errs:
        return {"error": "not a matched comparison", "problems": errs, "incumbent": inc_id, "candidate": cand_id}
    ci = {r["id"]: r for r in cand}
    per = {}
    for b in sorted({r["bucket"] for r in inc}):
        xs = [r for r in inc if r["bucket"] == b]
        ys = [ci[r["id"]] for r in xs]
        per[b] = {"incumbent": skill_scores(xs)[b], "candidate": skill_scores(ys)[b],
                  "delta": paired_bootstrap([r["ok"] for r in xs], [r["ok"] for r in ys], [r["encounter"] for r in xs], n=n_boot, seed=seed),
                  "drift": drift(xs, ys)}
    regress = [b for b, v in per.items() if v["delta"]["hi"] is not None and v["delta"]["hi"] < 0]
    return {"schema": "preserve-scorecard/1", "incumbent": inc_id, "candidate": cand_id,
            "R": {inc_id.get("name", "incumbent"): {b: v["incumbent"]["acc"] for b, v in per.items()},
                  cand_id.get("name", "candidate"): {b: v["candidate"]["acc"] for b, v in per.items()}},
            "perSkill": per, "regressions": regress, "regressionRule": REGRESSION, "drift": drift(inc, cand),
            "claims": {"baselinePreservation": "measured (candidate vs serving incumbent)",
                       "retentionAcrossUpdate": "not measured: needs an UPDATED descendant scored on earlier abilities",
                       "gameplay": "not measured"}}


def self_check(A, B):
    errs = check_matched(A, B)
    bi = {r["id"]: r for r in B}
    flips = sum(1 for a in A if a["id"] in bi and a["pick"] != bi[a["id"]]["pick"])
    maxp = max((abs(p - bi[a["id"]]["probs"].get(k, float("nan"))) for a in A if a["id"] in bi for k, p in a["probs"].items()), default=0.0)
    sa, sb = skill_scores(A), skill_scores(B)
    acc_d = {k: (sb.get(k, {}).get("acc") or 0) - (v["acc"] or 0) for k, v in sa.items()}
    ok = not errs and flips == 0 and not math.isnan(maxp) and maxp <= SELF_TOL["maxAbsProb"] and all(d == 0 for d in acc_d.values())
    return {"pass": ok, "tolerance": SELF_TOL, "problems": errs, "flips": flips, "maxAbsProbDiff": maxp, "accDelta": acc_d, "drift": drift(A, B)}


def exclude_trained(cases, meta):
    to = (meta or {}).get("trainTo")
    if to is None:
        return list(cases), 0
    keep = [c for c in cases if c["mcDay"] > to]
    return keep, len(cases) - len(keep)


def _file_id(p):
    if not p:
        return None
    return {"path": os.path.abspath(p).replace("\\", "/"), "sha256": pdat.sha256_file(p), "bytes": os.path.getsize(p)}


def spec_identity(spec):
    return {"name": spec.get("name"), "view": spec.get("view"), "base": spec.get("base", "Qwen/Qwen3-1.7B"),
            "parts": _file_id(spec.get("parts")), "adapter": _file_id(spec.get("adapter"))}


def resolve_spec(path):
    """A spec json {name, parts, adapter} or a serving pointer <view>-current.json ({file, adapter}); read only."""
    with open(path, encoding="utf8") as f:
        s = json.load(f)
    if "name" in s:
        return s
    d = os.path.dirname(os.path.abspath(path))
    view = os.path.basename(path).replace("-current.json", "")
    return {"name": f"{view}:{s.get('version')}", "view": view, "pointer": os.path.abspath(path).replace("\\", "/"),
            "parts": os.path.join(d, s["file"]) if s.get("file") else None, "adapter": os.path.join(d, s["adapter"]) if s.get("adapter") else None}


# ------------------------------------------------------------------ CLI
def arg(n, d=None):
    return sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d


def cmd_freeze():
    role, rows_dir, out = arg("role"), arg("rows"), arg("out")
    prefix = {"gather": "gather-rows-", "make": "make-rows-experience-"}[role]
    rows, files = pdat.read_rows(rows_dir, prefix)
    breaks = []
    logs = arg("logs")
    if logs:
        d, r = pdat.death_times(logs), pdat.rescue_times(logs)
        breaks = sorted(d + r)
        print(f"[preserve] breaks: {len(d)} deaths, {len(r)} rescues", flush=True)
    m = pdat.build_manifest(rows, role, pdat.source_entries(files), cap=int(arg("cap", 400)),
                            mcday_min=int(arg("mcday-min")) if arg("mcday-min") else None, exclude_from=arg("exclude-from"),
                            confirm_from=arg("confirm-from"), breaks=breaks, exclusions_note=arg("note"))
    m["builtAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    h = pdat.save_manifest(m, out)
    print(json.dumps({"manifest": out, "hash": h, "rowsIn": m["rowsIn"], "excluded": m["excluded"], "dedup": m["dedup"],
                      "buckets": {b: {"status": v["status"], "support": v["support"], "cases": len(v["cases"])} for b, v in m["buckets"].items()},
                      "confirmation": {b: s for b, s in m["confirmation"]["support"].items()}}, indent=1))


LOCK = os.path.join(HERE, "..", "..", "..", "logs", "layers", "write", "write.lock")


def take_lock(by="preserve_eval"):
    lock = os.path.abspath(arg("lock", LOCK))
    try:
        with open(lock, encoding="utf8") as f:
            held = json.load(f)
        age = time.time() - pdat.ms(held["ts"]) / 1000
        if age < 3 * 3600:
            raise SystemExit(f"BLOCKED: write.lock held by pid {held.get('pid')} ({held.get('by')}) since {held.get('ts')}")
    except FileNotFoundError:
        pass
    os.makedirs(os.path.dirname(lock), exist_ok=True)
    me = {"pid": os.getpid(), "by": by}

    def write():
        with open(lock, "w", encoding="utf8") as f:
            json.dump({**me, "ts": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime())}, f)
    write()
    stop = threading.Event()

    def beat():
        while not stop.wait(300):
            write()
    threading.Thread(target=beat, daemon=True).start()

    def release():
        stop.set()
        try:
            with open(lock, encoding="utf8") as f:
                if json.load(f).get("pid") == os.getpid():
                    os.remove(lock)
        except Exception:  # noqa: BLE001
            pass
    return release


def cmd_score():
    man = pdat.load_manifest(arg("manifest"))
    spec = resolve_spec(arg("spec"))
    ident = spec_identity(spec)
    cases = [c for b in man["buckets"].values() for c in b["cases"]]
    dropped = 0
    if arg("candidate-meta"):
        import torch
        meta = torch.load(spec["adapter"], map_location="cpu").get("meta", {})
        cases, dropped = exclude_trained(cases, meta)
    if not cases:
        raise SystemExit("BLOCKED: no supported bucket in the manifest: nothing to score")
    release = take_lock()
    try:
        import torch
        import steer_trial as st
        import adapter as ad
        t0 = time.time()
        st.load()
        model = st.model
        for p in model.parameters():
            p.requires_grad_(False)
        if spec.get("parts"):  # exactly layer_service.apply_patch: down_proj hooks with the half-precision dW
            for part in torch.load(spec["parts"], map_location="cpu")["parts"]:
                ci = torch.tensor(part["cols"], device="cuda")
                dW = part["dW"].half().cuda()
                model.model.layers[part["layer"]].mlp.down_proj.register_forward_hook(lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T)
        if spec.get("adapter"):
            ad.load(model, spec["adapter"], name=spec.get("view") or "candidate")
        model.eval()
        out = arg("out")
        os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
        repeat = int(arg("repeat", 1))
        files = []
        for k in range(repeat):
            path = out if repeat == 1 else out.replace(".jsonl", f"-run{k + 1}.jsonl")
            with open(path, "w", encoding="utf8") as f:
                for c in cases:
                    r = st.score_case(c)
                    f.write(json.dumps({**r, "bucket": c["bucket"], "encounter": c["encounter"], "family": c["family"], "mcDay": c["mcDay"],
                                        "obs": c["obs"], "keys": c["keys"], "orders": st.orders(c),
                                        "promptHash": hashlib.sha256(st.prompt(c, c["acts"]).encode()).hexdigest()}) + "\n")
            files.append(path)
            print(f"[preserve] run {k + 1}: {len(cases)} cases -> {path} ({time.time() - t0:.0f}s)", flush=True)
        meta = {"spec": ident, "manifest": os.path.abspath(arg("manifest")).replace("\\", "/"), "manifestHash": man["hash"], "cases": len(cases),
                "droppedTrainedDays": dropped, "readout": "letters, steer_trial.score_case, PASSES=%d orders per case seeded by id" % st.PASSES,
                "base": st.NAME, "files": files, "secs": round(time.time() - t0), "gpuMemGB": round(torch.cuda.max_memory_allocated() / 1e9, 2),
                "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
        with open(out.replace(".jsonl", ".meta.json"), "w", encoding="utf8") as f:
            json.dump(meta, f, indent=1)
        print("[preserve] RESULT " + json.dumps(meta), flush=True)
    finally:
        release()


def cmd_compare():
    A = pdat.read_jsonl(arg("incumbent"))
    B = pdat.read_jsonl(arg("candidate"))
    if "--self-check" in sys.argv:
        out = {"selfCheck": self_check(A, B), "scorecard": scorecard(A, B, {"name": "incumbent-run1"}, {"name": "incumbent-run2"})}
    else:
        def ident(p):
            try:
                with open(p.replace(".jsonl", ".meta.json"), encoding="utf8") as f:
                    return json.load(f)["spec"]
            except Exception:  # noqa: BLE001
                return {"name": os.path.basename(p)}
        out = scorecard(A, B, ident(arg("incumbent")), ident(arg("candidate")))
    with open(arg("out"), "w", encoding="utf8") as f:
        json.dump(out, f, indent=1)
    print(json.dumps(out.get("selfCheck", out.get("perSkill")), indent=1)[:4000])


if __name__ == "__main__":
    {"freeze": cmd_freeze, "score": cmd_score, "compare": cmd_compare}[sys.argv[1]]()
