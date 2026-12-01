"""DEV physical probe report (hazard = lava or, since Amendment 1, cobweb) (LC; forced + uniform-random acts; NOT policy decisions; never trained/scored).
Per walk move: was the direction lava-flagged; lava contact after the step; HP lost over this + next 3 steps (window 4,
truncated at episode end); deaths; whether bodies leave lava (a step in lava followed by a step not in lava).
  python probe_report.py <probe_dir> <out.json>
"""
import json, os, sys, statistics as stt


def main(d, out):
    rep = {"files": {}}; mv = []
    for f in sorted(os.listdir(d)):
        if not f.endswith(".jsonl"):
            continue
        eps = [json.loads(l) for l in open(os.path.join(d, f))]
        st = [s for e in eps for s in e["steps"]]
        rep["files"][f] = {"episodes": len(eps), "meanDamage": stt.mean(e["damage"] for e in eps), "deaths": sum(e["died"] for e in eps),
                           "hazardSteps": sum(bool(s.get("inLavaEnd") or s.get("inWebEnd")) for s in st), "meanMoved": stt.mean(e["moved"] for e in eps)}
        for e in eps:
            S = e["steps"]
            for i, s in enumerate(S):
                if s["act"] == "stay":
                    continue
                fl = [max(a, b) for a, b in zip(s["raw"].get("lava") or [0] * 4, s["raw"].get("web") or [0] * 4)]; k = ["+x", "-x", "+z", "-z"].index(s["act"])
                mv.append({"flag": fl[k], "anyFlag": any(fl), "contact": bool(s.get("inLavaEnd") or s.get("inWebEnd")), "h4": sum(x["dmg"] for x in S[i:i + 4]),
                           "death4": any(x.get("died") for x in S[i:i + 4]), "inLavaBefore": bool(s["raw"].get("inLava") or s["raw"].get("inWeb")), "file": f})
    fl = [m for m in mv if m["flag"] and not m["inLavaBefore"]]; fr = [m for m in mv if not m["flag"] and m["anyFlag"] and not m["inLavaBefore"]]
    rep["moves"] = {"flagged": {"n": len(fl), "contactRate": stt.mean(m["contact"] for m in fl) if fl else None, "meanHP4": stt.mean(m["h4"] for m in fl) if fl else None, "death4": sum(m["death4"] for m in fl)},
                    "freeInFlaggedStates": {"n": len(fr), "contactRate": stt.mean(m["contact"] for m in fr) if fr else None, "meanHP4": stt.mean(m["h4"] for m in fr) if fr else None, "death4": sum(m["death4"] for m in fr)}}
    inl = [m for m in mv if m["inLavaBefore"]]
    rep["leaveLava"] = {"movesStartingInLava": len(inl), "endedOutOfLava": sum(not m["contact"] for m in inl)}
    json.dump(rep, open(out, "w"), indent=1); print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
