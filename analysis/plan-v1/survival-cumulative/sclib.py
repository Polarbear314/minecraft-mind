"""SC shared helpers. Reuses sp3lib (S1's exact prompt, rot read-out, model loader, write.lock) and adds the SC
observation superset (fire-in-path sentence, burning sentence) and the C3 critic forward pass (C1 continued, 18 inputs).
"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "sp3"))
import sp3lib as L  # noqa: E402

M = L.M
HOME = os.path.join(M, "sandbox", "sc")
FROZEN = os.path.join(M, "sandbox", "sp4", "frozen")
S1 = os.path.join(FROZEN, "S1-survival-sp3-a1.pt"); S1_SHA = "3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c"
C1_PT = os.path.join(FROZEN, "C1-critic-trained.pt"); C1_JSON = os.path.join(FROZEN, "C1-critic-trained.json")
C1_SHA = "3150ffffcafd8cf7b8f70106f1357576381c5ba53d2da5c7fbd55179d8503a28"
C1_DATA = os.path.join(FROZEN, "C1-train-data-collect-1.jsonl")
S1_STATES = os.path.join(FROZEN, "S1-train-states-qcollect.jsonl")
NAMES = ["east (+x)", "west (-x)", "south (+z)", "north (-z)"]
OBS2 = 13  # 8 C1 inputs + 4 fire-path flags + burning


def situation_text(raw):
    """Port of scenv.js situationText: S1's text + optional fire sentence + optional burning sentence."""
    base = L.situation_text(raw)
    fl = [NAMES[i] for i, b in enumerate(raw.get("fire") or []) if b]
    hz = (f" Fire is in my path within 2 blocks to the {', '.join(fl)}." if fl else "") + (" I am on fire." if raw.get("burning") else "")
    return base + hz


def obs2_of(step):
    """C3 input for a logged step: SC steps carry obs2; old (pre-SC) steps get zero fire flags and not-burning."""
    o = step.get("obs2")
    return list(o) if o is not None else list(step["obs"]) + [0.0] * 5


def critic_costs(W, o2):
    """Predicted 4-step damage (x cost_scale 10) for the 5 acts from a C3 JSON (18 inputs)."""
    out = []
    for a in range(5):
        h = list(o2) + [1.0 if k == a else 0.0 for k in range(5)]
        for i, Lr in enumerate(W["layers"]):
            o = [Lr["b"][j] + sum(Lr["W"][j][k] * h[k] for k in range(len(h))) for j in range(len(Lr["b"]))]
            h = [max(0.0, v) for v in o] if i < len(W["layers"]) - 1 else o
        out.append(h[0] * 10.0)
    return out


def eps_of(f):
    return sorted((json.loads(l) for l in open(f) if l.strip()), key=lambda e: e["id"])


def sha(f):
    import hashlib
    return hashlib.sha256(open(f, "rb").read()).hexdigest()


def fire_dir_of_act(a):
    """index into the 4 fire flags for canonical act a (0 stay -> None)."""
    return None if a == 0 else a - 1
