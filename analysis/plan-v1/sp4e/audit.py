"""SP4E step 1 (exploratory fixed-candidate evaluation; brief mindbot-fixed-S2-gameplay-retention-authorization-20261128.md).
(a) CE-bound proof: CE(t,p) = H(t) + KL(t||p) >= H(t). Mean target entropy is computed on the EXACT S2 new-validation rows
    (train_s2.build: same C2 teacher, beta, support rule, row filter, per-row mean) used by gate G3, then compared with
    G3's threshold 0.9 * CE(S1). Distribution fixtures prove the identity with the same ce() function.
(b) Immutable checkpoint/teacher/interface hashes, read back.
(c) Untouched audit: no Stage-2 evaluation job, output or score exists; no episode anywhere in sandbox/sp4 used TD/TE/QA/QB.
CPU only, no model load.   python sp4e/audit.py  -> sandbox/sp4e/audit.json
"""
import glob, hashlib, json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "sp4"))
import train_s2 as T  # build(), ce() -- the exact gate code path (its __main__ is not executed)

M = "C:/Users/hrisch/Documents/minecraft-mind"; S4 = f"{M}/sandbox/sp4"; OUT = f"{M}/sandbox/sp4e"
sha = lambda f: hashlib.sha256(open(f, "rb").read()).hexdigest()
H = lambda t: T.ce(t, t)  # entropy, with the gate's own ce()


def fixtures():
    t = [0.5, 0.2, 0.15, 0.1, 0.05]; u = [0.2] * 5; w = [0.05, 0.1, 0.15, 0.2, 0.5]
    kl = lambda t, p: sum(a * math.log(a / b) for a, b in zip(t, p) if a > 0)
    f = {"target==prediction": {"ce": T.ce(t, t), "H": H(t), "kl": kl(t, t)},
         "uniform prediction": {"ce": T.ce(u, t), "H": H(t), "kl": kl(t, u)},
         "wrong prediction": {"ce": T.ce(w, t), "H": H(t), "kl": kl(t, w)},
         "uniform target, uniform pred": {"ce": T.ce(u, u), "H": H(u), "kl": 0.0}}
    for k, v in f.items():
        assert abs(v["ce"] - (v["H"] + v["kl"])) < 1e-9, k
        assert v["ce"] >= v["H"] - 1e-12, k
        v.update({x: round(v[x], 6) for x in ("ce", "H", "kl")})
    assert f["target==prediction"]["kl"] == 0 and abs(f["uniform target, uniform pred"]["ce"] - math.log(5)) < 1e-6
    return f


def main():
    os.makedirs(OUT, exist_ok=True); rep = {"fixtures": fixtures()}
    s2r = json.load(open(f"{S4}/s2/s2-report.json"))
    new_f = f"{S4}/collect2/collect-all.jsonl"
    data, skipped, W, c2rep = T.build(new_f, f"{S4}/c2")
    rows = data["newVal"]; hs = [H(r["target"]) for r in rows]; mh = sum(hs) / len(hs)
    ce1, ce2 = s2r["S1"]["newVal"]["ce"], s2r["S2"]["newVal"]["ce"]; thr = 0.9 * ce1
    rep["ceBound"] = {"rows": len(rows), "rowsInGateReport": s2r["S1"]["newVal"]["n"], "sameRows": len(rows) == s2r["S1"]["newVal"]["n"],
        "skippedLowSupport": skipped, "skippedInGateReport": s2r["skippedLowSupport"],
        "meanTargetEntropy": round(mh, 4), "minRowEntropy": round(min(hs), 4), "maxRowEntropy": round(max(hs), 4), "log5": round(math.log(5), 4),
        "ceS1": ce1, "ceS2": ce2, "klS1": round(ce1 - mh, 4), "klS2": round(ce2 - mh, 4),
        "G3threshold": round(thr, 4), "thresholdBelowEntropy": thr < mh, "G3reachableByAnyModel": thr >= mh,
        "note": "Any predictor's mean CE on these rows is >= mean H; the gate demanded CE <= threshold < mean H, so it was unreachable. Diagnostic only, not evidence of behavioural gain."}
    files = {"S1": (f"{S4}/frozen/S1-survival-sp3-a1.pt", "3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c"),
             "S2": (f"{S4}/s2/survival-sp4-S2.pt", "424e332d04d62756042b509938230ebf7553182cba0518ce8099a705066f9bb6"),
             "S1_served": (f"{S4}/code/logs/layers/patches/survival-sp4-S1.pt", "3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c"),
             "S2_served": (f"{S4}/code/logs/layers/patches/survival-sp4-S2.pt", "424e332d04d62756042b509938230ebf7553182cba0518ce8099a705066f9bb6"),
             "C1": (f"{S4}/frozen/C1-critic-trained.json", "3150ffffcafd8cf7b8f70106f1357576381c5ba53d2da5c7fbd55179d8503a28"),
             "C2": (f"{S4}/c2/C2.json", None), "collection": (new_f, "ae5c890f9ebfeeb44c2acb8ee873d9f1dcc2cbb349427b2621c40a47d9a384e9"),
             "layer_service": (f"{S4}/code/agent/src/cortex/layer_service.py", None), "sp4env": (os.path.join(HERE, "..", "sp4", "sp4env.js"), None),
             "jobs_s2": (os.path.join(HERE, "..", "sp4", "jobs_s2.js"), None), "score_s2": (os.path.join(HERE, "..", "sp4", "score_s2.js"), None),
             "score_sp4": (os.path.join(HERE, "..", "sp4", "score_sp4.js"), None), "arena_s2": (f"{S4}/arena-flat-s2.json", None)}
    rep["hashes"] = {}
    for k, (f, want) in files.items():
        h = sha(f); rep["hashes"][k] = {"file": os.path.abspath(f).replace("\\", "/"), "sha": h, "expected": want, "ok": want is None or h == want}
    rep["hashes"]["C2"]["matchesC2report"] = rep["hashes"]["C2"]["sha"] == c2rep["C2sha"] == json.load(open(f"{S4}/state2.json"))["c2"]["sha"]
    rep["identities"] = {"S2parent": s2r["parent"], "S2teacher": s2r["teacher"], "C2parent": c2rep["parent"], "C2valEpisodesNew": len(c2rep["valEpisodesNew"])}
    rot = "choose_by_rot" in open(f"{S4}/code/agent/src/cortex/layer_service.py").read(); rep["identities"]["rotReadoutInServedService"] = rot
    # untouched audit
    st2 = json.load(open(f"{S4}/state2.json"))
    evjobs = [os.path.basename(p) for p in glob.glob(f"{S4}/jobs2/*") if os.path.basename(p).startswith(("newT", "oldT"))]
    used = {}
    for p in glob.glob(f"{S4}/**/*.jsonl", recursive=True):
        for l in open(p, encoding="utf8"):
            if not l.strip():
                continue
            lay = json.loads(l).get("layout")
            if lay in ("TD", "TE", "QA", "QB"):
                used[p] = used.get(p, 0) + 1
    rep["untouched"] = {"evalJobsWritten": evjobs, "eval2Exists": os.path.exists(f"{S4}/eval2"), "verdictStage2Exists": os.path.exists(f"{S4}/verdict-stage2.json"),
        "state2HasEvalKeys": [k for k in ("evalJobs", "evalDone", "score", "verdict") if k in st2], "episodesInTestLayouts": used,
        "s2EverServed": [l.strip() for l in open(f"{S4}/sp4.log") if "S2" in l and "point" in l.lower()],
        "originalFailedFlag": st2.get("failed")}
    u = rep["untouched"]; rep["untouched"]["ok"] = not (u["evalJobsWritten"] or u["eval2Exists"] or u["verdictStage2Exists"] or u["state2HasEvalKeys"] or u["episodesInTestLayouts"])
    rep["allHashesOk"] = all(v["ok"] for v in rep["hashes"].values())
    json.dump(rep, open(f"{OUT}/audit.json", "w"), indent=1)
    print(json.dumps({"ceBound": rep["ceBound"], "allHashesOk": rep["allHashesOk"], "untouched": rep["untouched"], "rot": rot}, indent=1))


if __name__ == "__main__":
    main()
