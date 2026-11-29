"""Fixtures for train_c3.teacher_check: a critic predicting the true contrast passes; a C2-like under-separating critic
fails the 'closer than C2' rule; low support fails.  python sp5/test_teacher_check.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import train_c3 as C


class Fake:  # stands in for a torch critic: train_c3.pred() calls float(m(x)) * cost_scale
    def __init__(self, f):
        self.f = f

    def __call__(self, x):
        return self.f(x[0].tolist()) / C.T.HP["cost_scale"]


def ep(i, n_block, n_free):
    steps = []
    # zombie at +x (east); "-x" (a=2) is AWAY. blocked flag of -x is obs[5] / raw.blocked[1]
    for k in range(n_block + n_free):
        b = k < n_block
        steps.append({"explored": True, "a": 2, "obs": [0.3, 0, 0.3, 1, 0, 1 if b else 0, 0, 0],
                      "raw": {"zombie": [3, 0, 0], "pos": [0, 0, 0], "dist": 3.0, "blocked": [0, 1 if b else 0, 0, 0]}, "dmg": 1.0 if b else 0.0})
        steps += [{"explored": False, "a": 0, "obs": [0] * 8, "raw": {"zombie": None, "dist": 99, "blocked": [0, 0, 0, 0]}, "dmg": 0.0}] * 3
    return {"id": f"e{i}", "steps": steps}


eps = [ep(i, 3, 3) for i in range(8)]  # observed: blocked away move cost ~1 per step window, free ~0
true = Fake(lambda x: 1.0 if x[5] else 0.0)  # = the observed 4-step window contrast  # x = obs + onehot; obs[5] = blocked -x
flat = Fake(lambda x: 1.0)
r = C.teacher_check(eps, true, flat); assert r["support"] and r["PASS"], r
r = C.teacher_check(eps, flat, true); assert not r["PASS"], r          # C3 flat vs C2 true -> fails
r = C.teacher_check([ep(0, 2, 2)], true, flat); assert not r["support"] and not r["PASS"], r
print("teacher_check fixtures 3/3 passed")
