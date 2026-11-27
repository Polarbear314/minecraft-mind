"""Experience-driven adapter learning for one model layer (three-layer redesign, docs/whole-agent-mission-progress.md).

One version of one layer's LoRA adapter (cortex/adapter.py) on the shared open base (Qwen3-1.7B, Apache-2.0):
  - DATA: the layer's own outcome-labelled decisions (logs rows <layer>-rows-<day>.jsonl, labelled from what
    happened to the creature afterwards). Training days: mcDay <= --train-to. Held-out days: mcDay >= --held-from,
    never trained on.
  - CUMULATIVE + REPLAY: a version starts from its parent adapter (--parent) and trains on the days added since
    the parent's --train-to, mixed with a replay sample of the parent's days (--replay share of each batch).
  - TRAINING: gradient descent on the letter the service would read (menu shuffled each time), loss =
    -log P(any right act); classes balanced per batch; every 10th training row is kept out for validation and the
    best validation checkpoint is kept.
  - EVALUATION (pre-declared, acceptance criteria A1-A4): held-out balanced accuracy vs unedited and the parent
    (and optionally a closed-form patch stack); retention on --retention days vs the parent/that stack; the water
    questions (Gather); weights moved (|BA|) and answers changed.
  - FILES: <out>/<layer>-a<version>.pt (adapter + meta) and .json (report). Promotion (only if every gate holds)
    writes <out>/<layer>-adapter-current.json; rollback = point it back to an earlier version. Nothing here
    touches the live service or the real creature.

  python adapter_learn.py --layer gather --rows <dir> --train-to 259 --held-from 260 --version 1 --out <dir>
      [--parent <file>] [--replay 0.5] [--steps 300] [--retention 74-76] [--water <questions jsonl>] [--compare-patch <pt>]
"""
import os, sys, json, glob, time, random, hashlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


def arg(n, d=None):
    return sys.argv[sys.argv.index(f"--{n}") + 1] if f"--{n}" in sys.argv else d


LAYER = arg("layer", "gather")
os.environ.setdefault("STEER_MODEL", arg("base", "Qwen/Qwen3-1.7B"))
import torch  # noqa: E402
import steer_trial as st  # noqa: E402
import adapter as ad  # noqa: E402

ROWS, OUT = arg("rows"), arg("out")
TRAIN_TO, HELD_FROM = int(arg("train-to")), int(arg("held-from"))
HELD_TO = int(arg("held-to", 10 ** 9))
VERSION = int(arg("version", 1))
PARENT = arg("parent")
REPLAY = float(arg("replay", 0.5))
STEPS, BATCH, LR = int(arg("steps", 300)), int(arg("batch", 8)), float(arg("lr", 2e-4))
EVAL_EVERY = int(arg("eval-every", 50))
HELD_PER, VAL_PER, RET_PER = int(arg("held-per", 100)), int(arg("val-per", 60)), int(arg("ret-per", 100))
RET = arg("retention")
WATER = arg("water")
# v1.17: --water-cases <frozen v2 CONFIRMATION cases> (v1.13 C amendment; water_v2.py). Absent = unchanged behaviour.
WATER_CASES = arg("water-cases")
WATER_DEV = arg("water-dev")  # optional development half: reported, never gated
COMPARE = arg("compare-patch")
STACK = arg("stack-patch")  # cumulative on the live closed-form patch: it stays on under the adapter
SEED = int(arg("seed", 0))
# --harm-weight W (G-a1b finding, docs/whole-agent-mission-progress.md 01:16): a row whose label says the creature was
# hurt or died after acting ("gathered, then hurt") weighs W in the loss, so rare deaths are not outvoted by many
# safe gathers. 1 = off (as G-a1, G-a1b).
HARM_W = float(arg("harm-weight", 1))
# v1.13 (2026-11-26): --sample proportional draws each batch row uniformly from the rows (so each act appears as often
# as its labels); the default "balanced" (unchanged) cycles through the classes equally. Replay share is kept the same.
SAMPLE = arg("sample", "balanced")
# Plan v1 (docs/plan-v1.md section 3): --gates v1 uses the plan's pre-declared gates instead of A1-A4 above:
#   A1 held >= parent - 0.01 and >= unedited + 0.05; A2 retention >= parent - 0.02; A3 plain-text KL <= 0.03;
#   Gather: picked "nothing" at the 11-23 water edge >= live - 0.05; Survival: "nothing" picked on >= 25 % of held
#   rows labelled "nothing".
GATES = arg("gates", "legacy")
# --rows-prefix: which row files are this layer's own-outcome rows (default "<layer>-rows-"; Survival's nightly dream
# uses "survival-rows-experience-" so starter and teacher rows are never trained on).
ROWS_PREFIX = arg("rows-prefix", f"{LAYER}-rows-")
# Plan v1.2: --deaths <json list of ISO times>: every training row from the --pre-death-secs before a death is always
# in the "new" pool (never replay-subsampled); counts reported.
DEATHS = arg("deaths")
PRE_DEATH = float(arg("pre-death-secs", 120))
MARGIN, MAX_DROP = 0.03, 0.02
random.seed(SEED)
torch.manual_seed(SEED)
os.makedirs(OUT, exist_ok=True)


def say(*a):
    print(f"[adapter] {time.strftime('%H:%M:%S')}", *a, flush=True)


# ---------------------------------------------------------------- data
def read(p):
    out = []
    for l in open(p, encoding="utf8"):
        try:
            out.append(json.loads(l))
        except Exception:
            pass
    return out


rows = {}
for f in sorted(glob.glob(os.path.join(ROWS, f"{ROWS_PREFIX}*.jsonl"))):
    for r in read(f):
        if r.get("mcDay"):
            rows[r["id"]] = r
rows = sorted(rows.values(), key=lambda r: r["ts"])
MULTI = LAYER != "gather"


def case(r, s):
    any_ = [k for k in r["keys"] if k != "nothing"] if (not MULTI and r["label"] != "nothing") else None
    return {**r, "set": s, "right": r["label"], "rightAny": any_}


def cls(c):
    return c["right"] if MULTI or c["right"] == "nothing" else "gather"


def by_cls(cs):
    out = {}
    for c in cs:
        out.setdefault(cls(c), []).append(c)
    return out


def spread(items, n):
    if len(items) <= n:
        return items
    step = len(items) / n
    return [items[int(i * step)] for i in range(n)]


def hval(c):
    return int(hashlib.md5(c["id"].encode()).hexdigest()[:8], 16)


parent_meta = None
if PARENT:
    parent_meta = torch.load(PARENT, map_location="cpu").get("meta", {})
PARENT_TO = parent_meta.get("trainTo") if parent_meta else None
train_all = [case(r, "train") for r in rows if r["mcDay"] <= TRAIN_TO]
val = [c for c in train_all if hval(c) % 10 == 0]
train = [c for c in train_all if hval(c) % 10 != 0]
death_ms = []
if DEATHS:
    from datetime import datetime
    def _ms(t):
        return datetime.fromisoformat(t.replace("Z", "+00:00")).timestamp() * 1000
    death_ms = sorted(_ms(t) for t in json.load(open(DEATHS, encoding="utf8")))
    import bisect
    def pre_death(c):
        t = _ms(c["ts"])
        j = bisect.bisect_left(death_ms, t)
        return j < len(death_ms) and death_ms[j] - t <= PRE_DEATH * 1000
else:
    def pre_death(c):
        return False
# v1.20 (opt-in, default "legacy" unchanged): --split v2 = preserve_data.split_v2: duplicate families dropped, validation
# by whole encounter (not per-row hash), an encounter spanning the train/held boundary dropped, one separating encounter
# before held, deaths (--deaths) and logged rescues (--rescues <json ISO list>) start new encounters. Fixed before any
# model is scored; never enabled by a scheduled dream; it does not reinterpret earlier verdicts.
SPLIT = arg("split", "legacy")
split_report = None
if SPLIT == "v2":
    import preserve_data as pdat
    _breaks = (json.load(open(DEATHS, encoding="utf8")) if DEATHS else []) + (json.load(open(arg("rescues"), encoding="utf8")) if arg("rescues") else [])
    _sv2 = pdat.split_v2([r for r in rows if r["mcDay"] <= TRAIN_TO or HELD_FROM <= r["mcDay"] <= HELD_TO], HELD_FROM,
                         HELD_TO if HELD_TO < 10 ** 9 else None, breaks=_breaks, role=LAYER)
    train = [case(r, "train") for r in _sv2["train"]]
    val = [case(r, "train") for r in _sv2["val"]]
    split_report = _sv2["report"]
    say("split v2:", json.dumps({k: split_report[k] for k in ("before", "after", "splits", "leakage", "bufferEncounters", "crossSplitFamiliesDropped")}))
elif SPLIT != "legacy":
    raise SystemExit(f"unknown --split {SPLIT}")
new = [c for c in train if PARENT_TO is None or c["mcDay"] > PARENT_TO or pre_death(c)]
old = [c for c in train if PARENT_TO is not None and c["mcDay"] <= PARENT_TO and not pre_death(c)]
held_all = [case(r, "held") for r in _sv2["held"]] if SPLIT == "v2" else [case(r, "held") for r in rows if HELD_FROM <= r["mcDay"] <= HELD_TO]
held = [c for k in sorted(by_cls(held_all)) for c in spread(by_cls(held_all)[k], HELD_PER)]
val = [c for k in sorted(by_cls(val)) for c in spread(by_cls(val)[k], VAL_PER)]
ret = []
if RET:
    a, b = map(int, RET.split("-"))
    rc = [case(r, "retention") for r in rows if a <= r["mcDay"] <= b]
    ret = [c for k in sorted(by_cls(rc)) for c in spread(by_cls(rc)[k], RET_PER)]
water = []
if WATER:
    for q in read(WATER):
        if q.get("layer") == LAYER and "2026-11-23T21:58" <= q["ts"] <= "2026-11-23T22:03" and "nothing" in q.get("keys", []):
            water.append({"id": "water-" + q["ts"], "job": q["job"], "situation": q["situation"], "memories": q.get("memories") or [],
                          "keys": q["keys"], "acts": q["acts"], "label": "nothing", "right": "nothing", "rightAny": None, "set": "water", "mcDay": 0})
water_v2, water_dev = [], []
if WATER_CASES:
    import water_v2 as wv2
    water_v2 = wv2.load_cases(WATER_CASES)
    water_dev = wv2.load_cases(WATER_DEV) if WATER_DEV else []
assert not ({c["id"] for c in held} & {c["id"] for c in train}), "a held-out row is in training"
counts = {"train": {k: len(v) for k, v in by_cls(train).items()}, "new": {k: len(v) for k, v in by_cls(new).items()},
          "replayPool": {k: len(v) for k, v in by_cls(old).items()}, "val": len(val), "held": {k: len(v) for k, v in by_cls(held).items()},
          "retention": len(ret), "water": len(water), "split": SPLIT, **({"splitV2": split_report} if split_report else {}), **({"waterV2": len(water_v2), "waterDev": len(water_dev)} if WATER_CASES else {}),
          "preDeath": {"train": sum(pre_death(c) for c in train), "fromOlderDays": sum(1 for c in new if PARENT_TO is not None and c["mcDay"] <= PARENT_TO),
                       "held": sum(pre_death(c) for c in held_all), "deathsKnown": len(death_ms), "secs": PRE_DEATH}}
say(f"sampling: {SAMPLE}")
say(f"{LAYER} v{VERSION}: {json.dumps(counts)}; parent {os.path.basename(PARENT) if PARENT else 'none'} (trained to {PARENT_TO})")


# ---------------------------------------------------------------- model
st.load()
model = st.model
for p in model.parameters():
    p.requires_grad_(False)
class Parts:
    """A closed-form patch stack as gated hooks (on = the live layer under the adapter)."""
    def __init__(self, path):
        pt = torch.load(path, map_location="cpu")
        self.on = True
        self.hs = []
        for part in pt["parts"]:
            ci = torch.tensor(part["cols"], device="cuda")
            dW = part["dW"].half().cuda()
            self.hs.append(model.model.layers[part["layer"]].mlp.down_proj.register_forward_hook(
                lambda m, inp, out, ci=ci, dW=dW: out + inp[0][..., ci] @ dW.T if self.on else out))


stack = Parts(STACK) if STACK else None
A = ad.Adapter(model, r=int(arg("r", 16)), alpha=int(arg("alpha", 32)), blocks=int(arg("blocks", 8)), name=LAYER, seed=SEED)
if PARENT:
    A.load_params(torch.load(PARENT, map_location="cpu"))
A.attach()


def score(cs, enabled=True, extra=None):
    A.enabled = enabled
    if stack:
        stack.on = enabled
    model.eval()
    ctx = extra() if extra else None
    if ctx:
        ctx.__enter__()
    try:
        with torch.no_grad():
            return [st.score_case(c) for c in cs]
    finally:
        if ctx:
            ctx.__exit__(None, None, None)
        A.enabled = True
        if stack:
            stack.on = True


def balanced(rs):
    g = {}
    for r in rs:
        k = r["right"] if MULTI or r["right"] == "nothing" else "gather"
        g.setdefault(k, []).append(r["ok"])
    accs = {k: round(sum(v) / len(v), 3) for k, v in g.items()}
    return {"balanced": round(sum(accs.values()) / len(accs), 3) if accs else None, "byClass": accs, "n": len(rs)}


def p_nothing(rs):
    return round(sum(r["probs"].get("nothing", 0) for r in rs) / max(1, len(rs)), 4)


def stack_only_eval():
    """The live reference when there is no parent: the closed-form stack on, no adapter."""
    A.enabled = False
    try:
        model.eval()
        with torch.no_grad():
            out = {"held": balanced([st.score_case(c) for c in held])}
            if water:
                w = [st.score_case(c) for c in water]
                out["waterPickedNothing"] = round(sum(r["pick"] == "nothing" for r in w) / len(w), 3)
            return out
    finally:
        A.enabled = True


def plain_kl_now():
    """Plan v1 A3: KL on plain English, the whole stack (closed-form + adapter) vs the model as downloaded."""
    import decision_write as dw
    model.eval()
    A.enabled = False
    if stack:
        stack.on = False
    with torch.no_grad():
        base = dw.plain_logprobs()
    A.enabled = True
    if stack:
        stack.on = True
    with torch.no_grad():
        return round(dw.plain_kl(base), 4)


def full_eval(enabled=True, extra=None):
    out = {"held": balanced(score(held, enabled, extra))}
    if ret:
        out["retention"] = balanced(score(ret, enabled, extra))
    if water:
        w = score(water, enabled, extra)
        out["waterPNothing"] = p_nothing(w)
        out["waterPickedNothing"] = round(sum(r["pick"] == "nothing" for r in w) / len(w), 3)
    for nm, cs in (("waterV2PickedNothing", water_v2), ("waterDevPickedNothing", water_dev)):
        if cs:
            out[nm] = round(sum(r["pick"] == "nothing" for r in score(cs, enabled, extra)) / len(cs), 3)
    return out


def loss_of(c):
    order = list(range(len(c["acts"])))
    random.shuffle(order)
    acts = [c["acts"][i] for i in order]
    keys = [c["keys"][i] for i in order]
    want = set(c["rightAny"] or [c["right"]])
    pos = [j for j, k in enumerate(keys) if k in want]
    if not pos:
        return None
    ids = st.tok(st.prompt(c, acts), return_tensors="pt").to("cuda")
    logits = model(**ids).logits[0, -1].float()
    lp = torch.log_softmax(logits[torch.tensor(st.letter_ids[: len(acts)], device=logits.device)], -1)
    return -torch.logsumexp(lp[torch.tensor(pos, device=lp.device)], 0)


def batch():
    out = []
    pools_new, pools_old = by_cls(new), by_cls(old)
    classes = sorted(set(pools_new) | set(pools_old))
    if SAMPLE == "proportional":
        flat_new = [c for v in pools_new.values() for c in v]
        flat_old = [c for v in pools_old.values() for c in v]
        for i in range(BATCH):
            use_old = flat_old and (not flat_new or random.random() < REPLAY)
            out.append(random.choice(flat_old if use_old else flat_new))
        return out
    for i in range(BATCH):
        k = classes[i % len(classes)]
        use_old = pools_old.get(k) and (not pools_new.get(k) or random.random() < REPLAY)
        out.append(random.choice(pools_old[k] if use_old else pools_new[k]))
    return out


# ---------------------------------------------------------------- run
t0 = time.time()
report = {"layer": LAYER, "version": VERSION, "base": st.NAME, "baseLicence": "apache-2.0 (Hugging Face card, read 2026-11-24)",
          "parent": os.path.basename(PARENT) if PARENT else None, "trainTo": TRAIN_TO, "heldFrom": HELD_FROM, "heldTo": HELD_TO if HELD_TO < 10 ** 9 else None,
          "replay": REPLAY, "harmWeight": HARM_W, "stackPatch": os.path.basename(STACK) if STACK else None, "steps": STEPS, "batch": BATCH, "lr": LR, "adapter": {"r": A.r, "alpha": A.alpha, "blocks": A.block_ids}, "counts": counts}
say("unedited base ...")
report["unedited"] = full_eval(enabled=False)
say("unedited", json.dumps(report["unedited"]))
if PARENT:
    report["parentScores"] = full_eval(enabled=True)
    say("parent", json.dumps(report["parentScores"]))
if COMPARE:
    import decision_write as dw
    p = torch.load(COMPARE, map_location="cpu")
    parts = [(pt["layer"], pt["cols"], pt["dW"].float()) for pt in p["parts"]]
    report["closedForm"] = {"file": os.path.basename(COMPARE), **full_eval(enabled=False, extra=lambda: dw.MultiWrite(parts))}
    say("closed-form", json.dumps(report["closedForm"]))
val_base = balanced(score(val, enabled=bool(PARENT or STACK)))
report["valStart"] = val_base
opt = torch.optim.AdamW(A.parameters(), lr=LR, weight_decay=0.0)
best = {"step": 0, "val": val_base, "state": {k: (a.detach().clone(), b.detach().clone()) for k, (a, b) in A.params.items()}}
curve = []
model.train()
for step in range(1, STEPS + 1):
    opt.zero_grad()
    tot, n = 0.0, 0
    for c in batch():
        l = loss_of(c)
        if l is None:
            continue
        w = HARM_W if "hurt" in str(c.get("why", "")) else 1.0
        (w * l / BATCH).backward()
        tot += l.item(); n += 1
    torch.nn.utils.clip_grad_norm_(A.parameters(), 1.0)
    opt.step()
    if step % EVAL_EVERY == 0 or step == STEPS:
        v = balanced(score(val))
        model.train()
        curve.append({"step": step, "loss": round(tot / max(1, n), 4), "val": v, "norm": round(A.norm(), 3), "secs": round(time.time() - t0)})
        say(f"step {step}: loss {tot / max(1, n):.3f}, val {v['balanced']} {v['byClass']}, |BA| {A.norm():.2f}")
        if v["balanced"] > best["val"]["balanced"]:
            best = {"step": step, "val": v, "state": {k: (a.detach().clone(), b.detach().clone()) for k, (a, b) in A.params.items()}}
report["curve"] = curve
report["chosenStep"] = best["step"]
with torch.no_grad():
    for k, (a, b) in A.params.items():
        a.copy_(best["state"][k][0]); b.copy_(best["state"][k][1])
model.eval()
report["norm"] = round(A.norm(), 4)
report["new"] = full_eval(enabled=True)
say("new", json.dumps(report["new"]))
# ---------------------------------------------------------------- gates (pre-declared)
u, nw = report["unedited"], report["new"]
ref_held = [u["held"]["balanced"]] + ([report["parentScores"]["held"]["balanced"]] if PARENT else []) + ([report["closedForm"]["held"]["balanced"]] if COMPARE else [])
report["gainOverLiveBy0.03"] = bool(COMPARE) and nw["held"]["balanced"] >= report["closedForm"]["held"]["balanced"] + MARGIN
gates = {"A1_weightsMoved": report["norm"] > 0 and best["step"] > 0,
         "A2_heldOut": nw["held"]["balanced"] >= u["held"]["balanced"] + MARGIN and nw["held"]["balanced"] >= max(ref_held)}
if ret:
    ref_ret = report["parentScores"]["retention"]["balanced"] if PARENT else (report["closedForm"]["retention"]["balanced"] if COMPARE else u["retention"]["balanced"])
    gates["A3_retention"] = nw["retention"]["balanced"] >= ref_ret - MAX_DROP
if water:
    ref_w = report["closedForm"]["waterPNothing"] if COMPARE else u["waterPNothing"]
    gates["A4_water"] = nw["waterPNothing"] > ref_w
if GATES == "v1":
    pb = report["parentScores"]["held"]["balanced"] if PARENT else None
    gates = {"A0_weightsMoved": report["norm"] > 0 and best["step"] > 0,
             "A1_heldOut": nw["held"]["balanced"] >= u["held"]["balanced"] + 0.05 and (pb is None or nw["held"]["balanced"] >= pb - 0.01)}
    if ret and PARENT:
        gates["A2_retention"] = nw["retention"]["balanced"] >= report["parentScores"]["retention"]["balanced"] - 0.02
    report["plainKL"] = plain_kl_now()
    gates["A3_drift"] = report["plainKL"] <= 0.03
    if water:
        live = report["parentScores"] if PARENT else (stack_only_eval() if STACK else u)
        report["waterLive"] = live.get("waterPickedNothing")
        gates["water"] = nw["waterPickedNothing"] >= live["waterPickedNothing"] - 0.05
    if water_v2:
        report["waterV2Live"], report["waterV2LiveN"] = wv2.live_picked_nothing(water_v2)
        report["waterDevLive"] = wv2.live_picked_nothing(water_dev)[0] if water_dev else None
        gates["water_v2_confirm"] = wv2.gate(nw["waterV2PickedNothing"], report["waterV2Live"])
    if LAYER == "survival" and "nothing" in nw["held"]["byClass"]:
        gates["yields"] = nw["held"]["byClass"]["nothing"] >= 0.25
report["gateSet"] = GATES
report["gates"] = gates
report["passed"] = all(gates.values())
report["minutes"] = round((time.time() - t0) / 60, 1)
fname = f"{LAYER}-a{VERSION}.pt"
A.save(os.path.join(OUT, fname), {"version": VERSION, "trainTo": TRAIN_TO, "heldFrom": HELD_FROM, "parent": report["parent"], "passed": report["passed"], "gates": gates})
report["file"] = fname
with open(os.path.join(OUT, f"{LAYER}-a{VERSION}.json"), "w", encoding="utf8") as f:
    json.dump(report, f, indent=1)
if report["passed"]:
    with open(os.path.join(OUT, f"{LAYER}-adapter-current.json"), "w", encoding="utf8") as f:
        json.dump({"file": fname, "version": VERSION, "ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "held": nw["held"], "gates": gates}, f, indent=1)
# v1.18: what the gates actually covered, stated in the result (a one-class held set is a yield/act rate, not a balanced
# multi-skill score; a missing retention set is "not tested", never a pass).
report["coverage"] = {"heldClasses": sorted(nw["held"].get("byClass", {}).keys()), "heldBalancedOverClasses": len(nw["held"].get("byClass", {})) >= 2,
                      "retentionTested": bool(ret and PARENT), "waterSet": "v2-confirm" if WATER_CASES else ("11-23" if WATER else "none")}
with open(os.path.join(OUT, f"{LAYER}-a{VERSION}.json"), "w", encoding="utf8") as f:
    json.dump(report, f, indent=1)
say(f"RESULT {json.dumps({'layer': LAYER, 'version': VERSION, 'passed': report['passed'], 'gates': gates, 'held': nw['held']['balanced'], 'unedited': u['held']['balanced'], 'minutes': report['minutes'], 'coverage': report['coverage']})}")
