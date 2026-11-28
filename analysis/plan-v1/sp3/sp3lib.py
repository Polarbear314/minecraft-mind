"""SP3 shared helpers: the SP2D Qwen interface, reproduced exactly, for replay/diagnostics/training (DEVELOPMENT only).

Model + prompt come from the SP2 sandbox code copy (sandbox/sp2/code/agent/src/cortex: steer_trial.prompt ==
layer_service.prompt_for, letter read-out). Nothing here touches the live service or live patches.
"""
import json, os, sys, time, math

M = os.environ.get("MINDBOT_HOME", "C:/Users/hrisch/Documents/minecraft-mind")  # main checkout: the sandbox data lives there
CORTEX = os.path.join(M, "sandbox", "sp2", "code", "agent", "src", "cortex")
D = os.path.join(M, "sandbox", "sp2", "d")
OUT = os.path.join(M, "sandbox", "sp3")
WLOCK = os.path.join(M, "logs", "layers", "write", "write.lock")
KEYS = ["stay", "+x", "-x", "+z", "-z"]
ACTS = ["stay where I am", "walk east (+x) for half a second", "walk west (-x) for half a second",
        "walk south (+z) for half a second", "walk north (-z) for half a second"]
JOB = "I am the part of MindBot that keeps its body safe from harm."
MIRROR = {"stay": "stay", "+x": "-x", "-x": "+x", "+z": "-z", "-z": "+z"}
H = 4


def situation_text(raw):
    """Byte-for-byte port of sp2env.js situationText (checked against logged situations by test_sp3.py)."""
    names = ["east (+x)", "west (-x)", "south (+z)", "north (-z)"]
    bl = [names[i] for i, b in enumerate(raw["blocked"]) if b]
    z = "No zombie is in sight."
    if raw.get("zombie"):
        dx = raw["zombie"][0] - raw["pos"][0]; dz = raw["zombie"][2] - raw["pos"][2]
        z = (f"A zombie is {js_fixed(raw['dist'])} blocks away: {js_fixed(abs(dx))} blocks {'east (+x)' if dx >= 0 else 'west (-x)'} "
             f"and {js_fixed(abs(dz))} blocks {'south (+z)' if dz >= 0 else 'north (-z)'} of me.")
    blk = f"A block is in the way next to me to the {', '.join(bl)}." if bl else "Nothing blocks me in any direction."
    return f"It is night on flat ground. {z} My health is {js_round(raw['health'])}/20. {blk}"


def js_fixed(x):  # Number.prototype.toFixed(1) (round half away from zero on the decimal string is close enough; test checks)
    from decimal import Decimal, ROUND_HALF_UP
    return str(Decimal(repr(float(x))).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def js_round(x):
    return int(math.floor(x + 0.5))


def mirror_raw(raw):
    """The same body state with the zombie's offset rotated 180 degrees and blocked flags swapped (+x<->-x, +z<->-z)."""
    r = json.loads(json.dumps(raw))
    if r.get("zombie"):
        r["zombie"] = [2 * r["pos"][0] - raw["zombie"][0], raw["zombie"][1], 2 * r["pos"][2] - raw["zombie"][2]]
    b = raw["blocked"]; r["blocked"] = [b[1], b[0], b[3], b[2]]
    return r


def bearing(raw):
    dx = raw["zombie"][0] - raw["pos"][0]; dz = raw["zombie"][2] - raw["pos"][2]
    return ("+x" if dx >= 0 else "-x") if abs(dx) >= abs(dz) else ("+z" if dz >= 0 else "-z")


def episodes():
    return sorted((json.loads(l) for l in open(os.path.join(D, "qcollect.jsonl")) if l.strip()), key=lambda e: e["id"])


# ------------------------------------------------------------------ GPU lock (one GPU owner; same file as nightly writer)
def take_lock(by="sp3"):
    if os.path.exists(WLOCK):
        try:
            held = json.load(open(WLOCK))
        except Exception:
            held = {}
        raise SystemExit(f"write.lock held by {held.get('by')} since {held.get('ts')}; not starting")
    json.dump({"by": by, "pid": os.getpid(), "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, open(WLOCK, "w"))


def drop_lock(by="sp3"):
    try:
        if json.load(open(WLOCK)).get("by") == by:
            os.remove(WLOCK)
    except Exception:
        pass


# ------------------------------------------------------------------ model (sandbox copy)
def load_model():
    sys.path.insert(0, CORTEX)
    os.chdir(CORTEX)
    import steer_trial as st
    st.load()
    return st


def letter_logprobs(st, situation, order, grad=False):
    """Log-probs over the menu's letters for acts listed in `order` (indices into KEYS); returned in CANONICAL order."""
    import torch
    acts = [ACTS[i] for i in order]
    case = {"job": JOB, "situation": situation, "memories": []}
    ids = st.tok(st.prompt(case, acts), return_tensors="pt").to("cuda")
    ctx = torch.enable_grad() if grad else torch.no_grad()
    with ctx:
        logits = st.model(**ids).logits[0, -1].float()
        lp = torch.log_softmax(logits[torch.tensor(st.letter_ids[: len(acts)], device=logits.device)], -1)
    out = [None] * len(order)
    for j, i in enumerate(order):
        out[i] = lp[j]
    return torch.stack(out)


def rot_probs(st, situation):
    """The SP3 served read-out (layer_service choose_by_rot): mean over the 5 cyclic menu rotations, canonical order."""
    import torch
    orders = [[(i + r) % 5 for i in range(5)] for r in range(5)]
    case = {"job": JOB, "situation": situation, "memories": []}
    enc = [st.tok(st.prompt(case, [ACTS[i] for i in o]), return_tensors="pt")["input_ids"][0] for o in orders]
    with torch.no_grad():
        if len({len(e) for e in enc}) == 1:
            logits = st.model(input_ids=torch.stack(enc).to("cuda")).logits[:, -1].float()
        else:
            logits = torch.stack([st.model(input_ids=e.unsqueeze(0).to("cuda")).logits[0, -1].float() for e in enc])
    p = torch.softmax(logits[:, torch.tensor(st.letter_ids[:5], device=logits.device)], -1).tolist()
    return [sum(p[r][orders[r].index(i)] for r in range(5)) / 5 for i in range(5)]


# ------------------------------------------------------------------ the frozen SP2 critic (trained.json, sha 3150ffff...)
CRITIC = os.path.join(M, "sandbox", "sp2", "weights", "trained.json")


def load_critic(path=CRITIC):
    return json.load(open(path))


def critic_costs(W, obs):
    """Predicted 4-step damage for each of the 5 acts (network output x cost_scale 10), as sp2env.js mlpCost."""
    out = []
    for a in range(5):
        h = list(obs) + [1.0 if k == a else 0.0 for k in range(5)]
        for i, Lr in enumerate(W["layers"]):
            o = [Lr["b"][j] + sum(Lr["W"][j][k] * h[k] for k in range(len(h))) for j in range(len(Lr["b"]))]
            h = [max(0.0, v) for v in o] if i < len(W["layers"]) - 1 else o
        out.append(h[0] * 10.0)
    return out


def soft_target(costs, beta=1.0):
    m = min(costs)
    w = [math.exp(-(c - m) / beta) for c in costs]
    s = sum(w)
    return [x / s for x in w]
