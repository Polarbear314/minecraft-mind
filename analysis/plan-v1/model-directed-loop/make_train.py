# Derives train_mdl.py from whole-survival train_wss.py by asserted substitutions only (objective, recipe, validity unchanged).
import os
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, '..', 'whole-survival-ten-skills', 'train_wss.py'), encoding='utf8').read()
def sub(old, new):
    global src
    assert old in src, old[:80]; src = src.replace(old, new)
sub('"""Whole-creature survival: the ONE conditional Survival dream (PROTOCOL.md §5.3). Runs only if GATE.json says GO.',
    '"""Model-directed loop: the ONE conditional Survival dream (PROTOCOL.md §5). Derived from whole-survival train_wss.py by make_train.py.\nRuns only if GATE.json (gate_mdl.js) says GO. F rows = threat/night decisions (states T, N) on the atomic AP body; anchors = day (D).')
sub('HOME = os.path.join(M, "sandbox", "wss")', 'HOME = os.path.join(M, "sandbox", "mdl")')
sub('NAME = "survival-wss-d1.pt"', 'NAME = "survival-mdl-d1.pt"')
sub('"by": "whole-survival"', '"by": "model-directed"')
sub('.get("by") == "whole-survival"', '.get("by") == "model-directed"')
sub('"note": "whole-survival D1: a0 + ONE own-outcome dream (IPW harm-reweighted soft targets on exposed-evening decisions, a0 anchor) — sandbox only, never promoted"',
    '"note": "model-directed D1: a0 + ONE own-outcome dream (IPW 60-s harm-reweighted soft targets on the atomic body\'s threat/night Survival decisions, day a0 anchor) - sandbox only, never promoted"')
sub('"targets": "gate_wss.js critic (frozen in GATE.json)"', '"targets": "gate_mdl.js critic (frozen in GATE.json)"')
sub('computed ONCE by gate_wss.js', 'computed ONCE by the gate (here gate_mdl.js; text below inherited from train_wss.py)')
sub('Takes logs/layers/write/write.lock (by whole-survival).    python train_wss.py', 'Takes logs/layers/write/write.lock (by model-directed).    python train_mdl.py')
sub('written to sandbox/wss/selftest', 'written to sandbox/mdl/selftest')
assert 'wss' not in src.replace('train_wss.py', '').replace('gate_wss.js', ''), [l for l in src.splitlines() if 'wss' in l]
open(os.path.join(HERE, 'train_mdl.py'), 'w', encoding='utf8', newline='\n').write(src)
print('train_mdl.py written')
