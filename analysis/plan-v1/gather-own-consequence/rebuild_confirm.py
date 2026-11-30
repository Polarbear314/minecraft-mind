"""Rebuild the RESERVED v1.20 Gather confirmation cases (ids only in manifest-gather.json) from the recorded row sources, with the
manifest's own functions (preserve_data.build_manifest internals) and its recorded boundaries/breaks. Source files rewritten since the manifest are
DISCLOSED (sourcesChangedSinceManifest); refuses unless the rebuilt confirmation ids equal the manifest's 2004 ids exactly. Writes a confirmation-only manifest
(same schema; buckets = the confirmation cases) for preserve_eval.py score/compare. Opens nothing to scoring by itself.
  python rebuild_confirm.py --out <confirm-manifest.json>
"""
import os, sys, json, hashlib
sys.path.insert(0, r"C:\\Users\\hrisch\\Documents\\minecraft-mind\\agent\\src\\cortex")
import preserve_data as pdat  # noqa: E402
V120 = r"C:\\Users\\hrisch\\Documents\\minecraft-mind\\analysis\\plan-v1\\v120"
out = sys.argv[sys.argv.index("--out") + 1]
m = json.load(open(os.path.join(V120, "manifest-gather.json"), encoding="utf8"))
changed = []
for s in m["sources"]:
    got = hashlib.sha256(open(s["path"], "rb").read()).hexdigest()
    if got != s["sha256"]:
        changed.append(os.path.basename(s["path"]))  # disclosed: later dreams rewrote the row files; ids must still match exactly
rows = []
for s in m["sources"]:
    rows += [json.loads(l) for l in open(s["path"], encoding="utf8") if l.strip()]
breaks = sorted(json.load(open(os.path.join(V120, "deaths.json"))) + json.load(open(os.path.join(V120, "rescues.json"))))
b = m["boundaries"]
rows = sorted({r["id"]: r for r in rows}.values(), key=lambda r: (r["ts"], r["id"]))
kept = [r for r in rows if not (r["mcDay"] < b["mcDayMin"]) and not (pdat.ms(r["ts"]) >= pdat.ms(b["excludeFrom"]))]
enc = pdat.encounters(kept, breaks)
seen_near, reps = set(), []
for r, e in zip(kept, enc):
    bk = pdat.bucket_of("gather", r)
    if bk is None:
        continue
    nk = pdat.near_key(r)
    if nk in seen_near:
        continue
    seen_near.add(nk); reps.append(pdat.case_of("gather", r, bk, e))
conf = [c for c in reps if pdat.ms(c["ts"]) >= pdat.ms(b["confirmFrom"])]
ids = sorted(c["id"] for c in conf)
if ids != sorted(m["confirmation"]["ids"]):
    raise SystemExit(f"REFUSED: rebuilt confirmation ids differ from the manifest ({len(ids)} vs {len(m['confirmation']['ids'])})")
buckets = {}
for c in conf:
    buckets.setdefault(c["bucket"], {"status": "SUPPORTED", "cases": []})["cases"].append(c)
cm = {**m, "sourcesChangedSinceManifest": changed, "buckets": buckets, "confirmationOnly": True, "rebuiltFrom": "manifest-gather.json (hash %s)" % m["hash"], "confirmation": {**m["confirmation"], "note": "rebuilt for C3 scoring (gather own-consequence)"}}
h = pdat.save_manifest(cm, out)
print(json.dumps({"sourcesChanged": changed, "out": out, "hash": h, "ids": len(ids), "byBucket": {k: len(v["cases"]) for k, v in buckets.items()}}))
