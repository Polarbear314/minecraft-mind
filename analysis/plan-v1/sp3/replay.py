"""SP3 diagnostic A2: does Qwen's letter read-out track STATE facts or the answer-letter/menu prior? (DEVELOPMENT states only)

64 states from SP2D collection TRAINING episodes (q000-q089), 8 per layout x zombie bearing, plus each state's
180-degree mirror (zombie offset and blocked flags rotated; same body). Each scored with the served canonical menu and
5 cyclic rotations (each act at each letter once), remapped to canonical acts. Models: Qwen a0 (empty adapter = base)
and the SP2D candidate (survival-a1.pt). Also writes one full end-to-end trace. No training, no live service.
  python replay.py
"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sp3lib as L

os.makedirs(L.OUT, exist_ok=True)
eps = L.episodes()
train_eps = [e for e in eps if int(e["id"][1:]) < 90]
fams = {}
for e in train_eps:
    for s in e["steps"]:
        if s["raw"].get("zombie"):
            fams.setdefault((e["layout"], L.bearing(s["raw"])), []).append((e, s))
states = []
for k in sorted(fams):
    v = fams[k]
    states += [v[int(i * len(v) / 8)] for i in range(8)]
ROTS = [[(i + r) % 5 for i in range(5)] for r in range(5)]


def run(st, tag):
    import torch
    res = []
    for e, s in states:
        row = {"id": f"{e['id']}-{s['t']}", "layout": e["layout"], "bearing": L.bearing(s["raw"])}
        for side, raw in (("s", s["raw"]), ("m", L.mirror_raw(s["raw"]))):
            txt = L.situation_text(raw)
            served = L.letter_logprobs(st, txt, list(range(5))).exp().tolist()
            rot = [L.letter_logprobs(st, txt, o).exp().tolist() for o in ROTS]
            byletter = [sum(rot[r][ROTS[r][j]] for r in range(5)) / 5 for j in range(5)]  # P(letter j) averaged
            content = [sum(rot[r][i] for r in range(5)) / 5 for i in range(5)]
            row[side] = {"served": [round(x, 4) for x in served], "content": [round(x, 4) for x in content],
                         "rotArgmax": [L.KEYS[max(range(5), key=lambda i: p[i])] for p in rot], "byLetter": [round(x, 4) for x in byletter]}
        res.append(row)
    am = lambda p: L.KEYS[max(range(5), key=lambda i: p[i])]
    summ = {"letterPrior": [round(sum(r[sd]["byLetter"][j] for r in res for sd in "sm") / (2 * len(res)), 4) for j in range(5)],
            "servedArgmax": {}, "contentArgmax": {}, "rotationAgreement": 0, "mirror": {"mirrored": 0, "same": 0, "other": 0},
            "meanTV_s_vs_m": 0, "servedArgmaxByBearing": {}}
    for r in res:
        for sd in "sm":
            x = r[sd]; a = am(x["content"])
            summ["servedArgmax"][am(x["served"])] = summ["servedArgmax"].get(am(x["served"]), 0) + 1
            summ["contentArgmax"][a] = summ["contentArgmax"].get(a, 0) + 1
            summ["rotationAgreement"] += sum(1 for q in x["rotArgmax"] if q == a) / 5
            b = r["bearing"] if sd == "s" else L.MIRROR[r["bearing"]]
            d = summ["servedArgmaxByBearing"].setdefault(b, {}); d[am(x["served"])] = d.get(am(x["served"]), 0) + 1
        ps, pm = am(r["s"]["content"]), am(r["m"]["content"])
        summ["mirror"]["same" if pm == ps else "mirrored" if pm == L.MIRROR[ps] else "other"] += 1
        summ["meanTV_s_vs_m"] += 0.5 * sum(abs(a - b) for a, b in zip(r["s"]["content"], r["m"]["content"]))
    summ["rotationAgreement"] = round(summ["rotationAgreement"] / (2 * len(res)), 3)
    summ["meanTV_s_vs_m"] = round(summ["meanTV_s_vs_m"] / len(res), 3)
    print(tag, json.dumps(summ), flush=True)
    return {"summary": summ, "states": res}


def trace(st):
    """One real SP2D transition end to end (first training state with the zombie in sight)."""
    import torch
    e, s = states[0]
    txt = L.situation_text(s["raw"])
    case = {"job": L.JOB, "situation": txt, "memories": []}
    prompt = st.prompt(case, L.ACTS)
    lp = L.letter_logprobs(st, txt, list(range(5))).exp().tolist()
    return {"episode": e["id"], "t": s["t"], "raw": s["raw"], "situationLogged": s["situation"], "situationReplayed": txt,
            "prompt": prompt, "letterTokenIds": st.letter_ids[:5], "letters": [st.tok.decode([i]) for i in st.letter_ids[:5]],
            "menu": dict(zip("ABCDE", L.ACTS)), "replayProbsCanonical": [round(x, 4) for x in lp], "loggedQprobs": s["qprobs"],
            "actionTaken": s["act"], "explored": s["explored"], "nextDmg": s["dmg"],
            "costH4": sum(x["dmg"] for x in e["steps"][s["t"]:s["t"] + L.H])}


if __name__ == "__main__":
    L.take_lock()
    try:
        t0 = time.time()
        st = L.load_model()
        import adapter as ad
        out = {"states": len(states), "trace": trace(st)}
        out["a0"] = run(st, "a0")
        A = ad.load(st.model, os.path.join(L.D, "adapters", "survival-a1.pt"), name="survival")
        out["a1"] = run(st, "a1")
        out["secs"] = round(time.time() - t0)
        json.dump(out, open(os.path.join(L.OUT, "replay.json"), "w"), indent=1)
        print("trace", json.dumps({k: v for k, v in out["trace"].items() if k != "prompt"}))
    finally:
        L.drop_lock()
