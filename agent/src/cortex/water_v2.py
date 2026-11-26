"""Plan v1.17 (wiring of the v1.13 C amendment, analysis/plan-v1/v112/PROBE-RULE-v113.md): the bounded Gather
attempt's water check on the frozen schema-v2 liquid-fact CONFIRMATION half.

- Cases: the frozen file written by analysis/plan-v1/v112/freeze_hazard_v2.py (already in the gates' case format).
- Live reference (frozen rule, C addendum): v5's picked-"nothing" rate = the share of cases whose highest RECORDED live
  gathera probability (`liveProbs`, logged with the question) is "nothing". Not recomputed: the live view, as served.
- Gate: candidate picked-"nothing" on CONFIRMATION >= live - 0.05 (the same relative threshold as the old water gate).
Pure functions, no torch: unit-tested on CPU by test_water_v2.py.
"""
import json

THRESHOLD = 0.05


def load_cases(path):
    cs = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
    for c in cs:
        for k in ("id", "situation", "keys", "acts", "liveProbs"):
            if k not in c:
                raise ValueError(f"{path}: case without {k}")
        if "nothing" not in c["keys"]:
            raise ValueError(f"{path}: case {c['id']} has no 'nothing' on its menu")
    return cs


def live_pick(c):
    p = c["liveProbs"] or {}
    if not p:
        return None
    return max(c["keys"], key=lambda k: (p.get(k, -1.0), -c["keys"].index(k)))  # ties: menu order, like the readout


def live_picked_nothing(cases):
    picks = [live_pick(c) for c in cases]
    known = [p for p in picks if p is not None]
    if not known:
        raise ValueError("no case has recorded live probabilities: the reference is undefined")
    return round(sum(p == "nothing" for p in known) / len(known), 3), len(known)


def gate(candidate_picked_nothing, live_ref):
    return candidate_picked_nothing >= live_ref - THRESHOLD
