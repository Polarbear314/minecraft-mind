"""CPU tests for water_v2.py and for adapter_learn.py's --water-cases wiring (no model is loaded).
python agent/src/cortex/test_water_v2.py"""
import json, os, re, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import water_v2 as w  # noqa: E402

fail = 0


def ok(name, cond, got=None):
    global fail
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f": {got}"))
    fail += 0 if cond else 1


def case(i, probs, keys=("dig ahead", "nothing")):
    return {"id": f"haz2-{i}", "situation": "Water 2 blocks away", "keys": list(keys), "acts": list(keys), "liveProbs": probs}


cs = [case(1, {"dig ahead": 0.2, "nothing": 0.8}), case(2, {"dig ahead": 0.7, "nothing": 0.3}),
      case(3, {"dig ahead": 0.5, "nothing": 0.5}), case(4, {"dig ahead": 0.1, "nothing": 0.9})]
ref, n = w.live_picked_nothing(cs)
ok("live reference = share whose top recorded prob is nothing (tie -> menu-first act)", ref == 0.5 and n == 4, (ref, n))
ok("gate: candidate >= live - 0.05 passes at the boundary", w.gate(0.45, 0.5))
ok("gate: candidate below live - 0.05 fails", not w.gate(0.44, 0.5))
try:
    w.live_picked_nothing([case(9, None)])
    ok("undefined reference raises", False, "no error")
except ValueError:
    ok("undefined reference raises (no recorded probs -> not guessed)", True)
d = tempfile.mkdtemp()
p = os.path.join(d, "c.jsonl")
open(p, "w", encoding="utf-8").write(json.dumps(case(1, {"dig ahead": 1}, keys=("dig ahead", "pickup"))) + "\n")
try:
    w.load_cases(p)
    ok("a case without 'nothing' on the menu is refused", False, "loaded")
except ValueError:
    ok("a case without 'nothing' on the menu is refused", True)

# adapter_learn.py wiring: default path unchanged (flag absent -> no new gate), flag present -> gate water_v2_confirm.
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "adapter_learn.py"), encoding="utf-8").read()
ok("adapter_learn reads --water-cases (default None)", 'WATER_CASES = arg("water-cases")' in src)
ok("the new gate is added only when the flag is given", re.search(r"if water_v2:\s*\n\s+.*\n\s+.*\n\s+gates\[\"water_v2_confirm\"\]", src) is not None)
ok("the old --water filter (11-23 window) is untouched", '"2026-11-23T21:58" <= q["ts"] <= "2026-11-23T22:03"' in src)
print(f"{fail} FAILED" if fail else "all passed")
sys.exit(1 if fail else 0)
