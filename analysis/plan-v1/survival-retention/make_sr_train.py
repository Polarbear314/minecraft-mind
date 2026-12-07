"""SR: writes train_sr.py from post-retention/train_pr.py by ASSERTED substitutions (each must match exactly the stated number of times).
Role scope flipped: only the SURVIVAL adapter is trainable; Gather (parent's file) is loaded frozen and carried over by file and sha;
isolation is checked on Gather dev questions. Per step: 3 real Survival + 3 dream Survival rows (arm D) + 1 Survival anchor (FALL's
F1 natural / S1-arena questions) + 1 THREAT anchor (Survival questions with a hostile in view, from PR evalP Z episodes of C0/P0, which
serve the same mc3 Survival file), both distilled to the PARENT's own probabilities. Home sandbox/sr-arr, lineage-sr.json, write.lock by
"survival-retention", served file survival-sr-<tag>.pt.      python make_sr_train.py
"""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "..", "post-retention", "train_pr.py"), encoding="utf8").read().replace("\r\n", "\n")
def sub(s, a, b, n=1):
    k = s.count(a)
    assert k == n, f"{a[:80]!r} matched {k} times (expected {n})"
    return s.replace(a, b)
S = [
 ('HOME = os.path.join(M, "sandbox", "pr-arr")', 'HOME = os.path.join(M, "sandbox", "sr-arr")', 1),
 ('"lineage-pr.json"', '"lineage-sr.json"', 2),
 ('"by": "post-retention"', '"by": "survival-retention"', 1),
 ('.get("by") == "post-retention"', '.get("by") == "survival-retention"', 1),
 ('NAT = os.path.join(M, "sandbox", "mc-nat", "runs", "nat")',
  'NAT = os.path.join(M, "sandbox", "mc-nat", "runs", "nat")\nEVALP = os.path.join(M, "sandbox", "pr-arr", "runs", "evalP")  # SR: threat anchors (questions only; no outcome is used)', 1),
 ('class Scorer:',
  'def threat_anchors():\n'
  '    """SR: Survival questions with a hostile in view (\'Hostile:\' in the situation) from PR evalP Z episodes of arms C0 and P0 (both serve\n'
  '    survival-mc-mc3.pt, the parent\'s Survival file). Seed split: pz01-08 train, pz09-12 dev. Deduplicated; seeded sample. Targets are the\n'
  '    parent\'s own probabilities (preservation of the zombie-field behaviour), never an outcome."""\n'
  '    out = {"train": [], "dev": []}; seen = set()\n'
  '    for f in sorted(glob.glob(os.path.join(EVALP, "evalP-Z-pz*-*", "logs", "questions-*.jsonl"))):\n'
  '        ep = os.path.basename(os.path.dirname(os.path.dirname(f)))\n'
  '        if ep.split("-")[-1] not in ("C0", "P0"):\n'
  '            continue\n'
  '        split = "train" if int(ep.split("-")[2][2:]) <= 8 else "dev"\n'
  '        for q in rows(f):\n'
  '            if q.get("layer") != "survival" or "Hostile:" not in q.get("situation", "") or len(q.get("keys", [])) < 2:\n'
  '                continue\n'
  '            h = hashlib.sha256((q["situation"] + "|" + "|".join(q["keys"])).encode()).hexdigest()[:16]\n'
  '            if h in seen:\n'
  '                continue\n'
  '            seen.add(h)\n'
  '            out[split].append({"id": f"ta-{ep}-{q[\'ts\']}", "role": "survival", "q": {"job": q["job"], "situation": q["situation"], "memories": q.get("memories", []), "keys": q["keys"], "acts": q["acts"]}})\n'
  '    random.Random(17).shuffle(out["train"]); random.Random(18).shuffle(out["dev"])\n'
  '    return out["train"][:CAP_A], out["dev"][:N_DEV]\n\n\n'
  'def wood_dist(sit):\n'
  '    m = re.search(r"Nearest wood: [^.]*?(\\d+) blocks?", sit)\n'
  '    return int(m.group(1)) if m else None\n\n\n'
  'class Scorer:', 1),
 ('import glob, hashlib, json, math, os, random, shutil, sys, time', 'import glob, hashlib, json, math, os, random, re, shutil, sys, time', 1),
 ('F = [r for r in F if r["role"] == "gather"]; Fd = [r for r in Fd if r["role"] == "gather"]; Dr = [r for r in Dr if r["role"] == "gather"]',
  'F = [r for r in F if r["role"] == "survival"]; Fd = [r for r in Fd if r["role"] == "survival"]; Dr = [r for r in Dr if r["role"] == "survival"]', 1),
 ('FdAll = list(Fd)  # PR: dev stats keep both roles (Survival must be unchanged)', 'FdAll = list(Fd)  # SR: dev stats keep both roles (Gather must be unchanged)', 1),
 ('GA, GAd = gather_anchors()', 'GA, GAd = gather_anchors(); TA, TAd = threat_anchors()', 1),
 ('FdS = [r for r in FdAll if r["role"] == "survival"][:150]', 'FdS = [r for r in FdAll if r["role"] == "gather"][:150] + GAd  # SR: Gather isolation set', 1),
 ('"batch": "6 real Gather + 1 G-anchor" if arm == "R" else "3 real Gather + 3 dream Gather + 1 G-anchor", "roleScope": "gather only (Survival frozen)"',
  '"batch": "6 real Survival + 1 S-anchor + 1 threat-anchor" if arm == "R" else "3 real Survival + 3 dream Survival + 1 S-anchor + 1 threat-anchor", "roleScope": "survival only (Gather frozen)"', 1),
 ('"gAnchors": len(GA), "gAnchorsDev": len(GAd)}', '"gAnchors": len(GA), "gAnchorsDev": len(GAd), "tAnchors": len(TA), "tAnchorsDev": len(TAd)}', 1),
 ('name="survivala", trainable=False)', 'name="survivala", trainable=True)', 1),
 ('name="gathera", trainable=True)', 'name="gathera", trainable=False)', 1),
 ('params = Ag.parameters()', 'params = As.parameters()', 1),
 ('need = [r for r in SA + SAd + GA + GAd if', 'need = [r for r in SA + SAd + GA + GAd + TA + TAd if', 1),
 ('            return {"gatherDigLogMass"',
  '            sw4 = [(r, p) for r, p in s if (wood_dist(r["q"]["situation"]) or 99) <= 4 and "Hostile:" not in r["q"]["situation"] and "nothing" in r["q"]["keys"]]\n'
  '            return {"survivalArgmaxNothingWood4": sum(1 for r, p in sw4 if r["q"]["keys"][max(range(len(p)), key=lambda i: p[i])] == "nothing") / max(1, len(sw4)), "nSurvivalWood4": len(sw4),\n'
  '                    "survivalNothingMassWood4": sum(mass(r["q"]["keys"], p, isnot) for r, p in sw4) / max(1, len(sw4)),\n'
  '                    "gatherDigLogMass"', 1),
 ('preS = {r["id"]: S.probs(r["q"], VIEW["survival"]) for r in FdS}', 'preS = {r["id"]: S.probs(r["q"], VIEW["gather"]) for r in FdS}', 1),
 ('atg = {r["id"]: cache["p"][r["id"]] for r in SA + GA}', 'atg = {r["id"]: cache["p"][r["id"]] for r in SA + GA + TA}', 1),
 ('            a2 = random.choice(GA); batch += [(a2, atg[a2["id"]])]', '            a1 = random.choice(SA); a3 = random.choice(TA); batch += [(a1, atg[a1["id"]]), (a3, atg[a3["id"]])]', 1),
 ('files = {"gather": f"gather-pr-{tag}.pt"}', 'files = {"survival": f"survival-sr-{tag}.pt"}', 1),
 ('note = f"PR {tag} ({arm}): {ptag} + ONE Gather-only own-experience update (cycle {k}); Survival frozen - sandbox only, never promoted"',
  'note = f"SR {tag} ({arm}): {ptag} + ONE Survival-only own-experience update (cycle {k}); Gather frozen - sandbox only, never promoted"', 1),
 ('Ag.save(os.path.join(OUT, files["gather"]), {"note": note, "parentSha": P["gather"]["sha"]})', 'As.save(os.path.join(OUT, files["survival"]), {"note": note, "parentSha": P["survival"]["sha"]})', 1),
 ('rep["adapters"] = {"gather": {"file": files["gather"], "sha": sha(os.path.join(OUT, files["gather"])), "norm": round(Ag.norm(), 4)}}',
  'rep["adapters"] = {"survival": {"file": files["survival"], "sha": sha(os.path.join(OUT, files["survival"])), "norm": round(As.norm(), 4)}}', 1),
 ('postS = {r["id"]: S.probs(r["q"], VIEW["survival"]) for r in FdS}', 'postS = {r["id"]: S.probs(r["q"], VIEW["gather"]) for r in FdS}', 1),
 ('rep["survivalIsolation"] = {"n": len(FdS), "maxTV": max([tv1(preS[i], postS[i]) for i in preS] or [0]), "survivalFileSha": sha(os.path.join(PATCHES, P["survival"]["file"]))}',
  'rep["gatherIsolation"] = {"n": len(FdS), "maxTV": max([tv1(preS[i], postS[i]) for i in preS] or [0]), "gatherFileSha": sha(os.path.join(PATCHES, P["gather"]["file"]))}', 1),
 ('postA = {r["id"]: S.probs(r["q"], VIEW[r["role"]]) for r in SAd + GAd}', 'postA = {r["id"]: S.probs(r["q"], VIEW[r["role"]]) for r in SAd + GAd + TAd}', 1),
 ('"gAnchorDevTVvsParent": sum(tv1(postA[r["id"]], cache["p"][r["id"]]) for r in GAd) / max(1, len(GAd))}',
  '"gAnchorDevTVvsParent": sum(tv1(postA[r["id"]], cache["p"][r["id"]]) for r in GAd) / max(1, len(GAd)),\n'
  '                                 "tAnchorDevTVvsParent": sum(tv1(postA[r["id"]], cache["p"][r["id"]]) for r in TAd) / max(1, len(TAd)),\n'
  '                                 "tAnchorDevMaxTVvsParent": max([tv1(postA[r["id"]], cache["p"][r["id"]]) for r in TAd] or [0])}', 1),
 ('rep["integrity"] = {"gatherShaChanged": rep["adapters"]["gather"]["sha"] != P["gather"]["sha"], "survivalUnchanged": rep["survivalIsolation"]["survivalFileSha"] == P["survival"]["sha"] and rep["survivalIsolation"]["maxTV"] < 1e-3,',
  'rep["integrity"] = {"survivalShaChanged": rep["adapters"]["survival"]["sha"] != P["survival"]["sha"], "gatherUnchanged": rep["gatherIsolation"]["gatherFileSha"] == P["gather"]["sha"] and rep["gatherIsolation"]["maxTV"] < 1e-3,', 1),
 ('lin["tags"][tag] = {"survival": dict(P["survival"]), "gather": {"file": files["gather"], "sha": rep["adapters"]["gather"]["sha"]}, "roleScope": "gather",',
  'lin["tags"][tag] = {"survival": {"file": files["survival"], "sha": rep["adapters"]["survival"]["sha"]}, "gather": dict(P["gather"]), "roleScope": "survival",', 1),
]
s = src
for a, b, n in S:
    s = sub(s, a, b, n)
body = s[s.index('"""', 3) + 3:]
assert not re.search(r'pr-arr"\)|lineage-pr|"post-retention"', body.replace('"sandbox", "pr-arr", "runs", "evalP"', "")), "residual PR references"
hdr = ('"""SR trainer: DERIVED by survival-retention/make_sr_train.py from post-retention/train_pr.py. Changes: home sandbox/sr-arr,\n'
       'lineage-sr.json, write.lock by "survival-retention", and ROLE-SCOPED to SURVIVAL: only the Survival adapter is trainable (Gather loaded\n'
       'frozen; its file and sha carried into the new tag; isolation checked on Gather dev + Gather natural-anchor dev questions); rows restricted\n'
       'to role survival; per step 1 Survival anchor + 1 threat anchor (hostile-in-view Survival questions), both distilled to the parent.\n'
       'Integrity: Survival sha changed, Gather unchanged (file sha equal AND max TV < 1e-3), finite, gradients on every step, <= 120 GPU-min.\n'
       'PR docstring follows.\n')
open(os.path.join(HERE, "train_sr.py"), "w", encoding="utf8", newline="\n").write(hdr + s[3:])
print("train_sr.py written")
