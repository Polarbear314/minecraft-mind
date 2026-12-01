"""SDC shared helpers (CPU parts import no torch).
Reuses, unchanged: survival-awr/awrlib.py (returns, cross-fitted V, advantages, AWR weights, Kish ESS, cluster bootstrap;
9/9 fixtures) and sp3/sp3lib.py (S1's exact prompt, rot read-out, model loader, write.lock).
SDC-specific (declared in DESIGN.md before any SDC model data):
  * hazard = LAVA: obs2 slots 8..11 are the lava-in-path flags, slot 12 burning (written by sdcenv.js);
  * reward r_t = -(server-confirmed HP lost in step t) - DEATH_PEN * died_t   (DEATH_PEN = 20, one full life);
    without it a death that ends the 10-s window early can look cheaper than surviving zombie hits (reward pathology);
  * lava-decision state = >= 1 lava-flagged and >= 1 free walk direction (a real choice);
  * Python port of sdcenv.js situationText (fixture-checked against logged JS text).
"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "survival-awr"))
sys.path.insert(0, os.path.join(HERE, "..", "sp3"))
import awrlib as A  # noqa: E402

M = A.M
HOME = os.path.join(M, "sandbox", "sdc")
FROZEN = os.path.join(M, "sandbox", "sp4", "frozen")
S1 = os.path.join(FROZEN, "S1-survival-sp3-a1.pt"); S1_SHA = "3706c477aebb98cdda4fc6c23563216c0e7ae6e4b98993eddb9982d742f2973c"
S1_STATES = os.path.join(FROZEN, "S1-train-states-qcollect.jsonl")
NAMES = ["east (+x)", "west (-x)", "south (+z)", "north (-z)"]
DEATH_PEN = 20.0


def sdc_rewards(ep):
    return [-float(s["dmg"]) - (DEATH_PEN if s.get("died") else 0.0) for s in ep["steps"]]


A.rewards = sdc_rewards  # awrlib's mc_returns / lambda_returns read the module-level rewards()


def lava_flags(raw):
    """Hazard-in-path flags = obs2 slots 8..11: lava flags on lava layouts, cobweb flags on web layouts (Amendment 1;
    no layout has both, so the elementwise max is exactly the active hazard)."""
    lv = raw.get("lava") or [0, 0, 0, 0]; wb = raw.get("web") or [0, 0, 0, 0]
    return [max(a, b) for a, b in zip(lv, wb)]


def lava_decision(raw):
    f = lava_flags(raw)
    return any(f) and not all(f)


def flagged_act(raw, a):
    return a > 0 and bool(lava_flags(raw)[a - 1])


def js_fixed(x):
    import sp3lib as L
    return L.js_fixed(x)


def situation_text(raw):
    import sp3lib as L
    base = L.situation_text(raw)
    fl = [NAMES[i] for i, b in enumerate(raw.get("fire") or []) if b]
    lv = [NAMES[i] for i, b in enumerate(raw.get("lava") or []) if b]
    wb = [NAMES[i] for i, b in enumerate(raw.get("web") or []) if b]
    return (base + (f" Fire is in my path within 2 blocks to the {', '.join(fl)}." if fl else "")
            + (f" Lava is in my path within 2 blocks to the {', '.join(lv)}." if lv else "")
            + (" I am in lava." if raw.get("inLava") else "")
            + (f" A cobweb is in my path within 2 blocks to the {', '.join(wb)}." if wb else "") + (" I am in a cobweb." if raw.get("inWeb") else "")
            + (" I am on fire." if raw.get("burning") else ""))


def sha(f):
    import hashlib
    return hashlib.sha256(open(f, "rb").read()).hexdigest()


def eps_of(f):
    return A.eps_of(f)
