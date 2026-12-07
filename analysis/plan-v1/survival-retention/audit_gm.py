"""SR follow-on groundwork: CPU-only Gather and Make eligibility/feasibility audit on EXISTING development and completed-study logs.
Read only. Uses no SR evaluation data (evalS) and fits nothing. Output: audit/gm-audit.json (+ printed summary).
For each source plan and creature: Gather questions, near-wood (<= 4 blocks, no hostile) questions, Gather served argmax 'dig log' there,
Gather executed acts and executed 'dig log'; Make questions, menu keys, Make argmax / ties, executed crafts; logs mined / planks crafted from the
episode ground truth (gt.jsonl scoreboards); whether the opportunity existed (Make: carrying a log).
    python audit_gm.py
"""
import glob, json, os, re, collections
M = "C:/Users/hrisch/Documents/minecraft-mind"
SRC = [("gd-arr", "col1"), ("gd-arr", "col2"), ("dr-arr", "col3"), ("dr-arr", "evalA"), ("dr-arr", "evalB"), ("pr-arr", "col4"), ("pr-arr", "evalP")]


def lines(f):
    out = []
    for l in open(f, encoding="utf8"):
        try:
            out.append(json.loads(l))
        except Exception:
            pass
    return out


def wd(s):
    m = re.search(r"Nearest wood: [^.]*?(\d+) blocks?", s or "")
    return int(m.group(1)) if m else None


agg = collections.defaultdict(lambda: collections.Counter())
makeKeys = collections.Counter()
for home, plan in SRC:
    for d in sorted(glob.glob(os.path.join(M, "sandbox", home, "runs", plan, "*"))):
        ef = os.path.join(d, "episode.json")
        if not os.path.exists(ef):
            continue
        rec = json.load(open(ef, encoding="utf8"))
        if rec.get("status") != "ok":
            continue
        fam = rec.get("family"); who = str(rec.get("survival")); k = (home, plan, who, "Z" if fam in ("Z", "Z1") else "TV")
        A = agg[k]; A["episodes"] += 1
        L = os.path.join(d, "logs")
        for f in glob.glob(os.path.join(L, "questions-*.jsonl")):
            for q in lines(f):
                lay = q.get("layer"); p = q.get("probs") or {}
                am = max(p.items(), key=lambda kv: kv[1])[0] if p else None
                tie = bool(p) and sorted(p.values())[-1] - (sorted(p.values())[-2] if len(p) > 1 else 0) < 1e-3
                if lay == "gather":
                    A["gQ"] += 1
                    dd = wd(q.get("situation")); thr = "Hostile:" in (q.get("situation") or "")
                    if dd is not None and dd <= 4 and not thr and "dig log" in q.get("keys", []):
                        A["gQwood4"] += 1; A["gArgDig4"] += am == "dig log"
                elif lay == "make":
                    A["mQ"] += 1; A["mTie"] += tie; A["mArgCraft"] += bool(am and am != "nothing")
                    A["mCarryLog"] += "oak log" in (q.get("situation") or "")
                    for kk in q.get("keys", []):
                        makeKeys[kk] += 1
        for f in glob.glob(os.path.join(L, "ticks-*.jsonl")):
            for t in lines(f):
                if t.get("event"):
                    continue
                a = t.get("action") or {}; lay = a.get("layer"); A["ticks"] += 1
                sh = (a.get("shadow") or {})
                if lay == "gather":
                    A["gActs"] += 1; A["gDig"] += (sh.get("gather") or {}).get("pick") == "dig log"
                elif lay == "make":
                    A["mActs"] += 1; A["mCraft"] += str((sh.get("make") or {}).get("pick", "")).startswith("craft")
        gt = lines(os.path.join(d, "gt.jsonl")) if os.path.exists(os.path.join(d, "gt.jsonl")) else []
        if gt:
            A["logsMined"] += max(0, (gt[-1].get("logm") or 0) - (gt[0].get("logm") or 0))
            A["planks"] += max(0, (gt[-1].get("plk") or 0) - (gt[0].get("plk") or 0))
out = {"sources": SRC, "makeMenuKeys": dict(makeKeys), "cells": {"|".join(k): dict(v) for k, v in sorted(agg.items())}}
os.makedirs(os.path.join(os.path.dirname(os.path.abspath(__file__)), "audit"), exist_ok=True)
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "audit", "gm-audit.json"), "w"), indent=1)
print("make menu keys", dict(makeKeys))
print("source|plan|creature|fam  eps  gQ  gQwood4 gArgDig4  gActs gDig  logs | mQ mCarryLog mTie mArgCraft mActs mCraft planks | ticks")
for k, v in sorted(agg.items()):
    print("|".join(k), v["episodes"], v["gQ"], v["gQwood4"], v["gArgDig4"], v["gActs"], v["gDig"], v["logsMined"], "|", v["mQ"], v["mCarryLog"], v["mTie"], v["mArgCraft"], v["mActs"], v["mCraft"], v["planks"], "|", v["ticks"])
