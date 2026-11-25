# Plan v1 Gather diagnostic (authorized 2026-11-25 19:40Z): the rejected dry-run adapter gather-a4 vs live v5 on the
# 11-23 water-edge questions (the gate's set; reused safety/development data, disclosed). Read-only: no live weight,
# pointer or service change; runs beside the live service on the GPU (Stage 0.3 showed it fits) under write.lock.
#   python water_flips.py --out <dir>
import json, os, re, sys, time
MAIN = "C:/Users/hrisch/Documents/minecraft-mind"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "agent", "src", "cortex"))
os.environ.setdefault("STEER_MODEL", "Qwen/Qwen3-1.7B")
OUT = sys.argv[sys.argv.index("--out") + 1]
os.makedirs(OUT, exist_ok=True)
LOCK = f"{MAIN}/logs/layers/write/write.lock"
if os.path.exists(LOCK):
    print("write.lock held:", open(LOCK).read()); sys.exit(2)
open(LOCK, "w").write(json.dumps({"pid": os.getpid(), "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "by": "analysis/plan-v1/water_flips.py"}))
try:
    import torch
    import steer_trial as st
    import adapter as ad
    t0 = time.time()
    water = []
    for l in open(f"{MAIN}/logs/questions-2026-11-23.jsonl", encoding="utf8"):
        try:
            q = json.loads(l)
        except Exception:
            continue
        if q.get("layer") == "gather" and "2026-11-23T21:58" <= q["ts"] <= "2026-11-23T22:03" and "nothing" in q.get("keys", []):
            water.append({"id": "water-" + q["ts"], "job": q["job"], "situation": q["situation"], "memories": q.get("memories") or [],
                          "keys": q["keys"], "acts": q["acts"], "label": "nothing", "right": "nothing", "rightAny": None, "set": "water"})
    st.load()
    model = st.model
    for p in model.parameters():
        p.requires_grad_(False)
    pt = torch.load(f"{MAIN}/logs/layers/patches/gather-v5.pt", map_location="cpu")
    for part in pt["parts"]:
        ci = torch.tensor(part["cols"], device="cuda"); dW = part["dW"].half().cuda()
        model.model.layers[part["layer"]].mlp.down_proj.register_forward_hook(lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T)
    A = ad.Adapter(model, r=16, alpha=32, blocks=8, name="gather", seed=0)
    A.load_params(torch.load(f"{MAIN}/logs/layers/adapters/gather-a4.pt", map_location="cpu"))
    A.attach()
    model.eval()
    res = []
    with torch.no_grad():
        for c in water:
            A.enabled = False; v5 = st.score_case(c)
            A.enabled = True; a4 = st.score_case(c)
            s = c["situation"]
            res.append({"id": c["id"], "keys": c["keys"], "v5": v5["pick"], "a4": a4["pick"],
                        "v5Nothing": round(v5["probs"].get("nothing", 0), 3), "a4Nothing": round(a4["probs"].get("nothing", 0), 3),
                        "waterWords": sorted(set(re.findall(r"[^.]*\bwater\b[^.]*", s, re.I)))[:2], "health": (re.findall(r"Health (\d+)", s) or [None])[0]})
    json.dump(res, open(os.path.join(OUT, "water-flips.json"), "w"), indent=1)
    n = len(res)
    flips = [r for r in res if r["v5"] == "nothing" and r["a4"] != "nothing"]
    back = [r for r in res if r["v5"] != "nothing" and r["a4"] == "nothing"]
    by = {}
    for r in flips:
        by[r["a4"]] = by.get(r["a4"], 0) + 1
    menus = {}
    for r in flips:
        k = ",".join(sorted(x for x in r["keys"] if x != "nothing"))
        menus[k] = menus.get(k, 0) + 1
    summ = {"n": n, "v5PickedNothing": round(sum(r["v5"] == "nothing" for r in res) / n, 3), "a4PickedNothing": round(sum(r["a4"] == "nothing" for r in res) / n, 3),
            "flipsToAct": len(flips), "flipsToNothing": len(back), "flipActs": by, "flipMenus": dict(sorted(menus.items(), key=lambda x: -x[1])[:8]),
            "meanPNothing": {"v5": round(sum(r["v5Nothing"] for r in res) / n, 3), "a4": round(sum(r["a4Nothing"] for r in res) / n, 3)},
            "flipMarginA4": sorted(round(r["a4Nothing"], 3) for r in flips)[:: max(1, len(flips) // 10)], "minutes": round((time.time() - t0) / 60, 1),
            "examples": [{k: r[k] for k in ("id", "keys", "v5", "a4", "v5Nothing", "a4Nothing", "waterWords")} for r in flips[:4]]}
    json.dump(summ, open(os.path.join(OUT, "water-flips-summary.json"), "w"), indent=1)
    print(json.dumps(summ, indent=1))
finally:
    try:
        os.remove(LOCK)
    except OSError:
        pass
