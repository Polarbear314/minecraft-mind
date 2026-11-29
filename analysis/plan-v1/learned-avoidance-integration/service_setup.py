"""Isolated sandbox model service for the learned-avoidance integration (COMPATIBILITY.md). Never touches the live service,
its code, patches or counters. Idempotent; refuses to overwrite a different existing setup.
  python service_setup.py
Service code = sandbox/sp4/code layer_service.py (= live layer_service.py + the SP3/SP4 'rot' read-out S1 was evaluated with)
plus ONE view entry 'survivals1' -> gather. Patches = byte copies of the live pointers for survivala (a0), gathera (v5+a0),
makea (a0), plus survivals1 -> the frozen S1 adapter (sandbox/sp4/frozen, MANIFEST verified)."""
import hashlib, json, os, shutil, sys

M = "C:/Users/hrisch/Documents/minecraft-mind"
B = f"{M}/sandbox/la-int"; CODE = f"{B}/code/agent/src/cortex"; P = f"{B}/code/logs/layers/patches"
LIVE_P = f"{M}/logs/layers/patches"; FROZEN = f"{M}/sandbox/sp4/frozen"
sha = lambda f: hashlib.sha256(open(f, "rb").read()).hexdigest()

# 1. frozen manifest
man = {l.split()[1].lstrip("*").split("/")[-1]: l.split()[0] for l in open(f"{FROZEN}/MANIFEST.sha256") if l.strip() and "sp4/frozen/" in l}
for n in ("S1-survival-sp3-a1.pt", "a0-survival-empty.pt"):
    assert sha(f"{FROZEN}/{n}") == man[n], f"frozen {n} does not match MANIFEST"

if os.path.exists(f"{B}/SERVICE-SETUP.json"):
    print("setup exists (kept)"); print(open(f"{B}/SERVICE-SETUP.json").read()); sys.exit(0)

# 2. code: live cortex (minus caches) with the sp4 service file (live + rot), plus the one view entry
shutil.copytree(f"{M}/agent/src/cortex", CODE, ignore=shutil.ignore_patterns("__pycache__"))
s = open(f"{M}/sandbox/sp4/code/agent/src/cortex/layer_service.py", encoding="utf8").read()
A = '"gathera": "gather", "survivala": "gather", "makea": "gather"}'
assert s.count(A) == 1 and "choose_by_rot" in s
s = s.replace(A, '"gathera": "gather", "survivala": "gather", "makea": "gather",\n         # learned-avoidance integration (sandbox only): the frozen S1 adapter as a Survival view\n         "survivals1": "gather"}')
open(f"{CODE}/layer_service.py", "w", encoding="utf8", newline="").write(s)

# 3. patches: byte copies of the live pointers and their files; S1 from the frozen copy
os.makedirs(P, exist_ok=True)
for v in ("survivala", "gathera", "makea"):
    shutil.copyfile(f"{LIVE_P}/{v}-current.json", f"{P}/{v}-current.json")
    meta = json.load(open(f"{LIVE_P}/{v}-current.json"))
    for k in ("file", "adapter"):
        if meta.get(k): shutil.copyfile(f"{LIVE_P}/{meta[k]}", f"{P}/{meta[k]}")
shutil.copyfile(f"{FROZEN}/S1-survival-sp3-a1.pt", f"{P}/S1-survival-sp3-a1.pt")
json.dump({"adapter": "S1-survival-sp3-a1.pt", "version": "S1", "note": "learned-avoidance integration: frozen S1 (sandbox/sp4/frozen, sha 3706c477...)"}, open(f"{P}/survivals1-current.json", "w"))

files = {n: sha(f"{P}/{n}") for n in sorted(os.listdir(P))}
assert files["S1-survival-sp3-a1.pt"] == man["S1-survival-sp3-a1.pt"] and files["survival-a0-empty.pt"] == man["a0-survival-empty.pt"]
rec = {"service_file_sha": sha(f"{CODE}/layer_service.py"), "patches": files, "frozen_manifest_ok": True, "port": 3015}
json.dump(rec, open(f"{B}/SERVICE-SETUP.json", "w"), indent=1); print(json.dumps(rec, indent=1))
